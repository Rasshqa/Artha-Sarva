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

export type UserRole = "PEMILIK_UMKM" | "AKUNTAN_KJA";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export type SessionMode = "SANDBOX" | "AUTHENTICATED";

export interface WorkspaceSession {
  mode: SessionMode;
  ownerScope: string;
  actorLabel: string;
  user: AuthUser | null;
  sandboxSessionId: string | null;
}

export interface Entity {
  id: string;
  name: string;
  taxStatus: TaxStatus;
  taxpayerType: TaxpayerType;
  businessType: string;
  npwp: string | null;
  isDemoSeed: boolean;
  ownerScope?: string;
  lastActiveAt?: string;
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
  openAnomalyCount: number;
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

export type SourceDocumentType =
  | "RECEIPT"
  | "INVOICE"
  | "TRANSFER_PROOF"
  | "BANK_STATEMENT"
  | "OTHER";

export type SourceDocumentStatus = "UPLOADED" | "EXTRACTED" | "PARSED" | "ERROR";

export type StorageBackend = "SUPABASE" | "LOCAL";

export interface ExtractedLineItem {
  name: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface FieldConfidence {
  vendor: number;
  documentDate: number;
  invoiceNumber: number;
  totalAmount: number;
  taxHints: number;
}

export interface ExtractedDocumentData {
  vendor: string;
  documentDate: string;
  invoiceNumber: string;
  lineItems: ExtractedLineItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  taxHints: string[];
  fieldConfidences: FieldConfidence;
  overallConfidence: number;
  lowConfidenceFields: string[];
  suggestedAccountCode: string;
  suggestedPaymentAccountCode: string;
  notes: string;
}

export interface SourceDocument {
  id: string;
  entityId: string;
  documentType: SourceDocumentType;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath: string;
  storageBackend: StorageBackend;
  contentHash: string;
  status: SourceDocumentStatus;
  extractedData: ExtractedDocumentData | null;
  confidenceScore: number | null;
  isSyntheticSample: boolean;
  createdBy: string;
  createdAt: string;
}

export type BankMutationDirection = "CR" | "DB";

export type ReconciliationStatus = "UNMATCHED" | "MATCHED" | "MISMATCHED";

export interface BankMutation {
  id: string;
  entityId: string;
  sourceDocumentId: string | null;
  bankName: string;
  mutationDate: string;
  description: string;
  referenceNo: string;
  direction: BankMutationDirection;
  amount: number;
  balanceAfter: number | null;
  reconciliationStatus: ReconciliationStatus;
  matchedJournalEntryId: string | null;
  matchedJournalEntryNumber: string | null;
  reconciliationNote: string;
  createdAt: string;
}

export interface ReconciliationSummary {
  total: number;
  matched: number;
  mismatched: number;
  unmatched: number;
  mutations: BankMutation[];
}

export type AnomalyClass =
  | "DUPLICATE_DOCUMENT_OR_TX"
  | "BANK_MUTATION_MISMATCH"
  | "UNBALANCED_JOURNAL_OR_LEDGER"
  | "UNUSUAL_TRANSACTION"
  | "MISCLASSIFICATION_OR_TAX_RISK";

export type AnomalySeverity = "KRITIS" | "PERINGATAN" | "INFO";

export type AnomalyStatus =
  | "OPEN"
  | "CORRECTION_PROPOSED"
  | "RESOLVED"
  | "DISMISSED";

export interface Anomaly {
  id: string;
  entityId: string;
  anomalyClass: AnomalyClass;
  severity: AnomalySeverity;
  status: AnomalyStatus;
  title: string;
  description: string;
  dedupeKey: string;
  relatedDocumentId: string | null;
  relatedJournalEntryId: string | null;
  relatedBankMutationId: string | null;
  proposedCorrectionApprovalId: string | null;
  metadata: Record<string, unknown>;
  detectedAt: string;
  resolvedAt: string | null;
}

export type TaxRegulationCategory =
  | "PP_55_2022"
  | "UU_HPP"
  | "PMK_PPN"
  | "SAK_EMKM";

export interface TaxRegulationCitation {
  id: string;
  code: string;
  title: string;
  category: TaxRegulationCategory;
  articleRef: string;
  summary: string;
  url: string;
}

export interface FinancialStatementLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  category: AccountCategory;
  normalBalance: NormalBalance;
  debitTotal: number;
  creditTotal: number;
  balance: number;
}

export interface IncomeStatement {
  revenues: FinancialStatementLine[];
  expenses: FinancialStatementLine[];
  totalRevenue: number;
  totalExpenses: number;
  netIncome: number;
}

export interface BalanceSheet {
  assets: FinancialStatementLine[];
  liabilities: FinancialStatementLine[];
  equity: FinancialStatementLine[];
  currentPeriodEarnings: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  difference: number;
  isBalanced: boolean;
}

export interface FinancialStatements {
  entity: Entity;
  period: AccountingPeriod;
  generatedAt: string;
  postedJournalCount: number;
  incomeStatement: IncomeStatement;
  balanceSheet: BalanceSheet;
}

export type TaxRegime = "PPH_FINAL_UMKM" | "PPN_PKP";
export type TaxSummaryStatus = "DRAFT" | "PENDING_APPROVAL" | "FINALIZED";

export interface TaxSummary {
  id: string;
  entityId: string;
  periodId: string;
  periodLabel: string;
  taxRegime: TaxRegime;
  taxpayerType: TaxpayerType;
  status: TaxSummaryStatus;
  periodGrossTurnover: number;
  cumulativeAnnualTurnover: number;
  exemptTurnover: number;
  taxableBase: number;
  taxRate: number;
  ppnMasukan: number;
  ppnKeluaran: number;
  netTaxPayable: number;
  ppnPosition: "KURANG_BAYAR" | "LEBIH_BAYAR" | "NIHIL" | null;
  calculationNotes: string;
  citations: TaxRegulationCitation[];
  approvalRequestId: string | null;
  finalizedAt: string | null;
  finalizedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AgentRunTriggerMode = "WORKFLOW" | "COMMAND_BAR";

export type AgentRunStatus =
  | "RUNNING"
  | "AWAITING_APPROVAL"
  | "COMPLETED"
  | "FAILED";

export type AgentToolCategory = "AUTONOMOUS" | "HITL_GATED";

export type AgentToolCallStatus = "SUCCESS" | "ERROR";

export interface AgentToolCall {
  id: string;
  runId: string;
  entityId: string;
  stepIndex: number;
  toolName: string;
  toolCategory: AgentToolCategory;
  args: Record<string, unknown>;
  outcome: Record<string, unknown> | null;
  outcomeSummary: string;
  status: AgentToolCallStatus;
  durationMs: number;
  createdAt: string;
}

export interface AgentRun {
  id: string;
  entityId: string;
  triggerMode: AgentRunTriggerMode;
  instruction: string;
  adapterMode: "LIVE" | "STUB";
  modelId?: string | null;
  fallbackUsed?: boolean;
  fallbackReason?: string | null;
  hitlOutcomeSummary?: string | null;
  hitlSyncedAt?: string | null;
  status: AgentRunStatus;
  planSteps: string[];
  summary: string;
  pendingApprovalIds: string[];
  errorMessage: string | null;
  actor: string;
  startedAt: string;
  completedAt: string | null;
  toolCalls: AgentToolCall[];
}

export type AgentStreamEvent =
  | {
      type: "run_started";
      runId: string;
      triggerMode: AgentRunTriggerMode;
      instruction: string;
      adapterMode: "LIVE" | "STUB";
      modelId?: string;
    }
  | {
      type: "fallback_activated";
      runId: string;
      adapterMode: "STUB";
      reason: string;
    }
  | {
      type: "plan";
      runId: string;
      steps: string[];
    }
  | {
      type: "tool_call_start";
      runId: string;
      stepIndex: number;
      toolName: string;
      toolCategory: AgentToolCategory;
      args: Record<string, unknown>;
    }
  | {
      type: "tool_call_result";
      runId: string;
      toolCall: AgentToolCall;
    }
  | {
      type: "approval_pause";
      runId: string;
      pendingApprovalIds: string[];
      message: string;
    }
  | {
      type: "run_completed";
      run: AgentRun;
    }
  | {
      type: "run_error";
      runId: string;
      error: string;
    };

export type AgentConversationRole = "USER" | "ASSISTANT" | "SYSTEM";

export interface AgentChatToolSummary {
  stepIndex: number;
  toolName: string;
  toolCategory: AgentToolCategory;
  status: AgentToolCallStatus;
  outcomeSummary: string;
  durationMs: number;
  args?: Record<string, unknown>;
}

export interface AgentChatAttachment {
  id: string;
  fileName: string;
  documentType: SourceDocumentType;
  mimeType: string;
  fileSizeBytes: number;
  status: SourceDocumentStatus;
  confidenceScore: number | null;
  extractedVendor: string | null;
  extractedTotalAmount: number | null;
  extractedDate: string | null;
}

export interface AgentChatContextMetadata {
  currentRoute?: string | null;
  activePeriodId?: string | null;
  activePeriodLabel?: string | null;
  adapterMode?: "LIVE" | "STUB";
  modelId?: string | null;
  fallbackUsed?: boolean;
  fallbackReason?: string | null;
  planSteps?: string[];
  eventKind?: "CHAT" | "HITL_DECISION_UPDATE";
  approvalId?: string;
  approvalStatus?: ApprovalRequestStatus;
  decisionBy?: string | null;
}

export interface AgentConversationSummary {
  id: string;
  entityId: string;
  ownerScope: string;
  title: string;
  createdBy: string;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessagePreview: string;
}

export interface AgentConversationMessage {
  id: string;
  conversationId: string;
  entityId: string;
  role: AgentConversationRole;
  content: string;
  agentRunId: string | null;
  attachmentDocumentIds: string[];
  attachments: AgentChatAttachment[];
  toolCallsSummary: AgentChatToolSummary[];
  approvalRequestIds: string[];
  approvals: ApprovalRequest[];
  contextMetadata: AgentChatContextMetadata;
  createdAt: string;
}

export interface AgentConversationDetail {
  conversation: AgentConversationSummary;
  messages: AgentConversationMessage[];
}

export type AgentChatStreamEvent =
  | {
      type: "message_started";
      conversationId: string;
      conversationTitle: string;
      userMessage: AgentConversationMessage;
      assistantMessageId: string;
      runId: string;
      adapterMode: "LIVE" | "STUB";
      modelId?: string;
    }
  | {
      type: "fallback_activated";
      conversationId: string;
      runId: string;
      adapterMode: "STUB";
      reason: string;
    }
  | {
      type: "plan";
      conversationId: string;
      runId: string;
      steps: string[];
    }
  | {
      type: "tool_call_start";
      conversationId: string;
      runId: string;
      stepIndex: number;
      toolName: string;
      toolCategory: AgentToolCategory;
      args: Record<string, unknown>;
    }
  | {
      type: "tool_call_result";
      conversationId: string;
      runId: string;
      toolCall: AgentToolCall;
    }
  | {
      type: "text_delta";
      conversationId: string;
      messageId: string;
      delta: string;
    }
  | {
      type: "approval_pause";
      conversationId: string;
      runId: string;
      pendingApprovalIds: string[];
      approvals: ApprovalRequest[];
      message: string;
    }
  | {
      type: "message_completed";
      conversationId: string;
      conversation: AgentConversationSummary;
      userMessage: AgentConversationMessage;
      assistantMessage: AgentConversationMessage;
      run: AgentRun;
    }
  | {
      type: "error";
      conversationId?: string;
      runId?: string;
      error: string;
    };
