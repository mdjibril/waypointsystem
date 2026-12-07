"use client";

import React, { useState, useEffect } from "react";
import { useAuth } from "@/context";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Dropdown } from "@/components/ui/Dropdown";
import { DailyReportTab } from "@/components/DailyReportTab";
import { 
  Users, 
  FileText, 
  CreditCard, 
  TrendingUp, 
  Clock, 
  AlertTriangle, 
  Plus, 
  Search,
  Filter,
  ArrowRight,
  ArrowLeft,
  FileCheck2,
  Briefcase,
  UserPlus,
  Shield,
  Check,
  Power,
  KeyRound,
  User as UserIcon,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Globe,
  Edit,
  Workflow,
  History,
  CheckSquare,
  Wallet,
  Receipt,
  RefreshCw,
  Download,
  Send,
  Activity,
  Trash2,
  ClipboardList,
  Archive,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { STAGE_ORDER, ALL_STAGES, STAGE_LABELS, getAllowedNextStages, stageForDecision, stageLabel, routeStages, decisionActionLabel, currentRouteHistory, isTerminalStage, WorkflowRoute } from "@/lib/workflow";
import { routeForApplication } from "@/lib/serviceWorkflows";
import { ClientServicesPanel, RoutePreview } from "@/components/ClientServicesPanel";
import { ServiceRoadmap } from "@/components/ServiceRoadmap";
import { CanadaVisaTracker } from "@/components/CanadaVisaTracker";
import { VisaCountrySelect } from "@/components/VisaCountrySelect";
import { VisaCountryAssignment } from "@/components/VisaCountryAssignment";
import { isCanadaVisaApplication, isVisaService } from "@/lib/canadaVisaProgress";
import type { CanadaVisaProgress } from "@/lib/canadaVisaProgress";
import { ServiceWorkflowEditor } from "@/components/ServiceWorkflowEditor";
import { CURRENCY_PRESETS, formatAmount } from "@/lib/currency";
import { amountToWords } from "@/lib/numberToWords";
import { canTransitionApplication as canTransitionApplicationRule, canManagePayments, hasAllClientAccess, ROLES, ROLE_LABELS, Role } from "@/lib/permissions";
import { WorkflowStage } from "@/types";
import { downloadReceiptPdf } from "@/lib/receiptPdf";

const RECEIPT_SERVICE_OPTIONS = [
  "Consultation",
  "Visa Consultancy",
  "Visa Services",
  "Corporate Travel",
  "International Relocation",
  "Medical Tourism",
  "Childbirth Abroad",
  "Admission Assistance",
];

function generateReceiptNumber(): string {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, ""); // e.g. "20260827"

  const storageKey = "receipt_counter";
  let counter = 1;

  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const { count } = JSON.parse(stored);
      // Always increment — counter never resets, even on a new day
      counter = (count || 0) + 1;
    }
    localStorage.setItem(storageKey, JSON.stringify({ date: dateStr, count: counter }));
  } catch {
    // If localStorage is unavailable, fall back to timestamp-based suffix
    counter = Date.now() % 10000;
  }

  const padded = String(counter).padStart(4, "0");
  return `RCT-${dateStr}-${padded}`;
}

// OUTSTANDING = a balance the client still owes (amount is what remains); SETTLED = an outstanding
// balance that has been fully paid off. PENDING / CONFIRMED / REJECTED are payments received.
const PAYMENT_STATUS_LABELS: Record<string, string> = {
  OUTSTANDING: "Outstanding",
  SETTLED: "Paid off",
  PENDING: "Awaiting confirmation",
  CONFIRMED: "Confirmed",
  REJECTED: "Rejected",
};

function paymentStatusClass(status: string): string {
  if (status === "CONFIRMED") return "bg-green-500/10 text-green-600";
  if (status === "SETTLED") return "bg-blue-500/10 text-blue-600";
  if (status === "REJECTED") return "bg-red-500/10 text-red-500";
  if (status === "OUTSTANDING") return "bg-orange-500/10 text-orange-600";
  return "bg-yellow-500/10 text-yellow-600";
}

// Payments made towards an outstanding balance carry "Payment towards INV-…" in their notes.
function paymentsTowards(paymentsList: any[], outstanding: any): any[] {
  const base = `Payment towards ${outstanding.invoiceNumber}`;
  return paymentsList.filter((p: any) => p.id !== outstanding.id && (p.notes === base || p.notes?.startsWith(`${base} `)));
}

// The balance originally owed: what is still owed plus everything paid towards it (rejected payments excluded).
function originalOutstandingAmount(paymentsList: any[], outstanding: any): number {
  return outstanding.amount + paymentsTowards(paymentsList, outstanding)
    .filter((p: any) => p.status !== "REJECTED")
    .reduce((sum: number, p: any) => sum + p.amount, 0);
}

// Type-to-search client picker
function ClientSearchInput({ clients, value, onChange, placeholder }: { clients: any[]; value: string; onChange: (id: string) => void; placeholder?: string }) {
  const clientLabel = (c: any) => `${c.firstName} ${c.lastName} — ${c.fileNumber}`;
  const selected = clients.find((c: any) => String(c.id) === value);
  const [query, setQuery] = useState(selected ? clientLabel(selected) : "");
  const [open, setOpen] = useState(false);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (selected && query === clientLabel(selected) ? clients : clients.filter((c: any) => {
    const haystack = `${c.firstName} ${c.lastName} ${c.fileNumber} ${c.phone || ""} ${c.email || ""}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  })).slice(0, 8);

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
      <input
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (value) onChange("");
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder || "Type a client name or file number..."}
        className="w-full bg-muted/20 border border-border rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
      />
      {open && (
        <div className="absolute z-20 mt-1 w-full bg-card border border-border rounded-xl shadow-lg max-h-56 overflow-y-auto">
          {matches.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-muted-foreground">No client matches &quot;{query}&quot;.</p>
          ) : (
            matches.map((c: any) => (
              <button
                key={c.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(String(c.id));
                  setQuery(clientLabel(c));
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs hover:bg-muted/40 cursor-pointer ${String(c.id) === value ? "bg-primary/5" : ""}`}
              >
                <span className="font-semibold text-foreground">{c.firstName} {c.lastName}</span>
                <span className="text-muted-foreground font-mono ml-2 text-[10px]">{c.fileNumber}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

const ARCHIVE_VIEW = "__archive__";

function outstandingByCurrency(paymentsList: any[], statuses: string[] = ["OUTSTANDING"]): { currency: string; total: number }[] {
  const totals: Record<string, number> = {};
  paymentsList
    .filter((p: any) => statuses.includes(p.status))
    .forEach((p: any) => {
      totals[p.currency] = (totals[p.currency] || 0) + p.amount;
    });
  return Object.entries(totals).map(([currency, total]) => ({ currency, total }));
}

export default function Home() {
  const { user, login, logout, isAuthenticated, loginError } = useAuth();
  const [currentTab, setCurrentTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Staff Management State
  const [staffUsers, setStaffUsers] = useState<any[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffPhone, setNewStaffPhone] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<Role>("STAFF");
  const [addStaffError, setAddStaffError] = useState<string | null>(null);
  const [addStaffSuccess, setAddStaffSuccess] = useState<string | null>(null);
  const [addStaffLoading, setAddStaffLoading] = useState(false);

  // User Profile Settings State
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // Password Settings State
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Client Registration State
  const [clients, setClients] = useState<any[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [isAddClientOpen, setIsAddClientOpen] = useState(false);
  const [newClientFirstName, setNewClientFirstName] = useState("");
  const [newClientLastName, setNewClientLastName] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newClientAddress, setNewClientAddress] = useState("");
  const [newClientPassport, setNewClientPassport] = useState("");
  const [newClientDob, setNewClientDob] = useState("");
  const [newClientSource, setNewClientSource] = useState("walk-in");
  const [newClientAssignedStaffId, setNewClientAssignedStaffId] = useState("");
  const [addClientError, setAddClientError] = useState<string | null>(null);
  const [addClientSuccess, setAddClientSuccess] = useState<string | null>(null);
  const [addClientLoading, setAddClientLoading] = useState(false);

  // Client Search & Filter State
  const [clientSearch, setClientSearch] = useState("");
  const [clientFilterSource, setClientFilterSource] = useState("all");
  const [clientFilterStaff, setClientFilterStaff] = useState("all");

  // Client Profile State
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [clientProfileLoading, setClientProfileLoading] = useState(false);
  const [isEditingClient, setIsEditingClient] = useState(false);
  const [editClientFirstName, setEditClientFirstName] = useState("");
  const [editClientLastName, setEditClientLastName] = useState("");
  const [editClientEmail, setEditClientEmail] = useState("");
  const [editClientPhone, setEditClientPhone] = useState("");
  const [editClientAddress, setEditClientAddress] = useState("");
  const [editClientPassport, setEditClientPassport] = useState("");
  const [editClientDob, setEditClientDob] = useState("");
  const [editClientSource, setEditClientSource] = useState("");
  const [editClientAssignedStaffId, setEditClientAssignedStaffId] = useState("");
  const [editClientError, setEditClientError] = useState<string | null>(null);
  const [editClientLoading, setEditClientLoading] = useState(false);

  // Delete Client State
  const [showDeleteClientModal, setShowDeleteClientModal] = useState(false);
  const [deleteClientLoading, setDeleteClientLoading] = useState(false);
  const [deleteClientError, setDeleteClientError] = useState<string | null>(null);

  // Application State
  const [applications, setApplications] = useState<any[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState(false);
  const [isAddAppOpen, setIsAddAppOpen] = useState(false);
  const [newAppClientId, setNewAppClientId] = useState("");
  const [newAppServiceType, setNewAppServiceType] = useState(""); // service type id
  const [serviceTypes, setServiceTypes] = useState<any[]>([]);
  // Pipeline: null = service overview, a service name = that service's clients, ARCHIVE_VIEW = archived clients
  const [pipelineView, setPipelineView] = useState<string | null>(null);
  const [pipelineStageFocus, setPipelineStageFocus] = useState("all");
  const [pipelineSearch, setPipelineSearch] = useState("");
  const [movingAppId, setMovingAppId] = useState<number | null>(null);
  const [archiveConfirmId, setArchiveConfirmId] = useState<number | null>(null);
  const [newAppDestination, setNewAppDestination] = useState("");
  const [newAppPurpose, setNewAppPurpose] = useState("");
  const [newAppTravelDate, setNewAppTravelDate] = useState("");
  const [newAppStaffId, setNewAppStaffId] = useState("");
  const [addAppError, setAddAppError] = useState<string | null>(null);
  const [addAppSuccess, setAddAppSuccess] = useState<string | null>(null);
  const [addAppLoading, setAddAppLoading] = useState(false);
  const [appFilterStatus, setAppFilterStatus] = useState("all");

  // Application Detail State
  const [selectedApplication, setSelectedApplication] = useState<any>(null);
  const [applicationDetailLoading, setApplicationDetailLoading] = useState(false);
  const [stageHistory, setStageHistory] = useState<any[]>([]);
  const [stageHistoryLoading, setStageHistoryLoading] = useState(false);
  const [stageNote, setStageNote] = useState("");
  const [stageNoteSaving, setStageNoteSaving] = useState(false);
  const [activityLog, setActivityLog] = useState<any[]>([]);
  const [activityLogLoading, setActivityLogLoading] = useState(false);
  const [stageActionLoading, setStageActionLoading] = useState(false);
  const [stageActionError, setStageActionError] = useState<string | null>(null);

  // Pipeline Board State
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  // Quality Review State
  const [qualityReviews, setQualityReviews] = useState<any[]>([]);
  const [qualityReviewsLoading, setQualityReviewsLoading] = useState(false);
  const [isRequestReviewOpen, setIsRequestReviewOpen] = useState(false);
  const [newReviewApplicationId, setNewReviewApplicationId] = useState<number | null>(null);
  const [newReviewNotes, setNewReviewNotes] = useState("");
  const [newReviewFile, setNewReviewFile] = useState<File | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewRequestLoading, setReviewRequestLoading] = useState(false);
  const [reviewDecisionLoading, setReviewDecisionLoading] = useState<number | null>(null);
  const [reviewDecisionId, setReviewDecisionId] = useState<number | null>(null);
  const [reviewDecisionAction, setReviewDecisionAction] = useState<string>("");
  const [reviewDecisionNotes, setReviewDecisionNotes] = useState<string>("");
  const [showDeleteAppModal, setShowDeleteAppModal] = useState(false);
  const [deleteAppLoading, setDeleteAppLoading] = useState(false);
  const [stageDataSaving, setStageDataSaving] = useState(false);
  const [stageDataForm, setStageDataForm] = useState<any>(null);

  // Submission & Tracking State
  const [submission, setSubmission] = useState<any>(null);
  const [trackingUpdates, setTrackingUpdates] = useState<any[]>([]);
  const [isSubmissionOpen, setIsSubmissionOpen] = useState(false);
  const [submissionForm, setSubmissionForm] = useState({ referenceNumber: "", submittedAt: "", biometricsAt: "", portal: "", notes: "" });
  const [submissionSaving, setSubmissionSaving] = useState(false);
  const [newTrackingStatus, setNewTrackingStatus] = useState("");
  const [newTrackingMessage, setNewTrackingMessage] = useState("");
  const [newTrackingUrl, setNewTrackingUrl] = useState("");
  const [addTrackingLoading, setAddTrackingLoading] = useState(false);
  const [submissionAppId, setSubmissionAppId] = useState<number | null>(null);

  // Task Management State
  const [tasks, setTasks] = useState<any[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [newTaskClientId, setNewTaskClientId] = useState("");
  const [newTaskApplicationId, setNewTaskApplicationId] = useState("");
  const [newTaskStage, setNewTaskStage] = useState("");
  const [newTaskAssigneeId, setNewTaskAssigneeId] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState("MEDIUM");
  const [newTaskDueDate, setNewTaskDueDate] = useState("");
  const [addTaskError, setAddTaskError] = useState<string | null>(null);
  const [addTaskSuccess, setAddTaskSuccess] = useState<string | null>(null);
  const [addTaskLoading, setAddTaskLoading] = useState(false);
  const [taskSearch, setTaskSearch] = useState("");
  const [taskFilterStatus, setTaskFilterStatus] = useState("all");
  const [taskFilterPriority, setTaskFilterPriority] = useState("all");

  // Document Management State
  const [documents, setDocuments] = useState<any[]>([]);
  const [documentTemplates, setDocumentTemplates] = useState<any[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [isAddTemplateOpen, setIsAddTemplateOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateServiceType, setNewTemplateServiceType] = useState("");
  const [newTemplateDestination, setNewTemplateDestination] = useState("");
  const [newTemplateRequired, setNewTemplateRequired] = useState(true);
  const [addTemplateError, setAddTemplateError] = useState<string | null>(null);
  const [addTemplateLoading, setAddTemplateLoading] = useState(false);
  const [appDocRequirements, setAppDocRequirements] = useState<any[]>([]);
  const [showAddRequirement, setShowAddRequirement] = useState(false);
  const [addReqLoading, setAddReqLoading] = useState(false);

  // Document Upload State
  const [isAddDocumentOpen, setIsAddDocumentOpen] = useState(false);
  const [newDocClientId, setNewDocClientId] = useState("");
  const [newDocApplicationId, setNewDocApplicationId] = useState("");
  const [newDocType, setNewDocType] = useState("");
  const [newDocFileName, setNewDocFileName] = useState("");
  const [newDocFile, setNewDocFile] = useState<File | null>(null);
  const [addDocError, setAddDocError] = useState<string | null>(null);
  const [addDocSuccess, setAddDocSuccess] = useState<string | null>(null);
  const [addDocLoading, setAddDocLoading] = useState(false);

  // Payments State
  const [payments, setPayments] = useState<any[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [isAddPaymentOpen, setIsAddPaymentOpen] = useState(false);
  const [newPaymentClientId, setNewPaymentClientId] = useState("");
  const [newPaymentApplicationId, setNewPaymentApplicationId] = useState("");
  const [newPaymentAmount, setNewPaymentAmount] = useState("");
  const [newPaymentCurrency, setNewPaymentCurrency] = useState("NGN");
  const [newPaymentCurrencyOther, setNewPaymentCurrencyOther] = useState("");
  const [newPaymentMethod, setNewPaymentMethod] = useState("");
  const [newPaymentNotes, setNewPaymentNotes] = useState("");
  const [newPaymentFile, setNewPaymentFile] = useState<File | null>(null);
  const [addPaymentError, setAddPaymentError] = useState<string | null>(null);
  const [addPaymentSuccess, setAddPaymentSuccess] = useState<string | null>(null);
  const [addPaymentLoading, setAddPaymentLoading] = useState(false);
  const [newPaymentType, setNewPaymentType] = useState<"PAYMENT" | "OUTSTANDING">("PAYMENT");
  const [paymentFilter, setPaymentFilter] = useState<"all" | "OUTSTANDING" | "PENDING" | "CONFIRMED" | "SETTLED" | "REJECTED">("all");
  const [selectedPayment, setSelectedPayment] = useState<any | null>(null);
  const [confirmDeletePayment, setConfirmDeletePayment] = useState(false);
  const [deletePaymentLoading, setDeletePaymentLoading] = useState(false);
  const [paymentActionError, setPaymentActionError] = useState<string | null>(null);
  const [payOffAmount, setPayOffAmount] = useState("");
  const [payOffMethod, setPayOffMethod] = useState("Bank Transfer");
  const [payOffNote, setPayOffNote] = useState("");
  const [payOffLoading, setPayOffLoading] = useState(false);
  const [editOutstanding, setEditOutstanding] = useState<{ amount: string; notes: string } | null>(null);

  // Receipt Generator State
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptClientMode, setReceiptClientMode] = useState<"saved" | "manual">("saved");
  const [receiptClientId, setReceiptClientId] = useState("");
  const [receiptName, setReceiptName] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [receiptServices, setReceiptServices] = useState<string[]>([]);
  const [receiptCurrency, setReceiptCurrency] = useState("NGN");
  const [receiptCurrencyOther, setReceiptCurrencyOther] = useState("");
  const [receiptAmount, setReceiptAmount] = useState("");
  const [receiptMethod, setReceiptMethod] = useState("Bank Transfer");
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receiptDescription, setReceiptDescription] = useState("");
  const [receiptClientEmail, setReceiptClientEmail] = useState("");
  const [receiptError, setReceiptError] = useState<string | null>(null);

  // Sync profile fields when user is loaded
  useEffect(() => {
    if (user) {
      setProfileName(user.name);
      setProfileEmail(user.email);
      setProfilePhone(user.phone || "");
    }
  }, [user]);

  // Load staff list if Admin selects the Staff Management tab
  const fetchStaff = async () => {
    if (user?.role.toUpperCase() !== "ADMIN") return;
    setStaffLoading(true);
    try {
      const res = await fetch("/api/staff");
      const data = await res.json();
      if (res.ok) {
        setStaffUsers(data.users);
      }
    } catch (err) {
      console.error("Failed to load staff list:", err);
    } finally {
      setStaffLoading(false);
    }
  };

  useEffect(() => {
    if (currentTab === "staff" && user?.role.toUpperCase() === "ADMIN") {
      fetchStaff();
    }
  }, [currentTab, user]);

  // Load staff on mount so dropdowns on other tabs have them immediately
  useEffect(() => {
    if (user?.role.toUpperCase() === "ADMIN" && staffUsers.length === 0) {
      fetchStaff();
    }
  }, [user]);

  // Load clients when Clients tab is selected
  const fetchClients = async () => {
    setClientsLoading(true);
    try {
      const res = await fetch("/api/clients");
      const data = await res.json();
      if (res.ok) {
        setClients(data.clients);
      }
    } catch (err) {
      console.error("Failed to load clients:", err);
    } finally {
      setClientsLoading(false);
    }
  };

  useEffect(() => {
    if (currentTab === "clients") {
      fetchClients();
    }
  }, [currentTab]);

  // Fetch single client for profile view
  const viewClientProfile = async (clientId: number) => {
    setClientProfileLoading(true);
    setCurrentTab("clients");
    try {
      const res = await fetch(`/api/clients`);
      const data = await res.json();
      if (res.ok) {
        const client = data.clients.find((c: any) => c.id === clientId);
        setSelectedClient(client || null);
      }
      // Also fetch tasks for this client
      const tasksRes = await fetch("/api/tasks");
      const tasksData = await tasksRes.json();
      if (tasksRes.ok) {
        setTasks(tasksData.tasks);
      }
      fetchActivityLog(clientId);
    } catch (err) {
      console.error("Failed to load client profile:", err);
    } finally {
      setClientProfileLoading(false);
    }
  };

  const fetchActivityLog = async (clientId: number) => {
    setActivityLogLoading(true);
    try {
      const res = await fetch(`/api/activity-log?clientId=${clientId}`);
      const data = await res.json();
      if (res.ok) setActivityLog(data.activity);
    } catch (err) {
      console.error("Failed to load activity log:", err);
    } finally {
      setActivityLogLoading(false);
    }
  };

  // Notification links look like "clients:<id>" or "clients:<id>:task:<id>"
  const handleNotificationNavigate = (link: string) => {
    const match = link.match(/^clients:(\d+)/);
    if (match) {
      viewClientProfile(Number(match[1]));
    }
  };

  // Services (with their routes) offered when adding a service to a client
  const fetchServiceTypes = async () => {
    try {
      const res = await fetch("/api/service-types");
      const data = await res.json();
      if (res.ok) setServiceTypes(data.serviceTypes);
    } catch (err) {
      console.error("Failed to load service types:", err);
    }
  };

  useEffect(() => {
    if (user) fetchServiceTypes();
  }, [user]);

  const serviceTypeOptions = serviceTypes.map((s: any) => ({ value: String(s.id), label: s.name }));
  const serviceNameOptions = serviceTypes.map((s: any) => ({ value: s.name, label: s.name }));
  const selectedNewAppService = serviceTypes.find((service) => String(service.id) === newAppServiceType);

  // Pipeline: archived applications are kept out of the service routes
  const activePipelineApps = applications.filter((a: any) => a.status !== "ARCHIVED");
  const archivedPipelineApps = applications.filter((a: any) => a.status === "ARCHIVED");
  // Offered services, plus any service that only older applications still use
  const pipelineServices: { name: string; description?: string | null; route: WorkflowRoute }[] = [
    ...serviceTypes
      .filter((sv: any) => sv.isActive || activePipelineApps.some((a: any) => a.serviceType === sv.name))
      .map((sv: any) => ({ name: sv.name, description: sv.description, route: sv.route })),
    ...[...new Set(activePipelineApps.map((a: any) => a.serviceType as string))]
      .filter((name) => !serviceTypes.some((sv: any) => sv.name === name))
      .map((name) => ({
        name,
        description: null,
        route: routeForApplication(activePipelineApps.find((a: any) => a.serviceType === name)),
      })),
  ];

  // Load applications when Applications tab is selected
  const fetchApplications = async () => {
    setApplicationsLoading(true);
    try {
      const res = await fetch("/api/applications");
      const data = await res.json();
      if (res.ok) {
        setApplications(data.applications);
      }
    } catch (err) {
      console.error("Failed to load applications:", err);
    } finally {
      setApplicationsLoading(false);
    }
  };

  useEffect(() => {
    if (currentTab === "applications" || currentTab === "pipeline") {
      fetchApplications();
      if (clients.length === 0) fetchClients();
    }
  }, [currentTab]);

  // Load tasks when Tasks tab is selected
  const fetchTasks = async () => {
    setTasksLoading(true);
    try {
      const res = await fetch("/api/tasks");
      const data = await res.json();
      if (res.ok) {
        setTasks(data.tasks);
      }
    } catch (err) {
      console.error("Failed to load tasks:", err);
    } finally {
      setTasksLoading(false);
    }
  };

  useEffect(() => {
    if (currentTab === "tasks") {
      fetchTasks();
      if (staffUsers.length === 0) fetchStaff();
    }
  }, [currentTab]);

  // Load dashboard stats
  useEffect(() => {
    if (currentTab === "dashboard" && isAuthenticated) {
      fetchTasks();
      fetchClients();
      fetchApplications();
      fetchDocuments();
      fetchPayments();
    }
  }, [currentTab, isAuthenticated]);

  // Load documents and templates when Documents tab is selected
  const fetchDocuments = async () => {
    setDocumentsLoading(true);
    try {
      const [docsRes, tmplRes] = await Promise.all([
        fetch("/api/documents"),
        fetch("/api/documents/templates"),
      ]);
      const docsData = await docsRes.json();
      const tmplData = await tmplRes.json();
      if (docsRes.ok) setDocuments(docsData.documents);
      if (tmplRes.ok) setDocumentTemplates(tmplData.templates);
    } catch (err) {
      console.error("Failed to load documents:", err);
    } finally {
      setDocumentsLoading(false);
    }
  };

  useEffect(() => {
    if (currentTab === "documents") {
      fetchDocuments();
      if (clients.length === 0) fetchClients();
    }
  }, [currentTab]);

  // Load payments when the Payments tab is selected
  const fetchPayments = async () => {
    setPaymentsLoading(true);
    try {
      const res = await fetch("/api/payments");
      const data = await res.json();
      if (res.ok) setPayments(data.payments);
    } catch (err) {
      console.error("Failed to load payments:", err);
    } finally {
      setPaymentsLoading(false);
    }
  };

  useEffect(() => {
    if (currentTab === "reviews") {
      fetchAllQualityReviews();
    }
  }, [currentTab]);

  const fetchAllQualityReviews = async () => {
    setQualityReviewsLoading(true);
    try {
      const res = await fetch("/api/quality-reviews");
      const data = await res.json();
      if (res.ok) setQualityReviews(data.reviews);
    } catch (err) { console.error("Failed to load all quality reviews:", err); }
    finally { setQualityReviewsLoading(false); }
  };

  useEffect(() => {
    if (currentTab === "payments") {
      fetchPayments();
      if (clients.length === 0) fetchClients();
      if (applications.length === 0) fetchApplications();
    }
  }, [currentTab]);

  // Fetch a single application for the detail view
  const viewApplication = async (applicationId: number) => {
    setApplicationDetailLoading(true);
    setStageActionError(null);
    try {
      const res = await fetch(`/api/applications/${applicationId}`);
      const data = await res.json();
      if (res.ok) {
        setSelectedApplication(data.application);
        fetchStageHistory(applicationId);
        setStageDataForm(data.application.stageData || null);
        fetchStageHistory(applicationId);
        fetchQualityReviews(applicationId);
        fetchSubmission(applicationId);
        fetchTrackingUpdates(applicationId);
        fetchDocumentRequirements(applicationId);
      }
    } catch (err) {
      console.error("Failed to load application:", err);
    } finally {
      setApplicationDetailLoading(false);
    }
  };

  const fetchStageHistory = async (applicationId: number) => {
    setStageHistoryLoading(true);
    try {
      const res = await fetch(`/api/applications/${applicationId}/stage`);
      const data = await res.json();
      if (res.ok) setStageHistory(data.history);
    } catch (err) {
      console.error("Failed to load stage history:", err);
    } finally {
      setStageHistoryLoading(false);
    }
  };

  const fetchQualityReviews = async (applicationId: number) => {
    setQualityReviewsLoading(true);
    try {
      const res = await fetch(`/api/quality-reviews?applicationId=${applicationId}`);
      const data = await res.json();
      if (res.ok) setQualityReviews(data.reviews);
    } catch (err) {
      console.error("Failed to load quality reviews:", err);
    } finally {
      setQualityReviewsLoading(false);
    }
  };

  const fetchDocumentRequirements = async (applicationId: number) => {
    try {
      const res = await fetch(`/api/applications/${applicationId}/document-requirements`);
      const data = await res.json();
      if (res.ok) setAppDocRequirements(data.requirements);
      else setAppDocRequirements([]);
      // Also load templates if not yet fetched (needed for +Add Requirement dropdown)
      if (documentTemplates.length === 0) {
        const tmplRes = await fetch("/api/documents/templates");
        const tmplData = await tmplRes.json();
        if (tmplRes.ok) setDocumentTemplates(tmplData.templates);
      }
    } catch (err) {
      console.error("Failed to load doc requirements:", err);
      setAppDocRequirements([]);
    }
  };

  const handleAddRequirement = async (templateId: number) => {
    if (!selectedApplication) return;
    setAddReqLoading(true);
    try {
      const res = await fetch(`/api/applications/${selectedApplication.id}/document-requirements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentTemplateId: templateId }),
      });
      if (res.ok) {
        await fetchDocumentRequirements(selectedApplication.id);
        setShowAddRequirement(false);
      }
    } catch (err) {
      console.error("Failed to add requirement:", err);
    } finally {
      setAddReqLoading(false);
    }
  };

  const handleRemoveRequirement = async (requirementId: number) => {
    if (!selectedApplication) return;
    try {
      const res = await fetch(`/api/applications/${selectedApplication.id}/document-requirements?requirementId=${requirementId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await fetchDocumentRequirements(selectedApplication.id);
      }
    } catch (err) {
      console.error("Failed to remove requirement:", err);
    }
  };

  const handleRequestReviewDirect = async (applicationId: number) => {
    setReviewRequestLoading(true);
    setReviewError(null);
    try {
      const res = await fetch("/api/quality-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId }),
      });
      const data = await res.json();
      if (res.ok) {
        if (selectedApplication) fetchQualityReviews(selectedApplication.id);
      } else {
        setReviewError(data.error || "Failed to request review");
      }
    } catch (err) {
      setReviewError("Connection error");
    } finally {
      setReviewRequestLoading(false);
    }
  };

  const handleRequestReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewRequestLoading(true);
    setReviewError(null);
    try {
      let attachmentFileName: string | undefined;
      let attachmentUrl: string | undefined;

      if (newReviewFile) {
        attachmentFileName = newReviewFile.name;
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve, reject) => {
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(newReviewFile);
        });
        attachmentUrl = base64;
      }

      const res = await fetch("/api/quality-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: newReviewApplicationId,
          notes: newReviewNotes || undefined,
          attachmentFileName,
          attachmentUrl,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setIsRequestReviewOpen(false);
        setNewReviewNotes("");
        setNewReviewFile(null);
        setNewReviewApplicationId(null);
        if (selectedApplication) fetchQualityReviews(selectedApplication.id);
      } else {
        setReviewError(data.error || "Failed to request review");
      }
    } catch (err) {
      setReviewError("Connection error");
    } finally {
      setReviewRequestLoading(false);
    }
  };

  const handleDecideReview = async (reviewId: number, decision: string, notes?: string) => {
    setReviewDecisionLoading(reviewId);
    try {
      const res = await fetch("/api/quality-reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reviewId, decision, notes }),
      });
      const data = await res.json();
      if (res.ok && selectedApplication) {
        setReviewDecisionId(null);
        setReviewDecisionAction("");
        setReviewDecisionNotes("");
        fetchQualityReviews(selectedApplication.id);
        if (decision === "APPROVED") {
          setSelectedApplication((prev: any) => prev ? { ...prev, currentStage: "QUALITY_REVIEW" } : prev);
        }
      }
    } catch (err) {
      console.error("Failed to decide review:", err);
    } finally {
      setReviewDecisionLoading(null);
    }
  };

  const fetchSubmission = async (applicationId: number) => {
    try {
      const res = await fetch(`/api/submissions?applicationId=${applicationId}`);
      const data = await res.json();
      if (res.ok) setSubmission(data.submission);
    } catch (err) {
      console.error("Failed to load submission:", err);
    }
  };

  const fetchTrackingUpdates = async (applicationId: number) => {
    try {
      const res = await fetch(`/api/tracking?applicationId=${applicationId}`);
      const data = await res.json();
      if (res.ok) setTrackingUpdates(data.updates);
    } catch (err) {
      console.error("Failed to load tracking:", err);
    }
  };

  const handleSaveSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmissionSaving(true);
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: submissionAppId,
          referenceNumber: submissionForm.referenceNumber || undefined,
          submittedAt: submissionForm.submittedAt || undefined,
          biometricsAt: submissionForm.biometricsAt || undefined,
          portal: submissionForm.portal || undefined,
          notes: submissionForm.notes || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSubmission(data.submission);
        setIsSubmissionOpen(false);
        setSubmissionAppId(null);
      }
    } catch (err) {
      console.error("Failed to save submission:", err);
    } finally {
      setSubmissionSaving(false);
    }
  };

  const handleSaveStageNote = async () => {
    if (!selectedApplication || !stageNote.trim()) return;
    setStageNoteSaving(true);
    try {
      const res = await fetch(`/api/applications/${selectedApplication.id}/stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toStage: selectedApplication.currentStage,
          note: stageNote,
        }),
      });
      if (res.ok) {
        setStageNote("");
        fetchStageHistory(selectedApplication.id);
      }
    } catch (err) {
      console.error("Failed to save stage note:", err);
    } finally {
      setStageNoteSaving(false);
    }
  };

  const handleDeleteApplication = async () => {
    if (!selectedApplication) return;
    setDeleteAppLoading(true);
    try {
      const res = await fetch(`/api/applications/${selectedApplication.id}`, { method: "DELETE" });
      if (res.ok) {
        setShowDeleteAppModal(false);
        setSelectedApplication(null);
        fetchApplications();
      }
    } catch (err) {
      console.error("Failed to delete application:", err);
    } finally {
      setDeleteAppLoading(false);
    }
  };

  const handleSaveStageData = async () => {
    if (!selectedApplication) return;
    setStageDataSaving(true);
    try {
      const res = await fetch(`/api/applications/${selectedApplication.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stageData: stageDataForm }),
      });
      if (res.ok) {
        setSelectedApplication({ ...selectedApplication, stageData: stageDataForm });
      }
    } catch (err) {
      console.error("Failed to save stage data:", err);
    } finally {
      setStageDataSaving(false);
    }
  };

  const handleSaveCanadaVisaProgress = async (progress: CanadaVisaProgress) => {
    if (!selectedApplication) throw new Error("No application is selected.");
    const applicationId = selectedApplication.id;
    const stageDataSource = stageDataForm ?? selectedApplication.stageData;
    const currentStageData = stageDataSource && typeof stageDataSource === "object" ? stageDataSource : {};
    const stageData = { ...currentStageData, canadaVisaProgress: progress };
    const res = await fetch(`/api/applications/${applicationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stageData }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to save Canada visa progress.");
    setSelectedApplication((current: unknown) => {
      if (typeof current !== "object" || current === null || !("id" in current) || current.id !== applicationId) {
        return current;
      }
      return { ...current, stageData: data.application.stageData };
    });
    setStageDataForm(data.application.stageData);
  };

  const handleVisaCountryAssigned = (destinationCountry: string) => {
    if (!selectedApplication) return;
    setSelectedApplication((current: unknown) => {
      if (typeof current !== "object" || current === null || !("id" in current) || current.id !== selectedApplication.id) {
        return current;
      }
      return { ...current, destinationCountry };
    });
    setApplications((current) =>
      current.map((application) =>
        application.id === selectedApplication.id ? { ...application, destinationCountry } : application
      )
    );
  };

  const handleAddTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddTrackingLoading(true);
    try {
      const res = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: selectedApplication.id,
          status: newTrackingStatus,
          message: newTrackingMessage || undefined,
          referenceUrl: newTrackingUrl || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setTrackingUpdates([data.update, ...trackingUpdates]);
        setNewTrackingStatus("");
        setNewTrackingMessage("");
        setNewTrackingUrl("");
      }
    } catch (err) {
      console.error("Failed to add tracking:", err);
    } finally {
      setAddTrackingLoading(false);
    }
  };

  // Move an application to a new stage (used by both the detail page buttons and the pipeline board drag/drop)
  const moveApplicationStage = async (applicationId: number, toStage: string, decisionStatus?: string | null) => {
    setStageActionLoading(true);
    setStageActionError(null);
    setPipelineError(null);
    try {
      const res = await fetch(`/api/applications/${applicationId}/stage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStage, decisionStatus }),
      });
      const data = await res.json();

      if (!res.ok) {
        setStageActionError(data.error || "Failed to move application");
        setPipelineError(data.error || "Failed to move application");
        return false;
      }

      setApplications((prev) => prev.map((a) => (a.id === applicationId ? data.application : a)));
      if (selectedApplication?.id === applicationId) {
        setSelectedApplication(data.application);
        setStageHistory((prev) => [...prev, data.history]);
      }
      return true;
    } catch (err) {
      console.error("Failed to move application stage:", err);
      setStageActionError("Failed to move application");
      setPipelineError("Failed to move application");
      return false;
    } finally {
      setStageActionLoading(false);
    }
  };

  // Same rule as the server: admins move anything; staff move their assigned clients, except into or
  // out of sensitive stages (Decision, Application Submitted, Application Review), which stay with admins.
  const canTransitionApplication = (app: any, toStage?: string) => {
    if (!user) return false;
    return canTransitionApplicationRule(
      user.role.toUpperCase(),
      app.client?.assignedStaffId ?? null,
      user.id,
      toStage ? app.currentStage : undefined,
      toStage as WorkflowStage | undefined,
    );
  };

  // Archive a finished application (or restore it) so it leaves / rejoins its service's pipeline
  const setApplicationArchived = async (app: any, archived: boolean) => {
    setMovingAppId(app.id);
    setPipelineError(null);
    try {
      const res = await fetch(`/api/applications/${app.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPipelineError(data.error || (archived ? "Failed to archive application" : "Failed to restore application"));
        return;
      }
      setApplications((prev) => prev.map((a) => (a.id === app.id ? { ...a, ...data.application } : a)));
      setArchiveConfirmId(null);
    } catch {
      setPipelineError("Connection error. Please try again.");
    } finally {
      setMovingAppId(null);
    }
  };

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddAppLoading(true);
    setAddAppError(null);
    setAddAppSuccess(null);

    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: Number(newAppClientId),
          serviceTypeId: Number(newAppServiceType),
          destinationCountry: newAppDestination,
          travelPurpose: newAppPurpose,
          expectedTravelDate: newAppTravelDate || undefined,
          assignedStaffId: newAppStaffId ? Number(newAppStaffId) : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddAppError(data.error || "Failed to create application");
      } else {
        setAddAppSuccess("Application created successfully!");
        setNewAppClientId("");
        setNewAppServiceType("");
        setNewAppDestination("");
        setNewAppPurpose("");
        setNewAppTravelDate("");
        setNewAppStaffId("");
        fetchApplications();
      }
    } catch (err) {
      setAddAppError("Connection error. Please try again.");
    } finally {
      setAddAppLoading(false);
    }
  };

  // Enforce role-based access control inside client
  useEffect(() => {
    const adminOnlyTabs = ["reviews", "reports", "staff"];
    if (user && user.role.toUpperCase() !== "ADMIN" && adminOnlyTabs.includes(currentTab)) {
      setCurrentTab("dashboard");
    }
  }, [currentTab, user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await login(email, password);
    setLoading(false);
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddStaffLoading(true);
    setAddStaffError(null);
    setAddStaffSuccess(null);

    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newStaffName,
          email: newStaffEmail,
          phone: newStaffPhone || undefined,
          role: newStaffRole,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddStaffError(data.error || "Failed to create staff member");
      } else {
        setAddStaffSuccess("Staff member added successfully! Default password is 'password123'.");
        setNewStaffName("");
        setNewStaffEmail("");
        setNewStaffPhone("");
        setNewStaffRole("STAFF");
        fetchStaff();
      }
    } catch (err) {
      setAddStaffError("Connection error. Please try again.");
    } finally {
      setAddStaffLoading(false);
    }
  };

  const handleToggleStatus = async (userId: number, currentStatus: string) => {
    const nextStatus = currentStatus === "active" ? "inactive" : "active";
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, status: nextStatus }),
      });
      if (res.ok) {
        fetchStaff();
      }
    } catch (err) {
      console.error("Failed to toggle status:", err);
    }
  };

  const handleChangeRole = async (userId: number, nextRole: Role) => {
    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      if (res.ok) {
        fetchStaff();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || "Failed to change role.");
      }
    } catch (err) {
      console.error("Failed to change role:", err);
    }
  };

  const handleDeleteStaff = async (userId: number, userName: string) => {
    if (!confirm(`Delete ${userName}? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/staff?userId=${userId}`, { method: "DELETE" });
      if (res.ok) {
        fetchStaff();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete staff member.");
      }
    } catch (err) {
      console.error("Failed to delete staff:", err);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileLoading(true);
    setProfileError(null);
    setProfileSuccess(null);

    const trimmedEmail = profileEmail.trim();
    const emailChanged = trimmedEmail.toLowerCase() !== user.email.toLowerCase();

    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          name: profileName,
          email: trimmedEmail,
          phone: profilePhone,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setProfileError(data.error || "Failed to update profile");
      } else if (emailChanged) {
        alert("Your email has been updated. Please log in again with your new email address.");
        logout();
      } else {
        setProfileSuccess("Profile updated successfully!");
        // Update local storage session cache
        const updatedCache = { ...user, name: profileName, phone: profilePhone };
        localStorage.setItem("waypoint_user", JSON.stringify(updatedCache));
      }
    } catch (err) {
      setProfileError("Connection error. Please try again.");
    } finally {
      setProfileLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPasswordLoading(true);
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError("Password must be at least 6 characters long.");
      setPasswordLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          password: newPassword,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setPasswordError(data.error || "Failed to update password");
      } else {
        setPasswordSuccess("Password updated successfully! Log in next time with your new password.");
        setNewPassword("");
      }
    } catch (err) {
      setPasswordError("Connection error. Please try again.");
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddClientLoading(true);
    setAddClientError(null);
    setAddClientSuccess(null);

    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: newClientFirstName,
          lastName: newClientLastName,
          email: newClientEmail,
          phone: newClientPhone,
          address: newClientAddress || undefined,
          passportNumber: newClientPassport || undefined,
          dateOfBirth: newClientDob || undefined,
          source: newClientSource,
          createdById: user?.id,
          assignedStaffId: newClientAssignedStaffId ? Number(newClientAssignedStaffId) : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddClientError(data.error || "Failed to create client");
      } else {
        setAddClientSuccess(`Client registered successfully! File number: ${data.client.fileNumber}`);
        setNewClientFirstName("");
        setNewClientLastName("");
        setNewClientEmail("");
        setNewClientPhone("");
        setNewClientAddress("");
        setNewClientPassport("");
        setNewClientDob("");
        setNewClientSource("walk-in");
        setNewClientAssignedStaffId("");
        fetchClients();
      }
    } catch (err) {
      setAddClientError("Connection error. Please try again.");
    } finally {
      setAddClientLoading(false);
    }
  };

  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditClientLoading(true);
    setEditClientError(null);

    try {
      const res = await fetch("/api/clients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedClient.id,
          firstName: editClientFirstName,
          lastName: editClientLastName,
          email: editClientEmail,
          phone: editClientPhone,
          address: editClientAddress || undefined,
          passportNumber: editClientPassport || undefined,
          dateOfBirth: editClientDob || undefined,
          source: editClientSource,
          assignedStaffId: editClientAssignedStaffId ? Number(editClientAssignedStaffId) : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setEditClientError(data.error || "Failed to update client");
      } else {
        setSelectedClient(data.client);
        setIsEditingClient(false);
        fetchClients();
      }
    } catch (err) {
      setEditClientError("Connection error. Please try again.");
    } finally {
      setEditClientLoading(false);
    }
  };

  const handleDeleteClient = async () => {
    if (!selectedClient) return;
    setDeleteClientLoading(true);
    setDeleteClientError(null);

    try {
      const res = await fetch(`/api/clients?id=${selectedClient.id}`, {
        method: "DELETE",
      });

      const data = await res.json();

      if (!res.ok) {
        setDeleteClientError(data.error || "Failed to delete client");
      } else {
        setShowDeleteClientModal(false);
        setSelectedClient(null);
        fetchClients();
      }
    } catch (err) {
      setDeleteClientError("Connection error. Please try again.");
    } finally {
      setDeleteClientLoading(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddTaskLoading(true);
    setAddTaskError(null);
    setAddTaskSuccess(null);

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTaskTitle,
          description: newTaskDescription || undefined,
          clientId: Number(newTaskClientId),
          applicationId: newTaskApplicationId ? Number(newTaskApplicationId) : undefined,
          stage: newTaskStage || undefined,
          assigneeId: newTaskAssigneeId ? Number(newTaskAssigneeId) : undefined,
          priority: newTaskPriority,
          dueDate: newTaskDueDate || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddTaskError(data.error || "Failed to create task");
      } else {
        setAddTaskSuccess("Task created successfully!");
        setNewTaskTitle("");
        setNewTaskDescription("");
        setNewTaskClientId("");
        setNewTaskApplicationId("");
        setNewTaskStage("");
        setNewTaskAssigneeId("");
        setNewTaskPriority("MEDIUM");
        setNewTaskDueDate("");
        fetchTasks();
      }
    } catch (err) {
      setAddTaskError("Connection error. Please try again.");
    } finally {
      setAddTaskLoading(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddTemplateLoading(true);
    setAddTemplateError(null);

    try {
      const res = await fetch("/api/documents/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTemplateName,
          serviceType: newTemplateServiceType || undefined,
          destinationCountry: newTemplateDestination || undefined,
          isRequired: newTemplateRequired,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddTemplateError(data.error || "Failed to create template");
      } else {
        setNewTemplateName("");
        setNewTemplateServiceType("");
        setNewTemplateDestination("");
        setNewTemplateRequired(true);
        setIsAddTemplateOpen(false);
        fetchDocuments();
      }
    } catch (err) {
      setAddTemplateError("Connection error. Please try again.");
    } finally {
      setAddTemplateLoading(false);
    }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddDocLoading(true);
    setAddDocError(null);
    setAddDocSuccess(null);

    try {
      let fileUrl = null;
      if (newDocFile) {
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve, reject) => {
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(newDocFile);
        });
        fileUrl = base64;
      }

      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: newDocClientId ? Number(newDocClientId) : undefined,
          applicationId: newDocApplicationId ? Number(newDocApplicationId) : undefined,
          documentType: newDocType,
          fileName: newDocFileName,
          fileUrl,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddDocError(data.error || "Failed to add document");
      } else {
        setAddDocSuccess("Document recorded successfully!");
        setNewDocClientId("");
        setNewDocApplicationId("");
        setNewDocType("");
        setNewDocFileName("");
        setNewDocFile(null);
        setIsAddDocumentOpen(false);
        fetchDocuments();
      }
    } catch (err) {
      setAddDocError("Connection error. Please try again.");
    } finally {
      setAddDocLoading(false);
    }
  };

  const handleDeleteTemplate = async (templateId: number) => {
    try {
      const res = await fetch("/api/documents/templates?id=" + templateId, { method: "DELETE" });
      if (res.ok) { setDocumentTemplates((prev) => prev.filter((t) => t.id !== templateId)); }
    } catch (err) { console.error("Failed to delete template:", err); }
  };

  const handleVerifyDocument = async (docId: number, newStatus: string) => {
    try {
      const res = await fetch("/api/documents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: docId, status: newStatus }),
      });

      if (res.ok) {
        const data = await res.json();
        setDocuments((prev) => prev.map((d) => (d.id === docId ? data.document : d)));
      }
    } catch (err) {
      console.error("Failed to verify document:", err);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPaymentClientId) {
      setAddPaymentError("Type the client's name and pick them from the suggestions.");
      return;
    }
    setAddPaymentLoading(true);
    setAddPaymentError(null);
    setAddPaymentSuccess(null);

    try {
      let receiptUrl = null;
      if (newPaymentFile) {
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve, reject) => {
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(newPaymentFile);
        });
        receiptUrl = base64;
      }

      const currency = newPaymentCurrency === "OTHER" ? newPaymentCurrencyOther.trim().toUpperCase() : newPaymentCurrency;

      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: newPaymentClientId ? Number(newPaymentClientId) : undefined,
          applicationId: newPaymentApplicationId ? Number(newPaymentApplicationId) : undefined,
          amount: newPaymentAmount ? Number(newPaymentAmount) : undefined,
          currency,
          method: newPaymentMethod || undefined,
          notes: newPaymentNotes || undefined,
          receiptFileName: newPaymentFile?.name,
          receiptUrl,
          type: newPaymentType,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setAddPaymentError(data.error || "Failed to record payment");
      } else {
        setAddPaymentSuccess(newPaymentType === "OUTSTANDING" ? "Outstanding balance recorded successfully!" : "Payment recorded successfully!");
        setNewPaymentClientId("");
        setNewPaymentApplicationId("");
        setNewPaymentAmount("");
        setNewPaymentCurrency("NGN");
        setNewPaymentCurrencyOther("");
        setNewPaymentMethod("");
        setNewPaymentNotes("");
        setNewPaymentFile(null);
        setIsAddPaymentOpen(false);
        fetchPayments();
      }
    } catch (err) {
      setAddPaymentError("Connection error. Please try again.");
    } finally {
      setAddPaymentLoading(false);
    }
  };

  const handleUpdatePaymentStatus = async (paymentId: number, newStatus: string) => {
    try {
      const res = await fetch("/api/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: paymentId, status: newStatus }),
      });

      if (res.ok) {
        const data = await res.json();
        setPayments((prev) => prev.map((p) => (p.id === paymentId ? data.payment : p)));
        setSelectedPayment((prev: any) => (prev?.id === paymentId ? data.payment : prev));
        fetchPayments();
      }
    } catch (err) {
      console.error("Failed to update payment:", err);
    }
  };

  const openRecordPayment = (type: "PAYMENT" | "OUTSTANDING") => {
    setNewPaymentType(type);
    setIsAddPaymentOpen(true);
    setAddPaymentError(null);
    setAddPaymentSuccess(null);
  };

  const openPaymentDetails = (payment: any) => {
    setSelectedPayment(payment);
    setConfirmDeletePayment(false);
    setPaymentActionError(null);
    setEditOutstanding(null);
    setPayOffAmount(payment.status === "OUTSTANDING" ? String(payment.amount) : "");
    setPayOffMethod("Bank Transfer");
    setPayOffNote("");
  };

  // Record a (part-)payment against an outstanding balance
  const handlePayTowardsOutstanding = async (outstanding: any) => {
    const amount = Number(payOffAmount);
    if (!(amount > 0) || amount > outstanding.amount) {
      setPaymentActionError(`Enter an amount between 0 and ${formatAmount(outstanding.amount, outstanding.currency)}.`);
      return;
    }
    setPayOffLoading(true);
    setPaymentActionError(null);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outstandingId: outstanding.id, amount, method: payOffMethod, notes: payOffNote.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPaymentActionError(data.error || "Failed to record payment");
        return;
      }
      setPayments((prev) => [data.payment, ...prev.map((p) => (p.id === outstanding.id ? data.outstanding : p))]);
      openPaymentDetails(data.outstanding);
    } catch {
      setPaymentActionError("Connection error. Please try again.");
    } finally {
      setPayOffLoading(false);
    }
  };

  const handleSaveOutstandingEdit = async (outstanding: any) => {
    if (!editOutstanding) return;
    const amount = Number(editOutstanding.amount);
    if (!(amount > 0)) {
      setPaymentActionError("Amount must be greater than 0.");
      return;
    }
    setPaymentActionError(null);
    try {
      const res = await fetch("/api/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: outstanding.id, amount, notes: editOutstanding.notes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPaymentActionError(data.error || "Failed to update outstanding balance");
        return;
      }
      setPayments((prev) => prev.map((p) => (p.id === outstanding.id ? data.payment : p)));
      openPaymentDetails(data.payment);
    } catch {
      setPaymentActionError("Connection error. Please try again.");
    }
  };

  const handleDeletePayment = async (paymentId: number) => {
    setDeletePaymentLoading(true);
    setPaymentActionError(null);
    try {
      const res = await fetch(`/api/payments?id=${paymentId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPaymentActionError(data.error || "Failed to delete payment");
        return;
      }
      setPayments((prev) => prev.filter((p) => p.id !== paymentId));
      setSelectedPayment(null);
      fetchPayments();
    } catch {
      setPaymentActionError("Connection error. Please try again.");
    } finally {
      setDeletePaymentLoading(false);
    }
  };

  const resetReceiptForm = () => {
    setReceiptClientMode("saved");
    setReceiptClientId("");
    setReceiptName("");
    setReceiptNumber("");
    setReceiptServices([]);
    setReceiptCurrency("NGN");
    setReceiptCurrencyOther("");
    setReceiptAmount("");
    setReceiptMethod("Bank Transfer");
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setReceiptDescription("");
    setReceiptClientEmail("");
    setReceiptError(null);
  };

  const toggleReceiptService = (service: string) => {
    setReceiptServices((prev) =>
      prev.includes(service) ? prev.filter((s) => s !== service) : [...prev, service]
    );
  };

  const getReceiptName = () => {
    if (receiptClientMode === "saved") {
      const client = clients.find((c: any) => String(c.id) === receiptClientId);
      return client ? `${client.firstName} ${client.lastName}` : "";
    }
    return receiptName.trim();
  };

  const getReceiptCurrency = () => (receiptCurrency === "OTHER" ? receiptCurrencyOther.trim().toUpperCase() : receiptCurrency);

  const handleGenerateReceipt = () => {
    const name = getReceiptName();
    const amount = Number(receiptAmount);
    const currency = getReceiptCurrency();

    if (!name) {
      setReceiptError("Select an existing client or type a name.");
      return;
    }
    if (!amount || amount <= 0) {
      setReceiptError("Enter a valid amount.");
      return;
    }
    if (!currency) {
      setReceiptError("Select or enter a currency.");
      return;
    }
    if (receiptServices.length === 0) {
      setReceiptError("Select at least one service.");
      return;
    }

    setReceiptError(null);
    setReceiptNumber(generateReceiptNumber());
  };

  const handleDownloadReceiptPdf = async () => {
    if (!receiptNumber) return;
    const amount = Number(receiptAmount) || 0;
    const currency = getReceiptCurrency();
    await downloadReceiptPdf({
      receiptNumber,
      date: receiptDate,
      name: getReceiptName(),
      services: receiptServices,
      amount,
      currency,
      amountWords: amountToWords(amount, currency),
      method: receiptMethod,
      description: receiptDescription || undefined,
      email: receiptClientEmail || undefined,
    });
  };

  const handleUpdateTaskStatus = async (taskId: number, newStatus: string) => {
    try {
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: taskId, status: newStatus }),
      });

      if (res.ok) {
        const data = await res.json();
        setTasks((prev) => prev.map((t) => (t.id === taskId ? data.task : t)));
      }
    } catch (err) {
      console.error("Failed to update task status:", err);
    }
  };

  const handleReassignTask = async (taskId: number, newAssigneeId: string) => {
    try {
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: taskId, assigneeId: newAssigneeId ? Number(newAssigneeId) : null }),
      });

      if (res.ok) {
        const data = await res.json();
        setTasks((prev) => prev.map((t) => (t.id === taskId ? data.task : t)));
      }
    } catch (err) {
      console.error("Failed to reassign task:", err);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col md:flex-row font-sans relative overflow-hidden">
        {/* Decorative background grid/mesh */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--color-primary)_0%,transparent_60%)] opacity-10 pointer-events-none -z-20"></div>
        <div className="absolute -left-48 -bottom-48 w-96 h-96 rounded-full bg-primary/10 blur-3xl pointer-events-none -z-20"></div>

        {/* Brand Left Panel */}
        <div className="hidden md:flex flex-1 flex-col justify-between p-10 md:p-16 bg-gradient-to-br from-card to-background border-r border-border relative">
          <div className="flex items-center gap-3">
            <img src="/company-noBG.png" alt="Way Point Travel Limited" className="h-40 w-auto object-contain" />
          </div>

          <div className="my-auto py-12 max-w-lg">
            <h2 className="text-4xl md:text-5xl font-extrabold leading-tight text-foreground tracking-tight">
              Smarter Travel & <br />
              <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">Visa Workflows</span>
            </h2>
            <p className="mt-4 text-muted-foreground text-sm leading-relaxed">
              Experience the premium internal operating platform built for Way Point Travel Limited. 
              Manage clients, automate checklists, track payments, and optimize staff delivery from inquiry to travel.
            </p>
            <div className="mt-8 flex gap-6">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                <span className="text-xs font-semibold text-muted-foreground">Secure Core</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary"></div>
                <span className="text-xs font-semibold text-muted-foreground">Next.js & Tailwind 4</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                <span className="text-xs font-semibold text-muted-foreground">TypeScript Ready</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground font-medium">
            © {new Date().getFullYear()} Way Point Travel Limited. All rights reserved.
          </p>
        </div>

        {/* Login Right Panel */}
        <div className="flex-1 flex items-center justify-center p-4 sm:p-8 md:p-16">
          <div className="w-full max-w-md bg-card/60 backdrop-blur-md border border-border/80 rounded-3xl p-6 sm:p-8 md:p-10 shadow-xl shadow-foreground/5 transition-all">
            {/* Mobile branding */}
            <div className="flex items-center justify-center gap-3 mb-6 md:hidden">
              <img src="/company-noBG.png" alt="Way Point Travel Limited" className="h-32 w-auto object-contain" />
            </div>

            <div className="text-center md:text-left mb-8">
              <h3 className="text-2xl font-bold text-foreground">Staff Portal</h3>
              <p className="text-sm text-muted-foreground mt-1">Sign in with your assigned credentials to start working.</p>
            </div>

            <form onSubmit={handleLogin} className="space-y-6">
              {loginError && (
                <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold px-4 py-2.5 rounded-xl">
                  {loginError}
                </div>
              )}

              {/* Email Input */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground" htmlFor="email">Email Address</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="email"
                  className="w-full bg-muted/20 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-foreground"
                />
              </div>

              {/* Password Input */}
              <div className="space-y-1">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <label className="text-xs font-semibold text-muted-foreground" htmlFor="password">Password</label>
                  <a href="#" className="text-xs text-primary hover:underline font-semibold">Forgot?</a>
                </div>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full bg-muted/20 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-foreground"
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-primary-foreground font-semibold rounded-xl py-3 text-sm hover:opacity-95 shadow-md shadow-primary/10 transition-all flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <div className="h-4 w-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <>
                    Sign In 
                    <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Logged-in System Layout Shell Mockups
  return (
    <div className="h-screen flex overflow-hidden font-sans text-foreground">
      {/* Shared Sidebar */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden bg-muted/10 lg:ml-0">
        <Topbar
          currentTab={currentTab}
          onNavigate={handleNotificationNavigate}
          onMenuClick={() => setSidebarOpen(true)}
        />

        {/* Scrollable container for tab contents */}
        <main className="flex-1 p-3 sm:p-4 md:p-6 lg:p-8 overflow-y-auto min-w-0">
          {currentTab === "dashboard" && (
            <div className="space-y-6 md:space-y-8 animate-in fade-in duration-200">
              {/* Header Greeting */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <h3 className="text-lg md:text-xl font-extrabold text-foreground">Welcome back, {user?.name}!</h3>
                  <p className="text-xs text-muted-foreground">
                    {user?.role === "ADMIN" ? "Full platform overview and performance metrics." : user?.role === "MANAGER" ? "All clients, pipeline and payments at a glance." : "Your assigned clients and tasks at a glance."}
                  </p>
                </div>
                <button onClick={() => setCurrentTab("clients")} className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer">
                  <Plus className="h-4 w-4" /> New Client inquiry
                </button>
              </div>

              {/* Status Metric Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4 lg:gap-6">
                <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div className="bg-blue-500/10 p-2.5 rounded-xl text-blue-500">
                      <Users className="h-5 w-5" />
                    </div>
                  </div>
                  <h4 className="text-2xl font-black mt-4 text-foreground">{clients.length}</h4>
                  <p className="text-xs text-muted-foreground font-medium mt-1">Active Client Profiles</p>
                </div>

                <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div className="bg-primary/10 p-2.5 rounded-xl text-primary">
                      <TrendingUp className="h-5 w-5" />
                    </div>
                  </div>
                  <h4 className="text-2xl font-black mt-4 text-foreground">{applications.filter((a: any) => a.status !== "ARCHIVED").length}</h4>
                  <p className="text-xs text-muted-foreground font-medium mt-1">Visa Processing Pipeline</p>
                </div>

                <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div className="bg-yellow-500/10 p-2.5 rounded-xl text-yellow-600">
                      <FileText className="h-5 w-5" />
                    </div>
                  </div>
                  <h4 className="text-2xl font-black mt-4 text-foreground">{documents.filter((d: any) => d.status === "PENDING").length}</h4>
                  <p className="text-xs text-muted-foreground font-medium mt-1">Documents Pending Review</p>
                </div>

                <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div className="bg-red-500/10 p-2.5 rounded-xl text-red-500">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                  </div>
                  <h4 className="text-2xl font-black mt-4 text-foreground">
                    {tasks.filter((t: any) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "DONE" && t.status !== "CANCELLED").length}
                  </h4>
                  <p className="text-xs text-muted-foreground font-medium mt-1">Overdue Staff Tasks</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPaymentFilter("OUTSTANDING");
                    setCurrentTab("payments");
                  }}
                  className="bg-card border border-border rounded-2xl p-5 shadow-sm text-left hover:border-primary/40 hover:shadow-md transition-all cursor-pointer"
                >
                  <div className="flex justify-between items-start">
                    <div className="bg-green-500/10 p-2.5 rounded-xl text-green-600">
                      <Wallet className="h-5 w-5" />
                    </div>
                    <span className="text-[10px] font-bold text-primary">View details →</span>
                  </div>
                  {outstandingByCurrency(payments).length === 0 ? (
                    <h4 className="text-2xl font-black mt-4 text-foreground">—</h4>
                  ) : (
                    <div className="mt-4 space-y-0.5">
                      {outstandingByCurrency(payments).map((o) => (
                        <h4 key={o.currency} className="text-lg font-black text-foreground leading-tight">{formatAmount(o.total, o.currency)}</h4>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground font-medium mt-1">Outstanding Balance</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {payments.filter((p: any) => p.status === "OUTSTANDING").length} client balance(s) owed
                  </p>
                </button>
              </div>

              {/* Pipeline Chart + Decision Outcomes */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
                <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4">Pipeline Overview</h4>
                  <div className="space-y-2.5">
                    {pipelineServices.length === 0 && <p className="text-xs text-muted-foreground">No services yet.</p>}
                    {pipelineServices.map((service) => {
                      const countFor = (name: string) => activePipelineApps.filter((a: any) => a.serviceType === name).length;
                      const count = countFor(service.name);
                      const maxCount = Math.max(...pipelineServices.map((sv) => countFor(sv.name)), 1);
                      const pct = Math.round((count / maxCount) * 100);
                      return (
                        <button
                          key={service.name}
                          onClick={() => { setPipelineView(service.name); setPipelineStageFocus("all"); setPipelineSearch(""); setCurrentTab("pipeline"); }}
                          className="w-full flex items-center gap-3 cursor-pointer group"
                        >
                          <span className="text-[11px] font-semibold text-foreground w-28 sm:w-48 flex-shrink-0 truncate text-left group-hover:text-primary">{service.name}</span>
                          <div className="flex-1 h-5 bg-muted/30 rounded-full overflow-hidden">
                            <div className="h-full bg-primary/70 rounded-full transition-all duration-500" style={{ width: `${pct}%` }}></div>
                          </div>
                          <span className="text-[10px] font-bold text-muted-foreground w-6 text-right">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm flex flex-col">
                  <h4 className="font-bold text-sm text-foreground mb-4">Decision Outcomes</h4>
                  {(() => {
                    const approved = applications.filter((a: any) => a.decisionStatus === "APPROVED").length;
                    const refused = applications.filter((a: any) => a.decisionStatus === "REFUSED").length;
                    const pending = applications.filter((a: any) => a.currentStage === "DECISION").length;
                    const total = approved + refused + pending || 1;
                    return (
                      <div className="space-y-4 flex-1">
                        <div>
                          <div className="flex justify-between text-[11px] mb-1">
                            <span className="font-semibold text-green-600">Approved</span>
                            <span className="font-bold text-foreground">{approved}</span>
                          </div>
                          <div className="h-2.5 bg-muted/30 rounded-full overflow-hidden">
                            <div className="h-full bg-green-500 rounded-full" style={{ width: `${Math.round((approved / total) * 100)}%` }}></div>
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] mb-1">
                            <span className="font-semibold text-red-600">Refused</span>
                            <span className="font-bold text-foreground">{refused}</span>
                          </div>
                          <div className="h-2.5 bg-muted/30 rounded-full overflow-hidden">
                            <div className="h-full bg-red-500 rounded-full" style={{ width: `${Math.round((refused / total) * 100)}%` }}></div>
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] mb-1">
                            <span className="font-semibold text-yellow-600">Pending Decision</span>
                            <span className="font-bold text-foreground">{pending}</span>
                          </div>
                          <div className="h-2.5 bg-muted/30 rounded-full overflow-hidden">
                            <div className="h-full bg-yellow-500 rounded-full" style={{ width: `${Math.round((pending / total) * 100)}%` }}></div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Completed Applications Quick View */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <Check className="h-4 w-4 text-green-500" /> Completed Applications
                </h4>
                {(() => {
                  const completed = applications.filter((a: any) => a.decisionStatus === "APPROVED" || a.decisionStatus === "REFUSED");
                  return completed.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">No completed applications yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {completed.slice(0, 8).map((app: any) => (
                        <div key={app.id} className="flex items-center justify-between p-3 rounded-xl border border-border/60 hover:border-primary/40 transition-colors bg-muted/10">
                          <div className="flex items-center gap-3">
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold uppercase ${
                              app.decisionStatus === "APPROVED" ? "bg-green-500/10 text-green-600" : "bg-red-500/10 text-red-600"
                            }`}>
                              {app.client?.firstName?.charAt(0)}{app.client?.lastName?.charAt(0)}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-foreground">{app.client?.firstName} {app.client?.lastName}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {app.client?.fileNumber} · {app.serviceType} · {app.destinationCountry || "Country not assigned"}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                              app.decisionStatus === "APPROVED" ? "bg-green-500/10 text-green-600" : "bg-red-500/10 text-red-600"
                            }`}>{app.decisionStatus}</span>
                            <button onClick={() => viewApplication(app.id)} className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer">View</button>
                          </div>
                        </div>
                      ))}
                      {completed.length > 8 && (
                        <button onClick={() => { setCurrentTab("applications"); setAppFilterStatus("APPROVED"); }} className="w-full text-center text-[10px] font-bold text-primary hover:underline cursor-pointer mt-2 py-2">
                          View all {completed.length - 8} more completed applications →
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Staff Workload + Tasks */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
                <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4">Staff Workload Distribution</h4>
                  {(() => {
                    const workload: Record<string, number> = {};
                    tasks.forEach((t: any) => {
                      if (t.assignee && t.status !== "DONE" && t.status !== "CANCELLED") {
                        workload[t.assignee.name] = (workload[t.assignee.name] || 0) + 1;
                      }
                    });
                    const entries = Object.entries(workload).sort((a, b) => b[1] - a[1]);
                    const maxW = Math.max(...entries.map((e) => e[1]), 1);
                    return entries.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-8 text-center">No active tasks assigned to staff</p>
                    ) : (
                      <div className="space-y-2.5">
                        {entries.map(([name, count]) => (
                          <div key={name} className="flex items-center gap-3">
                            <span className="text-[11px] font-semibold text-foreground w-32 flex-shrink-0 truncate">{name}</span>
                            <div className="flex-1 h-5 bg-muted/30 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-500/60 rounded-full transition-all duration-500" style={{ width: `${Math.round((count / maxW) * 100)}%` }}></div>
                            </div>
                            <span className="text-[10px] font-bold text-muted-foreground w-6 text-right">{count}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm flex flex-col">
                  <h4 className="font-bold text-sm text-foreground mb-4">My High-Priority Tasks</h4>
                  <div className="space-y-3 flex-1 max-h-64 overflow-y-auto">
                    {tasks.filter((t: any) => t.status !== "DONE" && t.status !== "CANCELLED").slice(0, 6).length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-8">No active tasks</p>
                    ) : (
                      tasks.filter((t: any) => t.status !== "DONE" && t.status !== "CANCELLED").slice(0, 6).map((t: any) => (
                        <div key={t.id} className="p-3 border border-border/80 rounded-xl hover:border-primary/50 transition-colors flex justify-between items-center group bg-muted/20">
                          <div>
                            <p className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">{t.title}</p>
                            <span className="text-[10px] text-muted-foreground">{t.client?.firstName} {t.client?.lastName}</span>
                          </div>
                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-lg ${
                            t.priority === "URGENT" ? "bg-red-500/10 text-red-600" :
                            t.priority === "HIGH" ? "bg-orange-500/10 text-orange-600" :
                            "bg-primary/10 text-primary"
                          }`}>
                            {t.priority}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Recent Tasks Table */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-sm text-foreground">Recent Tasks</h4>
                  <button onClick={() => setCurrentTab("tasks")} className="text-xs text-primary font-semibold hover:underline cursor-pointer">View All</button>
                </div>
                {tasks.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8">No tasks yet</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left p-3 font-bold text-muted-foreground uppercase text-[10px]">Task</th>
                          <th className="text-left p-3 font-bold text-muted-foreground uppercase text-[10px]">Client</th>
                          <th className="text-left p-3 font-bold text-muted-foreground uppercase text-[10px]">Assignee</th>
                          <th className="text-left p-3 font-bold text-muted-foreground uppercase text-[10px]">Priority</th>
                          <th className="text-left p-3 font-bold text-muted-foreground uppercase text-[10px]">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tasks.slice(0, 5).map((t: any) => (
                          <tr key={t.id} className="border-b border-border/60 hover:bg-muted/10 transition-colors">
                            <td className="p-3">
                              <p className="font-bold text-foreground">{t.title}</p>
                            </td>
                            <td className="p-3">
                              <span className="font-semibold text-foreground">{t.client?.firstName} {t.client?.lastName}</span>
                            </td>
                            <td className="p-3">
                              <span className="text-[10px]">{t.assignee?.name || "Unassigned"}</span>
                            </td>
                            <td className="p-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                t.priority === "URGENT" ? "bg-red-500/10 text-red-600" :
                                t.priority === "HIGH" ? "bg-orange-500/10 text-orange-600" :
                                "bg-blue-500/10 text-blue-600"
                              }`}>{t.priority}</span>
                            </td>
                            <td className="p-3">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                t.status === "DONE" ? "bg-green-500/10 text-green-600" :
                                t.status === "IN_PROGRESS" ? "bg-blue-500/10 text-blue-600" :
                                "bg-muted text-muted-foreground"
                              }`}>{t.status.replace(/_/g, " ")}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {currentTab === "clients" && !selectedClient && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex justify-between items-center flex-wrap gap-4">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Client Records</h3>
                  <p className="text-xs text-muted-foreground">Manage and filter client files and travel history.</p>
                </div>
                <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                  {user?.role === "ADMIN" && (
                  <button
                    onClick={() => {
                      setIsAddClientOpen(true);
                      setAddClientError(null);
                      setAddClientSuccess(null);
                    }}
                    className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" /> Register Client
                  </button>
                  )}
                </div>
              </div>

              {/* Search & Filter Bar */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search by name, email, file number, or passport..."
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    className="w-full bg-card border border-border rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all text-foreground"
                  />
                </div>
                <select
                  value={clientFilterSource}
                  onChange={(e) => setClientFilterSource(e.target.value)}
                  className="bg-card border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                >
                  <option value="all">All Sources</option>
                  <option value="walk-in">Walk-in</option>
                  <option value="phone">Phone</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="referral">Referral</option>
                  <option value="website">Website</option>
                  <option value="social-media">Social Media</option>
                </select>
                <select
                  value={clientFilterStaff}
                  onChange={(e) => setClientFilterStaff(e.target.value)}
                  className="bg-card border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                >
                  <option value="all">All Staff</option>
                  <option value="unassigned">Unassigned</option>
                  {staffUsers.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {(clientSearch || clientFilterSource !== "all" || clientFilterStaff !== "all") && (
                  <button
                    onClick={() => {
                      setClientSearch("");
                      setClientFilterSource("all");
                      setClientFilterStaff("all");
                    }}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-semibold underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {/* Add Client Modal */}
              {isAddClientOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <UserPlus className="h-4 w-4 text-primary" /> Register New Client
                      </h4>
                      <button
                        onClick={() => setIsAddClientOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <form onSubmit={handleCreateClient} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                      {addClientError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {addClientError}
                        </div>
                      )}
                      {addClientSuccess && (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600">
                          {addClientSuccess}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">First Name *</label>
                          <input
                            type="text"
                            required
                            value={newClientFirstName}
                            onChange={(e) => setNewClientFirstName(e.target.value)}
                            placeholder="John"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Last Name *</label>
                          <input
                            type="text"
                            required
                            value={newClientLastName}
                            onChange={(e) => setNewClientLastName(e.target.value)}
                            placeholder="Doe"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Email *</label>
                          <input
                            type="email"
                            required
                            value={newClientEmail}
                            onChange={(e) => setNewClientEmail(e.target.value)}
                            placeholder="client@email.com"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Phone *</label>
                          <input
                            type="text"
                            required
                            value={newClientPhone}
                            onChange={(e) => setNewClientPhone(e.target.value)}
                            placeholder="+1234567890"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Address</label>
                        <input
                          type="text"
                          value={newClientAddress}
                          onChange={(e) => setNewClientAddress(e.target.value)}
                          placeholder="123 Main Street, City"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Passport Number</label>
                          <input
                            type="text"
                            value={newClientPassport}
                            onChange={(e) => setNewClientPassport(e.target.value)}
                            placeholder="A12345678"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Date of Birth</label>
                          <input
                            type="date"
                            value={newClientDob}
                            onChange={(e) => setNewClientDob(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Source *</label>
                          <select
                            value={newClientSource}
                            onChange={(e) => setNewClientSource(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="walk-in">Walk-in</option>
                            <option value="phone">Phone</option>
                            <option value="whatsapp">WhatsApp</option>
                            <option value="referral">Referral</option>
                            <option value="website">Website</option>
                            <option value="social-media">Social Media</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Assign Staff</label>
                          <select
                            value={newClientAssignedStaffId}
                            onChange={(e) => setNewClientAssignedStaffId(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="">Unassigned</option>
                            {staffUsers.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.role})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={addClientLoading}
                        className="w-full bg-primary text-primary-foreground font-semibold rounded-xl py-2.5 text-xs hover:opacity-95 shadow-md shadow-primary/10 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {addClientLoading ? (
                          <div className="h-4 w-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          "Register Client"
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* Client List Table */}
              <div className="bg-card border border-border rounded-2xl overflow-x-auto shadow-sm">
                {clientsLoading ? (
                  <div className="py-12 flex justify-center items-center">
                    <div className="h-8 w-8 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : clients.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center text-muted-foreground">
                    <Users className="h-10 w-10 mb-3 opacity-40" />
                    <p className="text-sm font-semibold">No clients registered yet</p>
                    <p className="text-xs mt-1">Click "Register Client" to add the first client.</p>
                  </div>
                ) : (() => {
                  const filteredClients = clients.filter((c: any) => {
                    const search = clientSearch.toLowerCase();
                    if (search) {
                      const fullName = `${c.firstName} ${c.lastName}`.toLowerCase();
                      const matchesSearch =
                        fullName.includes(search) ||
                        c.email.toLowerCase().includes(search) ||
                        c.fileNumber.toLowerCase().includes(search) ||
                        (c.passportNumber && c.passportNumber.toLowerCase().includes(search));
                      if (!matchesSearch) return false;
                    }
                    if (clientFilterSource !== "all" && c.source !== clientFilterSource) return false;
                    if (clientFilterStaff === "unassigned" && c.assignedStaff) return false;
                    if (
                      clientFilterStaff !== "all" &&
                      clientFilterStaff !== "unassigned" &&
                      (!c.assignedStaff || String(c.assignedStaff.id) !== clientFilterStaff)
                    )
                      return false;
                    return true;
                  });

                  if (filteredClients.length === 0) {
                    return (
                      <div className="py-12 flex flex-col items-center justify-center text-muted-foreground">
                        <Search className="h-10 w-10 mb-3 opacity-40" />
                        <p className="text-sm font-semibold">No clients match your filters</p>
                        <p className="text-xs mt-1">Try adjusting your search or filter criteria.</p>
                      </div>
                    );
                  }

                  return (
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/25 text-muted-foreground text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-3.5 px-6">File Number</th>
                        <th className="py-3.5 px-6">Client Name</th>
                        <th className="py-3.5 px-6">Phone</th>
                        <th className="py-3.5 px-6">Source</th>
                        <th className="py-3.5 px-6">Assigned Staff</th>
                        <th className="py-3.5 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 text-xs">
                      {filteredClients.map((c: any) => (
                        <tr key={c.id} className="hover:bg-muted/10 transition-colors">
                          <td className="py-3.5 px-6 font-mono font-bold text-foreground">{c.fileNumber}</td>
                          <td className="py-3.5 px-6">
                            <div className="flex items-center gap-2">
                              <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary text-[10px] uppercase">
                                {c.firstName.slice(0, 1)}{c.lastName.slice(0, 1)}
                              </div>
                              <div>
                                <p className="font-semibold text-foreground">{c.firstName} {c.lastName}</p>
                                <p className="text-[10px] text-muted-foreground">{c.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-6 text-muted-foreground font-medium">{c.phone}</td>
                          <td className="py-3.5 px-6">
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary capitalize">
                              {c.source.replace("-", " ")}
                            </span>
                          </td>
                          <td className="py-3.5 px-6">
                            {c.assignedStaff ? (
                              <span className="text-[10px] font-semibold text-foreground">{c.assignedStaff.name}</span>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            <button onClick={() => viewClientProfile(c.id)} className="text-primary hover:underline font-semibold text-xs cursor-pointer">View File</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  );
                })()}
              </div>
            </div>
          )}

          {currentTab === "clients" && selectedClient && clientProfileLoading ? (
            <div className="py-20 flex justify-center items-center">
              <div className="h-10 w-10 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : currentTab === "clients" && selectedClient ? (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Back Button */}
              <button
                onClick={() => { setSelectedClient(null); setActivityLog([]); }}
                className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-xs font-semibold transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> Back to Client List
              </button>

              {/* Profile Header */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex items-start justify-between flex-wrap gap-4">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center font-bold text-primary text-2xl uppercase">
                      {selectedClient.firstName.slice(0, 1)}{selectedClient.lastName.slice(0, 1)}
                    </div>
                    <div>
                      <h3 className="text-xl font-extrabold text-foreground">{selectedClient.firstName} {selectedClient.lastName}</h3>
                      <p className="text-sm font-mono text-primary font-bold mt-0.5">{selectedClient.fileNumber}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary capitalize">
                        {selectedClient.source.replace("-", " ")}
                      </span>
                    </div>
                  </div>
                  {user?.role === "ADMIN" && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditClientFirstName(selectedClient.firstName || "");
                        setEditClientLastName(selectedClient.lastName || "");
                        setEditClientEmail(selectedClient.email || "");
                        setEditClientPhone(selectedClient.phone || "");
                        setEditClientAddress(selectedClient.address || "");
                        setEditClientPassport(selectedClient.passportNumber || "");
                        setEditClientDob(selectedClient.dateOfBirth ? new Date(selectedClient.dateOfBirth).toISOString().split("T")[0] : "");
                        setEditClientSource(selectedClient.source || "");
                        setEditClientAssignedStaffId(selectedClient.assignedStaffId ? String(selectedClient.assignedStaffId) : "");
                        setEditClientError(null);
                        setIsEditingClient(true);
                      }}
                      className="bg-card border border-border text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-2 text-foreground hover:bg-secondary transition-all cursor-pointer"
                    >
                      <Edit className="h-3.5 w-3.5" /> Edit Profile
                    </button>
                    <button
                      onClick={() => { setDeleteClientError(null); setShowDeleteClientModal(true); }}
                      className="bg-destructive/10 border border-destructive/30 text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-2 text-destructive hover:bg-destructive/20 transition-all cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete Client
                    </button>
                  </div>
                  )}
                </div>
              </div>

              {/* Delete Client Confirmation Modal */}
              {showDeleteClientModal && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-destructive/30 w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-destructive/5">
                      <h4 className="font-bold text-destructive text-sm flex items-center gap-2">
                        <Trash2 className="h-4 w-4" /> Delete Client
                      </h4>
                      <button
                        onClick={() => setShowDeleteClientModal(false)}
                        disabled={deleteClientLoading}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="p-6 space-y-4">
                      <div className="bg-destructive/10 border border-destructive/20 rounded-xl p-4 text-xs text-destructive font-semibold space-y-1">
                        <p>⚠️ This action is permanent and cannot be undone.</p>
                        <p>Deleting this client will also remove all their:</p>
                        <ul className="list-disc list-inside mt-1 space-y-0.5 font-normal text-destructive/80">
                          <li>Applications &amp; stage history</li>
                          <li>Tasks, documents, and payments</li>
                          <li>Activity logs</li>
                        </ul>
                      </div>
                      <p className="text-sm text-foreground font-semibold">
                        Are you sure you want to delete{" "}
                        <span className="text-destructive">{selectedClient.firstName} {selectedClient.lastName}</span>{" "}
                        <span className="font-mono text-xs text-muted-foreground">({selectedClient.fileNumber})</span>?
                      </p>
                      {deleteClientError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {deleteClientError}
                        </div>
                      )}
                      <div className="flex gap-3 justify-end pt-1">
                        <button
                          onClick={() => setShowDeleteClientModal(false)}
                          disabled={deleteClientLoading}
                          className="text-xs font-semibold px-4 py-2 rounded-xl border border-border bg-card hover:bg-secondary transition-all cursor-pointer disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          id="confirm-delete-client-btn"
                          onClick={handleDeleteClient}
                          disabled={deleteClientLoading}
                          className="text-xs font-bold px-4 py-2 rounded-xl bg-destructive text-white hover:bg-destructive/90 transition-all cursor-pointer disabled:opacity-60 flex items-center gap-2"
                        >
                          {deleteClientLoading ? (
                            <>
                              <span className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                              Deleting…
                            </>
                          ) : (
                            <><Trash2 className="h-3.5 w-3.5" /> Yes, Delete Client</>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Edit Client Modal */}
              {isEditingClient && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <Edit className="h-4 w-4 text-primary" /> Edit Client Profile
                      </h4>
                      <button
                        onClick={() => setIsEditingClient(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <form onSubmit={handleUpdateClient} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                      {editClientError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {editClientError}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">First Name *</label>
                          <input
                            type="text"
                            required
                            value={editClientFirstName}
                            onChange={(e) => setEditClientFirstName(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Last Name *</label>
                          <input
                            type="text"
                            required
                            value={editClientLastName}
                            onChange={(e) => setEditClientLastName(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Email *</label>
                          <input
                            type="email"
                            required
                            value={editClientEmail}
                            onChange={(e) => setEditClientEmail(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Phone *</label>
                          <input
                            type="text"
                            required
                            value={editClientPhone}
                            onChange={(e) => setEditClientPhone(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Address</label>
                        <input
                          type="text"
                          value={editClientAddress}
                          onChange={(e) => setEditClientAddress(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Passport Number</label>
                          <input
                            type="text"
                            value={editClientPassport}
                            onChange={(e) => setEditClientPassport(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Date of Birth</label>
                          <input
                            type="date"
                            value={editClientDob}
                            onChange={(e) => setEditClientDob(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Source *</label>
                          <select
                            value={editClientSource}
                            onChange={(e) => setEditClientSource(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="walk-in">Walk-in</option>
                            <option value="phone">Phone</option>
                            <option value="whatsapp">WhatsApp</option>
                            <option value="referral">Referral</option>
                            <option value="website">Website</option>
                            <option value="social-media">Social Media</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Assign Staff</label>
                          <select
                            value={editClientAssignedStaffId}
                            onChange={(e) => setEditClientAssignedStaffId(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="">Unassigned</option>
                            {staffUsers.map((s: any) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="submit"
                          disabled={editClientLoading}
                          className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
                        >
                          {editClientLoading ? (
                            <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                          ) : (
                            <>Save Changes</>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Profile Details Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                {/* Contact Information */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                    <Mail className="h-4 w-4 text-primary" /> Contact Information
                  </h4>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Email</p>
                        <p className="text-xs font-semibold text-foreground">{selectedClient.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Phone</p>
                        <p className="text-xs font-semibold text-foreground">{selectedClient.phone}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Address</p>
                        <p className="text-xs font-semibold text-foreground">{selectedClient.address || "—"}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Personal Details */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                    <UserIcon className="h-4 w-4 text-primary" /> Personal Details
                  </h4>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Globe className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Passport Number</p>
                        <p className="text-xs font-semibold text-foreground">{selectedClient.passportNumber || "—"}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Date of Birth</p>
                        <p className="text-xs font-semibold text-foreground">
                          {selectedClient.dateOfBirth
                            ? new Date(selectedClient.dateOfBirth).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
                            : "—"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Assigned Staff</p>
                        <p className="text-xs font-semibold text-foreground">{selectedClient.assignedStaff?.name || "Unassigned"}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Metadata Footer */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4">Record Details</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-bold">Created By</p>
                    <p className="font-semibold text-foreground">{selectedClient.createdBy?.name || "—"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-bold">Created At</p>
                    <p className="font-semibold text-foreground">
                      {new Date(selectedClient.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-bold">Last Updated</p>
                    <p className="font-semibold text-foreground">
                      {new Date(selectedClient.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase font-bold">Client ID</p>
                    <p className="font-semibold text-foreground font-mono">#{selectedClient.id}</p>
                  </div>
                </div>
              </div>

              {/* Services & Roadmap */}
              <ClientServicesPanel
                clientId={selectedClient.id}
                canAddService={user?.role === "ADMIN"}
                staffUsers={staffUsers}
                defaultStaffId={selectedClient.assignedStaffId}
                onOpenApplication={(applicationId) => { setCurrentTab("applications"); viewApplication(applicationId); }}
                onServiceAdded={() => { fetchApplications(); fetchActivityLog(selectedClient.id); }}
              />

              {/* Activity Timeline */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" /> Recent Activity
                </h4>
                {activityLogLoading ? (
                  <div className="py-8 flex justify-center items-center">
                    <div className="h-6 w-6 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : activityLog.length === 0 ? (
                  <EmptyState
                    icon={<Activity className="h-6 w-6" />}
                    title="No activity yet"
                    description="Actions taken on this client, their applications, tasks, documents, and payments will show up here."
                  />
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {activityLog.map((entry: any) => (
                      <div key={entry.id} className="flex items-start gap-3 p-3 bg-muted/20 rounded-xl">
                        <div className="h-2 w-2 rounded-full bg-primary mt-1.5 flex-shrink-0"></div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">{entry.description}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {entry.actor?.name || "Unknown"} · {new Date(entry.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Client Tasks */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-primary" /> Tasks
                </h4>
                {tasks.filter((t: any) => t.clientId === selectedClient.id).length === 0 ? (
                  <EmptyState
                    icon={<CheckSquare className="h-6 w-6" />}
                    title="No tasks for this client"
                    description="Tasks assigned for this client will appear here."
                  />
                ) : (
                  <div className="space-y-2">
                    {tasks.filter((t: any) => t.clientId === selectedClient.id).map((t: any) => (
                      <div key={t.id} className="flex items-center justify-between p-3 rounded-xl border border-border/60 hover:border-primary/50 transition-colors bg-muted/10">
                        <div>
                          <p className="text-xs font-bold text-foreground">{t.title}</p>
                          <div className="flex items-center gap-3 mt-0.5">
                            <span className="text-[10px] text-muted-foreground">{t.assignee?.name || "Unassigned"}</span>
                            {t.stage && (
                              <span className="text-[10px] text-muted-foreground">{STAGE_LABELS[t.stage as keyof typeof STAGE_LABELS] || t.stage}</span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            t.priority === "URGENT" ? "bg-red-500/10 text-red-600" :
                            t.priority === "HIGH" ? "bg-orange-500/10 text-orange-600" :
                            "bg-blue-500/10 text-blue-600"
                          }`}>{t.priority}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            t.status === "DONE" ? "bg-green-500/10 text-green-600" :
                            t.status === "IN_PROGRESS" ? "bg-blue-500/10 text-blue-600" :
                            t.status === "WAITING" ? "bg-yellow-500/10 text-yellow-600" :
                            "bg-muted text-muted-foreground"
                          }`}>{t.status.replace(/_/g, " ")}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Client Payments */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-primary" /> Payments
                </h4>
                {payments.filter((p: any) => p.clientId === selectedClient.id).length === 0 ? (
                  <EmptyState
                    icon={<CreditCard className="h-6 w-6" />}
                    title="No payments recorded for this client"
                    description="Invoices and payments recorded for this client will appear here."
                  />
                ) : (
                  <>
                    <div className="space-y-2 mb-4">
                      {payments.filter((p: any) => p.clientId === selectedClient.id).map((p: any) => (
                        <div key={p.id} className="flex items-center justify-between p-3 rounded-xl border border-border/60 hover:border-primary/50 transition-colors bg-muted/10">
                          <div>
                            <p className="text-xs font-bold text-foreground font-mono">{p.invoiceNumber}</p>
                            <p className="text-[10px] text-muted-foreground">{formatAmount(p.amount, p.currency)} · {p.method || "No method"}</p>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${paymentStatusClass(p.status)}`}>{PAYMENT_STATUS_LABELS[p.status] || p.status}</span>
                        </div>
                      ))}
                    </div>
                    {outstandingByCurrency(payments.filter((p: any) => p.clientId === selectedClient.id)).length > 0 && (
                      <div className="border-t border-border pt-3 flex flex-wrap gap-x-4 gap-y-1">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase">Outstanding:</span>
                        {outstandingByCurrency(payments.filter((p: any) => p.clientId === selectedClient.id)).map((o) => (
                          <span key={o.currency} className="text-xs font-bold text-foreground">{formatAmount(o.total, o.currency)}</span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : null}

          {currentTab === "applications" && !selectedApplication && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex justify-between items-center flex-wrap gap-4">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Applications</h3>
                  <p className="text-xs text-muted-foreground">Track visa and travel service applications linked to client files.</p>
                </div>
                {user?.role === "ADMIN" && (
                <button
                  onClick={() => {
                    setIsAddAppOpen(true);
                    setAddAppError(null);
                    setAddAppSuccess(null);
                  }}
                  className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> New Application
                </button>
                )}
              </div>

              {/* New Application Modal */}
              {isAddAppOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" /> New Application
                      </h4>
                      <button
                        onClick={() => setIsAddAppOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <form onSubmit={handleCreateApplication} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                      {addAppError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {addAppError}
                        </div>
                      )}
                      {addAppSuccess && (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600">
                          {addAppSuccess}
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Client *</label>
                        <select
                          required
                          value={newAppClientId}
                          onChange={(e) => setNewAppClientId(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        >
                          <option value="">Select a client...</option>
                          {clients.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.fileNumber} — {c.firstName} {c.lastName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Service Type *</label>
                        <Dropdown
                          value={newAppServiceType}
                          onChange={(id) => {
                            const currentCategory = selectedNewAppService?.category;
                            const nextCategory = serviceTypes.find((service) => String(service.id) === id)?.category;
                            if (currentCategory !== nextCategory) setNewAppDestination("");
                            setNewAppServiceType(id);
                          }}
                          options={serviceTypeOptions}
                          placeholder="Select a service..."
                        />
                        {serviceTypes.find((st: any) => String(st.id) === newAppServiceType) && (
                          <div className="mt-2 p-3 bg-muted/20 border border-border rounded-xl">
                            <p className="text-[10px] font-bold uppercase text-muted-foreground mb-1.5">This client will follow this route</p>
                            <RoutePreview route={serviceTypes.find((st: any) => String(st.id) === newAppServiceType).route} />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">
                            Destination Country{selectedNewAppService && isVisaService(selectedNewAppService.name, selectedNewAppService.category) ? "" : " *"}
                          </label>
                          {selectedNewAppService && isVisaService(selectedNewAppService.name, selectedNewAppService.category) ? (
                            <VisaCountrySelect
                              value={newAppDestination}
                              onChange={setNewAppDestination}
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                              required={false}
                            />
                          ) : (
                            <input
                              type="text"
                              required
                              value={newAppDestination}
                              onChange={(e) => setNewAppDestination(e.target.value)}
                              placeholder="United Kingdom"
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            />
                          )}
                          {selectedNewAppService && isVisaService(selectedNewAppService.name, selectedNewAppService.category) && (
                            <p className="text-[10px] text-muted-foreground">You can assign this after starting the visa service.</p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Travel Purpose *</label>
                          <select
                            required
                            value={newAppPurpose}
                            onChange={(e) => setNewAppPurpose(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="">Select purpose...</option>
                            <option value="Tourism">Tourism</option>
                            <option value="Business">Business</option>
                            <option value="Study">Study</option>
                            <option value="Work">Work</option>
                            <option value="Family Visit">Family Visit</option>
                            <option value="Medical">Medical</option>
                            <option value="Transit">Transit</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Expected Travel Date</label>
                          <input
                            type="date"
                            value={newAppTravelDate}
                            onChange={(e) => setNewAppTravelDate(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Assign Staff</label>
                          <select
                            value={newAppStaffId}
                            onChange={(e) => setNewAppStaffId(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="">Unassigned</option>
                            {staffUsers.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.role})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={addAppLoading}
                        className="w-full bg-primary text-primary-foreground font-semibold rounded-xl py-2.5 text-xs hover:opacity-95 shadow-md shadow-primary/10 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {addAppLoading ? (
                          <div className="h-4 w-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          "Create Application"
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* Application Filters */}
              <div className="flex items-center gap-3 flex-wrap">
                <select
                  value={appFilterStatus}
                  onChange={(e) => setAppFilterStatus(e.target.value)}
                  className="bg-card border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                >
                  <option value="all">All Applications</option>
                  <option value="ACTIVE">Active (Not Complete)</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REFUSED">Refused</option>
                  <option value="WITHDRAWN">Withdrawn</option>
                  <option value="PENDING_ACTION">Pending Action</option>
                </select>
                {appFilterStatus !== "all" && (
                  <button onClick={() => setAppFilterStatus("all")} className="text-[10px] text-muted-foreground hover:text-foreground font-semibold underline cursor-pointer">Clear filter</button>
                )}
                <span className="text-[10px] text-muted-foreground ml-auto">
                  {applications.filter((a: any) => { if (appFilterStatus === "all") return true; if (appFilterStatus === "ACTIVE") return a.status !== "COMPLETED" && a.decisionStatus !== "APPROVED" && a.decisionStatus !== "REFUSED"; if (appFilterStatus === "APPROVED") return a.decisionStatus === "APPROVED"; if (appFilterStatus === "REFUSED") return a.decisionStatus === "REFUSED"; if (appFilterStatus === "WITHDRAWN") return a.decisionStatus === "WITHDRAWN"; if (appFilterStatus === "PENDING_ACTION") return a.decisionStatus === "PENDING_ACTION"; return true; }).length} shown of {applications.length} total
                </span>
              </div>

              {/* Applications Table */}
              <div className="bg-card border border-border rounded-2xl overflow-x-auto shadow-sm">
                {applicationsLoading ? (
                  <div className="py-12 flex justify-center items-center">
                    <div className="h-8 w-8 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : (applications.filter((a: any) => { if (appFilterStatus === "all") return true; if (appFilterStatus === "ACTIVE") return a.status !== "COMPLETED" && a.decisionStatus !== "APPROVED" && a.decisionStatus !== "REFUSED"; if (appFilterStatus === "APPROVED") return a.decisionStatus === "APPROVED"; if (appFilterStatus === "REFUSED") return a.decisionStatus === "REFUSED"; if (appFilterStatus === "WITHDRAWN") return a.decisionStatus === "WITHDRAWN"; if (appFilterStatus === "PENDING_ACTION") return a.decisionStatus === "PENDING_ACTION"; return true; }).length === 0) ? (
                  <div className="py-12 flex flex-col items-center justify-center text-muted-foreground">
                    <FileText className="h-10 w-10 mb-3 opacity-40" />
                    <p className="text-sm font-semibold">No applications yet</p>
                    <p className="text-xs mt-1">Click "New Application" to create the first application.</p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/25 text-muted-foreground text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-3.5 px-6">Client</th>
                        <th className="py-3.5 px-6">Service Type</th>
                        <th className="py-3.5 px-6">Destination</th>
                        <th className="py-3.5 px-6">Stage</th>
                        <th className="py-3.5 px-6">Status</th>
                        <th className="py-3.5 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 text-xs">
                      {applications.filter((a: any) => {
                    if (appFilterStatus === "all") return true;
                    if (appFilterStatus === "ACTIVE") return a.status !== "COMPLETED" && a.decisionStatus !== "APPROVED" && a.decisionStatus !== "REFUSED";
                    if (appFilterStatus === "APPROVED") return a.decisionStatus === "APPROVED";
                    if (appFilterStatus === "REFUSED") return a.decisionStatus === "REFUSED";
                    if (appFilterStatus === "WITHDRAWN") return a.decisionStatus === "WITHDRAWN";
                    if (appFilterStatus === "PENDING_ACTION") return a.decisionStatus === "PENDING_ACTION";
                    return true;
                  }).map((app: any) => (
                        <tr key={app.id} className="hover:bg-muted/10 transition-colors">
                          <td className="py-3.5 px-6">
                            <div>
                              <p className="font-semibold text-foreground">{app.client?.firstName} {app.client?.lastName}</p>
                              <p className="text-[10px] text-muted-foreground font-mono">{app.client?.fileNumber}</p>
                            </div>
                          </td>
                          <td className="py-3.5 px-6 font-semibold text-foreground">{app.serviceType}</td>
                          <td className="py-3.5 px-6 text-muted-foreground">{app.destinationCountry || "Country not assigned"}</td>
                          <td className="py-3.5 px-6">
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary">
                              {app.currentStage.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="py-3.5 px-6">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              app.status === "COMPLETED" ? "bg-green-500/10 text-green-600" :
                              app.status === "IN_PROGRESS" ? "bg-blue-500/10 text-blue-600" :
                              app.status === "BLOCKED" ? "bg-red-500/10 text-red-600" :
                              "bg-muted text-muted-foreground"
                            }`}>
                              {app.status.replace(/_/g, " ")}
                            </span>
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            <button onClick={() => viewApplication(app.id)} className="text-primary hover:underline font-semibold text-xs cursor-pointer">View</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {currentTab === "applications" && selectedApplication && applicationDetailLoading ? (
            <div className="py-20 flex justify-center items-center">
              <div className="h-10 w-10 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : currentTab === "applications" && selectedApplication ? (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Back Button */}
              <button
                onClick={() => { setSelectedApplication(null); setStageHistory([]); setStageActionError(null); }}
                className="flex items-center gap-2 text-muted-foreground hover:text-foreground text-xs font-semibold transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> Back to Applications
              </button>

              {/* Header */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex items-start justify-between flex-wrap gap-4">
                  <div>
                    <h3 className="text-xl font-extrabold text-foreground">
                      {selectedApplication.client?.firstName} {selectedApplication.client?.lastName}
                    </h3>
                    <p className="text-sm font-mono text-primary font-bold mt-0.5">{selectedApplication.client?.fileNumber}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Stage {selectedApplication.phase ?? 1}: {selectedApplication.serviceType} · {selectedApplication.destinationCountry || "Country not assigned"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary">
                      {STAGE_LABELS[selectedApplication.currentStage as keyof typeof STAGE_LABELS] || selectedApplication.currentStage.replace(/_/g, " ")}
                    </span>
                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      selectedApplication.status === "COMPLETED" ? "bg-green-500/10 text-green-600" :
                      selectedApplication.status === "IN_PROGRESS" ? "bg-blue-500/10 text-blue-600" :
                      selectedApplication.status === "BLOCKED" ? "bg-red-500/10 text-red-600" :
                      "bg-muted text-muted-foreground"
                    }`}>
                      {selectedApplication.status.replace(/_/g, " ")}
                    </span>
                    {selectedApplication.decisionStatus && (
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        selectedApplication.decisionStatus === "APPROVED" ? "bg-green-500/10 text-green-600" :
                        selectedApplication.decisionStatus === "REFUSED" ? "bg-red-500/10 text-red-600" :
                        "bg-muted text-muted-foreground"
                      }`}>
                        {selectedApplication.decisionStatus.replace(/_/g, " ")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions Row */}
              <div className="flex items-center gap-2">{user?.role === "ADMIN" && (
                <button onClick={() => setShowDeleteAppModal(true)} className="text-[10px] font-bold px-3 py-1.5 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer flex items-center gap-1">
                  <Trash2 className="h-3 w-3" /> Delete Application
                </button>
              )}</div>

              {stageActionError && (
                <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                  {stageActionError}
                </div>
              )}

              {/* Service Roadmap */}
              {isVisaService(selectedApplication.serviceType, selectedApplication.serviceTypeRef?.category) &&
              !selectedApplication.destinationCountry.trim() ? (
                <VisaCountryAssignment
                  key={selectedApplication.id}
                  applicationId={selectedApplication.id}
                  onAssigned={handleVisaCountryAssigned}
                />
              ) : isCanadaVisaApplication(
                selectedApplication.serviceType,
                selectedApplication.serviceTypeRef?.category,
                selectedApplication.destinationCountry
              ) ? (
                <CanadaVisaTracker
                  progress={selectedApplication.stageData?.canadaVisaProgress}
                  editable={Boolean(user)}
                  onSave={handleSaveCanadaVisaProgress}
                />
              ) : (
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                    <Workflow className="h-4 w-4 text-primary" /> {selectedApplication.serviceType} Roadmap
                  </h4>
                  {!selectedApplication.workflowRoute && (
                    <p className="text-[11px] text-amber-700 bg-amber-500/10 rounded-lg px-3 py-2 mb-4">
                      This application is on the old 15-stage route.{user?.role === "ADMIN" ? " To put it on one of the services, use \"Move to a service\" in the Services & Progress card on the client's profile." : ""}
                    </p>
                  )}
                  <ServiceRoadmap
                    route={routeForApplication(selectedApplication)}
                    currentStage={selectedApplication.currentStage}
                    status={selectedApplication.status}
                    decisionStatus={selectedApplication.decisionStatus}
                    history={currentRouteHistory(stageHistory.filter((h: any) => (h.phase ?? 1) === (selectedApplication.phase ?? 1)))}
                  />
                </div>
              )}

              {/* Application Details Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" /> Application Details
                  </h4>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Globe className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Travel Purpose</p>
                        <p className="text-xs font-semibold text-foreground">{selectedApplication.travelPurpose}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Expected Travel Date</p>
                        <p className="text-xs font-semibold text-foreground">
                          {selectedApplication.expectedTravelDate
                            ? new Date(selectedApplication.expectedTravelDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
                            : "—"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 bg-muted/20 rounded-xl">
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Assigned Staff</p>
                        <p className="text-xs font-semibold text-foreground">{selectedApplication.assignedStaff?.name || "Unassigned"}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stage Movement / Decision Actions */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                    <Workflow className="h-4 w-4 text-primary" /> Move Stage
                  </h4>
                  {!canTransitionApplication(selectedApplication) ? (
                    <p className="text-xs text-muted-foreground">You do not have permission to move this application.</p>
                  ) : selectedApplication.status === "ARCHIVED" ? (
                    <p className="text-xs text-muted-foreground">This application is archived. Restore it from the Pipeline archive to move it.</p>
                  ) : selectedApplication.currentStage === "DECISION" && !canTransitionApplication(selectedApplication, stageForDecision("APPROVED", routeForApplication(selectedApplication)) || "") ? (
                    <p className="text-xs text-muted-foreground">An admin records the decision for this application.</p>
                  ) : selectedApplication.currentStage === "DECISION" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        disabled={stageActionLoading}
                        onClick={() => moveApplicationStage(selectedApplication.id, stageForDecision("APPROVED", routeForApplication(selectedApplication)) || "FLIGHT_BOOKING", "APPROVED")}
                        className="bg-green-500/10 text-green-600 text-xs font-bold px-3 py-2.5 rounded-xl hover:bg-green-500/20 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {decisionActionLabel(routeForApplication(selectedApplication), "APPROVED")}
                      </button>
                      <button
                        disabled={stageActionLoading}
                        onClick={() => moveApplicationStage(selectedApplication.id, stageForDecision("REFUSED", routeForApplication(selectedApplication)) || "VISA_REFUSED_PATH", "REFUSED")}
                        className="bg-red-500/10 text-red-600 text-xs font-bold px-3 py-2.5 rounded-xl hover:bg-red-500/20 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {decisionActionLabel(routeForApplication(selectedApplication), "REFUSED")}
                      </button>
                      <button
                        disabled={stageActionLoading}
                        onClick={() => moveApplicationStage(selectedApplication.id, "DECISION", "WITHDRAWN")}
                        className="bg-muted text-muted-foreground text-xs font-bold px-3 py-2.5 rounded-xl hover:bg-secondary transition-all cursor-pointer disabled:opacity-50"
                      >
                        Mark Withdrawn
                      </button>
                      <button
                        disabled={stageActionLoading}
                        onClick={() => moveApplicationStage(selectedApplication.id, "DECISION", "PENDING_ACTION")}
                        className="bg-blue-500/10 text-blue-600 text-xs font-bold px-3 py-2.5 rounded-xl hover:bg-blue-500/20 transition-all cursor-pointer disabled:opacity-50"
                      >
                        Pending Action
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {getAllowedNextStages(selectedApplication.currentStage, routeForApplication(selectedApplication))
                        .filter((stage) => canTransitionApplication(selectedApplication, stage))
                        .map((stage) => (
                        <button
                          key={stage}
                          disabled={stageActionLoading}
                          onClick={() => moveApplicationStage(selectedApplication.id, stage)}
                          className="bg-primary text-primary-foreground text-xs font-bold px-3 py-2.5 rounded-xl shadow-md shadow-primary/10 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
                        >
                          Move to {stageLabel(stage, routeForApplication(selectedApplication))}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Stage History Timeline */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" /> Stage History
                </h4>
                {stageHistoryLoading ? (
                  <div className="py-8 flex justify-center items-center">
                    <div className="h-6 w-6 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : stageHistory.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No stage changes recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {stageHistory.map((h: any) => (
                      <div key={h.id} className="flex items-start gap-3 p-3 bg-muted/20 rounded-xl">
                        <div className="h-2 w-2 rounded-full bg-primary mt-1.5 flex-shrink-0"></div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">
                            {h.fromStage
                              ? `${STAGE_LABELS[h.fromStage as keyof typeof STAGE_LABELS] || h.fromStage} → ${STAGE_LABELS[h.toStage as keyof typeof STAGE_LABELS] || h.toStage}`
                              : `Started at ${STAGE_LABELS[h.toStage as keyof typeof STAGE_LABELS] || h.toStage}`}
                          </p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {h.changedBy?.name || "Unknown"} · {new Date(h.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Stage Notes */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" /> Stage Notes
                </h4>
                {stageHistory.filter((h: any) => h.note).map((h: any) => (
                  <div key={"note-" + h.id} className="flex items-start gap-3 p-3 bg-muted/20 rounded-xl mb-2">
                    <div className="h-2 w-2 rounded-full bg-primary mt-1.5 flex-shrink-0"></div>
                    <div>
                      <p className="text-xs text-foreground">{h.note}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{h.changedBy?.name || "Unknown"} · {new Date(h.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                    </div>
                  </div>
                ))}
                {stageHistory.filter((h: any) => h.note).length === 0 && (
                  <p className="text-xs text-muted-foreground">No notes yet for this application.</p>
                )}
                <div className="flex gap-2 mt-3">
                  <input type="text" value={stageNote} onChange={(e) => setStageNote(e.target.value)} placeholder="Add a note (e.g., flight details, booking references, briefing notes)..." className="flex-1 bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground" />
                  <button onClick={handleSaveStageNote} disabled={stageNoteSaving || !stageNote.trim()} className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2 rounded-xl shadow-sm hover:opacity-90 transition-all cursor-pointer disabled:opacity-50 flex-shrink-0">
                    {stageNoteSaving ? "Saving..." : "Save Note"}
                  </button>
                </div>
              </div>

              {/* Stage Information (Flight, Briefing, Travels, Follow-up) */}
              {(["FLIGHT_BOOKING", "PRE_DEPARTURE_BRIEFING", "CLIENT_TRAVELS", "FOLLOW_UP"] as string[]).includes(selectedApplication.currentStage) && (
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-primary" /> Stage Information
                  </h4>
                  {(() => {
                    const current = stageDataForm || selectedApplication.stageData || {};
                    const stage = selectedApplication.currentStage;

                    // Helper to update a single field and auto-save
                    const updateField = (key: string, value: any) => {
                      const next = { ...current, [key]: value };
                      if (stageDataForm) { setStageDataForm(next); } else { setStageDataForm(Object.keys(current).length ? next : next); }
                    };

                    if (stage === "FLIGHT_BOOKING") {
                      return (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">Airline</label>
                              <input type="text" value={current.airline || ""} onChange={(e) => updateField("airline", e.target.value)} placeholder="e.g. British Airways" className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground" />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">Flight Number</label>
                              <input type="text" value={current.flightNumber || ""} onChange={(e) => updateField("flightNumber", e.target.value)} placeholder="e.g. BA249" className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground" />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">Departure Date</label>
                              <input type="date" value={current.departureDate || ""} onChange={(e) => updateField("departureDate", e.target.value)} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground" />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">Arrival Date</label>
                              <input type="date" value={current.arrivalDate || ""} onChange={(e) => updateField("arrivalDate", e.target.value)} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground" />
                            </div>
                          </div>
                          <button onClick={handleSaveStageData} disabled={stageDataSaving} className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2 rounded-xl shadow-sm hover:opacity-90 transition-all cursor-pointer disabled:opacity-50">
                            {stageDataSaving ? "Saving..." : "Save Flight Details"}
                          </button>
                        </div>
                      );
                    }
                    if (stage === "PRE_DEPARTURE_BRIEFING") {
                      return (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">Briefing Date</label>
                              <input type="date" value={current.briefingDate || ""} onChange={(e) => updateField("briefingDate", e.target.value)} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground" />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-muted-foreground uppercase">Conducted By</label>
                              <input type="text" value={current.conductedBy || ""} onChange={(e) => updateField("conductedBy", e.target.value)} placeholder="Staff name" className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground" />
                            </div>
                          </div>
                          <label className="flex items-center gap-2 text-xs text-foreground font-semibold cursor-pointer">
                            <input type="checkbox" checked={!!current.docsReady} onChange={(e) => updateField("docsReady", e.target.checked)} className="h-4 w-4 rounded border-border accent-primary" />
                            All travel documents printed and confirmed
                          </label>
                          <button onClick={handleSaveStageData} disabled={stageDataSaving} className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2 rounded-xl shadow-sm hover:opacity-90 transition-all cursor-pointer disabled:opacity-50">
                            {stageDataSaving ? "Saving..." : "Save Briefing Info"}
                          </button>
                        </div>
                      );
                    }
                    if (stage === "CLIENT_TRAVELS") {
                      return (
                        <div className="space-y-3">
                          <label className="flex items-center gap-2 text-xs text-foreground font-semibold cursor-pointer">
                            <input type="checkbox" checked={!!current.departed} onChange={(e) => updateField("departed", e.target.checked)} className="h-4 w-4 rounded border-border accent-primary" />
                            Client has departed
                          </label>
                          <label className="flex items-center gap-2 text-xs text-foreground font-semibold cursor-pointer">
                            <input type="checkbox" checked={!!current.arrived} onChange={(e) => updateField("arrived", e.target.checked)} className="h-4 w-4 rounded border-border accent-primary" />
                            Client has arrived safely
                          </label>
                          <button onClick={handleSaveStageData} disabled={stageDataSaving} className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2 rounded-xl shadow-sm hover:opacity-90 transition-all cursor-pointer disabled:opacity-50">
                            {stageDataSaving ? "Saving..." : "Save Travel Status"}
                          </button>
                        </div>
                      );
                    }
                    if (stage === "FOLLOW_UP") {
                      return (
                        <div className="space-y-3">
                          <label className="flex items-center gap-2 text-xs text-foreground font-semibold cursor-pointer">
                            <input type="checkbox" checked={!!current.testimonialReceived} onChange={(e) => updateField("testimonialReceived", e.target.checked)} className="h-4 w-4 rounded border-border accent-primary" />
                            Testimonial received
                          </label>
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-semibold text-muted-foreground uppercase w-24">Referral Count</label>
                            <input type="number" min="0" value={current.referralCount || 0} onChange={(e) => updateField("referralCount", Number(e.target.value))} className="w-16 bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground" />
                          </div>
                          <button onClick={handleSaveStageData} disabled={stageDataSaving} className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2 rounded-xl shadow-sm hover:opacity-90 transition-all cursor-pointer disabled:opacity-50">
                            {stageDataSaving ? "Saving..." : "Save Follow-up"}
                          </button>
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}

              {/* Required Documents Checklist */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-primary" /> Required Documents Checklist
                </h4>
                {(() => {
                  const uploadedDocs = documents.filter(
                    (d: any) => d.applicationId === selectedApplication.id || d.clientId === selectedApplication.client?.id
                  );
                  const requirements = appDocRequirements;
                  const usingAppSpecific = requirements.length > 0;
                  const items = usingAppSpecific
                    ? requirements.map((r: any) => ({ ...r.documentTemplate, requirementId: r.id, isRequired: r.isRequired, key: r.id }))
                    : documentTemplates
                        .filter((tpl: any) => !tpl.serviceType || tpl.serviceType === selectedApplication.serviceType)
                        .map((tpl: any) => ({ ...tpl, requirementId: tpl.id, key: "global-" + tpl.id }));
                  
                  return items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No document templates configured for this service type. Add templates in the Documents tab.</p>
                  ) : (
                    <div className="space-y-2">
                      {items.map((item: any) => {
                        const uploaded = uploadedDocs.find((d: any) => d.documentType === item.name);
                        return (
                          <div key={item.key} className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-muted/10">
                            <div className="flex items-center gap-3">
                              <FileText className="h-4 w-4 text-muted-foreground" />
                              <div>
                                <p className="text-xs font-semibold text-foreground">{item.name}</p>
                                <p className="text-[10px] text-muted-foreground">
                                  {item.isRequired ? "Required" : "Optional"}
                                  {item.serviceType && <> · {item.serviceType}</>}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                uploaded
                                  ? uploaded.status === "VERIFIED"
                                    ? "bg-green-500/10 text-green-600"
                                    : "bg-yellow-500/10 text-yellow-600"
                                  : "bg-muted/60 text-muted-foreground"
                              }`}>
                                {uploaded ? uploaded.status.replace(/_/g, " ") : "Not Uploaded"}
                              </span>
                              {usingAppSpecific && (
                                <button onClick={() => handleRemoveRequirement(item.requirementId)} className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer">✕</button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {usingAppSpecific && (
                        <div className="pt-2">
                          {showAddRequirement ? (
                            <div className="flex items-center gap-2">
                              <select
                                onChange={(e) => { if (e.target.value) handleAddRequirement(Number(e.target.value)); }}
                                disabled={addReqLoading}
                                className="flex-1 bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground disabled:opacity-50"
                              >
                                <option value="">Select template to add...</option>
                                {documentTemplates
                                  .filter((tpl: any) => (!tpl.serviceType || tpl.serviceType === selectedApplication.serviceType) && !requirements.some((r: any) => r.documentTemplate.id === tpl.id))
                                  .map((tpl: any) => (
                                    <option key={tpl.id} value={tpl.id}>{tpl.name}</option>
                                  ))}
                              </select>
                              <button onClick={() => setShowAddRequirement(false)} className="text-[10px] text-muted-foreground hover:text-foreground font-semibold cursor-pointer">Cancel</button>
                            </div>
                          ) : (
                            <button onClick={() => setShowAddRequirement(true)} className="text-[10px] font-bold text-primary hover:underline cursor-pointer flex items-center gap-1">
                              <Plus className="h-3 w-3" /> Add Requirement
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Application Payments */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-primary" /> Payments
                </h4>
                {(() => {
                  const appPayments = payments.filter((p: any) => p.applicationId === selectedApplication.id || (p.clientId === selectedApplication.client?.id && !p.applicationId));
                  return appPayments.length === 0 ? (
                    <EmptyState
                      icon={<CreditCard className="h-6 w-6" />}
                      title="No payments recorded for this application"
                      description="Invoices and payments tied to this application will appear here."
                    />
                  ) : (
                    <>
                      <div className="space-y-2 mb-4">
                        {appPayments.map((p: any) => (
                        <div key={p.id} className="flex items-center justify-between p-3 rounded-xl border border-border/60 hover:border-primary/50 transition-colors bg-muted/10">
                          <div>
                            <p className="text-xs font-bold text-foreground font-mono">{p.invoiceNumber}</p>
                            <p className="text-[10px] text-muted-foreground">{formatAmount(p.amount, p.currency)} · {p.method || "No method"}</p>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${paymentStatusClass(p.status)}`}>{PAYMENT_STATUS_LABELS[p.status] || p.status}</span>
                        </div>
                      ))}
                    </div>
                    {outstandingByCurrency(appPayments).length > 0 && (
                      <div className="border-t border-border pt-3 flex flex-wrap gap-x-4 gap-y-1">
                        <span className="text-[10px] font-bold text-muted-foreground uppercase">Outstanding:</span>
                        {outstandingByCurrency(appPayments).map((o) => (
                          <span key={o.currency} className="text-xs font-bold text-foreground">{formatAmount(o.total, o.currency)}</span>
                        ))}
                      </div>
                    )}
                  </>
                )})()}
              </div>

              {/* Quality Review */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" /> Quality Review
                  </h4>
                  <button
                    onClick={() => {
                      setNewReviewApplicationId(selectedApplication.id);
                      setNewReviewNotes("");
                      setReviewError(null);
                      setIsRequestReviewOpen(true);
                    }}
                    className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm hover:opacity-90 cursor-pointer"
                  >
                    Request Review
                  </button>
                </div>
                {qualityReviewsLoading ? (
                  <div className="py-8 flex justify-center"><div className="h-6 w-6 border-3 border-primary border-t-transparent rounded-full animate-spin"></div></div>
                ) : qualityReviews.length === 0 ? (
                  <EmptyState
                    icon={<FileCheck2 className="h-6 w-6" />}
                    title="No quality reviews requested yet"
                    description="Once a review is requested for this application, it will show up here."
                  />
                ) : (
                  <div className="space-y-2">
                    {qualityReviews.map((r: any) => (
                      <div key={r.id} className="flex items-start justify-between p-3 rounded-xl border border-border/60 bg-muted/10">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                              r.decision === "APPROVED" ? "bg-green-500/10 text-green-600" :
                              r.decision === "REJECTED" ? "bg-red-500/10 text-red-500" :
                              r.decision === "CORRECTIONS_REQUESTED" ? "bg-orange-500/10 text-orange-600" :
                              "bg-yellow-500/10 text-yellow-600"
                            }`}>
                              {r.decision || "PENDING"}
                            </span>
                            <span className="text-[10px] text-muted-foreground">{r.reviewer?.name}</span>
                          </div>
                          {r.notes && <p className="text-xs text-foreground">{r.notes}</p>}
                          {r.attachmentFileName && r.attachmentUrl && (
                            <div className="flex items-center gap-2 mt-2">
                              <span className="text-[10px] text-muted-foreground truncate max-w-[160px]">{r.attachmentFileName}</span>
                              <a href={`/api/quality-reviews/${r.id}/attachment`} target="_blank" rel="noopener noreferrer" className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 cursor-pointer no-underline">View</a>
                              <a href={`/api/quality-reviews/${r.id}/attachment`} download={r.attachmentFileName} className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer no-underline">Download</a>
                            </div>
                          )}
                          <p className="text-[9px] text-muted-foreground mt-1">{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>
                        </div>
                        {user?.role === "ADMIN" && !r.decision && (
                          <div className="flex items-center gap-1 ml-4 flex-shrink-0">
                            <button
                              disabled={reviewDecisionLoading === r.id}
                              onClick={() => handleDecideReview(r.id, "APPROVED")}
                              className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 hover:bg-green-500/20 cursor-pointer disabled:opacity-50"
                            >
                              ✓ Approve
                            </button>
                            <button
                              disabled={reviewDecisionLoading === r.id}
                              onClick={() => { setReviewDecisionId(r.id); setReviewDecisionAction("CORRECTIONS_REQUESTED"); setReviewDecisionNotes(""); }}
                              className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 hover:bg-orange-500/20 cursor-pointer disabled:opacity-50"
                            >
                              Request Fixes
                            </button>
                            <button
                              disabled={reviewDecisionLoading === r.id}
                              onClick={() => { setReviewDecisionId(r.id); setReviewDecisionAction("REJECTED"); setReviewDecisionNotes(""); }}
                              className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer disabled:opacity-50"
                            >
                              ✕ Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Submission Details */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                    <Send className="h-4 w-4 text-primary" /> Submission Details
                  </h4>
                  <button
                    onClick={() => {
                      setSubmissionAppId(selectedApplication.id);
                      setSubmissionForm(submission ? {
                        referenceNumber: submission.referenceNumber || "",
                        submittedAt: submission.submittedAt ? new Date(submission.submittedAt).toISOString().slice(0, 16) : "",
                        biometricsAt: submission.biometricsAt ? new Date(submission.biometricsAt).toISOString().slice(0, 16) : "",
                        portal: submission.portal || "",
                        notes: submission.notes || "",
                      } : { referenceNumber: "", submittedAt: "", biometricsAt: "", portal: "", notes: "" });
                      setIsSubmissionOpen(true);
                    }}
                    className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm hover:opacity-90 cursor-pointer"
                  >
                    {submission ? "Edit" : "Record"} Submission
                  </button>
                </div>
                {submission ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-muted/20 rounded-xl">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">Reference Number</p>
                      <p className="text-xs font-semibold text-foreground font-mono">{submission.referenceNumber || "—"}</p>
                    </div>
                    <div className="p-3 bg-muted/20 rounded-xl">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">Submission Date</p>
                      <p className="text-xs font-semibold text-foreground">{submission.submittedAt ? new Date(submission.submittedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</p>
                    </div>
                    <div className="p-3 bg-muted/20 rounded-xl">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">Biometrics Date</p>
                      <p className="text-xs font-semibold text-foreground">{submission.biometricsAt ? new Date(submission.biometricsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</p>
                    </div>
                    <div className="p-3 bg-muted/20 rounded-xl">
                      <p className="text-[10px] text-muted-foreground uppercase font-bold">Portal</p>
                      <p className="text-xs font-semibold text-foreground">{submission.portal || "—"}</p>
                    </div>
                    {submission.notes && (
                      <div className="p-3 bg-muted/20 rounded-xl col-span-2">
                        <p className="text-[10px] text-muted-foreground uppercase font-bold">Notes</p>
                        <p className="text-xs text-foreground">{submission.notes}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <EmptyState
                    icon={<Send className="h-6 w-6" />}
                    title="No submission details recorded yet"
                    description="Once this application is submitted, its reference and portal details will show up here."
                  />
                )}
              </div>

              {/* Tracking Updates */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4 flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-primary" /> Application Tracking
                </h4>
                <form onSubmit={handleAddTracking} className="flex flex-wrap gap-2 mb-4">
                  <select
                    required
                    value={newTrackingStatus}
                    onChange={(e) => setNewTrackingStatus(e.target.value)}
                    className="bg-muted/20 border border-border rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                  >
                    <option value="">Add status...</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="UNDER_REVIEW">Under Review</option>
                    <option value="ADDITIONAL_INFO_REQUESTED">Info Requested</option>
                    <option value="DECISION_MADE">Decision Made</option>
                    <option value="PASSPORT_READY">Passport Ready</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                  <input
                    type="text"
                    value={newTrackingMessage}
                    onChange={(e) => setNewTrackingMessage(e.target.value)}
                    placeholder="Optional note..."
                    className="flex-1 min-w-[180px] bg-muted/20 border border-border rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                  />
                  <input
                    type="url"
                    value={newTrackingUrl}
                    onChange={(e) => setNewTrackingUrl(e.target.value)}
                    placeholder="Reference URL (optional)..."
                    className="flex-1 min-w-[150px] bg-muted/20 border border-border rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary text-foreground"
                  />
                  <button
                    type="submit"
                    disabled={addTrackingLoading}
                    className="bg-primary text-primary-foreground text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    {addTrackingLoading ? "..." : "Add"}
                  </button>
                </form>
                {trackingUpdates.length === 0 ? (
                  <EmptyState
                    icon={<RefreshCw className="h-6 w-6" />}
                    title="No tracking updates yet"
                    description="Status updates posted while this application is with the visa authority will show up here."
                  />
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {trackingUpdates.map((u: any) => (
                      <div key={u.id} className="flex items-start gap-3 p-3 bg-muted/20 rounded-xl">
                        <div className={`h-2 w-2 rounded-full mt-1.5 flex-shrink-0 ${
                          u.status === "COMPLETED" ? "bg-green-500" :
                          u.status === "DECISION_MADE" ? "bg-blue-500" :
                          u.status === "ADDITIONAL_INFO_REQUESTED" ? "bg-orange-500" :
                          "bg-primary"
                        }`}></div>
                        <div className="flex-1">
                          <p className="text-xs font-semibold text-foreground">{u.status.replace(/_/g, " ")}</p>
                          {u.message && <p className="text-[10px] text-muted-foreground">{u.message}</p>}
                          {u.referenceUrl && (
                            <a href={u.referenceUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] text-primary hover:underline block mt-0.5">View Reference</a>
                          )}
                          <p className="text-[9px] text-muted-foreground mt-1">
                            {u.updatedBy?.name} · {new Date(u.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {currentTab === "pipeline" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {pipelineError && (
                <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive flex items-center justify-between gap-4">
                  <span>{pipelineError}</span>
                  <button onClick={() => setPipelineError(null)} className="font-bold cursor-pointer">✕</button>
                </div>
              )}

              {applicationsLoading && applications.length === 0 ? (
                <div className="py-20 flex justify-center items-center">
                  <div className="h-10 w-10 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : pipelineView === null ? (
                /* ── Overview: one card per service ── */
                <>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">Pipeline</h3>
                    <p className="text-xs text-muted-foreground">Each service has its own route. Open a service to see its clients and move them along the route.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {pipelineServices.map((service) => {
                      const apps = activePipelineApps.filter((a: any) => a.serviceType === service.name);
                      const finished = apps.filter((a: any) => isTerminalStage(a.currentStage, routeForApplication(a))).length;
                      const mainSteps = service.route.steps.filter((st: any) => st.branch === "MAIN");
                      const busiest = routeStages(service.route)
                        .map((stage) => ({ stage, count: apps.filter((a: any) => a.currentStage === stage).length }))
                        .filter((x) => x.count > 0)
                        .sort((a, b) => b.count - a.count)
                        .slice(0, 3);
                      return (
                        <button
                          key={service.name}
                          onClick={() => { setPipelineView(service.name); setPipelineStageFocus("all"); setPipelineSearch(""); }}
                          className="bg-card border border-border rounded-2xl p-5 shadow-sm text-left hover:border-primary/50 hover:shadow-md transition-all cursor-pointer flex flex-col gap-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-foreground">{service.name}</p>
                              {service.description && <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{service.description}</p>}
                            </div>
                            <div className="text-right flex-shrink-0">
                              <p className="text-2xl font-black text-foreground leading-none">{apps.length}</p>
                              <p className="text-[10px] text-muted-foreground">client{apps.length === 1 ? "" : "s"}</p>
                            </div>
                          </div>
                          {/* Route at a glance: one segment per main step, filled when clients are on it */}
                          <div className="flex gap-0.5">
                            {mainSteps.map((st: any) => {
                              const count = apps.filter((a: any) => a.currentStage === st.stage).length;
                              return (
                                <div
                                  key={st.stage}
                                  title={`${stageLabel(st.stage, service.route)}: ${count}`}
                                  className={`h-1.5 flex-1 rounded-full ${count > 0 ? "bg-primary" : "bg-muted"}`}
                                />
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap gap-1.5 min-h-[22px]">
                            {busiest.length === 0 ? (
                              <span className="text-[10px] text-muted-foreground">No active clients</span>
                            ) : (
                              busiest.map((b) => (
                                <span key={b.stage} className="text-[10px] font-semibold bg-muted/40 text-foreground px-2 py-0.5 rounded-full">
                                  {stageLabel(b.stage, service.route)} · {b.count}
                                </span>
                              ))
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-2 border-t border-border/60">
                            <span>{mainSteps.length} step route</span>
                            {finished > 0 ? (
                              <span className="font-bold text-green-600">{finished} finished · ready to archive</span>
                            ) : (
                              <span className="font-bold text-primary">Open →</span>
                            )}
                          </div>
                        </button>
                      );
                    })}

                    <button
                      onClick={() => { setPipelineView(ARCHIVE_VIEW); setPipelineSearch(""); }}
                      className="bg-muted/10 border border-dashed border-border rounded-2xl p-5 text-left hover:border-primary/50 transition-all cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-sm text-foreground flex items-center gap-2"><Archive className="h-4 w-4" /> Archive</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">Clients who finished their service.</p>
                      </div>
                      <p className="text-2xl font-black text-foreground">{archivedPipelineApps.length}</p>
                    </button>
                  </div>
                </>
              ) : (
                /* ── Service (or archive) detail ── */
                (() => {
                  const isArchive = pipelineView === ARCHIVE_VIEW;
                  const service = pipelineServices.find((sv) => sv.name === pipelineView);
                  const search = pipelineSearch.trim().toLowerCase();
                  const matchesSearch = (a: any) =>
                    !search || `${a.client?.firstName} ${a.client?.lastName} ${a.client?.fileNumber} ${a.assignedStaff?.name || ""}`.toLowerCase().includes(search);
                  const apps = (isArchive ? archivedPipelineApps : activePipelineApps.filter((a: any) => a.serviceType === pipelineView)).filter(matchesSearch);
                  const route = service?.route;
                  const routeStageList: string[] = route ? routeStages(route) : [];
                  const extraStages = [...new Set(apps.map((a: any) => a.currentStage as string))].filter((st) => !routeStageList.includes(st));
                  const sections = isArchive ? [] : [...routeStageList, ...extraStages];
                  const branchOf = (stage: string) => route?.steps.find((st: any) => st.stage === stage)?.branch;

                  const clientRow = (app: any) => {
                    const appRoute = routeForApplication(app);
                    const stages = routeStages(appRoute) as string[];
                    const allowed = getAllowedNextStages(app.currentStage, appRoute) as string[];
                    const curIdx = stages.indexOf(app.currentStage);
                    const canMove = canTransitionApplication(app);
                    const finished = isTerminalStage(app.currentStage, appRoute);
                    const permitted = allowed.filter((st) => canTransitionApplication(app, st));
                    const forward = permitted.filter((st) => curIdx === -1 || stages.indexOf(st) > curIdx);
                    const back = permitted.filter((st) => curIdx !== -1 && stages.indexOf(st) < curIdx);
                    const canDecide = app.currentStage === "DECISION" && canTransitionApplication(app, stageForDecision("APPROVED", appRoute) || "");
                    const busy = movingAppId === app.id;
                    const move = async (toStage: string, decisionStatus?: string | null) => {
                      setMovingAppId(app.id);
                      await moveApplicationStage(app.id, toStage, decisionStatus);
                      setMovingAppId(null);
                    };
                    return (
                      <div key={app.id} className="bg-card border border-border rounded-xl p-3 flex flex-col lg:flex-row lg:items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <button
                            onClick={() => { setCurrentTab("applications"); viewApplication(app.id); }}
                            className="font-bold text-sm text-foreground hover:text-primary hover:underline cursor-pointer text-left"
                          >
                            {app.client?.firstName} {app.client?.lastName}
                          </button>
                          <p className="text-[10px] text-muted-foreground">
                            <span className="font-mono">{app.client?.fileNumber}</span>
                            {app.destinationCountry ? ` · ${app.destinationCountry}` : ""}
                            {app.assignedStaff?.name ? ` · ${app.assignedStaff.name}` : ""}
                          </p>
                          {isArchive && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">{app.serviceType} · finished at {stageLabel(app.currentStage, appRoute)}</p>
                          )}
                        </div>

                        {isArchive ? (
                          canMove && (
                            <button
                              disabled={busy}
                              onClick={() => setApplicationArchived(app, false)}
                              className="text-[11px] font-bold px-3 py-2 rounded-lg border border-border bg-card hover:bg-secondary cursor-pointer disabled:opacity-50 flex items-center gap-1.5 self-start lg:self-auto"
                            >
                              <RefreshCw className="h-3.5 w-3.5" /> Restore
                            </button>
                          )
                        ) : !canMove ? (
                          <span className="text-[10px] text-muted-foreground">Only admins, managers and the assigned staff member can move this client</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {back.map((st) => (
                              <button
                                key={st}
                                disabled={busy}
                                onClick={() => move(st, st === "DECISION" ? null : undefined)}
                                className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer disabled:opacity-50 flex items-center gap-1"
                              >
                                <ChevronLeft className="h-3 w-3" /> {stageLabel(st, appRoute)}
                              </button>
                            ))}
                            {app.currentStage === "DECISION" && !canDecide ? (
                              <span className="text-[10px] text-muted-foreground self-center">An admin records the decision</span>
                            ) : app.currentStage === "DECISION" ? (
                              <>
                                <button
                                  disabled={busy}
                                  onClick={() => move(stageForDecision("APPROVED", appRoute) || "FLIGHT_BOOKING", "APPROVED")}
                                  className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-green-500/10 text-green-600 hover:bg-green-500/20 cursor-pointer disabled:opacity-50"
                                >
                                  ✓ {decisionActionLabel(appRoute, "APPROVED")}
                                </button>
                                <button
                                  disabled={busy}
                                  onClick={() => move(stageForDecision("REFUSED", appRoute) || "VISA_REFUSED_PATH", "REFUSED")}
                                  className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500/20 cursor-pointer disabled:opacity-50"
                                >
                                  ✕ {decisionActionLabel(appRoute, "REFUSED")}
                                </button>
                              </>
                            ) : (
                              forward.map((st) => (
                                <button
                                  key={st}
                                  disabled={busy}
                                  onClick={() => move(st)}
                                  className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                                >
                                  {stageLabel(st, appRoute)} <ChevronRight className="h-3 w-3" />
                                </button>
                              ))
                            )}
                            {finished && (
                              archiveConfirmId === app.id ? (
                                <span className="flex gap-1.5">
                                  <button
                                    disabled={busy}
                                    onClick={() => setApplicationArchived(app, true)}
                                    className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-green-600 text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                                  >
                                    Confirm archive
                                  </button>
                                  <button
                                    onClick={() => setArchiveConfirmId(null)}
                                    className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  disabled={busy}
                                  onClick={() => setArchiveConfirmId(app.id)}
                                  className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-green-500/10 text-green-600 hover:bg-green-500/20 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                                >
                                  <Archive className="h-3 w-3" /> Send to Archive
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    );
                  };

                  return (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            onClick={() => { setPipelineView(null); setArchiveConfirmId(null); }}
                            className="mt-0.5 p-1.5 rounded-lg border border-border bg-card hover:bg-secondary cursor-pointer flex-shrink-0"
                            aria-label="Back to all services"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </button>
                          <div className="min-w-0">
                            <h3 className="text-lg font-bold text-foreground">{isArchive ? "Archive" : pipelineView}</h3>
                            <p className="text-xs text-muted-foreground">
                              {isArchive
                                ? "Clients who finished their service. Restore one to move it again."
                                : `${apps.length} client${apps.length === 1 ? "" : "s"} on this route. Use the buttons to move a client forward or back.`}
                            </p>
                          </div>
                        </div>
                        <div className="relative sm:w-64">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <input
                            type="text"
                            value={pipelineSearch}
                            onChange={(e) => setPipelineSearch(e.target.value)}
                            placeholder="Search clients..."
                            className="w-full pl-9 pr-3 py-2 bg-muted/20 border border-border rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      {isArchive ? (
                        apps.length === 0 ? (
                          <p className="text-xs text-muted-foreground bg-card border border-border rounded-2xl p-8 text-center">No archived clients.</p>
                        ) : (
                          <div className="space-y-2">{apps.map(clientRow)}</div>
                        )
                      ) : (
                        <>
                          {/* Route steps — tap one to show only its clients */}
                          <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
                            <button
                              onClick={() => setPipelineStageFocus("all")}
                              className={`flex-shrink-0 text-[11px] font-bold px-3 py-2 rounded-xl border cursor-pointer ${
                                pipelineStageFocus === "all" ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              All · {apps.length}
                            </button>
                            {sections.map((stage, i) => {
                              const count = apps.filter((a: any) => a.currentStage === stage).length;
                              const branch = branchOf(stage);
                              return (
                                <button
                                  key={stage}
                                  onClick={() => setPipelineStageFocus(stage)}
                                  className={`flex-shrink-0 text-[11px] font-semibold px-3 py-2 rounded-xl border cursor-pointer flex items-center gap-1.5 ${
                                    pipelineStageFocus === stage
                                      ? "bg-primary text-primary-foreground border-primary"
                                      : branch === "APPROVED"
                                        ? "bg-green-500/5 border-green-500/30 text-foreground"
                                        : branch === "REFUSED"
                                          ? "bg-red-500/5 border-red-500/30 text-foreground"
                                          : "bg-card border-border text-foreground"
                                  }`}
                                >
                                  {branch === "MAIN" && <span className="opacity-60">{i + 1}.</span>}
                                  {stageLabel(stage, route)}
                                  <span className={`px-1.5 rounded-full text-[10px] font-bold ${count > 0 ? (pipelineStageFocus === stage ? "bg-white/20" : "bg-primary/10 text-primary") : "opacity-50"}`}>{count}</span>
                                </button>
                              );
                            })}
                          </div>

                          {apps.length === 0 ? (
                            <p className="text-xs text-muted-foreground bg-card border border-border rounded-2xl p-8 text-center">
                              {search ? "No clients match your search." : "No active clients on this service."}
                            </p>
                          ) : (
                            <div className="space-y-5">
                              {sections
                                .filter((stage) => (pipelineStageFocus === "all" ? apps.some((a: any) => a.currentStage === stage) : stage === pipelineStageFocus))
                                .map((stage) => {
                                  const stageApps = apps.filter((a: any) => a.currentStage === stage);
                                  const branch = branchOf(stage);
                                  return (
                                    <section key={stage} className="space-y-2">
                                      <div className="flex items-center gap-2">
                                        <h4 className="text-xs font-bold text-foreground uppercase tracking-wide">{stageLabel(stage, route)}</h4>
                                        {branch === "APPROVED" && <span className="text-[9px] font-bold text-green-600 bg-green-500/10 px-1.5 py-0.5 rounded">Approved path</span>}
                                        {branch === "REFUSED" && <span className="text-[9px] font-bold text-red-600 bg-red-500/10 px-1.5 py-0.5 rounded">Refused path</span>}
                                        {!branch && <span className="text-[9px] font-bold text-muted-foreground bg-muted px-1.5 py-0.5 rounded">Not on current route</span>}
                                        <span className="text-[10px] font-bold text-muted-foreground">{stageApps.length}</span>
                                      </div>
                                      {stageApps.length === 0 ? (
                                        <p className="text-xs text-muted-foreground bg-card border border-border rounded-xl p-4">No clients at this step.</p>
                                      ) : (
                                        stageApps.map(clientRow)
                                      )}
                                    </section>
                                  );
                                })}
                            </div>
                          )}
                        </>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          )}

          {currentTab === "tasks" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Task Manager</h3>
                  <p className="text-xs text-muted-foreground">Assign, update, and track workload deliverables.</p>
                </div>
                {user?.role === "ADMIN" && (
                <button
                  onClick={() => {
                    setIsAddTaskOpen(true);
                    setAddTaskError(null);
                    setAddTaskSuccess(null);
                  }}
                  className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Create Task
                </button>
                )}
              </div>

              {/* Task Filters */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-48">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Search tasks by title, client name, or file number..."
                    className="w-full pl-9 pr-4 py-2 bg-muted/20 border border-border rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                  />
                </div>
                <select
                  value={taskFilterStatus}
                  onChange={(e) => setTaskFilterStatus(e.target.value)}
                  className="bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                >
                  <option value="all">All Statuses</option>
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="WAITING">Waiting</option>
                  <option value="DONE">Done</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="OVERDUE">Overdue</option>
                </select>
                <select
                  value={taskFilterPriority}
                  onChange={(e) => setTaskFilterPriority(e.target.value)}
                  className="bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                >
                  <option value="all">All Priorities</option>
                  <option value="URGENT">Urgent</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
                {(taskSearch || taskFilterStatus !== "all" || taskFilterPriority !== "all") && (
                  <button
                    onClick={() => { setTaskSearch(""); setTaskFilterStatus("all"); setTaskFilterPriority("all"); }}
                    className="text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {/* Create Task Modal */}
              {isAddTaskOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-lg rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <CheckSquare className="h-4 w-4 text-primary" /> Create New Task
                      </h4>
                      <button
                        onClick={() => setIsAddTaskOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <form onSubmit={handleCreateTask} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                      {addTaskError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {addTaskError}
                        </div>
                      )}
                      {addTaskSuccess && (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600">
                          {addTaskSuccess}
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Title *</label>
                        <input
                          type="text"
                          required
                          value={newTaskTitle}
                          onChange={(e) => setNewTaskTitle(e.target.value)}
                          placeholder="e.g. Review passport documents"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Description</label>
                        <textarea
                          value={newTaskDescription}
                          onChange={(e) => setNewTaskDescription(e.target.value)}
                          placeholder="Task details and instructions..."
                          rows={2}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground resize-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Client *</label>
                        <select
                          required
                          value={newTaskClientId}
                          onChange={(e) => setNewTaskClientId(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        >
                          <option value="">Select a client...</option>
                          {clients.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.fileNumber} — {c.firstName} {c.lastName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Application</label>
                          <select
                            value={newTaskApplicationId}
                            onChange={(e) => setNewTaskApplicationId(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="">None</option>
                            {applications
                              .filter((a: any) => newTaskClientId && a.clientId === Number(newTaskClientId))
                              .map((a: any) => (
                                <option key={a.id} value={a.id}>
                                  {a.serviceType} — {a.client?.fileNumber}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Workflow Stage</label>
                          <select
                            value={newTaskStage}
                            onChange={(e) => setNewTaskStage(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="">None</option>
                            {ALL_STAGES.map((stage) => (
                              <option key={stage} value={stage}>
                                {STAGE_LABELS[stage]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Assignee</label>
                          <select
                            value={newTaskAssigneeId}
                            onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="">Unassigned</option>
                            {staffUsers.map((s: any) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Priority</label>
                          <select
                            value={newTaskPriority}
                            onChange={(e) => setNewTaskPriority(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            <option value="LOW">Low</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HIGH">High</option>
                            <option value="URGENT">Urgent</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Due Date</label>
                          <input
                            type="date"
                            value={newTaskDueDate}
                            onChange={(e) => setNewTaskDueDate(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="submit"
                          disabled={addTaskLoading}
                          className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
                        >
                          {addTaskLoading ? (
                            <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                          ) : (
                            <>Create Task</>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Tasks Table */}
              {tasksLoading ? (
                <div className="py-20 flex justify-center items-center">
                  <div className="h-10 w-10 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : tasks.length === 0 ? (
                <div className="bg-card border border-dashed border-border rounded-2xl py-20 flex flex-col items-center justify-center text-center">
                  <CheckSquare className="h-12 w-12 text-muted-foreground/30 mb-3" />
                  <p className="text-sm font-bold text-muted-foreground">No tasks yet</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">Create a task to get started</p>
                </div>
              ) : (
                (() => {
                  const filteredTasks = tasks.filter((t: any) => {
                    const matchesSearch = !taskSearch ||
                      t.title.toLowerCase().includes(taskSearch.toLowerCase()) ||
                      (t.client?.firstName || "").toLowerCase().includes(taskSearch.toLowerCase()) ||
                      (t.client?.lastName || "").toLowerCase().includes(taskSearch.toLowerCase()) ||
                      (t.client?.fileNumber || "").toLowerCase().includes(taskSearch.toLowerCase());
                    const matchesStatus = taskFilterStatus === "all" ||
                      (taskFilterStatus === "OVERDUE" ? t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "DONE" && t.status !== "CANCELLED" : t.status === taskFilterStatus);
                    const matchesPriority = taskFilterPriority === "all" || t.priority === taskFilterPriority;
                    return matchesSearch && matchesStatus && matchesPriority;
                  });

                  if (filteredTasks.length === 0) {
                    return (
                      <div className="bg-card border border-dashed border-border rounded-2xl py-20 flex flex-col items-center justify-center text-center">
                        <Search className="h-12 w-12 text-muted-foreground/30 mb-3" />
                        <p className="text-sm font-bold text-muted-foreground">No tasks match your filters</p>
                        <p className="text-xs text-muted-foreground/60 mt-1">Try adjusting your search or filter criteria</p>
                      </div>
                    );
                  }

                  return (
                    <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-border bg-muted/20">
                              <th className="text-left p-4 font-bold text-muted-foreground uppercase text-[10px]">Task</th>
                              <th className="text-left p-4 font-bold text-muted-foreground uppercase text-[10px]">Client</th>
                              <th className="text-left p-4 font-bold text-muted-foreground uppercase text-[10px]">Stage</th>
                              <th className="text-left p-4 font-bold text-muted-foreground uppercase text-[10px]">Assignee</th>
                              <th className="text-left p-4 font-bold text-muted-foreground uppercase text-[10px]">Priority</th>
                              <th className="text-left p-4 font-bold text-muted-foreground uppercase text-[10px]">Due</th>
                              <th className="text-left p-4 font-bold text-muted-foreground uppercase text-[10px]">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredTasks.map((t: any) => {
                              const isOverdue = t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "DONE" && t.status !== "CANCELLED";
                              return (
                                <tr key={t.id} className={`border-b border-border/60 hover:bg-muted/10 transition-colors ${isOverdue ? "bg-red-500/5" : ""}`}>
                                  <td className="p-4">
                                    <p className="font-bold text-foreground">{t.title}</p>
                                    {t.description && (
                                      <p className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-xs">{t.description}</p>
                                    )}
                                  </td>
                                  <td className="p-4">
                                    <button
                                      onClick={() => viewClientProfile(t.clientId)}
                                      className="text-left hover:text-primary transition-colors cursor-pointer"
                                    >
                                      <p className="font-semibold text-foreground">{t.client?.firstName} {t.client?.lastName}</p>
                                      <p className="text-[10px] text-muted-foreground font-mono">{t.client?.fileNumber}</p>
                                    </button>
                                  </td>
                                  <td className="p-4">
                                    {t.stage ? (
                                      <span className="text-[10px] font-semibold text-foreground">{STAGE_LABELS[t.stage as keyof typeof STAGE_LABELS] || t.stage}</span>
                                    ) : (
                                      <span className="text-[10px] text-muted-foreground">—</span>
                                    )}
                                  </td>
                                  <td className="p-4">
                                    {user?.role === "ADMIN" ? (
                                      <select
                                        value={t.assigneeId ?? ""}
                                        onChange={(e) => handleReassignTask(t.id, e.target.value)}
                                        className="text-[10px] font-semibold text-foreground bg-transparent border border-border rounded-lg px-2 py-1 cursor-pointer"
                                      >
                                        <option value="">Unassigned</option>
                                        {staffUsers.map((s: any) => (
                                          <option key={s.id} value={s.id}>{s.name}</option>
                                        ))}
                                      </select>
                                    ) : t.assignee ? (
                                      <span className="text-[10px] font-semibold text-foreground">{t.assignee.name}</span>
                                    ) : (
                                      <span className="text-[10px] text-muted-foreground">Unassigned</span>
                                    )}
                                  </td>
                                  <td className="p-4">
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      t.priority === "URGENT" ? "bg-red-500/10 text-red-600" :
                                      t.priority === "HIGH" ? "bg-orange-500/10 text-orange-600" :
                                      t.priority === "MEDIUM" ? "bg-blue-500/10 text-blue-600" :
                                      "bg-muted text-muted-foreground"
                                    }`}>
                                      {t.priority}
                                    </span>
                                  </td>
                                  <td className="p-4">
                                    <span className={`text-[10px] font-semibold ${isOverdue ? "text-red-500" : "text-foreground"}`}>
                                      {t.dueDate
                                        ? new Date(t.dueDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" })
                                        : "—"}
                                      {isOverdue && <span className="ml-1 text-[8px] font-bold bg-red-500/10 text-red-500 px-1 py-0.5 rounded">OVERDUE</span>}
                                    </span>
                                  </td>
                                  <td className="p-4">
                                    <select
                                      value={t.status}
                                      onChange={(e) => handleUpdateTaskStatus(t.id, e.target.value)}
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border-none cursor-pointer ${
                                        t.status === "DONE" ? "bg-green-500/10 text-green-600" :
                                        t.status === "IN_PROGRESS" ? "bg-blue-500/10 text-blue-600" :
                                        t.status === "WAITING" ? "bg-yellow-500/10 text-yellow-600" :
                                        t.status === "CANCELLED" ? "bg-red-500/10 text-red-600" :
                                        "bg-muted text-muted-foreground"
                                      }`}
                                    >
                                      <option value="TODO">To Do</option>
                                      <option value="IN_PROGRESS">In Progress</option>
                                      <option value="WAITING">Waiting</option>
                                      <option value="DONE">Done</option>
                                      <option value="CANCELLED">Cancelled</option>
                                    </select>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {currentTab === "documents" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Document Management</h3>
                  <p className="text-xs text-muted-foreground">Manage checklists and inspect uploaded client files.</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      setIsAddDocumentOpen(true);
                      setAddDocError(null);
                      setAddDocSuccess(null);
                    }}
                    className="bg-card border border-border text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-2 text-foreground hover:bg-secondary transition-all cursor-pointer"
                  >
                    <Plus className="h-4 w-4" /> Upload File
                  </button>
                  {user?.role === "ADMIN" && (
                  <button
                    onClick={() => {
                      setIsAddTemplateOpen(true);
                      setAddTemplateError(null);
                    }}
                    className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
                  >
                    <Plus className="h-4 w-4" /> Add Template
                  </button>
                  )}
                </div>
              </div>

              {/* Upload Document Modal */}
              {isAddDocumentOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" /> Upload Document
                      </h4>
                      <button
                        onClick={() => setIsAddDocumentOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <form onSubmit={handleAddDocument} className="p-6 space-y-4">
                      {addDocError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {addDocError}
                        </div>
                      )}
                      {addDocSuccess && (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600">
                          {addDocSuccess}
                        </div>
                      )}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Document Type *</label>
                        <select
                          required
                          value={newDocType}
                          onChange={(e) => setNewDocType(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        >
                          <option value="">Select document type...</option>
                          {documentTemplates.map((tpl: any) => (
                            <option key={tpl.id} value={tpl.name}>{tpl.name}</option>
                          ))}
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Client</label>
                        <select
                          value={newDocClientId}
                          onChange={(e) => setNewDocClientId(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        >
                          <option value="">No client (unlinked)</option>
                          {clients.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.firstName} {c.lastName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">File Name *</label>
                        <input
                          type="text"
                          required
                          value={newDocFileName}
                          onChange={(e) => setNewDocFileName(e.target.value)}
                          placeholder="e.g. passport_scan.pdf"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">File Upload</label>
                        <input
                          type="file"
                          onChange={(e) => setNewDocFile(e.target.files?.[0] || null)}
                          className="w-full text-xs text-foreground file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary file:text-primary-foreground hover:file:opacity-90 file:cursor-pointer cursor-pointer bg-muted/20 border border-border rounded-xl px-3 py-2 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                        />
                        {newDocFile && (
                          <p className="text-[10px] text-muted-foreground">Selected: {newDocFile.name} ({(newDocFile.size / 1024).toFixed(1)} KB)</p>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={addDocLoading}
                        className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {addDocLoading ? (
                          <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                        ) : (
                          <>Record Document</>
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* Add Template Modal */}
              {isAddTemplateOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <Plus className="h-4 w-4 text-primary" /> Add Checklist Item
                      </h4>
                      <button
                        onClick={() => setIsAddTemplateOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <form onSubmit={handleCreateTemplate} className="p-6 space-y-4">
                      {addTemplateError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {addTemplateError}
                        </div>
                      )}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Document Name *</label>
                        <input
                          type="text"
                          required
                          value={newTemplateName}
                          onChange={(e) => setNewTemplateName(e.target.value)}
                          placeholder="e.g. Valid Passport"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Service Type</label>
                        <Dropdown
                          value={newTemplateServiceType}
                          onChange={setNewTemplateServiceType}
                          options={[{ value: "", label: "All Service Types" }, ...serviceNameOptions]}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Destination Country</label>
                        <input
                          type="text"
                          value={newTemplateDestination}
                          onChange={(e) => setNewTemplateDestination(e.target.value)}
                          placeholder="e.g. United Kingdom"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={newTemplateRequired}
                          onChange={(e) => setNewTemplateRequired(e.target.checked)}
                          className="rounded"
                        />
                        <label className="text-xs text-foreground">Required document</label>
                      </div>
                      <button
                        type="submit"
                        disabled={addTemplateLoading}
                        className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {addTemplateLoading ? (
                          <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                        ) : (
                          <>Add Template</>
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 md:gap-8">
                {/* Templates panel */}
                <div className="bg-card border border-border rounded-2xl p-5 shadow-sm">
                  <h4 className="font-bold text-xs text-foreground mb-3 uppercase tracking-wider">Checklist Templates</h4>
                  {documentTemplates.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4">No templates yet</p>
                  ) : (
                    <div className="space-y-1">
                      {documentTemplates.map((tpl: any) => (
                        <div key={tpl.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-secondary text-xs">
                          <div>
                            <p className="font-medium text-foreground">{tpl.name}</p>
                            {tpl.serviceType ? (
                              <p className="text-[10px] text-muted-foreground">{tpl.serviceType}</p>
                            ) : (
                              <p className="text-[10px] font-semibold text-blue-500">🌐 All Services</p>
                            )}
                          </div>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            tpl.isRequired ? "bg-red-500/10 text-red-500" : "bg-muted text-muted-foreground"
                          }`}>
                            {tpl.isRequired ? "Required" : "Optional"}
                          </span>
                          {user?.role === "ADMIN" && (
                            <button onClick={() => handleDeleteTemplate(tpl.id)} className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer">✕</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Documents queue */}
                <div className="lg:col-span-3 bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <div className="flex justify-between items-center mb-4">
                    <span className="font-bold text-xs text-foreground">Uploaded Documents Queue</span>
                    <span className="text-[10px] text-muted-foreground">{documents.length} files</span>
                  </div>
                  {documentsLoading ? (
                    <div className="py-12 flex justify-center">
                      <div className="h-8 w-8 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  ) : documents.length === 0 ? (
                    <div className="py-12 flex flex-col items-center text-center">
                      <FileText className="h-10 w-10 text-muted-foreground/30 mb-2" />
                      <p className="text-xs font-bold text-muted-foreground">No documents uploaded</p>
                      <p className="text-[10px] text-muted-foreground/60 mt-1">Uploaded files will appear here for review</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {documents.map((d: any) => (
                        <div key={d.id} className="flex justify-between items-center border border-border/60 p-3 rounded-xl hover:border-primary/40 transition-colors">
                          <div className="flex items-center gap-3">
                            <div className="bg-muted p-2 rounded-lg text-muted-foreground">
                              <FileText className="h-5 w-5" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-foreground">{d.fileName}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {d.client?.firstName} {d.client?.lastName} • {d.documentType}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {d.fileUrl && (
                              <a href={`/api/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer" className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 cursor-pointer no-underline">View</a>
                            )}
                            {d.fileUrl && (
                              <a href={`/api/documents/${d.id}/download`} download className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer no-underline">Download</a>
                            )}
                            {user?.role === "ADMIN" && d.status === "PENDING" ? (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleVerifyDocument(d.id, "VERIFIED")}
                                className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 hover:bg-green-500/20 cursor-pointer"
                                >
                                  ✓ Verify
                                </button>
                                <button
                                  onClick={() => handleVerifyDocument(d.id, "REJECTED")}
                                  className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                                >
                                  ✕ Reject
                                </button>
                              </div>
                            ) : (
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                d.status === "VERIFIED" ? "bg-green-500/10 text-green-600" :
                                d.status === "REJECTED" ? "bg-red-500/10 text-red-500" :
                                "bg-yellow-500/10 text-yellow-600"
                              }`}>
                                {d.status}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Review Queue — Admin Only */}
              {user?.role === "ADMIN" && documents.filter((d: any) => d.status === "PENDING").length > 0 && (
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <div className="flex justify-between items-center mb-4">
                    <h4 className="font-bold text-sm text-foreground flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-yellow-500" /> Pending Review
                    </h4>
                    <span className="text-[10px] font-bold bg-yellow-500/10 text-yellow-600 px-2 py-0.5 rounded-full">
                      {documents.filter((d: any) => d.status === "PENDING").length} pending
                    </span>
                  </div>
                  <div className="space-y-2">
                    {documents.filter((d: any) => d.status === "PENDING").map((d: any) => (
                      <div key={d.id} className="flex justify-between items-center border border-border/60 p-3 rounded-xl">
                        <div className="flex items-center gap-3">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <div>
                            <p className="text-xs font-bold text-foreground">{d.fileName}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {d.client?.firstName} {d.client?.lastName} • {d.documentType} • {d.uploadedBy?.name}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {d.fileUrl && (<a href={`/api/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer" className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 cursor-pointer no-underline">View</a>)}
                          <button
                            onClick={() => handleVerifyDocument(d.id, "VERIFIED")}
                            className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 hover:bg-green-500/20 cursor-pointer"
                          >
                            ✓ Verify
                          </button>
                          <button
                            onClick={() => handleVerifyDocument(d.id, "REJECTED")}
                            className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                          >
                            ✕ Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Payments */}
          {currentTab === "payments" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Invoicing & Payments</h3>
                  <p className="text-xs text-muted-foreground">Track transaction history, outstanding balances, and receipt validations.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => {
                      resetReceiptForm();
                      setIsReceiptModalOpen(true);
                    }}
                    className="bg-card border border-border text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-2 text-foreground hover:bg-secondary transition-all cursor-pointer"
                  >
                    <Receipt className="h-4 w-4" /> Generate Receipt
                  </button>
                  <button
                    onClick={() => openRecordPayment("OUTSTANDING")}
                    className="bg-card border border-border text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-2 text-foreground hover:bg-secondary transition-all cursor-pointer"
                  >
                    <AlertTriangle className="h-4 w-4 text-orange-500" /> Record Outstanding
                  </button>
                  <button
                    onClick={() => openRecordPayment("PAYMENT")}
                    className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
                  >
                    <Plus className="h-4 w-4" /> Record Payment
                  </button>
                </div>
              </div>

              {/* Record Payment Modal */}
              {isAddPaymentOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-primary" /> {newPaymentType === "OUTSTANDING" ? "Record Outstanding Balance" : "Record Payment"}
                      </h4>
                      <button
                        onClick={() => setIsAddPaymentOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <form onSubmit={handleAddPayment} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                      {addPaymentError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {addPaymentError}
                        </div>
                      )}
                      {addPaymentSuccess && (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600">
                          {addPaymentSuccess}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2 p-1 bg-muted/30 rounded-xl">
                        {([
                          { value: "PAYMENT", label: "Money received" },
                          { value: "OUTSTANDING", label: "Money owed" },
                        ] as const).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setNewPaymentType(opt.value)}
                            className={`text-xs font-bold py-2 rounded-lg transition-all cursor-pointer ${
                              newPaymentType === opt.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {newPaymentType === "OUTSTANDING" && (
                        <p className="text-[11px] text-muted-foreground">
                          Use this for money a client still owes. When the client pays, open the record and use &quot;Record a payment&quot; — part-payments reduce the balance until it is paid off.
                        </p>
                      )}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Client Name *</label>
                        <ClientSearchInput
                          clients={clients.filter((c: any) => hasAllClientAccess(user?.role || "") || c.assignedStaffId === user?.id)}
                          value={newPaymentClientId}
                          onChange={(id) => { setNewPaymentClientId(id); setNewPaymentApplicationId(""); }}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Application</label>
                        <select
                          value={newPaymentApplicationId}
                          onChange={(e) => setNewPaymentApplicationId(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        >
                          <option value="">No application (client-level)</option>
                          {applications
                            .filter((a: any) => a.clientId === Number(newPaymentClientId))
                            .map((a: any) => (
                              <option key={a.id} value={a.id}>
                                {a.serviceType} — {a.destinationCountry}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Amount *</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={newPaymentAmount}
                            onChange={(e) => setNewPaymentAmount(e.target.value)}
                            placeholder="0.00"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Currency *</label>
                          <select
                            required
                            value={newPaymentCurrency}
                            onChange={(e) => setNewPaymentCurrency(e.target.value)}
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          >
                            {CURRENCY_PRESETS.map((c) => (
                              <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
                            ))}
                            <option value="OTHER">Other...</option>
                          </select>
                        </div>
                      </div>
                      {newPaymentCurrency === "OTHER" && (
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Custom Currency Code *</label>
                          <input
                            type="text"
                            required
                            value={newPaymentCurrencyOther}
                            onChange={(e) => setNewPaymentCurrencyOther(e.target.value)}
                            placeholder="e.g. EUR, CAD"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>
                      )}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Payment Method</label>
                        <select
                          value={newPaymentMethod}
                          onChange={(e) => setNewPaymentMethod(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        >
                          <option value="">Select method...</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Cash">Cash</option>
                          <option value="Card">Card</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Description</label>
                        <input
                          type="text"
                          value={newPaymentNotes}
                          onChange={(e) => setNewPaymentNotes(e.target.value)}
                          placeholder={newPaymentType === "OUTSTANDING" ? "e.g. Balance for UK visa processing fee" : "Optional note"}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Receipt Upload</label>
                        <input
                          type="file"
                          onChange={(e) => setNewPaymentFile(e.target.files?.[0] || null)}
                          className="w-full text-xs text-foreground file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary file:text-primary-foreground hover:file:opacity-90 file:cursor-pointer cursor-pointer bg-muted/20 border border-border rounded-xl px-3 py-2 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                        />
                        {newPaymentFile && (
                          <p className="text-[10px] text-muted-foreground">Selected: {newPaymentFile.name} ({(newPaymentFile.size / 1024).toFixed(1)} KB)</p>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={addPaymentLoading}
                        className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {addPaymentLoading ? (
                          <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                        ) : (
                          <>{newPaymentType === "OUTSTANDING" ? "Record Outstanding" : "Record Payment"}</>
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* Generate Receipt Modal */}
              {isReceiptModalOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-3xl rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20 flex-shrink-0">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-primary" /> Generate Receipt
                      </h4>
                      <button
                        onClick={() => setIsReceiptModalOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                      {/* Form */}
                      <div className="space-y-4">
                        {receiptError && (
                          <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                            {receiptError}
                          </div>
                        )}

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Client</label>
                          <div className="flex gap-2 mb-2">
                            <button
                              type="button"
                              onClick={() => setReceiptClientMode("saved")}
                              className={`text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                                receiptClientMode === "saved" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground"
                              }`}
                            >
                              Existing Client
                            </button>
                            <button
                              type="button"
                              onClick={() => setReceiptClientMode("manual")}
                              className={`text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                                receiptClientMode === "manual" ? "bg-primary text-primary-foreground" : "bg-muted/40 text-muted-foreground"
                              }`}
                            >
                              Type Name
                            </button>
                          </div>
                          {receiptClientMode === "saved" ? (
                            <select
                              value={receiptClientId}
                              onChange={(e) => setReceiptClientId(e.target.value)}
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            >
                              <option value="">Select a client...</option>
                              {clients.map((c: any) => (
                                <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={receiptName}
                              onChange={(e) => setReceiptName(e.target.value)}
                              placeholder="Client name"
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            />
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Receipt Number</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              readOnly
                              value={receiptNumber}
                              placeholder="Generated on submit"
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground"
                            />
                            {receiptNumber && (
                              <button
                                type="button"
                                onClick={() => setReceiptNumber(generateReceiptNumber())}
                                title="Regenerate"
                                className="p-2 rounded-xl border border-border hover:bg-secondary cursor-pointer flex-shrink-0"
                              >
                                <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Services</label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {RECEIPT_SERVICE_OPTIONS.map((service) => (
                              <label key={service} className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={receiptServices.includes(service)}
                                  onChange={() => toggleReceiptService(service)}
                                  className="rounded"
                                />
                                {service}
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-muted-foreground uppercase">Amount</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={receiptAmount}
                              onChange={(e) => setReceiptAmount(e.target.value)}
                              placeholder="0.00"
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-muted-foreground uppercase">Currency</label>
                            <select
                              value={receiptCurrency}
                              onChange={(e) => setReceiptCurrency(e.target.value)}
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            >
                              {CURRENCY_PRESETS.map((c) => (
                                <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
                              ))}
                              <option value="OTHER">Other...</option>
                            </select>
                          </div>
                        </div>
                        {receiptCurrency === "OTHER" && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-muted-foreground uppercase">Custom Currency Code</label>
                            <input
                              type="text"
                              value={receiptCurrencyOther}
                              onChange={(e) => setReceiptCurrencyOther(e.target.value)}
                              placeholder="e.g. EUR, CAD"
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            />
                          </div>
                        )}

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Amount in Words</label>
                          <p className="text-xs italic text-muted-foreground bg-muted/20 border border-border rounded-xl px-3 py-2 min-h-[2.25rem]">
                            {Number(receiptAmount) > 0 ? amountToWords(Number(receiptAmount), getReceiptCurrency() || "NGN") : "—"}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-muted-foreground uppercase">Payment Method</label>
                            <select
                              value={receiptMethod}
                              onChange={(e) => setReceiptMethod(e.target.value)}
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            >
                              <option value="Bank Transfer">Bank Transfer</option>
                              <option value="Cash">Cash</option>
                              <option value="Card">Card</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-muted-foreground uppercase">Payment Date</label>
                            <input
                              type="date"
                              value={receiptDate}
                              onChange={(e) => setReceiptDate(e.target.value)}
                              className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Description (Optional)</label>
                          <input
                            type="text"
                            value={receiptDescription}
                            onChange={(e) => setReceiptDescription(e.target.value)}
                            placeholder="Optional note"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-muted-foreground uppercase">Client Email</label>
                          <input
                            type="email"
                            value={receiptClientEmail}
                            onChange={(e) => setReceiptClientEmail(e.target.value)}
                            placeholder="client@example.com"
                            className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-2">
                          <button
                            type="button"
                            onClick={handleGenerateReceipt}
                            className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 hover:opacity-90 transition-all cursor-pointer"
                          >
                            Generate Receipt
                          </button>
                          <button
                            type="button"
                            disabled={!receiptNumber}
                            onClick={handleDownloadReceiptPdf}
                            className="w-full bg-card border border-border text-xs font-bold px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 text-foreground hover:bg-secondary transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Download className="h-3.5 w-3.5" /> Download PDF
                          </button>
                        </div>
                      </div>

                      {/* Live Preview */}
                      <div className="bg-muted/10 border border-border rounded-2xl p-6">
                        <div className="relative overflow-hidden bg-white text-black rounded-xl p-8 shadow-sm text-sm min-h-full">
                          <img
                            src="/company-noBG.png"
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none select-none absolute inset-0 m-auto h-72 w-72 object-contain opacity-[0.07]"
                          />
                          <div className="relative space-y-4">
                            <div className="flex items-start justify-between gap-4 border-b-2 border-[#0D47A1] pb-4">
                              <img src="/company-noBG.png" alt="Way Point Travel Limited" className="h-32 w-auto object-contain" />
                              <div className="text-right flex-shrink-0">
                                <p className="font-extrabold text-lg text-[#112240]">OFFICIAL RECEIPT</p>
                                <p className="text-xs text-gray-500 mt-1">Receipt No: {receiptNumber || "—"}</p>
                                <p className="text-xs text-gray-500">Date: {receiptDate}</p>
                              </div>
                            </div>

                            <div className="space-y-2 pt-1">
                              <p><span className="font-bold text-[#0D47A1]">Received From:</span> <span className="text-[#112240]">{getReceiptName() || "—"}</span></p>
                              <p><span className="font-bold text-[#0D47A1]">Services:</span> <span className="text-[#112240]">{receiptServices.length > 0 ? receiptServices.join(", ") : "—"}</span></p>
                              <p><span className="font-bold text-[#0D47A1]">Payment Method:</span> <span className="text-[#112240]">{receiptMethod || "—"}</span></p>
                              {receiptDescription && <p><span className="font-bold text-[#0D47A1]">Description:</span> <span className="text-[#112240]">{receiptDescription}</span></p>}
                              {receiptClientEmail && <p><span className="font-bold text-[#0D47A1]">Client Email:</span> <span className="text-[#112240]">{receiptClientEmail}</span></p>}
                            </div>

                            <div className="bg-[#0D47A1] rounded-xl px-5 py-4 mt-2">
                              <p className="text-white/80 text-xs font-bold tracking-wide">AMOUNT PAID</p>
                              <p className="text-white text-2xl font-extrabold mt-1">
                                {Number(receiptAmount) > 0 ? formatAmount(Number(receiptAmount), getReceiptCurrency() || "NGN") : "—"}
                              </p>
                            </div>
                            <p className="italic text-gray-600 text-xs">
                              Amount in Words: {Number(receiptAmount) > 0 ? amountToWords(Number(receiptAmount), getReceiptCurrency() || "NGN") : "—"}
                            </p>

                            <div className="pt-6 mt-2 border-t border-[#0D47A1]/30 text-center">
                              <p className="text-[11px] text-gray-500 italic">Thank you for choosing Way Point Travel Limited — We bridge the gap.</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { label: "Owed by clients", statuses: ["OUTSTANDING"], tone: "text-orange-600" },
                  { label: "Awaiting confirmation", statuses: ["PENDING"], tone: "text-yellow-600" },
                  { label: "Confirmed received", statuses: ["CONFIRMED"], tone: "text-green-600" },
                ].map((card) => {
                  const totals = outstandingByCurrency(payments, card.statuses);
                  return (
                    <div key={card.label} className="bg-card border border-border rounded-2xl p-4 shadow-sm">
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{card.label}</p>
                      {totals.length === 0 ? (
                        <p className={`text-lg font-black mt-1 ${card.tone}`}>—</p>
                      ) : (
                        totals.map((t) => (
                          <p key={t.currency} className={`text-lg font-black mt-1 leading-tight ${card.tone}`}>{formatAmount(t.total, t.currency)}</p>
                        ))
                      )}
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {payments.filter((p: any) => card.statuses.includes(p.status)).length} record(s)
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Filters */}
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                {([
                  { value: "all", label: "All" },
                  { value: "OUTSTANDING", label: "Outstanding" },
                  { value: "PENDING", label: "Awaiting confirmation" },
                  { value: "CONFIRMED", label: "Confirmed" },
                  { value: "SETTLED", label: "Paid off" },
                  { value: "REJECTED", label: "Rejected" },
                ] as const).map((f) => (
                  <button
                    key={f.value}
                    onClick={() => setPaymentFilter(f.value)}
                    className={`text-[11px] font-bold px-3 py-1.5 rounded-full border whitespace-nowrap transition-all cursor-pointer ${
                      paymentFilter === f.value
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {f.label}
                    {f.value !== "all" && (
                      <span className="ml-1 opacity-70">({payments.filter((p: any) => p.status === f.value).length})</span>
                    )}
                  </button>
                ))}
              </div>

              {/* Payments List */}
              {(() => {
                const visiblePayments = payments.filter((p: any) => paymentFilter === "all" || p.status === paymentFilter);
                const amountCell = (p: any) => {
                  if (p.status === "OUTSTANDING" || p.status === "SETTLED") {
                    const original = originalOutstandingAmount(payments, p);
                    return (
                      <>
                        <p className="font-semibold text-foreground">
                          {p.status === "SETTLED" ? formatAmount(original, p.currency) : `${formatAmount(p.amount, p.currency)} owed`}
                        </p>
                        {p.status === "OUTSTANDING" && original > p.amount && (
                          <p className="text-[10px] text-muted-foreground">of {formatAmount(original, p.currency)}</p>
                        )}
                      </>
                    );
                  }
                  return <p className="font-semibold text-foreground">{formatAmount(p.amount, p.currency)}</p>;
                };
                const statusBadge = (p: any) => (
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${paymentStatusClass(p.status)}`}>
                    {PAYMENT_STATUS_LABELS[p.status] || p.status}
                  </span>
                );
                return (
              <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
                {paymentsLoading && payments.length === 0 ? (
                  <div className="py-12 flex justify-center items-center">
                    <div className="h-8 w-8 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : visiblePayments.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center text-muted-foreground px-4 text-center">
                    <CreditCard className="h-10 w-10 mb-3 opacity-40" />
                    <p className="text-sm font-semibold">{payments.length === 0 ? "No payments recorded yet" : "No payments match this filter"}</p>
                    {payments.length === 0 && <p className="text-xs mt-1">Click &quot;Record Payment&quot; to log the first invoice/payment.</p>}
                  </div>
                ) : (
                  <>
                    {/* Mobile: cards */}
                    <ul className="md:hidden divide-y divide-border/60">
                      {visiblePayments.map((p: any) => (
                        <li key={p.id}>
                          <button onClick={() => openPaymentDetails(p)} className="w-full text-left p-4 space-y-1.5 hover:bg-muted/10 cursor-pointer">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground truncate">{p.client?.firstName} {p.client?.lastName}</p>
                                <p className="text-[10px] text-muted-foreground font-mono">{p.invoiceNumber} · {new Date(p.createdAt).toLocaleDateString()}</p>
                              </div>
                              {statusBadge(p)}
                            </div>
                            <div className="text-xs">{amountCell(p)}</div>
                            {p.notes && <p className="text-[11px] text-muted-foreground line-clamp-2">{p.notes}</p>}
                          </button>
                        </li>
                      ))}
                    </ul>

                    {/* Desktop: table */}
                    <table className="hidden md:table w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-border bg-muted/25 text-muted-foreground text-[10px] font-bold uppercase tracking-wider">
                          <th className="py-3.5 px-6">Invoice</th>
                          <th className="py-3.5 px-6">Client</th>
                          <th className="py-3.5 px-6">Amount</th>
                          <th className="py-3.5 px-6">Description</th>
                          <th className="py-3.5 px-6 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60 text-xs">
                        {visiblePayments.map((p: any) => (
                          <tr key={p.id} onClick={() => openPaymentDetails(p)} className="hover:bg-muted/10 transition-colors cursor-pointer">
                            <td className="py-3.5 px-6">
                              <p className="font-mono font-semibold text-foreground">{p.invoiceNumber}</p>
                              <p className="text-[10px] text-muted-foreground">{p.recordedBy?.name} · {new Date(p.createdAt).toLocaleDateString()}</p>
                            </td>
                            <td className="py-3.5 px-6">
                              <p className="font-semibold text-foreground">{p.client?.firstName} {p.client?.lastName}</p>
                              <p className="text-[10px] text-muted-foreground font-mono">{p.client?.fileNumber}</p>
                            </td>
                            <td className="py-3.5 px-6">
                              {amountCell(p)}
                              <p className="text-[10px] text-muted-foreground">{p.method || ""}</p>
                            </td>
                            <td className="py-3.5 px-6 text-muted-foreground max-w-[260px]">
                              <p className="truncate">{p.notes || "—"}</p>
                            </td>
                            <td className="py-3.5 px-6 text-right">{statusBadge(p)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </div>
                );
              })()}

              {/* Payment Details Modal */}
              {selectedPayment && (() => {
                const p = selectedPayment;
                const isAdminUser = canManagePayments(user?.role || "");
                const isBalance = p.status === "OUTSTANDING" || p.status === "SETTLED";
                const towards = isBalance ? paymentsTowards(payments, p) : [];
                const original = isBalance ? originalOutstandingAmount(payments, p) : p.amount;
                const towardsInvoice = p.notes?.startsWith("Payment towards ") ? p.notes.slice("Payment towards ".length).split(" ")[0] : null;
                const parentBalance = towardsInvoice ? payments.find((x: any) => x.invoiceNumber === towardsInvoice) : null;
                const fieldCls = "w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground";
                return (
                <div
                  className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
                  onClick={() => setSelectedPayment(null)}
                >
                  <div
                    className="bg-card border border-border w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="px-5 py-4 border-b border-border flex justify-between items-center bg-muted/20 flex-shrink-0">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2 min-w-0">
                        <Receipt className="h-4 w-4 text-primary flex-shrink-0" />
                        <span className="truncate">{isBalance ? "Outstanding Balance" : "Payment"} · {p.invoiceNumber}</span>
                      </h4>
                      <button
                        onClick={() => setSelectedPayment(null)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer flex-shrink-0"
                      >
                        Close
                      </button>
                    </div>
                    <div className="p-5 space-y-4 overflow-y-auto text-xs">
                      {paymentActionError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 font-semibold text-destructive">
                          {paymentActionError}
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-3">
                        <div>
                          {isBalance ? (
                            <>
                              <p className="text-[10px] font-bold text-muted-foreground uppercase">{p.status === "SETTLED" ? "Total paid" : "Still owed"}</p>
                              <p className="text-2xl font-black text-foreground">{formatAmount(p.status === "SETTLED" ? original : p.amount, p.currency)}</p>
                              {p.status === "OUTSTANDING" && original > p.amount && (
                                <p className="text-[11px] text-muted-foreground">
                                  {formatAmount(original - p.amount, p.currency)} paid of {formatAmount(original, p.currency)}
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="text-2xl font-black text-foreground">{formatAmount(p.amount, p.currency)}</p>
                          )}
                        </div>
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${paymentStatusClass(p.status)}`}>
                          {PAYMENT_STATUS_LABELS[p.status] || p.status}
                        </span>
                      </div>

                      {editOutstanding ? (
                        <div className="space-y-3 bg-muted/10 border border-border rounded-xl p-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-muted-foreground uppercase">Amount still owed ({p.currency})</label>
                            <input type="number" min="0" step="0.01" value={editOutstanding.amount} onChange={(e) => setEditOutstanding({ ...editOutstanding, amount: e.target.value })} className={fieldCls} />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-muted-foreground uppercase">Description</label>
                            <textarea rows={2} value={editOutstanding.notes} onChange={(e) => setEditOutstanding({ ...editOutstanding, notes: e.target.value })} className={`${fieldCls} resize-none`} />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <button onClick={() => setEditOutstanding(null)} className="text-xs font-bold py-2 rounded-xl border border-border bg-card hover:bg-secondary cursor-pointer">Cancel</button>
                            <button onClick={() => handleSaveOutstandingEdit(p)} className="text-xs font-bold py-2 rounded-xl bg-primary text-primary-foreground hover:opacity-90 cursor-pointer">Save Changes</button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <p className="text-[10px] font-bold text-muted-foreground uppercase">Description</p>
                          <p className="text-foreground mt-1 whitespace-pre-wrap break-words">{p.notes || "No description provided."}</p>
                          {parentBalance && (
                            <button onClick={() => openPaymentDetails(parentBalance)} className="text-primary font-semibold hover:underline mt-1 cursor-pointer">
                              View outstanding balance {parentBalance.invoiceNumber} →
                            </button>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-muted-foreground uppercase">Client</p>
                          <p className="text-foreground mt-0.5 truncate">{p.client?.firstName} {p.client?.lastName}</p>
                          <p className="text-[10px] text-muted-foreground font-mono">{p.client?.fileNumber}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-muted-foreground uppercase">Application</p>
                          <p className="text-foreground mt-0.5 truncate">{p.application?.serviceType || "Client-level"}</p>
                        </div>
                        {!isBalance && (
                          <div>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase">Method</p>
                            <p className="text-foreground mt-0.5">{p.method || "—"}</p>
                          </div>
                        )}
                        <div>
                          <p className="text-[10px] font-bold text-muted-foreground uppercase">Recorded</p>
                          <p className="text-foreground mt-0.5">{new Date(p.createdAt).toLocaleString()}</p>
                          <p className="text-[10px] text-muted-foreground">by {p.recordedBy?.name || "—"}</p>
                        </div>
                        {p.confirmedBy && (
                          <div>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase">
                              {p.status === "REJECTED" ? "Rejected by" : "Confirmed by"}
                            </p>
                            <p className="text-foreground mt-0.5">{p.confirmedBy.name}</p>
                          </div>
                        )}
                        {p.receiptUrl && (
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold text-muted-foreground uppercase">Receipt</p>
                            <a href={p.receiptUrl} download={p.receiptFileName || "receipt"} className="text-primary hover:underline font-semibold mt-0.5 inline-block truncate max-w-full">
                              {p.receiptFileName || "Download"}
                            </a>
                          </div>
                        )}
                      </div>

                      {/* Payments made towards this balance */}
                      {isBalance && (
                        <div className="pt-3 border-t border-border">
                          <p className="text-[10px] font-bold text-muted-foreground uppercase mb-2">Payments made</p>
                          {towards.length === 0 ? (
                            <p className="text-muted-foreground">No payments yet.</p>
                          ) : (
                            <ul className="space-y-1.5">
                              {towards.map((t: any) => (
                                <li key={t.id}>
                                  <button onClick={() => openPaymentDetails(t)} className="w-full flex items-center justify-between gap-2 bg-muted/20 hover:bg-muted/40 rounded-lg px-3 py-2 cursor-pointer text-left">
                                    <span className="min-w-0">
                                      <span className="font-semibold text-foreground">{formatAmount(t.amount, t.currency)}</span>
                                      <span className="text-[10px] text-muted-foreground ml-2">{new Date(t.createdAt).toLocaleDateString()} · {t.method || "—"}</span>
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap ${paymentStatusClass(t.status)}`}>
                                      {PAYMENT_STATUS_LABELS[t.status] || t.status}
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {/* Client pays (part of) the balance */}
                      {p.status === "OUTSTANDING" && !editOutstanding && (
                        <div className="pt-3 border-t border-border space-y-3">
                          <p className="text-[10px] font-bold text-muted-foreground uppercase">Record a payment</p>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-muted-foreground">Amount paid ({p.currency})</label>
                              <input type="number" min="0" step="0.01" max={p.amount} value={payOffAmount} onChange={(e) => setPayOffAmount(e.target.value)} className={fieldCls} />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-muted-foreground">Method</label>
                              <select value={payOffMethod} onChange={(e) => setPayOffMethod(e.target.value)} className={fieldCls}>
                                <option value="Bank Transfer">Bank Transfer</option>
                                <option value="Cash">Cash</option>
                                <option value="Card">Card</option>
                                <option value="Other">Other</option>
                              </select>
                            </div>
                          </div>
                          <input type="text" value={payOffNote} onChange={(e) => setPayOffNote(e.target.value)} placeholder="Note (optional)" className={fieldCls} />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setPayOffAmount(String(p.amount))}
                              className="text-[11px] font-bold px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary cursor-pointer whitespace-nowrap"
                            >
                              Full amount
                            </button>
                            <button
                              disabled={payOffLoading}
                              onClick={() => handlePayTowardsOutstanding(p)}
                              className="flex-1 text-xs font-bold py-2 rounded-xl bg-green-600 text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                            >
                              {payOffLoading ? "Saving…" : Number(payOffAmount) >= p.amount ? "✓ Record & Mark Paid Off" : "✓ Record Part-Payment"}
                            </button>
                          </div>
                          {!isAdminUser && (
                            <p className="text-[10px] text-muted-foreground">The payment will await admin confirmation; the balance is reduced straight away.</p>
                          )}
                        </div>
                      )}

                      {isAdminUser && !editOutstanding && (
                        <div className="pt-3 border-t border-border space-y-2">
                          {p.status === "PENDING" && (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                onClick={() => handleUpdatePaymentStatus(p.id, "CONFIRMED")}
                                className="text-xs font-bold py-2 rounded-xl bg-green-500/10 text-green-600 hover:bg-green-500/20 cursor-pointer"
                              >
                                ✓ Confirm
                              </button>
                              <button
                                onClick={() => handleUpdatePaymentStatus(p.id, "REJECTED")}
                                className="text-xs font-bold py-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer"
                              >
                                ✕ Reject
                              </button>
                            </div>
                          )}
                          {p.status === "OUTSTANDING" && (
                            <button
                              onClick={() => setEditOutstanding({ amount: String(p.amount), notes: p.notes || "" })}
                              className="w-full text-xs font-bold py-2 rounded-xl border border-border bg-card hover:bg-secondary flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Edit className="h-3.5 w-3.5" /> Edit Balance
                            </button>
                          )}
                          {!confirmDeletePayment ? (
                            <button
                              onClick={() => setConfirmDeletePayment(true)}
                              className="w-full text-xs font-bold py-2 rounded-xl border border-red-500/30 text-red-500 hover:bg-red-500/10 flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          ) : (
                            <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-3 space-y-2">
                              <p className="text-xs font-semibold text-foreground">
                                Delete {p.invoiceNumber}? This cannot be undone.
                                {towardsInvoice && p.status !== "REJECTED" && " The amount will be added back to the outstanding balance."}
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  onClick={() => setConfirmDeletePayment(false)}
                                  className="text-xs font-bold py-2 rounded-xl border border-border bg-card hover:bg-secondary cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  disabled={deletePaymentLoading}
                                  onClick={() => handleDeletePayment(p.id)}
                                  className="text-xs font-bold py-2 rounded-xl bg-red-500 text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                                >
                                  {deletePaymentLoading ? "Deleting…" : "Yes, Delete"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                );
              })()}
            </div>
          )}

          {/* Admin Protected: Quality Review */}
          {currentTab === "reviews" && user?.role.toUpperCase() === "ADMIN" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div>
                <h3 className="text-lg font-bold text-foreground">Quality Review Queue</h3>
                <p className="text-xs text-muted-foreground">Final assessment of files before embassy/portal submission.</p>
              </div>
              {qualityReviewsLoading ? (
                <div className="py-20 flex justify-center items-center">
                  <div className="h-10 w-10 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : qualityReviews.length === 0 ? (
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <div className="h-64 flex flex-col items-center justify-center border border-dashed border-border rounded-xl bg-muted/10">
                    <FileCheck2 className="h-8 w-8 text-muted-foreground/60 mb-2" />
                    <p className="text-xs font-bold text-foreground">No Pending Reviews</p>
                    <p className="text-[11px] text-muted-foreground mt-1">Quality reviews submitted by staff will appear here.</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {qualityReviews.map((r: any) => (
                    <div key={r.id} className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-sm font-bold text-foreground">{r.application?.client?.firstName} {r.application?.client?.lastName}</p>
                          <p className="text-xs text-muted-foreground font-mono">{r.application?.client?.fileNumber}</p>
                          <p className="text-xs text-muted-foreground">{r.application?.serviceType}</p>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          r.decision === "APPROVED" ? "bg-green-500/10 text-green-600" :
                          r.decision === "REJECTED" ? "bg-red-500/10 text-red-500" :
                          r.decision === "CORRECTIONS_REQUESTED" ? "bg-orange-500/10 text-orange-600" :
                          "bg-yellow-500/10 text-yellow-600"
                        }`}>{r.decision || "PENDING"}</span>
                      </div>
                      {r.notes && (
                        <div className="bg-muted/20 rounded-xl p-3 mb-3">
                          <p className="text-[10px] font-bold text-muted-foreground uppercase mb-1">Review Request Notes</p>
                          <p className="text-xs text-foreground">{r.notes}</p>
                        </div>
                      )}
                      {r.attachmentFileName && r.attachmentUrl && (
                        <div className="bg-muted/20 rounded-xl p-3 mb-3">
                          <p className="text-[10px] font-bold text-muted-foreground uppercase mb-1">Attachment</p>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-muted-foreground truncate max-w-[180px]">{r.attachmentFileName}</span>
                            <a href={`/api/quality-reviews/${r.id}/attachment`} target="_blank" rel="noopener noreferrer" className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 cursor-pointer no-underline">View</a>
                            <a href={`/api/quality-reviews/${r.id}/attachment`} download={r.attachmentFileName} className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer no-underline">Download</a>
                          </div>
                        </div>
                      )}
                      <div className="text-[10px] text-muted-foreground mb-3">
                        Requested by {r.reviewer?.name} · {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      </div>
                      {!r.decision && (
                        <div className="flex items-center gap-2">
                          <button disabled={reviewDecisionLoading === r.id} onClick={() => handleDecideReview(r.id, "APPROVED")} className="text-[10px] font-bold px-3 py-1.5 rounded-lg bg-green-500/10 text-green-600 hover:bg-green-500/20 cursor-pointer disabled:opacity-50">✓ Approve</button>
                          <button disabled={reviewDecisionLoading === r.id} onClick={() => { setReviewDecisionId(r.id); setReviewDecisionAction("CORRECTIONS_REQUESTED"); setReviewDecisionNotes(""); }} className="text-[10px] font-bold px-3 py-1.5 rounded-lg bg-orange-500/10 text-orange-600 hover:bg-orange-500/20 cursor-pointer disabled:opacity-50">Request Fixes</button>
                          <button disabled={reviewDecisionLoading === r.id} onClick={() => { setReviewDecisionId(r.id); setReviewDecisionAction("REJECTED"); setReviewDecisionNotes(""); }} className="text-[10px] font-bold px-3 py-1.5 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer disabled:opacity-50">✕ Reject</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Admin Protected: Reports */}
          {currentTab === "reports" && user?.role.toUpperCase() === "ADMIN" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div>
                <h3 className="text-lg font-bold text-foreground">Business Analytics Reports</h3>
                <p className="text-xs text-muted-foreground">Approval rates, stage bottlenecks, revenue, and staff performance.</p>
              </div>

              {/* Approval Rates + Revenue */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-xs text-foreground mb-4">Visa Approval Rates By Destination</h4>
                  {(() => {
                    const destMap: Record<string, { total: number; approved: number }> = {};
                    applications.forEach((a: any) => {
                      if (a.destinationCountry) {
                        if (!destMap[a.destinationCountry]) destMap[a.destinationCountry] = { total: 0, approved: 0 };
                        destMap[a.destinationCountry].total++;
                        if (a.decisionStatus === "APPROVED") destMap[a.destinationCountry].approved++;
                      }
                    });
                    const entries = Object.entries(destMap).sort((a, b) => b[1].total - a[1].total).slice(0, 6);
                    return entries.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-12 text-center">No application data yet</p>
                    ) : (
                      <div className="h-48 flex items-end justify-between p-4 gap-2 bg-muted/5 rounded-xl">
                        {entries.map(([country, stats], i) => {
                          const rate = stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0;
                          return (
                            <div key={i} className="flex-1 flex flex-col items-center gap-2">
                              <div className="w-full bg-primary/80 hover:bg-primary rounded-t-lg transition-all" style={{ height: `${Math.max(rate, 10)}%` }}></div>
                              <span className="text-[10px] font-bold text-foreground">{country}</span>
                              <span className="text-[9px] text-muted-foreground">{rate}% ({stats.approved}/{stats.total})</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-xs text-foreground mb-4">Revenue by Service Type</h4>
                  {(() => {
                    const svcMap: Record<string, { count: number; revenue: number }> = {};
                    payments.filter((p: any) => p.status === "CONFIRMED").forEach((p: any) => {
                      const svc = (p.application?.serviceType || p.client?.applications?.[0]?.serviceType || "Unknown");
                      if (!svcMap[svc]) svcMap[svc] = { count: 0, revenue: 0 };
                      svcMap[svc].count++;
                      svcMap[svc].revenue += p.amount || 0;
                    });
                    const entries = Object.entries(svcMap).sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5);
                    const maxR = Math.max(...entries.map(e => e[1].revenue), 1);
                    return entries.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-12 text-center">No confirmed payments yet</p>
                    ) : (
                      <div className="space-y-3">
                        {entries.map(([svc, stats], i) => (
                          <div key={i} className="space-y-1">
                            <div className="flex justify-between text-[10px] font-bold">
                              <span className="text-foreground">{svc}</span>
                              <span className="text-muted-foreground">₦{stats.revenue.toLocaleString()} ({stats.count} payments)</span>
                            </div>
                            <div className="h-2.5 w-full bg-muted/30 rounded-full overflow-hidden">
                              <div className="h-full bg-green-500 rounded-full" style={{ width: `${Math.round((stats.revenue / maxR) * 100)}%` }}></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Pipeline Bottleneck + Stage Duration */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-xs text-foreground mb-4">Pipeline Bottleneck Analysis</h4>
                  {(() => {
                    const stageCounts: Record<string, number> = {};
                    applications.forEach((a: any) => {
                      stageCounts[a.currentStage] = (stageCounts[a.currentStage] || 0) + 1;
                    });
                    const entries = STAGE_ORDER.slice(0, 10).map(s => [s, stageCounts[s] || 0] as const);
                    const maxC = Math.max(...entries.map(e => e[1]), 1);
                    return entries.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-12 text-center">No applications in pipeline</p>
                    ) : (
                      <div className="space-y-2">
                        {entries.map(([stage, count]) => (
                          <div key={stage} className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold text-foreground w-36 truncate flex-shrink-0">{STAGE_LABELS[stage]}</span>
                            <div className="flex-1 h-4 bg-muted/30 rounded-full overflow-hidden">
                              <div className={`h-full rounded-full transition-all duration-500 ${
                                count > 5 ? "bg-red-500/60" : count > 2 ? "bg-yellow-500/60" : "bg-primary/60"
                              }`} style={{ width: `${Math.round((count / maxC) * 100)}%` }}></div>
                            </div>
                            <span className="text-[10px] font-bold text-muted-foreground w-5 text-right">{count}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                  <h4 className="font-bold text-xs text-foreground mb-4">Task Completion by Staff</h4>
                  {(() => {
                    const taskMap: Record<string, { total: number; done: number }> = {};
                    tasks.forEach((t: any) => {
                      if (t.assignee) {
                        if (!taskMap[t.assignee.name]) taskMap[t.assignee.name] = { total: 0, done: 0 };
                        taskMap[t.assignee.name].total++;
                        if (t.status === "DONE") taskMap[t.assignee.name].done++;
                      }
                    });
                    const entries = Object.entries(taskMap).sort((a, b) => b[1].total - a[1].total);
                    return entries.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-12 text-center">No tasks assigned yet</p>
                    ) : (
                      <div className="space-y-3">
                        {entries.map(([name, stats], i) => {
                          const rate = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
                          return (
                            <div key={i} className="space-y-1">
                              <div className="flex justify-between text-[10px] font-bold">
                                <span className="text-foreground">{name}</span>
                                <span className="text-muted-foreground">{stats.done}/{stats.total} ({rate}%)</span>
                              </div>
                              <div className="h-2.5 w-full bg-muted/30 rounded-full overflow-hidden">
                                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${rate}%` }}></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* Admin Protected: Staff Management */}
          {currentTab === "staff" && user?.role.toUpperCase() === "ADMIN" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex justify-between items-center flex-wrap gap-4">
                <div>
                  <h3 className="text-lg font-bold text-foreground">Staff Management</h3>
                  <p className="text-xs text-muted-foreground">Manage internal users, update roles, and switch access states.</p>
                </div>
                <button 
                  onClick={() => {
                    setIsAddStaffOpen(true);
                    setAddStaffError(null);
                    setAddStaffSuccess(null);
                  }}
                  className="bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center gap-2 hover:opacity-90 transition-all cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" /> Add Staff Member
                </button>
              </div>

              {/* Add Staff Modal */}
              {isAddStaffOpen && (
                <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
                  <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200 animate-[zoom-in_0.2s_ease-out]">
                    <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                      <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                        <UserPlus className="h-4 w-4 text-primary" /> Add New Staff Member
                      </h4>
                      <button 
                        onClick={() => setIsAddStaffOpen(false)}
                        className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <form onSubmit={handleAddStaff} className="p-6 space-y-4">
                      {addStaffError && (
                        <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">
                          {addStaffError}
                        </div>
                      )}
                      {addStaffSuccess && (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600">
                          {addStaffSuccess}
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Full Name</label>
                        <input
                          type="text"
                          required
                          value={newStaffName}
                          onChange={(e) => setNewStaffName(e.target.value)}
                          placeholder="e.g. John Doe"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Email Address</label>
                        <input
                          type="email"
                          required
                          value={newStaffEmail}
                          onChange={(e) => setNewStaffEmail(e.target.value)}
                          placeholder="e.g. john@waypoint.com"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Phone Number</label>
                        <input
                          type="text"
                          value={newStaffPhone}
                          onChange={(e) => setNewStaffPhone(e.target.value)}
                          placeholder="e.g. +12345678"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Access Role</label>
                        <select
                          value={newStaffRole}
                          onChange={(e) => setNewStaffRole(e.target.value as any)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        >
                          <option value="STAFF">Staff (Assigned clients only)</option>
                          <option value="MANAGER">Manager (All clients, payments &amp; daily report review)</option>
                          <option value="ADMIN">Admin (Full System Access)</option>
                        </select>
                      </div>

                      <button
                        type="submit"
                        disabled={addStaffLoading}
                        className="w-full bg-primary text-primary-foreground font-semibold rounded-xl py-2.5 text-xs hover:opacity-95 shadow-md shadow-primary/10 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {addStaffLoading ? (
                          <div className="h-4 w-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          "Create Account"
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* Staff List Table */}
              <div className="bg-card border border-border rounded-2xl overflow-x-auto shadow-sm">
                {staffLoading ? (
                  <div className="py-12 flex justify-center items-center">
                    <div className="h-8 w-8 border-3 border-primary border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/25 text-muted-foreground text-[10px] font-bold uppercase tracking-wider">
                        <th className="py-3.5 px-6">Staff Member</th>
                        <th className="py-3.5 px-6">Access Role</th>
                        <th className="py-3.5 px-6">Phone</th>
                        <th className="py-3.5 px-6">Status</th>
                        <th className="py-3.5 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 text-xs">
                      {staffUsers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-muted-foreground">
                            No staff accounts found in the database.
                          </td>
                        </tr>
                      ) : (
                        staffUsers.map((member) => (
                          <tr key={member.id} className="hover:bg-muted/10 transition-colors">
                            <td className="py-3.5 px-6">
                              <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary text-xs uppercase">
                                  {member.name.slice(0, 2)}
                                </div>
                                <div>
                                  <p className="font-semibold text-foreground">{member.name}</p>
                                  <p className="text-[10px] text-muted-foreground">{member.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-6">
                              {member.id === user?.id ? (
                                <span className="inline-block px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider bg-purple-500/10 text-purple-600 border border-purple-500/20">
                                  {ROLE_LABELS[member.role.toUpperCase() as Role] || member.role} (you)
                                </span>
                              ) : (
                                <select
                                  value={member.role.toUpperCase()}
                                  onChange={(e) => handleChangeRole(member.id, e.target.value as Role)}
                                  aria-label={`Role for ${member.name}`}
                                  className={`text-[10px] font-extrabold uppercase tracking-wider rounded-lg px-2 py-1 border cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary ${
                                    member.role.toUpperCase() === "ADMIN"
                                      ? "bg-purple-500/10 text-purple-600 border-purple-500/20"
                                      : member.role.toUpperCase() === "MANAGER"
                                        ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                                        : "bg-blue-500/10 text-blue-600 border-blue-500/20"
                                  }`}
                                >
                                  {ROLES.map((r) => (
                                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                                  ))}
                                </select>
                              )}
                            </td>
                            <td className="py-3.5 px-6 text-muted-foreground font-medium">{member.phone || "—"}</td>
                            <td className="py-3.5 px-6">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                member.status === "active" 
                                  ? "bg-green-500/10 text-green-600" 
                                  : "bg-muted text-muted-foreground"
                              }`}>
                                {member.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-6 text-right space-x-2">
                              <button 
                                onClick={() => handleToggleStatus(member.id, member.status)}
                                className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition-all cursor-pointer ${
                                  member.status === "active"
                                    ? "bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20"
                                    : "bg-green-500/10 text-green-600 border-green-500/20 hover:bg-green-500/20"
                                }`}
                              >
                                {member.status === "active" ? "Deactivate" : "Activate"}
                              </button>
                              <button 
                                onClick={() => handleDeleteStaff(member.id, member.name)}
                                className="text-[10px] bg-red-500/10 text-red-600 border border-red-500/20 font-bold px-2 py-1 rounded-lg hover:bg-red-500/20 transition-all cursor-pointer"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {currentTab === "settings" && (
            <div className="space-y-8 animate-in fade-in duration-200 max-w-4xl">
              <div>
                <h3 className="text-lg font-bold text-foreground">Account & Platform Settings</h3>
                <p className="text-xs text-muted-foreground">Manage your credentials, update your personal profile, and toggle workspace alerts.</p>
              </div>

              {user?.role === "ADMIN" && <ServiceWorkflowEditor />}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* 1. Edit Profile Form */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm flex flex-col justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-foreground mb-1 flex items-center gap-2">
                      <UserIcon className="h-4 w-4 text-primary" /> Profile Details
                    </h4>
                    <p className="text-xs text-muted-foreground mb-4">Update your name and primary contact number.</p>

                    {profileError && (
                      <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive mb-4 animate-in fade-in">
                        {profileError}
                      </div>
                    )}
                    {profileSuccess && (
                      <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600 mb-4 animate-in fade-in">
                        {profileSuccess}
                      </div>
                    )}

                    <form onSubmit={handleUpdateProfile} className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase" htmlFor="profEmail">Email Address</label>
                        <input
                          id="profEmail"
                          type="email"
                          required
                          value={profileEmail}
                          onChange={(e) => setProfileEmail(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                        <p className="text-[10px] text-muted-foreground">Changing your email will log you out — sign in again with the new address.</p>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase" htmlFor="profName">Display Name</label>
                        <input
                          id="profName"
                          type="text"
                          required
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase" htmlFor="profPhone">Contact Number</label>
                        <input
                          id="profPhone"
                          type="text"
                          value={profilePhone}
                          onChange={(e) => setProfilePhone(e.target.value)}
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={profileLoading}
                        className="w-full bg-primary text-primary-foreground font-semibold rounded-xl py-2 text-xs hover:opacity-95 shadow-md shadow-primary/10 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {profileLoading ? (
                          <div className="h-4 w-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          "Save Changes"
                        )}
                      </button>
                    </form>
                  </div>
                </div>

                {/* 2. Change Password Form */}
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm flex flex-col justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-foreground mb-1 flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-primary" /> Update Password
                    </h4>
                    <p className="text-xs text-muted-foreground mb-4">Ensure your account stays protected by updating credentials regularly.</p>

                    {passwordError && (
                      <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive mb-4 animate-in fade-in">
                        {passwordError}
                      </div>
                    )}
                    {passwordSuccess && (
                      <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 text-xs font-semibold text-green-600 mb-4 animate-in fade-in">
                        {passwordSuccess}
                      </div>
                    )}

                    <form onSubmit={handleChangePassword} className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-muted-foreground uppercase" htmlFor="newPass">New Password</label>
                        <input
                          id="newPass"
                          type="password"
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min. 6 characters"
                          className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={passwordLoading}
                        className="w-full bg-primary text-primary-foreground font-semibold rounded-xl py-2 text-xs hover:opacity-95 shadow-md shadow-primary/10 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {passwordLoading ? (
                          <div className="h-4 w-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          "Change Password"
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              </div>

              {/* 3. General Platform Preferences */}
              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
                <h4 className="font-bold text-sm text-foreground mb-4">General Platform Preferences</h4>
                <div className="space-y-4">
                  <div className="flex justify-between items-center py-3 border-b border-border/80">
                    <div>
                      <p className="text-xs font-bold text-foreground">Enable in-app notifications</p>
                      <p className="text-[10px] text-muted-foreground">Show reminders on top navbar for task actions.</p>
                    </div>
                    <div className="w-9 h-5 bg-primary rounded-full relative cursor-pointer"><span className="absolute right-0.5 top-0.5 bg-card w-4 h-4 rounded-full"></span></div>
                  </div>
                  <div className="flex justify-between items-center py-3 border-b border-border/80">
                    <div>
                      <p className="text-xs font-bold text-foreground">Restrict document visibility</p>
                      <p className="text-[10px] text-muted-foreground">Only show document files to assigned staff members.</p>
                    </div>
                    <div className="w-9 h-5 bg-muted rounded-full relative cursor-pointer"><span className="absolute left-0.5 top-0.5 bg-card w-4 h-4 rounded-full"></span></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── DAILY REPORT TAB ─────────────────────────────────────────── */}
          {currentTab === "daily-report" && (
            <DailyReportTab user={user} staffUsers={staffUsers} />
          )}

          {/* Submission Details Modal */}
          {isSubmissionOpen && (
            <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                  <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                    <Send className="h-4 w-4 text-primary" /> Submission Details
                  </h4>
                  <button onClick={() => { setIsSubmissionOpen(false); setSubmissionAppId(null); }} className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer">Cancel</button>
                </div>
                <form onSubmit={handleSaveSubmission} className="p-6 space-y-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">Reference Number</label>
                    <input type="text" value={submissionForm.referenceNumber} onChange={(e) => setSubmissionForm({ ...submissionForm, referenceNumber: e.target.value })} placeholder="e.g. GWF123456789" className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-muted-foreground uppercase">Submission Date</label>
                      <input type="datetime-local" value={submissionForm.submittedAt} onChange={(e) => setSubmissionForm({ ...submissionForm, submittedAt: e.target.value })} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-muted-foreground uppercase">Biometrics Date</label>
                      <input type="datetime-local" value={submissionForm.biometricsAt} onChange={(e) => setSubmissionForm({ ...submissionForm, biometricsAt: e.target.value })} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">Portal</label>
                    <select value={submissionForm.portal} onChange={(e) => setSubmissionForm({ ...submissionForm, portal: e.target.value })} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground">
                      <option value="">Select portal...</option>
                      <option value="VFS Global">VFS Global</option>
                      <option value="TLScontact">TLScontact</option>
                      <option value="UKVI">UKVI</option>
                      <option value="IRCC">IRCC</option>
                      <option value="USCIS">USCIS</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">Notes</label>
                    <input type="text" value={submissionForm.notes} onChange={(e) => setSubmissionForm({ ...submissionForm, notes: e.target.value })} placeholder="Any submission notes..." className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground" />
                  </div>
                  <button type="submit" disabled={submissionSaving} className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50">
                    {submissionSaving ? <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> : "Save Submission"}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Request Review Modal */}
          {isRequestReviewOpen && (
            <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                  <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" /> Request Quality Review
                  </h4>
                  <button onClick={() => setIsRequestReviewOpen(false)} className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer">Cancel</button>
                </div>
                <form onSubmit={handleRequestReview} className="p-6 space-y-4">
                  {reviewError && (
                    <div className="bg-destructive/10 border border-destructive/30 rounded-xl p-3 text-xs font-semibold text-destructive">{reviewError}</div>
                  )}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">Review Notes</label>
                    <textarea value={newReviewNotes} onChange={(e) => setNewReviewNotes(e.target.value)} placeholder="Describe what needs review (e.g., SOP, Personal Statement, Cover Letter, or all related documents)..." rows={4} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground resize-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">Attachment (Optional)</label>
                    <input
                      type="file"
                      onChange={(e) => setNewReviewFile(e.target.files?.[0] || null)}
                      className="w-full text-xs text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 file:cursor-pointer"
                    />
                    {newReviewFile && (
                      <p className="text-[10px] text-muted-foreground">{newReviewFile.name} ({(newReviewFile.size / 1024).toFixed(0)} KB)</p>
                    )}
                  </div>
                  <button type="submit" disabled={reviewRequestLoading} className="w-full bg-primary text-primary-foreground text-xs font-bold px-4 py-2.5 rounded-xl shadow-md shadow-primary/10 flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50">
                    {reviewRequestLoading ? <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> : "Submit Review Request"}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Admin Review Decision Modal */}
          {reviewDecisionId !== null && reviewDecisionAction !== "APPROVED" && (
            <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6 border-b border-border flex justify-between items-center bg-muted/20">
                  <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" /> {reviewDecisionAction === "CORRECTIONS_REQUESTED" ? "Request Corrections" : "Reject Review"}
                  </h4>
                  <button onClick={() => { setReviewDecisionId(null); setReviewDecisionAction(""); setReviewDecisionNotes(""); }} className="text-muted-foreground hover:text-foreground font-semibold text-xs border border-border rounded-lg px-2 py-1 bg-card hover:bg-secondary cursor-pointer">Cancel</button>
                </div>
                <div className="p-6 space-y-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">Note for Staff</label>
                    <textarea value={reviewDecisionNotes} onChange={(e) => setReviewDecisionNotes(e.target.value)} placeholder="Explain what needs to be corrected or why the review is being rejected..." rows={4} className="w-full bg-muted/20 border border-border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary text-foreground resize-none" />
                  </div>
                  <button
                    onClick={() => { if (reviewDecisionId) handleDecideReview(reviewDecisionId, reviewDecisionAction, reviewDecisionNotes || undefined); }}
                    disabled={reviewDecisionLoading === reviewDecisionId}
                    className={`w-full text-xs font-bold px-4 py-2.5 rounded-xl shadow-md flex items-center justify-center gap-2 hover:opacity-90 transition-all cursor-pointer disabled:opacity-50 ${
                      reviewDecisionAction === "CORRECTIONS_REQUESTED" ? "bg-orange-500/10 text-orange-600 hover:bg-orange-500/20" : "bg-red-500/10 text-red-500 hover:bg-red-500/20"
                    }`}
                  >
                    {reviewDecisionLoading === reviewDecisionId ? <span className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> : `Confirm ${reviewDecisionAction === "CORRECTIONS_REQUESTED" ? "Corrections" : "Rejection"}`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Delete Application Modal */}
          {showDeleteAppModal && selectedApplication && (
            <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="bg-card border border-border w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="p-6 border-b border-border bg-muted/20">
                  <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
                    <Trash2 className="h-4 w-4 text-red-500" /> Delete Application
                  </h4>
                </div>
                <div className="p-6 space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Are you sure you want to delete this application? This will permanently remove all stage history, documents, payments, reviews, and checklist requirements for:
                  </p>
                  <p className="text-sm font-bold text-foreground">
                    {selectedApplication.client?.firstName} {selectedApplication.client?.lastName} — {selectedApplication.serviceType} to {selectedApplication.destinationCountry}
                  </p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setShowDeleteAppModal(false)} disabled={deleteAppLoading} className="flex-1 text-xs font-bold px-4 py-2.5 rounded-xl border border-border bg-card hover:bg-secondary cursor-pointer disabled:opacity-50">Cancel</button>
                    <button onClick={handleDeleteApplication} disabled={deleteAppLoading} className="flex-1 text-xs font-bold px-4 py-2.5 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1">
                      {deleteAppLoading ? <span className="h-4 w-4 border-2 border-red-500/30 border-t-red-500 rounded-full animate-spin" /> : "Delete Permanently"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
