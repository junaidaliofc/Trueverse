"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { GoalRecord, GoalVisibility, GoalWorkMode } from "@/lib/goals";
import { splitSkillLabels } from "@/lib/goals";

type SkillOption = { id: string; name: string; slug: string; category?: string | null };

type GoalFormProps = {
  mode: "create" | "edit";
  goalId?: string;
  initial?: GoalRecord | null;
};

export function GoalForm({ mode, goalId, initial }: GoalFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [skillsOffered, setSkillsOffered] = useState(
    initial?.skills_offered.map((s) => s.name).join(", ") ?? ""
  );
  const [skillsNeeded, setSkillsNeeded] = useState(
    initial?.skills_needed.map((s) => s.name).join(", ") ?? ""
  );
  const [workMode, setWorkMode] = useState<GoalWorkMode>(initial?.work_mode ?? "remote");
  const [visibility, setVisibility] = useState<GoalVisibility>(initial?.visibility ?? "private");
  const [catalog, setCatalog] = useState<SkillOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/skills")
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload.error || "Unable to load skills.");
        }
        return payload.skills as SkillOption[];
      })
      .then((skills) => {
        if (active) setCatalog(skills);
      })
      .catch((err: unknown) => {
        if (active) {
          setCatalogError(err instanceof Error ? err.message : "Unable to load skills.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const catalogHint = useMemo(
    () => catalog.slice(0, 12).map((skill) => skill.name).join(", "),
    [catalog]
  );

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const body = {
      title: title.trim(),
      description: description.trim(),
      skills_offered: splitSkillLabels(skillsOffered),
      skills_needed: splitSkillLabels(skillsNeeded),
      work_mode: workMode,
      visibility
    };

    try {
      const response = await fetch(mode === "create" ? "/api/goals" : `/api/goals/${goalId}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(payload.error || "Unable to save goal.");
        return;
      }

      setMessage(mode === "create" ? "Goal saved." : "Goal updated.");
      const savedId = payload.goal?.id as string | undefined;
      router.refresh();
      if (mode === "create" && savedId) {
        router.push(`/goals/${savedId}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save goal.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="glass-card mx-auto max-w-2xl space-y-5 rounded-3xl p-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-teal-700">
          {mode === "create" ? "New goal" : "Edit goal"}
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950">
          What do you want to accomplish next?
        </h1>
      </div>

      <label className="block text-sm font-semibold text-slate-700">
        Goal title
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-teal-500"
          required
          minLength={8}
          maxLength={120}
          placeholder="Launch an MVP for my scheduling app"
        />
      </label>

      <label className="block text-sm font-semibold text-slate-700">
        Description
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="mt-2 min-h-28 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-teal-500"
          required
          minLength={12}
          maxLength={1000}
          placeholder="Describe the outcome, context, and what success looks like."
        />
      </label>

      <label className="block text-sm font-semibold text-slate-700">
        Skills you can offer
        <input
          value={skillsOffered}
          onChange={(event) => setSkillsOffered(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-teal-500"
          required
          placeholder="React, Product design"
          list="trueverse-skills"
        />
      </label>

      <label className="block text-sm font-semibold text-slate-700">
        Skills or help you need
        <input
          value={skillsNeeded}
          onChange={(event) => setSkillsNeeded(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-teal-500"
          required
          placeholder="Fundraising, Growth marketing"
          list="trueverse-skills"
        />
      </label>

      <datalist id="trueverse-skills">
        {catalog.map((skill) => (
          <option key={skill.id} value={skill.name} />
        ))}
      </datalist>

      {catalogHint ? (
        <p className="text-xs leading-5 text-slate-500">
          Catalog examples: {catalogHint}
          {catalog.length > 12 ? "…" : ""}. Use exact catalog names, separated by commas.
        </p>
      ) : null}
      {catalogError ? <p className="text-xs text-amber-800">{catalogError}</p> : null}

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-700">Collaboration</legend>
        <div className="flex flex-wrap gap-3">
          {(
            [
              ["remote", "Remote"],
              ["local", "In person"]
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800"
            >
              <input
                type="radio"
                name="work_mode"
                value={value}
                checked={workMode === value}
                onChange={() => setWorkMode(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-slate-700">Visibility</legend>
        <div className="flex flex-wrap gap-3">
          {(
            [
              ["private", "Private (default)"],
              ["discoverable", "Discoverable"]
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800"
            >
              <input
                type="radio"
                name="visibility"
                value={value}
                checked={visibility === value}
                onChange={() => setVisibility(value)}
              />
              {label}
            </label>
          ))}
        </div>
        <p className="text-xs leading-5 text-slate-500">
          Private goals stay only on your account. Discoverable is saved for later discovery — matching is not built yet.
        </p>
      </fieldset>

      {error ? <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-800">{error}</p> : null}
      {message ? (
        <p className="rounded-2xl bg-teal-50 p-3 text-sm text-teal-900" role="status">
          {message}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" disabled={loading} className="min-h-12 sm:min-w-40">
          {loading ? "Saving…" : mode === "create" ? "Save goal" : "Save changes"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-12"
          onClick={() => router.push("/goals")}
        >
          Back to my goals
        </Button>
      </div>
    </form>
  );
}
