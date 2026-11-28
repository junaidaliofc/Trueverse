import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { jsonError, validationError } from "@/lib/api";
import {
  assembleGoal,
  replaceGoalSkills,
  resolveSkillIds,
  upsertCollaborationPreferences
} from "@/lib/goal-service";
import { rateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { goalWriteSchema } from "@/lib/validators";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("Authentication required.", 401);
  }

  try {
    const { data, error } = await supabase
      .from("goals")
      .select(
        "id, owner_id, title, description, goal_kind, category, status, visibility, created_at, updated_at"
      )
      .eq("owner_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      return jsonError(error.message, 500);
    }

    const goals = await Promise.all((data ?? []).map((goal) => assembleGoal(supabase, goal)));
    return NextResponse.json({ goals });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load goals.", 500);
  }
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("Authentication required.", 401);
  }

  const limited = rateLimit(`goals-create:${user.id}`, 20, 60_000);
  if (!limited.ok) {
    return jsonError("Too many goal saves. Try again shortly.", 429);
  }

  try {
    const payload = goalWriteSchema.parse(await request.json());
    const offered = await resolveSkillIds(supabase, payload.skills_offered);
    const needed = await resolveSkillIds(supabase, payload.skills_needed);

    if (offered.missing.length || needed.missing.length) {
      const missing = [...offered.missing, ...needed.missing];
      return jsonError(
        `Unknown skill(s): ${missing.join(", ")}. Use catalog skills from the form suggestions.`,
        422
      );
    }

    const { data: goal, error } = await supabase
      .from("goals")
      .insert({
        owner_id: user.id,
        title: payload.title,
        description: payload.description,
        goal_kind: "other",
        category: "general",
        status: "active",
        visibility: payload.visibility
      })
      .select(
        "id, owner_id, title, description, goal_kind, category, status, visibility, created_at, updated_at"
      )
      .single();

    if (error || !goal) {
      return jsonError(error?.message || "Unable to create goal.", 500);
    }

    await replaceGoalSkills(supabase, goal.id, offered.skills, needed.skills);
    await upsertCollaborationPreferences(supabase, goal.id, payload.work_mode);

    const assembled = await assembleGoal(supabase, goal);
    return NextResponse.json({ goal: assembled }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    return jsonError(error instanceof Error ? error.message : "Unable to create goal.", 500);
  }
}
