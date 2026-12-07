export const CANADA_VISA_STEPS = [
  { id: "applicationSubmitted", label: "Application Submitted to IRCC" },
  { id: "biometrics", label: "Biometrics" },
  { id: "medicalExam", label: "Medical Exam" },
  { id: "originalPassportRequest", label: "Original Passport Request" },
  { id: "letterOfIntroduction", label: "Letter of Introduction" },
  { id: "finalizeApplication", label: "Finalize Application" },
] as const;

export type CanadaVisaStepId = (typeof CANADA_VISA_STEPS)[number]["id"];
export type CanadaVisaStepStatus = "COMPLETED" | "REQUIRED" | "PENDING";

export interface CanadaVisaProgressItem {
  status: CanadaVisaStepStatus;
  note: string;
}

export type CanadaVisaProgress = Record<CanadaVisaStepId, CanadaVisaProgressItem>;

const STATUSES: CanadaVisaStepStatus[] = ["COMPLETED", "REQUIRED", "PENDING"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeCanadaVisaProgress(value: unknown): CanadaVisaProgress {
  const source = isRecord(value) ? value : {};

  return Object.fromEntries(
    CANADA_VISA_STEPS.map(({ id }) => {
      const step = isRecord(source[id]) ? source[id] : {};
      const status = STATUSES.includes(step.status as CanadaVisaStepStatus)
        ? step.status as CanadaVisaStepStatus
        : "PENDING";
      const note = typeof step.note === "string" ? step.note.slice(0, 200) : "";

      return [id, { status, note }];
    })
  ) as CanadaVisaProgress;
}

export function normalizeCanadaVisaProgressFromStageData(stageData: unknown): CanadaVisaProgress {
  return normalizeCanadaVisaProgress(isRecord(stageData) ? stageData.canadaVisaProgress : undefined);
}

export function isVisaService(serviceType: string, category: string | null | undefined): boolean {
  return category?.toUpperCase() === "VISA" || serviceType.toLowerCase().includes("visa");
}

export function isCanadaVisaApplication(
  serviceType: string,
  category: string | null | undefined,
  destinationCountry: string
): boolean {
  return destinationCountry.trim().toLowerCase() === "canada" &&
    isVisaService(serviceType, category);
}
