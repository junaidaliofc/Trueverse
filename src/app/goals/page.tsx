import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { assembleGoal } from "@/lib/goal-service";
import { Button } from "@/components/ui/button";

export default async function GoalsIndexPage() {
  const { supabase, user } = await requireUser();

  const { data, error } = await supabase
    .from("goals")
    .select(
      "id, owner_id, title, description, goal_kind, category, status, visibility, created_at, updated_at"
    )
    .eq("owner_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 py-10">
        <h1 className="font-display text-3xl font-bold tracking-tight">My goals</h1>
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          Unable to load goals. If you just set up development, apply migration{" "}
          <code className="font-mono">007_goals_core.sql</code> to trueverse-dev first.
          {error.message ? ` (${error.message})` : ""}
        </p>
        <Button asChild>
          <Link href="/goals/new">Create a goal</Link>
        </Button>
      </div>
    );
  }

  const goals = await Promise.all((data ?? []).map((goal) => assembleGoal(supabase, goal)));

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">Goals</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight">My goals</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Describe what you want to accomplish next. Goals are private by default.
          </p>
        </div>
        <Button asChild>
          <Link href="/goals/new">New goal</Link>
        </Button>
      </div>

      {goals.length === 0 ? (
        <div className="glass-card rounded-3xl p-6">
          <p className="text-sm text-slate-600">You have not saved a goal yet.</p>
          <Button asChild className="mt-4">
            <Link href="/goals/new">Create your first goal</Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {goals.map((goal) => (
            <li key={goal.id}>
              <Link
                href={`/goals/${goal.id}`}
                className="block rounded-3xl border border-border/70 bg-card p-5 transition hover:border-primary/40"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl font-semibold tracking-tight">{goal.title}</h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    {goal.visibility}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    {goal.work_mode === "local" ? "in person" : "remote"}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
                  {goal.description}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
