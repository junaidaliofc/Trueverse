export const GOAL_WORK_MODES = ["remote", "local"] as const;
export type GoalWorkMode = (typeof GOAL_WORK_MODES)[number];

export const GOAL_VISIBILITIES = ["private", "discoverable"] as const;
export type GoalVisibility = (typeof GOAL_VISIBILITIES)[number];

export type GoalSkillRelationship = "offer" | "need";

export type GoalSkillRow = {
  skill_id: string;
  relationship: GoalSkillRelationship;
  name: string;
  slug: string;
};

export type GoalRecord = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  goal_kind: string;
  category: string;
  status: string;
  visibility: GoalVisibility;
  created_at: string;
  updated_at: string;
  work_mode: GoalWorkMode;
  skills_offered: GoalSkillRow[];
  skills_needed: GoalSkillRow[];
};

export function splitSkillLabels(value: string): string[] {
  return value
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}
