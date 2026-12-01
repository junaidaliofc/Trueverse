import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  await requireUser();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">Connections</p>
      <h1 className="font-display text-3xl font-bold tracking-tight">Coming soon</h1>
      <p className="text-sm leading-6 text-muted-foreground">
        Mutual connection requests are not built yet. Your existing account and goals stay intact
        while we ship Create My Goal.
      </p>
      <Button asChild variant="outline">
        <Link href="/goals">Back to my goals</Link>
      </Button>
    </div>
  );
}
