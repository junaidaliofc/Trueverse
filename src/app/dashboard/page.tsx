import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { assembleGoal } from "@/lib/goal-service";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();

  const [{ data: profile }, goalsQuery] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase
      .from("goals")
      .select(
        "id, owner_id, title, description, goal_kind, category, status, visibility, created_at, updated_at"
      )
      .eq("owner_id", user.id)
      .order("updated_at", { ascending: false })
  ]);

  const firstName =
    (profile?.full_name || user.user_metadata?.name || user.email || "there")
      .toString()
      .trim()
      .split(/\s+/)[0] || "there";

  const goalsError = goalsQuery.error;
  const goals = goalsError
    ? []
    : await Promise.all((goalsQuery.data ?? []).map((goal) => assembleGoal(supabase, goal)));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-3">
        <p className="text-sm font-medium text-muted-foreground">Hi {firstName}</p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          What do you want to accomplish next?
        </h1>
        <p className="max-w-xl text-sm leading-6 text-muted-foreground">
          Describe a goal, the skills you offer, and the help you need. Trueverse helps you find
          people to collaborate with — matching comes next.
        </p>
        <Button asChild className="min-h-12">
          <Link href="/goals/new">Create goal</Link>
        </Button>
      </div>

      {goalsError ? (
        <div className="rounded-3xl bg-amber-50 p-5 text-sm text-amber-950">
          Unable to load your goals yet. On trueverse-dev, apply{" "}
          <code className="font-mono">007_mvp_profile_compat.sql</code> then{" "}
          <code className="font-mono">008_goals_core.sql</code>
          {goalsError.message ? ` (${goalsError.message})` : ""}.
        </div>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
              Your goals
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">Saved goals</h2>
          </div>
          <Button asChild variant="outline">
            <Link href="/goals">View all</Link>
          </Button>
        </div>

        {!goalsError && goals.length === 0 ? (
          <div className="glass-card rounded-3xl p-6">
            <p className="text-sm text-muted-foreground">
              You have not saved a goal yet. Create one to get started.
            </p>
            <Button asChild className="mt-4">
              <Link href="/goals/new">Create your first goal</Link>
            </Button>
          </div>
        ) : null}

        {goals.length > 0 ? (
          <ul className="space-y-3">
            {goals.map((goal) => (
              <li key={goal.id}>
                <Link
                  href={`/goals/${goal.id}`}
                  className="block rounded-3xl border border-border/70 bg-card p-5 transition hover:border-primary/40"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl font-semibold tracking-tight">
                      {goal.title}
                    </h3>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      {goal.visibility}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
                    {goal.description}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
