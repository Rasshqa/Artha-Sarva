export type TaxStatus = "NON_PKP" | "PKP";
export type TaxpayerType = "ORANG_PRIBADI" | "BADAN";

export type AccountCategory =
  | "ASET"
  | "LIABILITAS"
  | "EKUITAS"
  | "PENDAPATAN"
  | "BEBAN";

export type NormalBalance = "DEBIT" | "CREDIT";

export type AccountingPeriodStatus = "TERBUKA" | "TUTUP_BUKU";

export interface Entity {
  id: string;
  name: string;
  taxStatus: TaxStatus;
  taxpayerType: TaxpayerType;
  businessType: string;
  npwp: string | null;
  isDemoSeed: boolean;
  createdAt: string;
}

export interface ChartOfAccount {
  id: string;
  entityId: string;
  code: string;
  name: string;
  category: AccountCategory;
  normalBalance: NormalBalance;
  isCashOrBank: boolean;
  isActive: boolean;
}

export interface AccountingPeriod {
  id: string;
  entityId: string;
  label: string;
  startDate: string;
  endDate: string;
  status: AccountingPeriodStatus;
  closedAt: string | null;
}

export interface EntityContext {
  entity: Entity;
  accounts: ChartOfAccount[];
  periods: AccountingPeriod[];
  pendingApprovalCount: number;
  cashBalance: number;
}

export type JournalEntryStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "POSTED"
  | "REJECTED";

export type JournalSourceType = "MANUAL" | "AGENT" | "CORRECTION" | "SEED";

export interface JournalLine {
  id: string;
  journalEntryId: string;
  entityId: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountCategory: AccountCategory;
  lineNo: number;
  debit: number;
  credit: number;
  memo: string;
}

export interface JournalEntry {
  id: string;
  entityId: string;
  periodId: string;
  periodLabel: string;
  entryNumber: string;
  entryDate: string;
  description: string;
  status: JournalEntryStatus;
  sourceType: JournalSourceType;
  sourceDocumentId: string | null;
  reversesEntryId: string | null;
  reversesEntryNumber: string | null;
  rationale: string;
  createdBy: string;
  postedAt: string | null;
  postedBy: string | null;
  createdAt: string;
  updatedAt: string;
  totalDebit: number;
  totalCredit: number;
  lines: JournalLine[];
}

export type ApprovalRequestType =
  | "POST_JOURNAL"
  | "CORRECTION_JOURNAL"
  | "CLOSE_PERIOD"
  | "FINALIZE_TAX_SUMMARY";

export type ApprovalRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "EDITED_AND_APPROVED"
  | "REJECTED";

export interface ApprovalEvidenceItem {
  label: string;
  detail: string;
  refId?: string;
}

export interface ApprovalRequest {
  id: string;
  entityId: string;
  requestType: ApprovalRequestType;
  status: ApprovalRequestStatus;
  targetJournalEntryId: string | null;
  targetPeriodId: string | null;
  requestedBy: string;
  rationale: string;
  evidenceSummary: ApprovalEvidenceItem[];
  beforeState: Record<string, unknown> | null;
  proposedState: Record<string, unknown>;
  afterState: Record<string, unknown> | null;
  decisionBy: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
  createdAt: string;
  journalEntry: JournalEntry | null;
  period: AccountingPeriod | null;
}

export interface AuditLog {
  id: string;
  entityId: string;
  actor: string;
  action: string;
  targetType: string;
  targetId: string | null;
  rationale: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  createdAt: string;
}
