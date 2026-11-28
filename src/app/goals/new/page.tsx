import { requireUser } from "@/lib/auth";
import { GoalForm } from "@/components/goals/goal-form";

export default async function NewGoalPage() {
  await requireUser();

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-10">
      <GoalForm mode="create" />
    </div>
  );
}
