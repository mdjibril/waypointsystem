"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Globe, Save } from "lucide-react";
import { VisaCountrySelect } from "@/components/VisaCountrySelect";

interface VisaCountryAssignmentProps {
  applicationId: number;
  onAssigned: (country: string) => void;
}

const inputClass =
  "w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground";

export function VisaCountryAssignment({ applicationId, onAssigned }: VisaCountryAssignmentProps) {
  const [country, setCountry] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assignCountry = async (event: FormEvent) => {
    event.preventDefault();
    const destinationCountry = country.trim();
    if (!destinationCountry) {
      setError("Choose a destination country to continue.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/applications/${applicationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinationCountry }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not assign the destination country.");
        return;
      }
      onAssigned(destinationCountry);
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-primary/20 bg-card p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-primary/10 p-2 text-primary">
          <Globe className="h-4 w-4" />
        </span>
        <div>
          <h4 className="text-sm font-bold text-foreground">Assign a destination country</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Choose the country to enable its visa progress tracking. Canada-specific milestones appear when Canada is selected.
          </p>
        </div>
      </div>

      <form onSubmit={assignCountry} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <VisaCountrySelect value={country} onChange={setCountry} className={inputClass} required />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Assigning..." : "Assign country"}
        </button>
      </form>

      {error && <p className="mt-3 text-xs font-medium text-destructive" role="alert">{error}</p>}
    </section>
  );
}
