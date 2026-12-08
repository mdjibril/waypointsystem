"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Save } from "lucide-react";
import {
  CANADA_VISA_STEPS,
  normalizeCanadaVisaProgress,
} from "@/lib/canadaVisaProgress";
import type {
  CanadaVisaProgress,
  CanadaVisaProgressItem,
  CanadaVisaStepId,
  CanadaVisaStepStatus,
} from "@/lib/canadaVisaProgress";

interface CanadaVisaTrackerProps {
  progress: unknown;
  editable?: boolean;
  onSave?: (progress: CanadaVisaProgress) => Promise<void>;
}

const STATUS_LABELS: Record<CanadaVisaStepStatus, string> = {
  COMPLETED: "Completed",
  REQUIRED: "Required",
  UPCOMING: "Upcoming",
};

const STATUS_STYLES: Record<CanadaVisaStepStatus, string> = {
  COMPLETED: "bg-green-500/10 text-green-700 border-green-500/20",
  REQUIRED: "bg-red-500/10 text-red-700 border-red-500/20",
  UPCOMING: "bg-amber-500/10 text-amber-700 border-amber-500/20",
};

const statusIcon = (status: CanadaVisaStepStatus) => {
  if (status === "COMPLETED") return <CheckCircle2 className="h-6 w-6" />;
  if (status === "REQUIRED") return <AlertTriangle className="h-6 w-6" />;
  return <Clock className="h-6 w-6" />;
};

export function CanadaVisaTracker({ progress, editable = false, onSave }: CanadaVisaTrackerProps) {
  const progressKey = JSON.stringify(progress);
  const [draftState, setDraftState] = useState(() => ({
    progressKey,
    value: normalizeCanadaVisaProgress(progress),
  }));
  const draft = draftState.progressKey === progressKey ? draftState.value : normalizeCanadaVisaProgress(progress);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const completedCount = CANADA_VISA_STEPS.filter(({ id }) => draft[id].status === "COMPLETED").length;
  const completion = Math.round((completedCount / CANADA_VISA_STEPS.length) * 100);

  const updateStep = (id: CanadaVisaStepId, update: Partial<CanadaVisaProgressItem>) => {
    setDraftState((current) => {
      const currentDraft = current.progressKey === progressKey ? current.value : normalizeCanadaVisaProgress(progress);
      return {
        progressKey,
        value: { ...currentDraft, [id]: { ...currentDraft[id], ...update } },
      };
    });
    setSaved(false);
  };

  const save = async () => {
    if (!onSave) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await onSave(draft);
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save Canada visa progress.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm" aria-label="Canada visa application progress">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-foreground">Canada visa progress</h4>
          <p className="mt-1 text-xs text-muted-foreground">IRCC milestones and application updates</p>
        </div>
        <div className="min-w-36">
          <div className="mb-1 flex justify-between text-[10px] font-semibold text-muted-foreground">
            <span>{completedCount} of {CANADA_VISA_STEPS.length} complete</span>
            <span>{completion}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${completion}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto pb-2">
        <ol className="flex min-w-[900px]">
          {CANADA_VISA_STEPS.map(({ id, label }, index) => {
            const step = draft[id];
            return (
              <li key={id} className="relative flex w-1/6 flex-col items-center px-2 text-center">
                {index < CANADA_VISA_STEPS.length - 1 && (
                  <span
                    className={`absolute left-1/2 right-0 top-7 h-0.5 ${
                      step.status === "COMPLETED" ? "bg-green-600" : "bg-border"
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className={`relative z-10 flex h-14 w-14 items-center justify-center rounded-full ${
                  step.status === "COMPLETED"
                    ? "bg-green-500/10 text-green-700"
                    : step.status === "REQUIRED"
                      ? "bg-red-500/10 text-red-700"
                      : "bg-amber-500/10 text-amber-700"
                }`}>
                  {statusIcon(step.status)}
                </span>
                <h5 className="mt-3 min-h-10 text-xs font-semibold leading-snug text-foreground">{label}</h5>

                {editable ? (
                  <div className="mt-2 w-full space-y-2 text-left">
                    <select
                      value={step.status}
                      disabled={saving}
                      onChange={(event) => {
                        const status = event.target.value;
                        if (status === "COMPLETED" || status === "REQUIRED" || status === "UPCOMING") {
                          updateStep(id, { status });
                        }
                      }}
                      aria-label={`${label} status`}
                      className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      {Object.entries(STATUS_LABELS).map(([value, name]) => (
                        <option key={value} value={value}>{name}</option>
                      ))}
                    </select>
                    <input
                      value={step.note}
                      onChange={(event) => updateStep(id, { note: event.target.value })}
                      disabled={saving}
                      maxLength={200}
                      aria-label={`${label} update`}
                      placeholder="Add an update"
                      className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                ) : (
                  <>
                    <span className={`mt-2 inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold ${STATUS_STYLES[step.status]}`}>
                      {STATUS_LABELS[step.status]}
                    </span>
                    {step.note && <p className="mt-2 max-w-36 text-xs leading-relaxed text-muted-foreground">{step.note}</p>}
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {editable && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
          {error && <p className="mr-auto text-xs font-medium text-destructive" role="alert">{error}</p>}
          {saved && <p className="mr-auto text-xs font-medium text-green-700" role="status">Progress saved.</p>}
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save progress"}
          </button>
        </div>
      )}
    </section>
  );
}
