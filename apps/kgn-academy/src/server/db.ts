export type SortDirection = 'asc' | 'desc';

export type DbAdapter = (
  tableOrDomain: string,
  method: string,
  params?: Record<string, any>
) => Promise<any>;

let activeAdapter: DbAdapter | null = null;

export function registerDbAdapter(adapter: DbAdapter): void {
  activeAdapter = adapter;
}

function callAdapter(tableOrDomain: string, method: string, params: Record<string, any> = {}): Promise<any> {
  if (!activeAdapter) {
    throw new Error('Database runtime has not been initialized.');
  }
  return activeAdapter(tableOrDomain, method, params);
}

export interface TableClient<TRecord extends Record<string, any> = Record<string, any>> {
  findAll(params?: {
    filters?: Record<string, any>;
    sort?: Array<{ field: string; direction: SortDirection }>;
    limit?: number;
    offset?: number;
  }): Promise<{ records: TRecord[]; hasMore: boolean }>;
  findOne(params: { id?: string; filters?: Record<string, any> }): Promise<TRecord | undefined>;
  create(params: { record: Record<string, any> }): Promise<TRecord>;
  update(params: { id: string; record: Record<string, any> }): Promise<{ id: string; fields: Record<string, any> }>;
  delete(params: { id: string }): Promise<{ success: boolean; id: string }>;
  bulkCreate(params: {
    records: Record<string, any>[];
    matchOn?: string[];
  }): Promise<{ success: boolean; records: TRecord[] }>;
}

function createTableClient<TRecord extends Record<string, any>>(tableName: string): TableClient<TRecord> {
  return {
    findAll: (params = {}) => callAdapter(tableName, 'findAll', params),
    findOne: (params) => callAdapter(tableName, 'findOne', params),
    create: (params) => callAdapter(tableName, 'create', params),
    update: (params) => callAdapter(tableName, 'update', params),
    delete: (params) => callAdapter(tableName, 'delete', params),
    bulkCreate: (params) => callAdapter(tableName, 'bulkCreate', params),
  };
}

export interface StudentRecord {
  id: string;
  studentName: string;
  admissionNumber: string;
  class: string;
  academicSession: string;
  fatherName: string;
  motherName: string;
  phone: string;
  address: string;
  dateOfBirth: string;
  admissionDate: string;
  monthlyFee: number;
  openingBalance: number;
  status: string;
  createdAt?: string;
}

export interface ClassFeeRecord {
  id: string;
  class: string;
  academicSession: string;
  monthlyFee: number;
  createdAt?: string;
}

export interface FeeBillRecord {
  id: string;
  billNumber: string;
  student: string;
  academicSession: string;
  billDate: string;
  monthsLabel: string;
  monthsTotal: number;
  previousBalance: number;
  totalDue: number;
  billStatus: string;
  notes: string;
  createdBy: string;
  createdAt?: string;
}

export interface BillMonthRecord {
  id: string;
  monthKey: string;
  bill: string;
  student: string;
  academicSession: string;
  month: string;
  monthOrder: number;
  feeAmount: number;
  cancelled: boolean;
  createdAt?: string;
}

export interface PaymentRecord {
  id: string;
  receiptNumber: string;
  bill: string;
  student: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionReference: string;
  paymentStatus: string;
  notes: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  recordedBy: string | null;
  createdAt?: string;
}

export interface AdminRecord {
  id: string;
  email: string;
  user?: string | string[] | null;
  role: string;
  passwordHash?: string | null;
  createdAt?: string;
}

export interface ExternalFeeBillRecord {
  id: string;
  billNumber: string;
  student: string;
  billDate: string;
  items: string;
  totalAmount: number;
  amountPaid: number;
  paymentMethod: string;
  billStatus: string;
  notes: string;
  editHistory: string;
  createdAt?: string;
}

export const db = {
  students: createTableClient<StudentRecord>('Students'),
  classFees: createTableClient<ClassFeeRecord>('ClassFees'),
  feeBills: createTableClient<FeeBillRecord>('FeeBills'),
  billMonths: createTableClient<BillMonthRecord>('BillMonths'),
  payments: createTableClient<PaymentRecord>('Payments'),
  admins: createTableClient<AdminRecord>('Admins'),
  externalFeeBills: createTableClient<ExternalFeeBillRecord>('ExternalFeeBills'),
  sql: (params: {
    query: string;
    params?: unknown[];
  }): Promise<{ rows: Record<string, unknown>[]; columns: unknown[]; rowCount: number; truncated: boolean }> =>
    callAdapter('Db', 'executeSql', params),
};
