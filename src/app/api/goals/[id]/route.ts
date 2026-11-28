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
import { goalUpdateSchema } from "@/lib/validators";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("Authentication required.", 401);
  }

  try {
    const { data: goal, error } = await supabase
      .from("goals")
      .select(
        "id, owner_id, title, description, goal_kind, category, status, visibility, created_at, updated_at"
      )
      .eq("id", id)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (error) {
      return jsonError(error.message, 500);
    }

    if (!goal) {
      return jsonError("Goal not found.", 404);
    }

    return NextResponse.json({ goal: await assembleGoal(supabase, goal) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load goal.", 500);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return jsonError("Authentication required.", 401);
  }

  const limited = rateLimit(`goals-update:${user.id}`, 30, 60_000);
  if (!limited.ok) {
    return jsonError("Too many goal updates. Try again shortly.", 429);
  }

  try {
    const payload = goalUpdateSchema.parse(await request.json());
    const offered = await resolveSkillIds(supabase, payload.skills_offered);
    const needed = await resolveSkillIds(supabase, payload.skills_needed);

    if (offered.missing.length || needed.missing.length) {
      const missing = [...offered.missing, ...needed.missing];
      return jsonError(
        `Unknown skill(s): ${missing.join(", ")}. Use catalog skills from the form suggestions.`,
        422
      );
    }

    const { data: existing, error: existingError } = await supabase
      .from("goals")
      .select("id")
      .eq("id", id)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (existingError) {
      return jsonError(existingError.message, 500);
    }

    if (!existing) {
      return jsonError("Goal not found.", 404);
    }

    const { data: goal, error } = await supabase
      .from("goals")
      .update({
        title: payload.title,
        description: payload.description,
        visibility: payload.visibility
      })
      .eq("id", id)
      .eq("owner_id", user.id)
      .select(
        "id, owner_id, title, description, goal_kind, category, status, visibility, created_at, updated_at"
      )
      .single();

    if (error || !goal) {
      return jsonError(error?.message || "Unable to update goal.", 500);
    }

    await replaceGoalSkills(supabase, goal.id, offered.skills, needed.skills);
    await upsertCollaborationPreferences(supabase, goal.id, payload.work_mode);

    return NextResponse.json({ goal: await assembleGoal(supabase, goal) });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    return jsonError(error instanceof Error ? error.message : "Unable to update goal.", 500);
  }
}
