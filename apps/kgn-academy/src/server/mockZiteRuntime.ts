// In-memory runtime for Zite DB & SQL loaded from exported Zite CSV datasets.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type RecordRow = Record<string, any> & { id: string; createdAt?: string };

const tables: Record<string, Map<string, RecordRow>> = {
  Students: new Map(),
  ClassFees: new Map(),
  FeeBills: new Map(),
  BillMonths: new Map(),
  Payments: new Map(),
  Admins: new Map(),
  ExternalFeeBills: new Map(),
};

function parseCsv(text: string): Record<string, string>[] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }

  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    if (cols.length === 1 && cols[0] === '') continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = cols[c] ?? '';
    }
    out.push(obj);
  }
  return out;
}

function resolveAssetsDir(): string {
  const runtimeDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(runtimeDir, '../../../../public/assets/aistudio'),
    path.resolve(process.cwd(), 'public/assets/aistudio'),
    path.resolve(process.cwd(), '../../public/assets/aistudio'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  throw new Error(`Could not locate CSV dataset directory. Checked: ${candidates.join(', ')}`);
}

function readCsvFile(assetsDir: string, filename: string): Record<string, string>[] {
  const fullPath = path.join(assetsDir, filename);
  return parseCsv(fs.readFileSync(fullPath, 'utf8'));
}

function splitLinkedList(val: string | undefined): string[] {
  if (!val) return [];
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

let loadedOnce = false;

export function getCsvTables(): typeof tables {
  if (!loadedOnce) {
    loadCsvData();
    loadedOnce = true;
  }
  return tables;
}

function loadCsvData() {
  for (const map of Object.values(tables)) map.clear();
  const assetsDir = resolveAssetsDir();

  // 1. Admins
  const adminRows = readCsvFile(assetsDir, 'Admins_-_Grid_view_-_2026-12-17_e89619fb.csv');
  for (const r of adminRows) {
    const id = r['ID']?.trim();
    if (!id) continue;
    tables.Admins.set(id, {
      id,
      email: (r['Email'] ?? '').trim(),
      user: (r['User'] ?? '').trim() || undefined,
      role: (r['Role'] ?? '').trim() || 'Administrator',
    });
  }

  // 2. ClassFees
  const classFeeRows = readCsvFile(assetsDir, 'Class_Fees_-_Grid_view_-_2026-12-17_8c71744b.csv');
  for (const r of classFeeRows) {
    const id = r['ID']?.trim();
    if (!id) continue;
    tables.ClassFees.set(id, {
      id,
      class: (r['Class'] ?? '').trim(),
      academicSession: (r['Academic Session'] ?? '').trim(),
      monthlyFee: Number(r['Monthly Fee'] || 0),
    });
  }

  // 3. Students + reverse link maps (to accurately disambiguate duplicate student names)
  const billNumToStudentId = new Map<string, string>();
  const receiptNumToStudentId = new Map<string, string>();
  const extBillNumToStudentId = new Map<string, string>();
  const studentNameToId = new Map<string, string>();

  const studentRows = readCsvFile(assetsDir, 'Students_-_Grid_view_-_2026-12-17_25a56411.csv');
  for (const r of studentRows) {
    const id = r['ID']?.trim();
    if (!id) continue;
    const studentName = (r['Student Name'] ?? '').trim();
    tables.Students.set(id, {
      id,
      studentName,
      admissionNumber: (r['Admission Number'] ?? '').trim(),
      class: (r['Class'] ?? '').trim(),
      academicSession: (r['Academic Session'] ?? '').trim(),
      fatherName: (r['Father Name'] ?? '').trim(),
      motherName: (r['Mother Name'] ?? '').trim(),
      phone: (r['Phone'] ?? '').trim(),
      address: (r['Address'] ?? '').trim(),
      dateOfBirth: (r['Date Of Birth'] ?? '').trim(),
      admissionDate: (r['Admission Date'] ?? '').trim(),
      monthlyFee: Number(r['Monthly Fee'] || 0),
      openingBalance: Number(r['Opening Balance'] || 0),
      status: (r['Status'] ?? '').trim() || 'Active',
    });

    if (studentName && !studentNameToId.has(studentName)) {
      studentNameToId.set(studentName, id);
    }
    for (const bn of splitLinkedList(r['Fee Bills'])) {
      billNumToStudentId.set(bn, id);
    }
    for (const rn of splitLinkedList(r['Payments'])) {
      receiptNumToStudentId.set(rn, id);
    }
    for (const ebn of splitLinkedList(r['External Fee Bills'])) {
      extBillNumToStudentId.set(ebn, id);
    }
  }

  // 4. FeeBills
  const billNumToBill = new Map<string, { id: string; student: string }>();
  const feeBillRows = readCsvFile(assetsDir, 'Fee_Bills_-_Grid_view_-_2026-12-17_1e8ce1fe.csv');
  for (const r of feeBillRows) {
    const id = r['ID']?.trim();
    if (!id) continue;
    const billNumber = (r['Bill Number'] ?? '').trim();

    // Disambiguate student via Month Key prefix (<studentUUID>|session|month) first
    let studentId = '';
    const firstMonthKey = splitLinkedList(r['Bill Months'])[0] ?? '';
    if (firstMonthKey.includes('|')) {
      const candidateId = firstMonthKey.split('|')[0].trim();
      if (tables.Students.has(candidateId)) studentId = candidateId;
    }
    if (!studentId && billNumber) {
      studentId = billNumToStudentId.get(billNumber) ?? '';
    }
    if (!studentId) {
      studentId = studentNameToId.get((r['Student'] ?? '').trim()) ?? '';
    }

    tables.FeeBills.set(id, {
      id,
      billNumber,
      student: studentId,
      academicSession: (r['Academic Session'] ?? '').trim(),
      billDate: (r['Bill Date'] ?? '').trim(),
      monthsLabel: (r['Months Label'] ?? '').trim(),
      monthsTotal: Number(r['Months Total'] || 0),
      previousBalance: Number(r['Previous Balance'] || 0),
      totalDue: Number(r['Total Due'] || 0),
      billStatus: (r['Bill Status'] ?? '').trim() || 'Active',
      notes: r['Notes'] ?? '',
      createdBy: (r['Created By'] ?? '').trim(),
      createdAt: (r['Created At'] ?? '').trim(),
    });

    if (billNumber) {
      billNumToBill.set(billNumber, { id, student: studentId });
    }
  }

  // 5. BillMonths
  const billMonthRows = readCsvFile(assetsDir, 'Bill_Months_-_Grid_view_-_2026-12-17_dd84f41d.csv');
  for (const r of billMonthRows) {
    const id = r['ID']?.trim();
    if (!id) continue;
    const monthKey = (r['Month Key'] ?? '').trim();
    const billNumber = (r['Bill'] ?? '').trim();
    const billRef = billNumToBill.get(billNumber);
    const keyStu = monthKey.includes('|') ? monthKey.split('|')[0].trim() : '';
    const studentId =
      (tables.Students.has(keyStu) ? keyStu : '') ||
      billRef?.student ||
      studentNameToId.get((r['Student'] ?? '').trim()) ||
      '';

    tables.BillMonths.set(id, {
      id,
      monthKey,
      bill: billRef?.id ?? '',
      student: studentId,
      academicSession: (r['Academic Session'] ?? '').trim(),
      month: (r['Month'] ?? '').trim(),
      monthOrder: Number(r['Month Order'] || 0),
      feeAmount: Number(r['Fee Amount'] || 0),
      cancelled: (r['Cancelled'] ?? '').trim().toLowerCase() === 'true',
    });
  }

  // 6. Payments
  const paymentRows = readCsvFile(assetsDir, 'Payments_-_Grid_view_-_2026-12-17_4d97ec46.csv');
  for (const r of paymentRows) {
    const id = r['ID']?.trim();
    if (!id) continue;
    const receiptNumber = (r['Receipt Number'] ?? '').trim();
    const billNumber = (r['Bill'] ?? '').trim();
    const billRef = billNumToBill.get(billNumber);
    const studentId =
      billRef?.student ||
      receiptNumToStudentId.get(receiptNumber) ||
      studentNameToId.get((r['Student'] ?? '').trim()) ||
      '';

    tables.Payments.set(id, {
      id,
      receiptNumber,
      bill: billRef?.id ?? '',
      student: studentId,
      amount: Number(r['Amount'] || 0),
      paymentDate: (r['Payment Date'] ?? '').trim(),
      paymentMethod: (r['Payment Method'] ?? '').trim(),
      transactionReference: (r['Transaction Reference'] ?? '').trim(),
      paymentStatus: (r['Payment Status'] ?? '').trim(),
      notes: r['Notes'] ?? '',
      verifiedBy: (r['Verified By'] ?? '').trim() || null,
      verifiedAt: (r['Verified At'] ?? '').trim() || null,
      recordedBy: (r['Recorded By'] ?? '').trim() || null,
      createdAt: (r['Recorded At'] ?? '').trim(),
    });
  }

  // 7. ExternalFeeBills
  const extRows = readCsvFile(assetsDir, 'External_Fee_Bills_-_Grid_view_-_2026-12-17_8c195795.csv');
  for (const r of extRows) {
    const id = r['ID']?.trim();
    if (!id) continue;
    const billNumber = (r['Bill Number'] ?? '').trim();
    const rawStudent = (r['Student'] ?? '').trim();
    const studentId =
      extBillNumToStudentId.get(billNumber) ||
      (rawStudent ? studentNameToId.get(rawStudent) ?? '' : '');

    tables.ExternalFeeBills.set(id, {
      id,
      billNumber,
      student: studentId,
      billDate: (r['Bill Date'] ?? '').trim(),
      items: r['Items'] || '[]',
      totalAmount: Number(r['Total Amount'] || 0),
      amountPaid: Number(r['Amount Paid'] || 0),
      paymentMethod: (r['Payment Method'] ?? '').trim() || 'Cash',
      billStatus: (r['Bill Status'] ?? '').trim() || 'Active',
      notes: r['Notes'] ?? '',
      editHistory: r['Edit History'] ?? '',
    });
  }

  console.log(
    `[KGN Data] Loaded CSV dataset: ${tables.Students.size} students, ${tables.ClassFees.size} classFees, ${tables.FeeBills.size} feeBills, ${tables.BillMonths.size} billMonths, ${tables.Payments.size} payments, ${tables.ExternalFeeBills.size} externalFeeBills, ${tables.Admins.size} admins`
  );
}

const linkId = (val: unknown): string => (Array.isArray(val) ? String(val[0] ?? '') : String(val ?? ''));

function matchFilters(row: RecordRow, filters?: Record<string, any>): boolean {
  if (!filters) return true;
  for (const [k, cond] of Object.entries(filters)) {
    if (cond === undefined) continue;
    const val = row[k];
    if (cond !== null && typeof cond === 'object' && !Array.isArray(cond)) {
      if ('contains' in cond && cond.contains !== undefined) {
        if (!String(val ?? '').toLowerCase().includes(String(cond.contains).toLowerCase())) return false;
      }
      if ('not' in cond && cond.not !== undefined) {
        if (cond.not === null ? val == null : val === cond.not) return false;
      }
      if ('in' in cond && Array.isArray(cond.in)) {
        if (!cond.in.includes(val)) return false;
      }
      if ('notIn' in cond && Array.isArray(cond.notIn) && cond.notIn.length > 0) {
        if (cond.notIn.includes(val)) return false;
      }
      if ('lt' in cond && cond.lt !== undefined && !(val < cond.lt)) return false;
      if ('lte' in cond && cond.lte !== undefined && !(val <= cond.lte)) return false;
      if ('gt' in cond && cond.gt !== undefined && !(val > cond.gt)) return false;
      if ('gte' in cond && cond.gte !== undefined && !(val >= cond.gte)) return false;
    } else {
      if (Array.isArray(val)) {
        if (!val.includes(cond)) return false;
      } else if ((val ?? null) !== (cond ?? null)) {
        return false;
      }
    }
  }
  return true;
}

function sortRows(rows: RecordRow[], sort?: Array<{ field: string; direction: 'asc' | 'desc' }>): RecordRow[] {
  if (!sort || sort.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const s of sort) {
      const av = a[s.field] ?? '';
      const bv = b[s.field] ?? '';
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
      if (cmp !== 0) return s.direction === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

function parseParamIndex(query: string, pattern: RegExp): number | null {
  const m = query.match(pattern);
  return m ? Number(m[1]) - 1 : null;
}

function handleSql(query: string, params: unknown[] = []) {
  const limitMatch = query.match(/LIMIT\s+(\d+)/i);
  const offsetMatch = query.match(/OFFSET\s+(\d+)/i);
  const limit = limitMatch ? Number(limitMatch[1]) : 2000;
  const offset = offsetMatch ? Number(offsetMatch[1]) : 0;

  // 1. deleteStudent check
  if (query.includes('FROM "FeeBillsStudents"') && query.includes('FROM "PaymentsStudents"')) {
    const sid = String(params[0] ?? '');
    const bCount = [...tables.FeeBills.values()].filter((b) => linkId(b.student) === sid).length;
    const pCount = [...tables.Payments.values()].filter((p) => linkId(p.student) === sid).length;
    return { rows: [{ c: bCount + pCount }], columns: [], rowCount: 1, truncated: false };
  }

  // 2. saveStudent duplicate admission number check
  if (query.includes('FROM "Students"') && query.includes('LOWER("admissionNumber")')) {
    const adm = String(params[0] ?? '').toLowerCase();
    const rows = [...tables.Students.values()]
      .filter((s) => String(s.admissionNumber ?? '').toLowerCase() === adm)
      .slice(0, 5)
      .map((s) => ({ id: s.id }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }

  // 3. feeDashboard active students count
  if (query.includes('SELECT COUNT(*) AS c FROM "Students"')) {
    const count = [...tables.Students.values()].filter((s) => (s.status || 'Active') === 'Active').length;
    return { rows: [{ c: count }], columns: [], rowCount: 1, truncated: false };
  }

  // 4. listStudents
  if (query.includes('FROM "Students"') && query.includes('"studentName" AS "studentName"')) {
    const searchIdx = parseParamIndex(query, /"studentName"\s+ILIKE\s+\$(\d+)/);
    const classIdx = parseParamIndex(query, /"class"\s*=\s*\$(\d+)/);
    const sessionIdx = parseParamIndex(query, /"academicSession"\s*=\s*\$(\d+)/);
    const statusIdx = parseParamIndex(query, /COALESCE\("status",\s*'Active'\)\s*=\s*\$(\d+)/);

    let rows = [...tables.Students.values()];
    if (searchIdx !== null) {
      const q = String(params[searchIdx] ?? '').replace(/%/g, '').toLowerCase();
      rows = rows.filter((r) =>
        `${r.studentName ?? ''} ${r.admissionNumber ?? ''} ${r.fatherName ?? ''}`.toLowerCase().includes(q)
      );
    }
    if (classIdx !== null) rows = rows.filter((r) => (r.class ?? '') === params[classIdx]);
    if (sessionIdx !== null) rows = rows.filter((r) => (r.academicSession ?? '') === params[sessionIdx]);
    if (statusIdx !== null) rows = rows.filter((r) => (r.status || 'Active') === params[statusIdx]);

    rows.sort((a, b) => String(a.studentName ?? '').localeCompare(String(b.studentName ?? '')));
    const sliced = rows.slice(offset, offset + limit).map((r) => ({
      id: r.id,
      studentName: r.studentName ?? '',
      admissionNumber: r.admissionNumber ?? '',
      className: r.class ?? '',
      academicSession: r.academicSession ?? '',
      fatherName: r.fatherName ?? '',
      motherName: r.motherName ?? '',
      phone: r.phone ?? '',
      address: r.address ?? '',
      dateOfBirth: r.dateOfBirth ?? '',
      admissionDate: r.admissionDate ?? '',
      monthlyFee: Number(r.monthlyFee ?? 0),
      openingBalance: Number(r.openingBalance ?? 0),
      status: r.status || 'Active',
    }));
    return { rows: sliced, columns: [], rowCount: sliced.length, truncated: false };
  }

  // 5. openingBalanceUsed
  if (query.includes('previousBalance') && query.includes('COUNT(*) AS c')) {
    const sid = String(params[0] ?? '');
    const count = [...tables.FeeBills.values()].filter(
      (b) => linkId(b.student) === sid && (b.billStatus || 'Active') !== 'Cancelled' && Number(b.previousBalance ?? 0) > 0
    ).length;
    return { rows: [{ c: count }], columns: [], rowCount: 1, truncated: false };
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

    let bills = [...tables.FeeBills.values()];
    if (!includeCancelled) bills = bills.filter((b) => (b.billStatus || 'Active') !== 'Cancelled');
    if (billIdIdx !== null) bills = bills.filter((b) => b.id === params[billIdIdx]);
    if (sessionIdx !== null) bills = bills.filter((b) => (b.academicSession ?? '') === params[sessionIdx]);

    const mapped = bills
      .map((b) => {
        const st = tables.Students.get(linkId(b.student));
        if (!st) return null;
        if (studentIdIdx !== null && st.id !== params[studentIdIdx]) return null;
        if (classIdx !== null && (st.class ?? '') !== params[classIdx]) return null;
        if (monthIdx !== null) {
          const hasMonth = [...tables.BillMonths.values()].some(
            (m) => linkId(m.bill) === b.id && m.month === params[monthIdx]
          );
          if (!hasMonth) return null;
        }
        if (searchIdx !== null) {
          const q = String(params[searchIdx] ?? '').replace(/%/g, '').toLowerCase();
          if (!`${st.studentName ?? ''} ${st.admissionNumber ?? ''}`.toLowerCase().includes(q)) return null;
        }
        const billPayments = [...tables.Payments.values()].filter((p) => linkId(p.bill) === b.id);
        const paid = billPayments
          .filter((p) => p.paymentStatus === 'Confirmed')
          .reduce((acc, p) => acc + Number(p.amount ?? 0), 0);
        const pending = billPayments
          .filter((p) => p.paymentStatus === 'Pending Verification')
          .reduce((acc, p) => acc + Number(p.amount ?? 0), 0);
        return {
          id: b.id,
          billNumber: b.billNumber ?? '',
          session: b.academicSession ?? '',
          billDate: b.billDate ?? '',
          monthsLabel: b.monthsLabel ?? '',
          monthsTotal: Number(b.monthsTotal ?? 0),
          previousBalance: Number(b.previousBalance ?? 0),
          totalDue: Number(b.totalDue ?? 0),
          billStatus: b.billStatus || 'Active',
          createdAt: b.createdAt ?? '',
          notes: b.notes ?? '',
          studentId: st.id,
          studentName: st.studentName ?? '',
          admissionNumber: st.admissionNumber ?? '',
          className: st.class ?? '',
          paid,
          pendingVerification: pending,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const sliced = mapped.slice(offset, offset + limit);
    return { rows: sliced, columns: [], rowCount: sliced.length, truncated: false };
  }

  // 7. fetchMonths
  if (query.includes('FROM "BillMonths" m JOIN "BillMonthsFeeBills"')) {
    const ids = new Set(String(params[0] ?? '').split(',').filter(Boolean));
    const rows = [...tables.BillMonths.values()]
      .filter((m) => ids.has(linkId(m.bill)))
      .sort((a, b) => Number(a.monthOrder ?? 0) - Number(b.monthOrder ?? 0))
      .slice(offset, offset + limit)
      .map((m) => ({
        billId: linkId(m.bill),
        month: m.month ?? '',
        monthOrder: Number(m.monthOrder ?? 0),
        feeAmount: Number(m.feeAmount ?? 0),
        session: m.academicSession ?? '',
      }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }

  // 8. billedMonthKeys
  if (query.includes('FROM "BillMonths" m') && query.includes('JOIN "FeeBills" b')) {
    const sid = String(params[0] ?? '');
    const session = String(params[1] ?? '');
    const rows = [...tables.BillMonths.values()]
      .filter((m) => linkId(m.student) === sid && (m.academicSession ?? '') === session)
      .map((m) => {
        const b = tables.FeeBills.get(linkId(m.bill));
        if (!b || (b.billStatus || 'Active') === 'Cancelled') return null;
        return {
          month: m.month ?? '',
          billNumber: b.billNumber ?? '',
          lineId: m.id,
          createdAt: b.createdAt ?? '',
          billId: b.id,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.billId.localeCompare(b.billId))
      .slice(offset, offset + limit);
    return { rows, columns: [], rowCount: rows.length, truncated: false };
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

    const rows = [...tables.Payments.values()]
      .map((p) => {
        const b = tables.FeeBills.get(linkId(p.bill));
        const st = b ? tables.Students.get(linkId(b.student)) : tables.Students.get(linkId(p.student));
        if (!b || !st) return null;
        if (payIdIdx !== null && p.id !== params[payIdIdx]) return null;
        if (billIdIdx !== null && b.id !== params[billIdIdx]) return null;
        if (studentIdIdx !== null && st.id !== params[studentIdIdx]) return null;
        if (sessionIdx !== null && (b.academicSession ?? '') !== params[sessionIdx]) return null;
        if (classIdx !== null && (st.class ?? '') !== params[classIdx]) return null;
        if (methodIdx !== null && (p.paymentMethod ?? '') !== params[methodIdx]) return null;
        if (statusIdx !== null && (p.paymentStatus ?? '') !== params[statusIdx]) return null;
        if (fromIdx !== null && String(p.paymentDate ?? '') < String(params[fromIdx])) return null;
        if (toIdx !== null && String(p.paymentDate ?? '') > String(params[toIdx])) return null;
        if (searchIdx !== null) {
          const q = String(params[searchIdx] ?? '').replace(/%/g, '').toLowerCase();
          if (!`${st.studentName ?? ''} ${st.admissionNumber ?? ''} ${p.receiptNumber ?? ''}`.toLowerCase().includes(q)) return null;
        }
        return {
          id: p.id,
          receiptNumber: p.receiptNumber ?? '',
          amount: Number(p.amount ?? 0),
          paymentDate: p.paymentDate ?? '',
          paymentMethod: p.paymentMethod ?? '',
          transactionReference: p.transactionReference ?? '',
          paymentStatus: p.paymentStatus ?? '',
          notes: p.notes ?? '',
          verifiedAt: p.verifiedAt ?? '',
          recordedAt: p.createdAt ?? '',
          billId: b.id,
          billNumber: b.billNumber ?? '',
          monthsLabel: b.monthsLabel ?? '',
          session: b.academicSession ?? '',
          studentId: st.id,
          studentName: st.studentName ?? '',
          admissionNumber: st.admissionNumber ?? '',
          className: st.class ?? '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || String(b.recordedAt).localeCompare(String(a.recordedAt)))
      .slice(offset, offset + limit);
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }

  // 10. sessions
  if (query.includes('SELECT DISTINCT v AS "session"')) {
    const vals = new Set<string>();
    for (const s of tables.Students.values()) if (s.academicSession) vals.add(s.academicSession);
    for (const b of tables.FeeBills.values()) if (b.academicSession) vals.add(b.academicSession);
    for (const c of tables.ClassFees.values()) if (c.academicSession) vals.add(c.academicSession);
    const rows = [...vals].sort((a, b) => b.localeCompare(a)).map((session) => ({ session }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }

  // 11. classes
  if (query.includes('SELECT DISTINCT v AS "cls"')) {
    const vals = new Set<string>();
    for (const s of tables.Students.values()) if (s.class) vals.add(s.class);
    for (const c of tables.ClassFees.values()) if (c.class) vals.add(c.class);
    const rows = [...vals].sort().map((cls) => ({ cls }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }

  console.warn('[AI Studio Mock DB] Unhandled SQL query:', query);
  return { rows: [], columns: [], rowCount: 0, truncated: false };
}

export function initMockZiteRuntime() {
  getCsvTables();
  (globalThis as any).__wrapSdkCall = async (
    _integrationId: string,
    className: string,
    method: string,
    params: Record<string, any> = {}
  ) => {
    if (className === 'Db' && method === 'executeSql') {
      return handleSql(params.query ?? '', params.params ?? []);
    }

    if (className === 'Auth') {
      if (method === 'findAllUsers') {
        return { users: [...tables.Admins.values()].map((a) => ({ id: a.id, email: a.email, name: a.email })) };
      }
      return {};
    }

    const table = tables[className];
    if (!table) {
      throw new Error(`Unknown mock table: ${className}`);
    }

    switch (method) {
      case 'findAll': {
        let rows = [...table.values()].filter((r) => matchFilters(r, params.filters));
        rows = sortRows(rows, params.sort);
        const offset = Number(params.offset ?? 0);
        const limit = Number(params.limit ?? 500);
        const sliced = rows.slice(offset, offset + limit);
        return { records: sliced, hasMore: offset + limit < rows.length };
      }
      case 'findOne': {
        if (params.id) {
          return table.get(params.id);
        }
        return [...table.values()].find((r) => matchFilters(r, params.filters));
      }
      case 'create': {
        const id = crypto.randomUUID();
        const row: RecordRow = {
          ...(params.record ?? {}),
          id,
          createdAt: new Date().toISOString(),
        };
        table.set(id, row);
        return row;
      }
      case 'update': {
        const existing = table.get(params.id);
        if (!existing) throw new Error(`Record not found in ${className}: ${params.id}`);
        const updated = { ...existing, ...(params.record ?? {}), id: params.id };
        table.set(params.id, updated);
        return { id: params.id, fields: params.record ?? {} };
      }
      case 'delete': {
        table.delete(params.id);
        return { success: true, id: params.id };
      }
      case 'bulkCreate': {
        const records = params.records ?? [];
        const matchOn: string[] | undefined = params.matchOn;
        const created: RecordRow[] = [];
        for (const rec of records) {
          let existing: RecordRow | undefined;
          if (matchOn && matchOn.length > 0) {
            existing = [...table.values()].find((r) => matchOn.every((k) => (r[k] ?? null) === (rec[k] ?? null)));
          }
          if (existing) {
            const updated = { ...existing, ...rec, id: existing.id };
            table.set(existing.id, updated);
            created.push(updated);
          } else {
            const id = crypto.randomUUID();
            const row: RecordRow = { ...rec, id, createdAt: new Date().toISOString() };
            table.set(id, row);
            created.push(row);
          }
        }
        return { success: true, records: created };
      }
      default:
        throw new Error(`Unsupported mock table method: ${className}.${method}`);
    }
  };
}
