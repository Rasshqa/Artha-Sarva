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
}
