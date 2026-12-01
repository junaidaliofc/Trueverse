import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  await requireUser();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">Discover</p>
      <h1 className="font-display text-3xl font-bold tracking-tight">Coming soon</h1>
      <p className="text-sm leading-6 text-muted-foreground">
        Goal-based recommendations are not available yet. Create and refine your goals first — we
        will not show placeholder matches.
      </p>
      <Button asChild>
        <Link href="/goals/new">Create a goal</Link>
      </Button>
    </div>
  );
}
