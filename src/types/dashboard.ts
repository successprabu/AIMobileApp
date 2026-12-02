export type DashboardSummary = {
  totalRcdAmount?: number;
  totalRcdTransaction?: number;
  totalPlaces?: number;
  totalExpenses?: number;
  totalOthers?: number;
  /** Moi per side when the function has two (bride / groom). */
  bySide?: { side: string; amount: number; count: number }[];
  [key: string]: number | string | undefined | { side: string; amount: number; count: number }[];
};

export type DashboardDetailRow = {
  name: string;
  transactionCount?: number;
  expenseCount?: number;
  transactions?: number;
  expenses?: number;
};

export type DashboardApiResponse<T> = {
  result?: boolean;
  message?: string;
  data?: T;
};
