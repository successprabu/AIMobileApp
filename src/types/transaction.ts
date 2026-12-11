export type TransactionType = "R" | "E" | "O";

export type TransactionFormData = {
  id: number;
  customerId: number;
  villageName: string;
  initial: string;
  name: string;
  oldAmount: number;
  newAmount: number;
  amount: number;
  remarks: string;
  phoneNo: string;
  createdBy: string;
  createdDt: string;
  updatedBy: string;
  updatedDt: string;
  isActive: boolean;
  type: TransactionType;
  returnStatus: string;
  returnRemark: string;
  functionId: number;
  /** Others transaction (type O) */
  others?: number;
  othersType?: string;
  othersRemark?: string;
  /** Others (gold): weight in grams, for the gold value. */
  weightGrams?: number | null;
  /** Which side collected it when the function has two (bride / groom). */
  side?: string | null;
  /** Id given on the phone, so a receipt sent twice (offline, retry) is saved once. */
  clientRef?: string;
  /** Ask the server to warn if the same name, village and amount is already in the function. */
  checkDuplicate?: boolean;
};

/** The earlier entry the server found when a receipt looks like a duplicate. */
export type DuplicateEntry = {
  id: number;
  name: string;
  initial?: string | null;
  villageName: string;
  amount: number;
  createdDt: string;
  side?: string | null;
  createdByName?: string | null;
};

export type LastRecordResponse = {
  result?: boolean;
  data?: {
    transaction?: {
      id?: number;
      clientRef?: string;
      villageName?: string;
      initial?: string;
      name?: string;
      oldAmount?: number;
      newAmount?: number;
      amount?: number;
      payMode?: string;
      createdDt?: string;
    };
    totalTrans?: number;
    totalAmount?: number;
  };
};

export type TransactionSaveResponse = {
  result: boolean;
  message?: string;
  data?: LastRecordResponse["data"] & { duplicate?: DuplicateEntry; alreadySaved?: boolean };
};

export type ImportRecord = {
  id: number;
  name: string;
  villageName: string;
  amount: number;
  oldAmount: number;
  newAmount: number;
  initial: string;
  phoneNo: string;
  remarks: string;
  isSelected: boolean;
  customerId?: number;
  functionId?: number;
  createdBy?: string;
  createdDt?: string;
  updatedBy?: string;
  updatedDt?: string;
  originalText?: string;
};

export type SuggestionField =
  | "villageName"
  | "name"
  | "initial"
  | "remarks"
  | "othersRemark";

export type TransactionRecord = TransactionFormData & {
  id: number;
};

export type TransactionListResponse = {
  result?: boolean;
  message?: string;
  data?: {
    transactions?: TransactionRecord[];
    totalPages?: number;
  };
};

export type TransactionDeleteResponse = {
  result?: boolean;
  message?: string;
};
