"use client";

import { useEffect, useState } from "react";

import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AiMealGenerator } from "@/components/ai/ai-meal-generator";
import { MealPlanView } from "@/components/meal-plan/meal-plan-view";
import {
  cacheKeys,
  createCheckoutSession,
  deleteMealPlan,
  FreeTrialLimitError,
  generateMealPlan,
  getTodaysMealPlan,
  listMealPlans,
  peekCache,
  type MealPlanFailure,
  type MealPlanListResponse,
  type MealPlanResponse,
  type MealPlanSummary,
} from "@/lib/api";

type PlanState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; plan: MealPlanResponse }
  | { status: "failure"; data: MealPlanFailure }
  | { status: "error"; message: string };

const dayOptions = [1, 3, 7, 14, 30];
const mealOptions = [2, 3, 4, 6];

/* Shared chip styles — active state uses the amber brand accent so the
   selected chip is always visibly distinct from the rest. */
const chipBase =
  "rounded-lg border px-3 py-1.5 text-sm font-medium transition-all duration-200";
const chipActive =
  "border-amber-500/50 bg-amber-50 text-amber-700 shadow-sm shadow-amber-500/10 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-400";
const chipInactive =
  "border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 text-stone-600 dark:text-zinc-400 hover:border-stone-300 hover:bg-stone-100 dark:hover:bg-zinc-700/60";

export default function MealPlansPage() {
  const [planDays, setPlanDays] = useState(1);
  const [mealCount, setMealCount] = useState(4);
  // Manual calorie override; empty string = use the profile-computed target.
  const [calorieTarget, setCalorieTarget] = useState("");
  const [state, setState] = useState<PlanState>({ status: "idle" });

  /* ── Plan history state ──────────────────────────────────────────── */
  const [history, setHistory] = useState<MealPlanListResponse | null>(
    () => peekCache<MealPlanListResponse>(cacheKeys.mealPlans(20)) ?? null,
  );
  const [historyLoading, setHistoryLoading] = useState(
    () => peekCache<MealPlanListResponse>(cacheKeys.mealPlans(20)) === undefined,
  );
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [regenerateConfirmOpen, setRegenerateConfirmOpen] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"optimizer" | "ai">("optimizer");

  /* ── Load today's plan + history ─────────────────────────────────── */

  const fetchHistory = (force = false) => {
    // Cached history paints instantly; `force` refetches after a mutation.
    if (history === null) setHistoryLoading(true);
    listMealPlans({ limit: 20 }, { force, onFresh: setHistory })
      .then((data) => {
        setHistory(data);
        setHistoryError(null);
      })
      .catch((err: unknown) => {
        setHistoryError(
          err instanceof Error ? err.message : "Failed to load plan history.",
        );
      })
      .finally(() => setHistoryLoading(false));
  };

  useEffect(() => {
    // Seed from the SWR cache so a returning visit paints without a request.
    const cachedPlan = peekCache<MealPlanResponse | null>(cacheKeys.todayMealPlan);
    if (cachedPlan !== undefined) {
      setState(cachedPlan ? { status: "ready", plan: cachedPlan } : { status: "idle" });
    } else {
      setState({ status: "loading" });
    }

    // Today's plan and the history list are independent — fetch them together.
    void (async () => {
      const [planRes, historyRes] = await Promise.allSettled([
        getTodaysMealPlan(),
        listMealPlans({ limit: 20 }),
      ]);
      if (planRes.status === "fulfilled") {
        setState(
          planRes.value ? { status: "ready", plan: planRes.value } : { status: "idle" },
        );
      } else if (cachedPlan === undefined) {
        setState({ status: "idle" });
      }

      if (historyRes.status === "fulfilled") {
        setHistory(historyRes.value);
        setHistoryError(null);
      } else {
        setHistoryError(
          historyRes.reason instanceof Error
            ? historyRes.reason.message
            : "Failed to load plan history.",
        );
      }
      setHistoryLoading(false);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Generate handler ────────────────────────────────────────────── */

  const handleGenerate = async () => {
    setState({ status: "loading" });
    try {
      const result = await generateMealPlan(
        planDays,
        mealCount,
        calorieTarget.trim() === "" ? undefined : Number(calorieTarget),
      );
      if ("success" in result && !result.success) {
        setState({ status: "failure", data: result as MealPlanFailure });
      } else {
        setState({ status: "ready", plan: result as MealPlanResponse });
        fetchHistory(true); // refresh history after generating
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate meal plan.";
      console.error(
        "[MealPlans] generateMealPlan failed — check CORS, backend availability, and NEXT_PUBLIC_API_URL:",
        err,
      );
      if (err instanceof FreeTrialLimitError) {
        // Global ProUpgradeModal (listening for "free-trial-limit") already
        // opened; the inline paywall panel is the page-level fallback.
        setShowPaywall(true);
      } else {
        setState({ status: "error", message: msg });
      }
    }
  };

  /* ── Delete handler ──────────────────────────────────────────────── */

  const handleUpgrade = async () => {
    setCheckoutLoading(true);
    try {
      const result = await createCheckoutSession();
      window.location.href = result.checkout_url;
    } catch (err: unknown) {
      setDeleteMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to start checkout.",
      });
      setCheckoutLoading(false);
    }
  };

  const handleDelete = async (planId: string) => {
    setDeleteId(planId);
    setDeleteMsg(null);
    try {
      await deleteMealPlan(planId);
      setDeleteMsg({ type: "info", text: "Plan deleted." });
      fetchHistory(true);
    } catch (err: unknown) {
      setDeleteMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete plan.",
      });
    } finally {
      setDeleteId(null);
    }
  };

  /* ── Render ──────────────────────────────────────────────────────── */

  return (
    <div className="space-y-6">
      {/* Tab switcher */}
      <div className="rounded-2xl glass p-6">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-stone-900 dark:text-zinc-100">
          Meal Plans
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-stone-900 dark:text-zinc-100">
          Generate Your Plan
        </h1>
        <p className="mt-2 text-stone-500 dark:text-zinc-500">
          Create a personalized meal plan using our optimizer or AI assistant.
        </p>

        <div className="mt-6 flex gap-2">
          <button
            onClick={() => setActiveTab("optimizer")}
            className={`rounded-lg border px-4 py-2 text-sm font-medium transition-all duration-200 ${
              activeTab === "optimizer" ? chipActive : chipInactive
            }`}
          >
            Deterministic Optimizer
          </button>
          <button
            onClick={() => setActiveTab("ai")}
            className={`rounded-lg border px-4 py-2 text-sm font-medium transition-all duration-200 ${
              activeTab === "ai" ? chipActive : chipInactive
            }`}
          >
            AI Generator ✨
          </button>
        </div>
      </div>

      {/* AI Generator Tab */}
      {activeTab === "ai" && <AiMealGenerator />}

      {/* Optimizer Tab */}
      {activeTab === "optimizer" && (
        <>
          <div className="rounded-2xl glass p-6">
        <h1 className="text-xl font-semibold text-stone-900 dark:text-zinc-100">
          {state.status === "ready" ? "Your Plan" : "Optimizer Plan"}
        </h1>
        <p className="mt-2 text-stone-500 dark:text-zinc-500">
          {state.status === "ready"
            ? "View your current plan or generate a new one."
            : "Generate a structured plan based on your nutrition targets and food database."}
        </p>

        {/* Controls */}
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <label className="text-sm font-medium text-stone-600 dark:text-zinc-400">
              Number of days
            </label>
            <div className="flex flex-wrap gap-2">
              {dayOptions.map((d) => (
                <button
                  key={d}
                  onClick={() => setPlanDays(d)}
                  className={`${chipBase} ${
                    planDays === d ? chipActive : chipInactive
                  }`}
                  aria-pressed={planDays === d}
                >
                  {d} {d === 1 ? "day" : "days"}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-stone-600 dark:text-zinc-400">
              Meals per day
            </label>
            <div className="flex flex-wrap gap-2">
              {mealOptions.map((m) => (
                <button
                  key={m}
                  onClick={() => setMealCount(m)}
                  className={`${chipBase} ${
                    mealCount === m ? chipActive : chipInactive
                  }`}
                  aria-pressed={mealCount === m}
                >
                  {m} meals
                </button>
              ))}
            </div>
          </div>

          {/* Manual calorie target — editable override of the computed
              BMR/TDEE target. Empty = auto (profile-derived). */}
          <div className="space-y-2">
            <label
              htmlFor="calorie-target"
              className="text-sm font-medium text-stone-600 dark:text-zinc-400"
            >
              Calorie target (kcal)
            </label>
            <input
              id="calorie-target"
              type="number"
              inputMode="numeric"
              min={1000}
              max={6000}
              step={50}
              placeholder="Auto (from profile)"
              value={calorieTarget}
              onChange={(e) => setCalorieTarget(e.target.value)}
              className="w-full rounded-xl border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 px-3.5 py-2 text-sm text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 dark:placeholder:text-zinc-600 outline-none transition-all focus:border-amber-600 focus:ring-1 focus:ring-amber-600/30"
            />
            <p className="text-xs text-stone-400 dark:text-zinc-600">
              Leave empty to use your profile target (clamped to 1000–6000).
            </p>
          </div>
        </div>

        {/* Regenerating replaces the current plan, so confirm first. */}
        {state.status === "ready" && regenerateConfirmOpen ? (
          <ConfirmDialog
            open
            onOpenChange={setRegenerateConfirmOpen}
            onConfirm={handleGenerate}
            title="Regenerate your plan?"
            description="Your current plan will be replaced with a newly generated one."
            confirmLabel="Regenerate"
          />
        ) : null}

        <Button
          onClick={
            state.status === "ready"
              ? () => setRegenerateConfirmOpen(true)
              : handleGenerate
          }
          disabled={state.status === "loading"}
          className="mt-6"
          size="lg"
        >
          {state.status === "loading"
            ? "Generating..."
            : state.status === "ready"
              ? "Regenerate Plan"
              : "Generate Plan"}
        </Button>
      </div>

      {/* Loading */}
      {state.status === "loading" && (
        <div
          className="rounded-2xl glass p-6"
          aria-live="polite"
        >
          <p className="text-center text-stone-500 dark:text-zinc-500">
            Generating your personalized plan...
          </p>
        </div>
      )}

      {/* Error */}
      {state.status === "error" && (
        <AlertBanner variant="error" message={state.message} />
      )}

      {/* Failure */}
      {state.status === "failure" && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h3 className="font-semibold text-amber-800">
            Could not generate plan
          </h3>
          <p className="mt-1 text-sm text-amber-700">{state.data.reason}</p>
          {state.data.conflict_details.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-sm text-amber-700">
              {state.data.conflict_details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
          {state.data.suggestions.length > 0 && (
            <div className="mt-3">
              <p className="text-sm font-medium text-amber-800">
                Suggestions:
              </p>
              <ul className="mt-1 list-inside list-disc text-sm text-amber-700">
                {state.data.suggestions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Paywall / Upgrade */}
      {showPaywall && (
        <div className="rounded-2xl border border-stone-300 bg-stone-50 dark:bg-zinc-800 p-8 text-center shadow-sm">
          <p className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
            You&apos;ve reached your limit
          </p>
          <p className="mt-2 text-stone-900 dark:text-zinc-100">
            Free users can generate up to 3 meal plans per month.
            Upgrade to Pro for unlimited generation.
          </p>
          <Button
            onClick={handleUpgrade}
            disabled={checkoutLoading}
            className="mt-4"
            size="lg"
          >
            {checkoutLoading ? "Loading..." : "Upgrade to Pro"}
          </Button>
        </div>
      )}

      {/* Idle state */}
      {state.status === "idle" && !showPaywall && (
        <div className="rounded-2xl border border-dashed border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900/2 p-8 text-center">
          <p className="text-lg font-medium text-stone-600 dark:text-zinc-400">No meal plan yet</p>
          <p className="mt-2 text-stone-500 dark:text-zinc-500">
            Select your preferences above and click &quot;Generate Plan&quot; to
            create a personalized meal plan.
          </p>
        </div>
      )}

          {/* Current plan display */}
          {state.status === "ready" && <MealPlanView plan={state.plan} />}
        </>
      )}

      {/* Delete notification */}
      {deleteMsg && (
        <AlertBanner variant={deleteMsg.type} message={deleteMsg.text} />
      )}

      {/* Delete confirmation for plan history */}
      <ConfirmDialog
        open={deleteConfirmId !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteConfirmId(null);
        }}
        onConfirm={() => {
          if (deleteConfirmId) handleDelete(deleteConfirmId);
          setDeleteConfirmId(null);
        }}
        title="Delete this meal plan?"
        description="This permanently removes the plan and its meals. This can't be undone."
        confirmLabel="Delete plan"
        confirming={deleteId !== null}
      />

      {/* ── Plan History ──────────────────────────────────────────── */}
      <div className="rounded-2xl glass p-6">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
          Plan History
        </h2>
        <p className="mt-1 text-sm text-stone-500 dark:text-zinc-500">
          Your previously generated meal plans.
        </p>

        {historyLoading && (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}

        {historyError && (
          <AlertBanner variant="error" message={historyError} className="mt-4" />
        )}

        {!historyLoading && history && history.items.length === 0 && (
          <p className="mt-4 text-sm text-stone-500 dark:text-zinc-500">
            No meal plans generated yet.
          </p>
        )}

        {!historyLoading && history && history.items.length > 0 && (
          <div className="mt-4 space-y-3">
            {history.items.map((plan) => (
              <PlanHistoryCard
                key={plan.id}
                plan={plan}
                onConfirmDelete={setDeleteConfirmId}
                deleting={deleteId === plan.id}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Plan History Card ──────────────────────────────────────────────── */

function PlanHistoryCard({
  plan,
  onConfirmDelete,
  deleting,
}: {
  plan: MealPlanSummary;
  onConfirmDelete: (id: string) => void;
  deleting: boolean;
}) {
  const createdDate = formatDate(plan.created_at);
  const dateRange = `${plan.start_date} → ${plan.end_date}`;

  return (
    <Card className="py-3">
      <CardContent className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-stone-900 dark:text-zinc-100">
              {plan.name || "Meal Plan"}
            </h3>
            <Badge variant="secondary" className="shrink-0 text-xs">
              {plan.day_count} {plan.day_count === 1 ? "day" : "days"}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-500">
            {dateRange}
            {plan.calorie_target != null && (
              <> · {Math.round(plan.calorie_target)} kcal/day</>
            )}
          </p>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-500">
            Created {createdDate}
          </p>
        </div>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => onConfirmDelete(plan.id)}
          disabled={deleting}
        >
          {deleting ? "..." : "Delete"}
        </Button>
      </CardContent>
    </Card>
  );
}

/* ── Helpers ──────────────────────────────────────────────────────────── */

function formatDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}
