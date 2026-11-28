import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { assembleGoal } from "@/lib/goal-service";
import { GoalForm } from "@/components/goals/goal-form";

type PageProps = { params: Promise<{ id: string }> };

export default async function GoalDetailPage({ params }: PageProps) {
  const { id } = await params;
  const { supabase, user } = await requireUser();

  const { data: goal, error } = await supabase
    .from("goals")
    .select(
      "id, owner_id, title, description, goal_kind, category, status, visibility, created_at, updated_at"
    )
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (error) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-10">
        <h1 className="font-display text-3xl font-bold tracking-tight">Goal</h1>
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          Unable to load this goal. Confirm migration <code className="font-mono">007_goals_core.sql</code>{" "}
          is applied on trueverse-dev.
          {error.message ? ` (${error.message})` : ""}
        </p>
        <Link href="/goals" className="font-semibold text-primary">
          Back to my goals
        </Link>
      </div>
    );
  }

  if (!goal) {
    notFound();
  }

  const assembled = await assembleGoal(supabase, goal);

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-10">
      <GoalForm mode="edit" goalId={assembled.id} initial={assembled} />
    </div>
  );
}
