// PostgreSQL runtime for Supabase, executing parameterized SQL queries.
import { Pool } from 'pg';
import { getCsvTables } from './dataRuntime';
import { registerDbAdapter } from './db';

type ColType = 'text' | 'uuid' | 'date' | 'timestamptz' | 'numeric' | 'int' | 'boolean' | 'jsonb';

interface TableConfig {
  pgTable: string;
  fields: Record<string, { col: string; type: ColType }>;
  conflictCols?: string[];
}

const TABLES: Record<string, TableConfig> = {
  Students: {
    pgTable: 'public.students',
    fields: {
      studentName: { col: 'student_name', type: 'text' },
      admissionNumber: { col: 'admission_number', type: 'text' },
      class: { col: 'class', type: 'text' },
      academicSession: { col: 'academic_session', type: 'text' },
      fatherName: { col: 'father_name', type: 'text' },
      motherName: { col: 'mother_name', type: 'text' },
      phone: { col: 'phone', type: 'text' },
      address: { col: 'address', type: 'text' },
      dateOfBirth: { col: 'date_of_birth', type: 'date' },
      admissionDate: { col: 'admission_date', type: 'date' },
      monthlyFee: { col: 'monthly_fee', type: 'numeric' },
      openingBalance: { col: 'opening_balance', type: 'numeric' },
      status: { col: 'status', type: 'text' },
    },
  },
  ClassFees: {
    pgTable: 'public.class_fees',
    conflictCols: ['class', 'academic_session'],
    fields: {
      class: { col: 'class', type: 'text' },
      academicSession: { col: 'academic_session', type: 'text' },
      monthlyFee: { col: 'monthly_fee', type: 'numeric' },
    },
  },
  FeeBills: {
    pgTable: 'public.fee_bills',
    fields: {
      billNumber: { col: 'bill_number', type: 'text' },
      student: { col: 'student_id', type: 'uuid' },
      academicSession: { col: 'academic_session', type: 'text' },
      billDate: { col: 'bill_date', type: 'date' },
      monthsLabel: { col: 'months_label', type: 'text' },
      monthsTotal: { col: 'months_total', type: 'numeric' },
      previousBalance: { col: 'previous_balance', type: 'numeric' },
      totalDue: { col: 'total_due', type: 'numeric' },
      billStatus: { col: 'bill_status', type: 'text' },
      notes: { col: 'notes', type: 'text' },
      createdBy: { col: 'created_by', type: 'text' },
    },
  },
  BillMonths: {
    pgTable: 'public.bill_months',
    fields: {
      monthKey: { col: 'month_key', type: 'text' },
      bill: { col: 'bill_id', type: 'uuid' },
      student: { col: 'student_id', type: 'uuid' },
      academicSession: { col: 'academic_session', type: 'text' },
      month: { col: 'month', type: 'text' },
      monthOrder: { col: 'month_order', type: 'int' },
      feeAmount: { col: 'fee_amount', type: 'numeric' },
      cancelled: { col: 'cancelled', type: 'boolean' },
    },
  },
  Payments: {
    pgTable: 'public.payments',
    fields: {
      receiptNumber: { col: 'receipt_number', type: 'text' },
      bill: { col: 'bill_id', type: 'uuid' },
      student: { col: 'student_id', type: 'uuid' },
      amount: { col: 'amount', type: 'numeric' },
      paymentDate: { col: 'payment_date', type: 'date' },
      paymentMethod: { col: 'payment_method', type: 'text' },
      transactionReference: { col: 'transaction_reference', type: 'text' },
      paymentStatus: { col: 'payment_status', type: 'text' },
      notes: { col: 'notes', type: 'text' },
      verifiedBy: { col: 'verified_by', type: 'text' },
      verifiedAt: { col: 'verified_at', type: 'timestamptz' },
      recordedBy: { col: 'recorded_by', type: 'text' },
    },
  },
  Admins: {
    pgTable: 'public.admins',
    fields: {
      email: { col: 'email', type: 'text' },
      user: { col: 'user_id', type: 'text' },
      role: { col: 'role', type: 'text' },
      passwordHash: { col: 'password_hash', type: 'text' },
    },
  },
  ExternalFeeBills: {
    pgTable: 'public.external_fee_bills',
    fields: {
      billNumber: { col: 'bill_number', type: 'text' },
      student: { col: 'student_id', type: 'uuid' },
      billDate: { col: 'bill_date', type: 'date' },
      items: { col: 'items', type: 'jsonb' },
      totalAmount: { col: 'total_amount', type: 'numeric' },
      amountPaid: { col: 'amount_paid', type: 'numeric' },
      paymentMethod: { col: 'payment_method', type: 'text' },
      billStatus: { col: 'bill_status', type: 'text' },
      notes: { col: 'notes', type: 'text' },
      editHistory: { col: 'edit_history', type: 'text' },
    },
  },
};

function selectList(cfg: TableConfig): string {
  const cols = ['id::text AS "id"', 'created_at::text AS "createdAt"'];
  for (const [sdkKey, def] of Object.entries(cfg.fields)) {
    if (def.type === 'date') {
      cols.push(`to_char(${def.col}, 'YYYY-MM-DD') AS "${sdkKey}"`);
    } else if (def.type === 'uuid') {
      cols.push(`${def.col}::text AS "${sdkKey}"`);
    } else if (def.type === 'numeric' || def.type === 'int') {
      cols.push(`COALESCE(${def.col}, 0)::float8 AS "${sdkKey}"`);
    } else if (def.type === 'timestamptz') {
      cols.push(`${def.col}::text AS "${sdkKey}"`);
    } else {
      cols.push(`${def.col} AS "${sdkKey}"`);
    }
  }
  return cols.join(', ');
}

function normalizeOutRow(cfg: TableConfig, row: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = { id: String(row.id), createdAt: row.createdAt ?? undefined };
  for (const [sdkKey, def] of Object.entries(cfg.fields)) {
    const val = row[sdkKey];
    if (def.type === 'jsonb') {
      out[sdkKey] = typeof val === 'string' ? val : JSON.stringify(val ?? []);
    } else if (def.type === 'numeric' || def.type === 'int') {
      out[sdkKey] = Number(val ?? 0);
    } else if (def.type === 'boolean') {
      out[sdkKey] = Boolean(val);
    } else if (def.type === 'uuid') {
      out[sdkKey] = val ?? '';
    } else {
      out[sdkKey] = val ?? null;
    }
  }
  return out;
}

function toDbValue(def: { col: string; type: ColType }, raw: unknown): unknown {
  const val = Array.isArray(raw) && def.type === 'uuid' ? raw[0] : raw;
  if (val === undefined) return undefined;
  if (val === null) return null;
  switch (def.type) {
    case 'uuid': {
      const s = String(val).trim();
      return s || null;
    }
    case 'date': {
      const s = String(val).trim();
      return s || null;
    }
    case 'timestamptz': {
      const s = String(val).trim();
      return s || null;
    }
    case 'numeric':
      return Number(val || 0);
    case 'int':
      return Math.trunc(Number(val || 0));
    case 'boolean':
      return Boolean(val);
    case 'jsonb':
      return typeof val === 'string' ? val : JSON.stringify(val);
    default:
      return String(val);
  }
}

function parseParamIndex(query: string, pattern: RegExp): number | null {
  const m = query.match(pattern);
  return m ? Number(m[1]) - 1 : null;
}

export function initSupabaseRuntime(connectionString: string) {
  let normalizedUrl = connectionString.trim();
  try {
    const parsed = new URL(normalizedUrl);
    parsed.searchParams.delete('sslmode');
    parsed.searchParams.delete('pgbouncer');
    normalizedUrl = parsed.toString();
  } catch {
    // Leave as-is if URL cannot be parsed; pg will report the real error
  }

  let pool: Pool | null = null;
  const getPool = () => {
    if (!pool) {
      pool = new Pool({
        connectionString: normalizedUrl,
        ssl: { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 6000,
        query_timeout: 8000,
        allowExitOnIdle: true,
      });
      pool.on('error', (err) => {
        console.error('[Supabase Pool] Idle client error:', err.message);
      });
    }
    return pool;
  };

  let seedPromise: Promise<void> | null = null;
  async function ensureSeeded() {
    if (!seedPromise) {
      seedPromise = (async () => {
        const p = getPool();
        await p.query(`ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS password_hash text`).catch(() => {});
        const check = await p.query(
          `SELECT (SELECT COUNT(*)::int FROM public.students) + (SELECT COUNT(*)::int FROM public.class_fees) + (SELECT COUNT(*)::int FROM public.admins) AS c`
        );
        if (Number(check.rows[0]?.c ?? 0) > 0) return;

        let csv: ReturnType<typeof getCsvTables>;
        try {
          csv = getCsvTables();
        } catch {
          return;
        }

        const client = await p.connect();
        try {
          await client.query('BEGIN');

          const admins = [...csv.Admins.values()];
          if (admins.length > 0) {
            await client.query(
              `INSERT INTO public.admins (id, email, user_id, role)
               SELECT * FROM UNNEST($1::uuid[], $2::text[], $3::text[], $4::text[])
               ON CONFLICT (id) DO NOTHING`,
              [
                admins.map((a) => a.id),
                admins.map((a) => a.email),
                admins.map((a) => a.user ?? null),
                admins.map((a) => a.role || 'Administrator'),
              ]
            );
          }

          const classFees = [...csv.ClassFees.values()];
          if (classFees.length > 0) {
            await client.query(
              `INSERT INTO public.class_fees (id, class, academic_session, monthly_fee)
               SELECT * FROM UNNEST($1::uuid[], $2::text[], $3::text[], $4::numeric[])
               ON CONFLICT (class, academic_session) DO NOTHING`,
              [
                classFees.map((cf) => cf.id),
                classFees.map((cf) => cf.class),
                classFees.map((cf) => cf.academicSession),
                classFees.map((cf) => Number(cf.monthlyFee || 0)),
              ]
            );
          }

          const students = [...csv.Students.values()];
          if (students.length > 0) {
            await client.query(
              `INSERT INTO public.students (id, student_name, admission_number, class, academic_session, father_name, mother_name, phone, address, date_of_birth, admission_date, monthly_fee, opening_balance, status)
               SELECT * FROM UNNEST($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::date[], $11::date[], $12::numeric[], $13::numeric[], $14::text[])
               ON CONFLICT (id) DO NOTHING`,
              [
                students.map((s) => s.id),
                students.map((s) => s.studentName),
                students.map((s) => s.admissionNumber || null),
                students.map((s) => s.class || ''),
                students.map((s) => s.academicSession || ''),
                students.map((s) => s.fatherName || ''),
                students.map((s) => s.motherName || ''),
                students.map((s) => s.phone || ''),
                students.map((s) => s.address || ''),
                students.map((s) => s.dateOfBirth || null),
                students.map((s) => s.admissionDate || null),
                students.map((s) => Number(s.monthlyFee || 0)),
                students.map((s) => Number(s.openingBalance || 0)),
                students.map((s) => s.status || 'Active'),
              ]
            );
          }

          const feeBills = [...csv.FeeBills.values()].filter((b) => Boolean(b.student));
          if (feeBills.length > 0) {
            await client.query(
              `INSERT INTO public.fee_bills (id, bill_number, student_id, academic_session, bill_date, months_label, months_total, previous_balance, total_due, bill_status, notes, created_by, created_at)
               SELECT id, bill_number, student_id, academic_session, bill_date, months_label, months_total, previous_balance, total_due, bill_status, notes, created_by, COALESCE(created_at, now())
               FROM UNNEST($1::uuid[], $2::text[], $3::uuid[], $4::text[], $5::date[], $6::text[], $7::numeric[], $8::numeric[], $9::numeric[], $10::text[], $11::text[], $12::text[], $13::timestamptz[])
               AS t(id, bill_number, student_id, academic_session, bill_date, months_label, months_total, previous_balance, total_due, bill_status, notes, created_by, created_at)
               ON CONFLICT (id) DO NOTHING`,
              [
                feeBills.map((b) => b.id),
                feeBills.map((b) => b.billNumber),
                feeBills.map((b) => b.student),
                feeBills.map((b) => b.academicSession),
                feeBills.map((b) => b.billDate),
                feeBills.map((b) => b.monthsLabel || ''),
                feeBills.map((b) => Number(b.monthsTotal || 0)),
                feeBills.map((b) => Number(b.previousBalance || 0)),
                feeBills.map((b) => Number(b.totalDue || 0)),
                feeBills.map((b) => b.billStatus || 'Active'),
                feeBills.map((b) => b.notes || ''),
                feeBills.map((b) => b.createdBy || null),
                feeBills.map((b) => b.createdAt || null),
              ]
            );
          }

          const billMonths = [...csv.BillMonths.values()].filter((m) => Boolean(m.bill && m.student));
          if (billMonths.length > 0) {
            await client.query(
              `INSERT INTO public.bill_months (id, month_key, bill_id, student_id, academic_session, month, month_order, fee_amount, cancelled)
               SELECT * FROM UNNEST($1::uuid[], $2::text[], $3::uuid[], $4::uuid[], $5::text[], $6::text[], $7::int[], $8::numeric[], $9::boolean[])
               ON CONFLICT (id) DO NOTHING`,
              [
                billMonths.map((m) => m.id),
                billMonths.map((m) => m.monthKey),
                billMonths.map((m) => m.bill),
                billMonths.map((m) => m.student),
                billMonths.map((m) => m.academicSession),
                billMonths.map((m) => m.month),
                billMonths.map((m) => Math.trunc(Number(m.monthOrder || 0))),
                billMonths.map((m) => Number(m.feeAmount || 0)),
                billMonths.map((m) => Boolean(m.cancelled)),
              ]
            );
          }

          const payments = [...csv.Payments.values()].filter((pay) => Boolean(pay.bill && pay.student));
          if (payments.length > 0) {
            await client.query(
              `INSERT INTO public.payments (id, receipt_number, bill_id, student_id, amount, payment_date, payment_method, transaction_reference, payment_status, notes, verified_by, verified_at, recorded_by, created_at)
               SELECT id, receipt_number, bill_id, student_id, amount, payment_date, payment_method, transaction_reference, payment_status, notes, verified_by, verified_at, recorded_by, COALESCE(created_at, now())
               FROM UNNEST($1::uuid[], $2::text[], $3::uuid[], $4::uuid[], $5::numeric[], $6::date[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::timestamptz[], $13::text[], $14::timestamptz[])
               AS t(id, receipt_number, bill_id, student_id, amount, payment_date, payment_method, transaction_reference, payment_status, notes, verified_by, verified_at, recorded_by, created_at)
               ON CONFLICT (id) DO NOTHING`,
              [
                payments.map((pay) => pay.id),
                payments.map((pay) => pay.receiptNumber),
                payments.map((pay) => pay.bill),
                payments.map((pay) => pay.student),
                payments.map((pay) => Number(pay.amount || 0)),
                payments.map((pay) => pay.paymentDate),
                payments.map((pay) => pay.paymentMethod),
                payments.map((pay) => pay.transactionReference || ''),
                payments.map((pay) => pay.paymentStatus),
                payments.map((pay) => pay.notes || ''),
                payments.map((pay) => pay.verifiedBy || null),
                payments.map((pay) => pay.verifiedAt || null),
                payments.map((pay) => pay.recordedBy || null),
                payments.map((pay) => pay.createdAt || null),
              ]
            );
          }

          const extBills = [...csv.ExternalFeeBills.values()];
          if (extBills.length > 0) {
            await client.query(
              `INSERT INTO public.external_fee_bills (id, bill_number, student_id, bill_date, items, total_amount, amount_paid, payment_method, bill_status, notes, edit_history)
               SELECT * FROM UNNEST($1::uuid[], $2::text[], $3::uuid[], $4::date[], $5::jsonb[], $6::numeric[], $7::numeric[], $8::text[], $9::text[], $10::text[], $11::text[])
               ON CONFLICT (id) DO NOTHING`,
              [
                extBills.map((e) => e.id),
                extBills.map((e) => e.billNumber),
                extBills.map((e) => e.student || null),
                extBills.map((e) => e.billDate),
                extBills.map((e) => (typeof e.items === 'string' ? e.items : JSON.stringify(e.items ?? []))),
                extBills.map((e) => Number(e.totalAmount || 0)),
                extBills.map((e) => Number(e.amountPaid || 0)),
                extBills.map((e) => e.paymentMethod || 'Cash'),
                extBills.map((e) => e.billStatus || 'Active'),
                extBills.map((e) => e.notes || ''),
                extBills.map((e) => e.editHistory || ''),
              ]
            );
          }

          await client.query('COMMIT');
          console.log('[Supabase DB] Seeded empty Supabase tables from CSV dataset');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          seedPromise = null;
          throw err;
        } finally {
          client.release();
        }
      })().catch((err) => {
        seedPromise = null;
        throw err;
      });
    }
    return seedPromise;
  }

  async function queryDb(text: string, params: unknown[] = []) {
    try {
      await ensureSeeded();
      return await getPool().query(text, params);
    } catch (err: any) {
      console.error('[Supabase DB] Query error:', err?.message || err);
      throw new Error('Database operation failed', { cause: err });
    }
  }

  async function handleSql(query: string, params: unknown[] = []) {
    const limitMatch = query.match(/LIMIT\s+(\d+)/i);
    const offsetMatch = query.match(/OFFSET\s+(\d+)/i);
    const limit = limitMatch ? Number(limitMatch[1]) : 2000;
    const offset = offsetMatch ? Number(offsetMatch[1]) : 0;

    // 1. deleteStudent check
    if (query.includes('FROM "FeeBillsStudents"') && query.includes('FROM "PaymentsStudents"')) {
      const sid = String(params[0] ?? '');
      const res = await queryDb(
        `SELECT (SELECT COUNT(*) FROM public.fee_bills WHERE student_id::text = $1)
              + (SELECT COUNT(*) FROM public.payments WHERE student_id::text = $1) AS c`,
        [sid]
      );
      return { rows: res.rows, columns: [], rowCount: res.rowCount ?? 1, truncated: false };
    }

    // 2. saveStudent duplicate admission number check
    if (query.includes('FROM "Students"') && query.includes('LOWER("admissionNumber")')) {
      const adm = String(params[0] ?? '');
      const res = await queryDb(
        `SELECT id::text AS id FROM public.students WHERE LOWER(COALESCE(admission_number, '')) = LOWER($1) LIMIT 5`,
        [adm]
      );
      return { rows: res.rows, columns: [], rowCount: res.rowCount ?? res.rows.length, truncated: false };
    }

    // 3. feeDashboard active students count
    if (query.includes('SELECT COUNT(*) AS c FROM "Students"')) {
      const res = await queryDb(
        `SELECT COUNT(*)::int AS c FROM public.students WHERE COALESCE(status, 'Active') = 'Active'`
      );
      return { rows: res.rows, columns: [], rowCount: 1, truncated: false };
    }

    // 4. listStudents
    if (query.includes('FROM "Students"') && query.includes('"studentName" AS "studentName"')) {
      const searchIdx = parseParamIndex(query, /"studentName"\s+ILIKE\s+\$(\d+)/);
      const classIdx = parseParamIndex(query, /"class"\s*=\s*\$(\d+)/);
      const sessionIdx = parseParamIndex(query, /"academicSession"\s*=\s*\$(\d+)/);
      const statusIdx = parseParamIndex(query, /COALESCE\("status",\s*'Active'\)\s*=\s*\$(\d+)/);

      const where: string[] = [];
      const qParams: unknown[] = [];
      const push = (expr: string, v: unknown) => {
        qParams.push(v);
        where.push(expr.replace(/\?/g, `$${qParams.length}`));
      };

      if (searchIdx !== null) {
        push(`(student_name ILIKE ? OR COALESCE(admission_number, '') ILIKE ? OR father_name ILIKE ?)`, params[searchIdx]);
      }
      if (classIdx !== null) push(`class = ?`, params[classIdx]);
      if (sessionIdx !== null) push(`academic_session = ?`, params[sessionIdx]);
      if (statusIdx !== null) push(`COALESCE(status, 'Active') = ?`, params[statusIdx]);

      qParams.push(limit, offset);
      const limitRef = `$${qParams.length - 1}`;
      const offsetRef = `$${qParams.length}`;

      const res = await queryDb(
        `SELECT id::text AS "id", student_name AS "studentName", COALESCE(admission_number, '') AS "admissionNumber",
          class AS "className", academic_session AS "academicSession", father_name AS "fatherName",
          mother_name AS "motherName", phone AS "phone", address AS "address",
          to_char(date_of_birth, 'YYYY-MM-DD') AS "dateOfBirth",
          to_char(admission_date, 'YYYY-MM-DD') AS "admissionDate",
          COALESCE(monthly_fee, 0)::float8 AS "monthlyFee",
          COALESCE(opening_balance, 0)::float8 AS "openingBalance",
          COALESCE(status, 'Active') AS "status"
        FROM public.students
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY student_name ASC
        LIMIT ${limitRef} OFFSET ${offsetRef}`,
        qParams
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }

    // 5. openingBalanceUsed
    if (query.includes('previousBalance') && query.includes('COUNT(*) AS c')) {
      const sid = String(params[0] ?? '');
      const res = await queryDb(
        `SELECT COUNT(*)::int AS c FROM public.fee_bills
         WHERE student_id::text = $1 AND COALESCE(bill_status, 'Active') <> 'Cancelled' AND COALESCE(previous_balance, 0) > 0`,
        [sid]
      );
      return { rows: res.rows, columns: [], rowCount: 1, truncated: false };
    }

    // 6. fetchBills
    if (query.includes('FROM "FeeBills" b') && query.includes('JOIN "FeeBillsStudents"')) {
      const includeCancelled = !query.includes(`COALESCE(b."billStatus", 'Active') <> 'Cancelled'`);
      const billIdIdx = parseParamIndex(query, /b\.id::text\s*=\s*\$(\d+)/);
      const studentIdIdx = parseParamIndex(query, /s\.id::text\s*=\s*\$(\d+)/);
      const sessionIdx = parseParamIndex(query, /b\."academicSession"\s*=\s*\$(\d+)/);
      const classIdx = parseParamIndex(query, /s\."class"\s*=\s*\$(\d+)/);
      const monthIdx = parseParamIndex(query, /xm\."month"\s*=\s*\$(\d+)/);
      const searchIdx = parseParamIndex(query, /s\."studentName"\s+ILIKE\s+\$(\d+)/);

      const where: string[] = [];
      const qParams: unknown[] = [];
      const push = (expr: string, v: unknown) => {
        qParams.push(v);
        where.push(expr.replace(/\?/g, `$${qParams.length}`));
      };

      if (!includeCancelled) where.push(`COALESCE(b.bill_status, 'Active') <> 'Cancelled'`);
      if (billIdIdx !== null) push(`b.id::text = ?`, params[billIdIdx]);
      if (studentIdIdx !== null) push(`s.id::text = ?`, params[studentIdIdx]);
      if (sessionIdx !== null) push(`b.academic_session = ?`, params[sessionIdx]);
      if (classIdx !== null) push(`s.class = ?`, params[classIdx]);
      if (monthIdx !== null) {
        push(`EXISTS (SELECT 1 FROM public.bill_months xm WHERE xm.bill_id = b.id AND xm.month = ?)`, params[monthIdx]);
      }
      if (searchIdx !== null) {
        push(`(s.student_name ILIKE ? OR COALESCE(s.admission_number, '') ILIKE ?)`, params[searchIdx]);
      }

      qParams.push(limit, offset);
      const limitRef = `$${qParams.length - 1}`;
      const offsetRef = `$${qParams.length}`;

      const res = await queryDb(
        `SELECT b.id::text AS "id", b.bill_number AS "billNumber", b.academic_session AS "session",
          to_char(b.bill_date, 'YYYY-MM-DD') AS "billDate", b.months_label AS "monthsLabel",
          COALESCE(b.months_total, 0)::float8 AS "monthsTotal",
          COALESCE(b.previous_balance, 0)::float8 AS "previousBalance",
          COALESCE(b.total_due, 0)::float8 AS "totalDue",
          COALESCE(b.bill_status, 'Active') AS "billStatus",
          b.created_at::text AS "createdAt", b.notes AS "notes",
          s.id::text AS "studentId", s.student_name AS "studentName",
          COALESCE(s.admission_number, '') AS "admissionNumber", s.class AS "className",
          COALESCE(pay.confirmed, 0)::float8 AS "paid",
          COALESCE(pay.pending, 0)::float8 AS "pendingVerification"
        FROM public.fee_bills b
        JOIN public.students s ON s.id = b.student_id
        LEFT JOIN LATERAL (
          SELECT SUM(p.amount) FILTER (WHERE p.payment_status = 'Confirmed') AS confirmed,
                 SUM(p.amount) FILTER (WHERE p.payment_status = 'Pending Verification') AS pending
          FROM public.payments p
          WHERE p.bill_id = b.id
        ) pay ON true
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY b.created_at DESC
        LIMIT ${limitRef} OFFSET ${offsetRef}`,
        qParams
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }

    // 7. fetchMonths
    if (query.includes('FROM "BillMonths" m JOIN "BillMonthsFeeBills"')) {
      const billIdsCsv = String(params[0] ?? '');
      const res = await queryDb(
        `SELECT m.bill_id::text AS "billId", m.month AS "month",
          COALESCE(m.month_order, 0)::int AS "monthOrder",
          COALESCE(m.fee_amount, 0)::float8 AS "feeAmount",
          m.academic_session AS "session"
        FROM public.bill_months m
        WHERE m.bill_id::text = ANY(string_to_array($1, ','))
        ORDER BY m.month_order ASC
        LIMIT $2 OFFSET $3`,
        [billIdsCsv, limit, offset]
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }

    // 8. billedMonthKeys
    if (query.includes('FROM "BillMonths" m') && query.includes('JOIN "FeeBills" b')) {
      const sid = String(params[0] ?? '');
      const session = String(params[1] ?? '');
      const res = await queryDb(
        `SELECT m.month AS "month", b.bill_number AS "billNumber", m.id::text AS "lineId",
          b.created_at::text AS "createdAt", b.id::text AS "billId"
        FROM public.bill_months m
        JOIN public.fee_bills b ON b.id = m.bill_id
        WHERE b.student_id::text = $1 AND m.academic_session = $2
          AND COALESCE(b.bill_status, 'Active') <> 'Cancelled'
        ORDER BY b.created_at ASC, b.id ASC
        LIMIT $3 OFFSET $4`,
        [sid, session, limit, offset]
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }

    // 9. fetchPayments
    if (query.includes('FROM "Payments" p') && query.includes('JOIN "FeeBillsPayments"')) {
      const payIdIdx = parseParamIndex(query, /p\.id::text\s*=\s*\$(\d+)/);
      const billIdIdx = parseParamIndex(query, /b\.id::text\s*=\s*\$(\d+)/);
      const studentIdIdx = parseParamIndex(query, /s\.id::text\s*=\s*\$(\d+)/);
      const sessionIdx = parseParamIndex(query, /b\."academicSession"\s*=\s*\$(\d+)/);
      const classIdx = parseParamIndex(query, /s\."class"\s*=\s*\$(\d+)/);
      const methodIdx = parseParamIndex(query, /p\."paymentMethod"\s*=\s*\$(\d+)/);
      const statusIdx = parseParamIndex(query, /p\."paymentStatus"\s*=\s*\$(\d+)/);
      const fromIdx = parseParamIndex(query, /p\."paymentDate"\s*>=\s*\$(\d+)::date/);
      const toIdx = parseParamIndex(query, /p\."paymentDate"\s*<\s*\(\$(\d+)::date\s*\+\s*1\)/);
      const searchIdx = parseParamIndex(query, /s\."studentName"\s+ILIKE\s+\$(\d+)/);

      const where: string[] = [];
      const qParams: unknown[] = [];
      const push = (expr: string, v: unknown) => {
        qParams.push(v);
        where.push(expr.replace(/\?/g, `$${qParams.length}`));
      };

      if (payIdIdx !== null) push(`p.id::text = ?`, params[payIdIdx]);
      if (billIdIdx !== null) push(`b.id::text = ?`, params[billIdIdx]);
      if (studentIdIdx !== null) push(`s.id::text = ?`, params[studentIdIdx]);
      if (sessionIdx !== null) push(`b.academic_session = ?`, params[sessionIdx]);
      if (classIdx !== null) push(`s.class = ?`, params[classIdx]);
      if (methodIdx !== null) push(`p.payment_method = ?`, params[methodIdx]);
      if (statusIdx !== null) push(`p.payment_status = ?`, params[statusIdx]);
      if (fromIdx !== null) push(`p.payment_date >= ?::date`, params[fromIdx]);
      if (toIdx !== null) push(`p.payment_date < (?::date + 1)`, params[toIdx]);
      if (searchIdx !== null) {
        push(`(s.student_name ILIKE ? OR COALESCE(s.admission_number, '') ILIKE ? OR p.receipt_number ILIKE ?)`, params[searchIdx]);
      }

      qParams.push(limit, offset);
      const limitRef = `$${qParams.length - 1}`;
      const offsetRef = `$${qParams.length}`;

      const res = await queryDb(
        `SELECT p.id::text AS "id", p.receipt_number AS "receiptNumber",
          COALESCE(p.amount, 0)::float8 AS "amount",
          to_char(p.payment_date, 'YYYY-MM-DD') AS "paymentDate",
          p.payment_method AS "paymentMethod",
          p.transaction_reference AS "transactionReference",
          p.payment_status AS "paymentStatus",
          p.notes AS "notes",
          COALESCE(p.verified_at::text, '') AS "verifiedAt",
          p.created_at::text AS "recordedAt",
          b.id::text AS "billId", b.bill_number AS "billNumber",
          b.months_label AS "monthsLabel", b.academic_session AS "session",
          s.id::text AS "studentId", s.student_name AS "studentName",
          COALESCE(s.admission_number, '') AS "admissionNumber", s.class AS "className"
        FROM public.payments p
        JOIN public.fee_bills b ON b.id = p.bill_id
        JOIN public.students s ON s.id = b.student_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY p.payment_date DESC NULLS LAST, p.created_at DESC
        LIMIT ${limitRef} OFFSET ${offsetRef}`,
        qParams
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }

    // 10. sessions
    if (query.includes('SELECT DISTINCT v AS "session"')) {
      const res = await queryDb(`
        SELECT DISTINCT v AS "session" FROM (
          SELECT academic_session AS v FROM public.students
          UNION SELECT academic_session FROM public.fee_bills
          UNION SELECT academic_session FROM public.class_fees
        ) t WHERE v IS NOT NULL AND v <> '' ORDER BY 1 DESC
      `);
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }

    // 11. classes
    if (query.includes('SELECT DISTINCT v AS "cls"')) {
      const res = await queryDb(`
        SELECT DISTINCT v AS "cls" FROM (
          SELECT class AS v FROM public.students
          UNION SELECT class FROM public.class_fees
        ) t WHERE v IS NOT NULL AND v <> '' ORDER BY 1
      `);
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }

    console.warn('[Supabase DB] Unhandled SQL query:', query);
    return { rows: [], columns: [], rowCount: 0, truncated: false };
  }

  function buildFilters(cfg: TableConfig, filters?: Record<string, any>): { clause: string; params: unknown[] } {
    if (!filters) return { clause: '', params: [] };
    const where: string[] = [];
    const params: unknown[] = [];

    for (const [k, cond] of Object.entries(filters)) {
      if (cond === undefined) continue;
      const def = cfg.fields[k];
      if (!def) continue;
      const col = def.type === 'uuid' ? `${def.col}::text` : def.col;

      if (cond !== null && typeof cond === 'object' && !Array.isArray(cond)) {
        if ('contains' in cond && cond.contains !== undefined) {
          params.push(`%${String(cond.contains)}%`);
          where.push(`COALESCE(${col}::text, '') ILIKE $${params.length}`);
        }
        if ('not' in cond && cond.not !== undefined) {
          if (cond.not === null) {
            where.push(`${def.col} IS NOT NULL`);
          } else {
            params.push(toDbValue(def, cond.not));
            where.push(`${col} IS DISTINCT FROM $${params.length}`);
          }
        }
        if ('in' in cond && Array.isArray(cond.in)) {
          if (cond.in.length === 0) {
            where.push('FALSE');
          } else {
            params.push(cond.in.map((x: unknown) => toDbValue(def, x)));
            where.push(`${col} = ANY($${params.length})`);
          }
        }
        if ('notIn' in cond && Array.isArray(cond.notIn) && cond.notIn.length > 0) {
          params.push(cond.notIn.map((x: unknown) => toDbValue(def, x)));
          where.push(`NOT (${col} = ANY($${params.length}))`);
        }
        if ('lt' in cond && cond.lt !== undefined) {
          params.push(toDbValue(def, cond.lt));
          where.push(`${def.col} < $${params.length}`);
        }
        if ('lte' in cond && cond.lte !== undefined) {
          params.push(toDbValue(def, cond.lte));
          where.push(`${def.col} <= $${params.length}`);
        }
        if ('gt' in cond && cond.gt !== undefined) {
          params.push(toDbValue(def, cond.gt));
          where.push(`${def.col} > $${params.length}`);
        }
        if ('gte' in cond && cond.gte !== undefined) {
          params.push(toDbValue(def, cond.gte));
          where.push(`${def.col} >= $${params.length}`);
        }
      } else if (cond === null) {
        where.push(`${def.col} IS NULL`);
      } else {
        params.push(toDbValue(def, cond));
        where.push(`${col} = $${params.length}`);
      }
    }

    return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
  }

  function buildOrderBy(cfg: TableConfig, sort?: Array<{ field: string; direction: 'asc' | 'desc' }>): string {
    if (!sort || sort.length === 0) return '';
    const parts: string[] = [];
    for (const s of sort) {
      const dir = s.direction === 'desc' ? 'DESC' : 'ASC';
      if (s.field === 'createdAt') {
        parts.push(`created_at ${dir}`);
      } else if (s.field === 'id') {
        parts.push(`id ${dir}`);
      } else if (cfg.fields[s.field]) {
        parts.push(`${cfg.fields[s.field].col} ${dir}`);
      }
    }
    return parts.length ? `ORDER BY ${parts.join(', ')}` : '';
  }

  registerDbAdapter(async (
    className: string,
    method: string,
    params: Record<string, any> = {}
  ) => {
    if (className === 'Db' && method === 'executeSql') {
      return handleSql(params.query ?? '', params.params ?? []);
    }

    const cfg = TABLES[className];
    if (!cfg) {
      throw new Error(`Unknown table: ${className}`);
    }

    switch (method) {
      case 'findAll': {
        const { clause, params: fParams } = buildFilters(cfg, params.filters);
        const orderBy = buildOrderBy(cfg, params.sort);
        const offset = Math.max(0, Number(params.offset ?? 0));
        const limit = Math.max(1, Math.min(2000, Number(params.limit ?? 500)));
        const qParams = [...fParams, limit + 1, offset];
        const res = await queryDb(
          `SELECT ${selectList(cfg)} FROM ${cfg.pgTable} ${clause} ${orderBy} LIMIT $${qParams.length - 1} OFFSET $${qParams.length}`,
          qParams
        );
        const hasMore = res.rows.length > limit;
        const sliced = res.rows.slice(0, limit).map((r) => normalizeOutRow(cfg, r));
        return { records: sliced, hasMore };
      }

      case 'findOne': {
        if (params.id) {
          const res = await queryDb(
            `SELECT ${selectList(cfg)} FROM ${cfg.pgTable} WHERE id::text = $1 LIMIT 1`,
            [String(params.id)]
          );
          return res.rows[0] ? normalizeOutRow(cfg, res.rows[0]) : undefined;
        }
        const { clause, params: fParams } = buildFilters(cfg, params.filters);
        const res = await queryDb(
          `SELECT ${selectList(cfg)} FROM ${cfg.pgTable} ${clause} LIMIT 1`,
          fParams
        );
        return res.rows[0] ? normalizeOutRow(cfg, res.rows[0]) : undefined;
      }

      case 'create': {
        const rec = params.record ?? {};
        const cols: string[] = [];
        const placeholders: string[] = [];
        const vals: unknown[] = [];
        for (const [k, v] of Object.entries(rec)) {
          const def = cfg.fields[k];
          if (!def || v === undefined) continue;
          const dbVal = toDbValue(def, v);
          vals.push(dbVal);
          cols.push(def.col);
          placeholders.push(def.type === 'jsonb' ? `$${vals.length}::jsonb` : `$${vals.length}`);
        }
        const sql =
          cols.length > 0
            ? `INSERT INTO ${cfg.pgTable} (${cols.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${selectList(cfg)}`
            : `INSERT INTO ${cfg.pgTable} DEFAULT VALUES RETURNING ${selectList(cfg)}`;
        const res = await queryDb(sql, vals);
        return normalizeOutRow(cfg, res.rows[0]);
      }

      case 'update': {
        const id = String(params.id ?? '');
        const rec = params.record ?? {};
        const sets: string[] = [];
        const vals: unknown[] = [id];
        for (const [k, v] of Object.entries(rec)) {
          const def = cfg.fields[k];
          if (!def || v === undefined) continue;
          vals.push(toDbValue(def, v));
          sets.push(def.type === 'jsonb' ? `${def.col} = $${vals.length}::jsonb` : `${def.col} = $${vals.length}`);
        }
        if (sets.length === 0) {
          return { id, fields: {} };
        }
        const res = await queryDb(
          `UPDATE ${cfg.pgTable} SET ${sets.join(', ')} WHERE id::text = $1 RETURNING id::text AS id`,
          vals
        );
        if (res.rowCount === 0) throw new Error(`Record not found in ${className}: ${id}`);
        return { id, fields: rec };
      }

      case 'delete': {
        const id = String(params.id ?? '');
        await queryDb(`DELETE FROM ${cfg.pgTable} WHERE id::text = $1`, [id]);
        return { success: true, id };
      }

      case 'bulkCreate': {
        const records: Record<string, any>[] = params.records ?? [];
        const matchOn: string[] | undefined = params.matchOn;
        const created: Record<string, any>[] = [];

        for (const rec of records) {
          const cols: string[] = [];
          const placeholders: string[] = [];
          const vals: unknown[] = [];
          for (const [k, v] of Object.entries(rec)) {
            const def = cfg.fields[k];
            if (!def || v === undefined) continue;
            vals.push(toDbValue(def, v));
            cols.push(def.col);
            placeholders.push(def.type === 'jsonb' ? `$${vals.length}::jsonb` : `$${vals.length}`);
          }

          if (matchOn && matchOn.length > 0 && cfg.conflictCols) {
            const conflictCols = matchOn.map((m) => cfg.fields[m]?.col).filter(Boolean) as string[];
            const updates = cols
              .filter((c) => !conflictCols.includes(c))
              .map((c) => `${c} = EXCLUDED.${c}`);
            const sql = `
              INSERT INTO ${cfg.pgTable} (${cols.join(', ')})
              VALUES (${placeholders.join(', ')})
              ON CONFLICT (${conflictCols.join(', ')})
              ${updates.length ? `DO UPDATE SET ${updates.join(', ')}` : 'DO NOTHING'}
              RETURNING ${selectList(cfg)}
            `;
            const res = await queryDb(sql, vals);
            if (res.rows[0]) created.push(normalizeOutRow(cfg, res.rows[0]));
          } else {
            const sql = `INSERT INTO ${cfg.pgTable} (${cols.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${selectList(cfg)}`;
            const res = await queryDb(sql, vals);
            if (res.rows[0]) created.push(normalizeOutRow(cfg, res.rows[0]));
          }
        }
        return { success: true, records: created };
      }

      default:
        throw new Error(`Unsupported table method: ${className}.${method}`);
    }
  });
}
