import type { SupabaseClient } from "@supabase/supabase-js";
import type { GoalRecord, GoalSkillRow, GoalVisibility, GoalWorkMode } from "@/lib/goals";

type SkillRow = { id: string; name: string; slug: string };

function slugifyLabel(label: string) {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function resolveSkillIds(
  supabase: SupabaseClient,
  labels: string[]
): Promise<{ skills: SkillRow[]; missing: string[] }> {
  const unique = Array.from(
    new Map(
      labels.map((label) => {
        const trimmed = label.trim();
        return [slugifyLabel(trimmed) || trimmed.toLowerCase(), trimmed] as const;
      })
    ).entries()
  );

  const { data, error } = await supabase
    .from("skills")
    .select("id, name, slug")
    .eq("is_active", true);

  if (error) {
    throw new Error(error.message);
  }

  const found = (data ?? []) as SkillRow[];
  const bySlug = new Map(found.map((row) => [row.slug.toLowerCase(), row]));
  const byName = new Map(found.map((row) => [String(row.name).toLowerCase(), row]));

  const skills: SkillRow[] = [];
  const missing: string[] = [];

  for (const [slug, label] of unique) {
    const match = bySlug.get(slug) || byName.get(label.toLowerCase());
    if (match) {
      skills.push(match);
    } else {
      missing.push(label);
    }
  }

  return { skills, missing };
}

export async function listActiveSkills(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("skills")
    .select("id, name, slug, category")
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data ?? [];
}

async function loadGoalSkills(supabase: SupabaseClient, goalId: string) {
  const { data, error } = await supabase
    .from("goal_skills")
    .select("skill_id, relationship")
    .eq("goal_id", goalId);

  if (error) {
    throw new Error(error.message);
  }

  const rows = data ?? [];
  if (rows.length === 0) {
    return { offered: [] as GoalSkillRow[], needed: [] as GoalSkillRow[] };
  }

  const skillIds = Array.from(new Set(rows.map((row) => row.skill_id)));
  const { data: skillRows, error: skillError } = await supabase
    .from("skills")
    .select("id, name, slug")
    .in("id", skillIds);

  if (skillError) {
    throw new Error(skillError.message);
  }

  const byId = new Map((skillRows ?? []).map((skill) => [skill.id, skill]));
  const offered: GoalSkillRow[] = [];
  const needed: GoalSkillRow[] = [];

  for (const row of rows) {
    const skill = byId.get(row.skill_id);
    if (!skill) continue;
    const mapped: GoalSkillRow = {
      skill_id: row.skill_id,
      relationship: row.relationship as GoalSkillRow["relationship"],
      name: skill.name,
      slug: skill.slug
    };
    if (row.relationship === "offer") offered.push(mapped);
    if (row.relationship === "need") needed.push(mapped);
  }

  return { offered, needed };
}

export async function assembleGoal(
  supabase: SupabaseClient,
  goal: {
    id: string;
    owner_id: string;
    title: string;
    description: string;
    goal_kind: string;
    category: string;
    status: string;
    visibility: string;
    created_at: string;
    updated_at: string;
  }
): Promise<GoalRecord> {
  const [{ offered, needed }, prefs] = await Promise.all([
    loadGoalSkills(supabase, goal.id),
    supabase
      .from("collaboration_preferences")
      .select("work_mode")
      .eq("goal_id", goal.id)
      .maybeSingle()
  ]);

  if (prefs.error) {
    throw new Error(prefs.error.message);
  }

  return {
    id: goal.id,
    owner_id: goal.owner_id,
    title: goal.title,
    description: goal.description,
    goal_kind: goal.goal_kind,
    category: goal.category,
    status: goal.status,
    visibility: goal.visibility as GoalVisibility,
    created_at: goal.created_at,
    updated_at: goal.updated_at,
    work_mode: (prefs.data?.work_mode as GoalWorkMode) || "remote",
    skills_offered: offered,
    skills_needed: needed
  };
}

export async function replaceGoalSkills(
  supabase: SupabaseClient,
  goalId: string,
  offered: SkillRow[],
  needed: SkillRow[]
) {
  const { error: deleteError } = await supabase.from("goal_skills").delete().eq("goal_id", goalId);
  if (deleteError) {
    throw new Error(deleteError.message);
  }

  const rows = [
    ...offered.map((skill) => ({
      goal_id: goalId,
      skill_id: skill.id,
      relationship: "offer" as const
    })),
    ...needed.map((skill) => ({
      goal_id: goalId,
      skill_id: skill.id,
      relationship: "need" as const
    }))
  ];

  if (rows.length === 0) {
    return;
  }

  const { error: insertError } = await supabase.from("goal_skills").insert(rows);
  if (insertError) {
    throw new Error(insertError.message);
  }
}

export async function upsertCollaborationPreferences(
  supabase: SupabaseClient,
  goalId: string,
  workMode: GoalWorkMode
) {
  const { error } = await supabase.from("collaboration_preferences").upsert(
    {
      goal_id: goalId,
      work_mode: workMode,
      styles: ["co_build"],
      availability_slots: ["weekday_evening"],
      hours_per_week: 5,
      timezone: "UTC",
      languages: ["en"],
      communication_cadence: "async"
    },
    { onConflict: "goal_id" }
  );

  if (error) {
    throw new Error(error.message);
  }
}
