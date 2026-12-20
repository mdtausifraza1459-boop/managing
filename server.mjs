// apps/kgn-academy/src/server/prodServer.ts
import express2 from "express";
import fs2 from "node:fs";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// apps/kgn-academy/src/server/app.ts
import express from "express";
import crypto2 from "node:crypto";

// apps/kgn-academy/src/server/dataRuntime.ts
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// apps/kgn-academy/src/server/db.ts
var activeAdapter = null;
function registerDbAdapter(adapter) {
  activeAdapter = adapter;
}
function callAdapter(tableOrDomain, method, params = {}) {
  if (!activeAdapter) {
    throw new Error("Database runtime has not been initialized.");
  }
  return activeAdapter(tableOrDomain, method, params);
}
function createTableClient(tableName) {
  return {
    findAll: (params = {}) => callAdapter(tableName, "findAll", params),
    findOne: (params) => callAdapter(tableName, "findOne", params),
    create: (params) => callAdapter(tableName, "create", params),
    update: (params) => callAdapter(tableName, "update", params),
    delete: (params) => callAdapter(tableName, "delete", params),
    bulkCreate: (params) => callAdapter(tableName, "bulkCreate", params)
  };
}
var db = {
  students: createTableClient("Students"),
  classFees: createTableClient("ClassFees"),
  feeBills: createTableClient("FeeBills"),
  billMonths: createTableClient("BillMonths"),
  payments: createTableClient("Payments"),
  admins: createTableClient("Admins"),
  externalFeeBills: createTableClient("ExternalFeeBills"),
  sql: (params) => callAdapter("Db", "executeSql", params)
};

// apps/kgn-academy/src/server/dataRuntime.ts
var tables = {
  Students: /* @__PURE__ */ new Map(),
  ClassFees: /* @__PURE__ */ new Map(),
  FeeBills: /* @__PURE__ */ new Map(),
  BillMonths: /* @__PURE__ */ new Map(),
  Payments: /* @__PURE__ */ new Map(),
  Admins: /* @__PURE__ */ new Map(),
  ExternalFeeBills: /* @__PURE__ */ new Map()
};
function parseCsv(text) {
  const clean = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = "";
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
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    if (cols.length === 1 && cols[0] === "") continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = cols[c] ?? "";
    }
    out.push(obj);
  }
  return out;
}
function resolveAssetsDir() {
  const runtimeDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(runtimeDir, "public/assets/aistudio"),
    path.resolve(runtimeDir, "../public/assets/aistudio"),
    path.resolve(runtimeDir, "../../../public/assets/aistudio"),
    path.resolve(runtimeDir, "../../../../public/assets/aistudio"),
    path.resolve(process.cwd(), "public/assets/aistudio"),
    path.resolve(process.cwd(), "../../public/assets/aistudio")
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  throw new Error(`Could not locate CSV dataset directory. Checked: ${candidates.join(", ")}`);
}
function readCsvFile(assetsDir, filename) {
  const fullPath = path.join(assetsDir, filename);
  return parseCsv(fs.readFileSync(fullPath, "utf8"));
}
function splitLinkedList(val) {
  if (!val) return [];
  return val.split(",").map((s2) => s2.trim()).filter(Boolean);
}
var loadedOnce = false;
function getCsvTables() {
  if (!loadedOnce) {
    loadCsvData();
    loadedOnce = true;
  }
  return tables;
}
function loadCsvData() {
  for (const map of Object.values(tables)) map.clear();
  const assetsDir = resolveAssetsDir();
  const adminRows = readCsvFile(assetsDir, "Admins_-_Grid_view_-_2026-12-17_e89619fb.csv");
  for (const r of adminRows) {
    const id = r["ID"]?.trim();
    if (!id) continue;
    tables.Admins.set(id, {
      id,
      email: (r["Email"] ?? "").trim(),
      user: (r["User"] ?? "").trim() || void 0,
      role: (r["Role"] ?? "").trim() || "Administrator",
      passwordHash: null
    });
  }
  const classFeeRows = readCsvFile(assetsDir, "Class_Fees_-_Grid_view_-_2026-12-17_8c71744b.csv");
  for (const r of classFeeRows) {
    const id = r["ID"]?.trim();
    if (!id) continue;
    tables.ClassFees.set(id, {
      id,
      class: (r["Class"] ?? "").trim(),
      academicSession: (r["Academic Session"] ?? "").trim(),
      monthlyFee: Number(r["Monthly Fee"] || 0)
    });
  }
  const billNumToStudentId = /* @__PURE__ */ new Map();
  const receiptNumToStudentId = /* @__PURE__ */ new Map();
  const extBillNumToStudentId = /* @__PURE__ */ new Map();
  const studentNameToId = /* @__PURE__ */ new Map();
  const studentRows = readCsvFile(assetsDir, "Students_-_Grid_view_-_2026-12-17_25a56411.csv");
  for (const r of studentRows) {
    const id = r["ID"]?.trim();
    if (!id) continue;
    const studentName = (r["Student Name"] ?? "").trim();
    tables.Students.set(id, {
      id,
      studentName,
      admissionNumber: (r["Admission Number"] ?? "").trim(),
      class: (r["Class"] ?? "").trim(),
      academicSession: (r["Academic Session"] ?? "").trim(),
      fatherName: (r["Father Name"] ?? "").trim(),
      motherName: (r["Mother Name"] ?? "").trim(),
      phone: (r["Phone"] ?? "").trim(),
      address: (r["Address"] ?? "").trim(),
      dateOfBirth: (r["Date Of Birth"] ?? "").trim(),
      admissionDate: (r["Admission Date"] ?? "").trim(),
      monthlyFee: Number(r["Monthly Fee"] || 0),
      openingBalance: Number(r["Opening Balance"] || 0),
      status: (r["Status"] ?? "").trim() || "Active"
    });
    if (studentName && !studentNameToId.has(studentName)) {
      studentNameToId.set(studentName, id);
    }
    for (const bn of splitLinkedList(r["Fee Bills"])) {
      billNumToStudentId.set(bn, id);
    }
    for (const rn of splitLinkedList(r["Payments"])) {
      receiptNumToStudentId.set(rn, id);
    }
    for (const ebn of splitLinkedList(r["External Fee Bills"])) {
      extBillNumToStudentId.set(ebn, id);
    }
  }
  const billNumToBill = /* @__PURE__ */ new Map();
  const feeBillRows = readCsvFile(assetsDir, "Fee_Bills_-_Grid_view_-_2026-12-17_1e8ce1fe.csv");
  for (const r of feeBillRows) {
    const id = r["ID"]?.trim();
    if (!id) continue;
    const billNumber = (r["Bill Number"] ?? "").trim();
    let studentId = "";
    const firstMonthKey = splitLinkedList(r["Bill Months"])[0] ?? "";
    if (firstMonthKey.includes("|")) {
      const candidateId = firstMonthKey.split("|")[0].trim();
      if (tables.Students.has(candidateId)) studentId = candidateId;
    }
    if (!studentId && billNumber) {
      studentId = billNumToStudentId.get(billNumber) ?? "";
    }
    if (!studentId) {
      studentId = studentNameToId.get((r["Student"] ?? "").trim()) ?? "";
    }
    tables.FeeBills.set(id, {
      id,
      billNumber,
      student: studentId,
      academicSession: (r["Academic Session"] ?? "").trim(),
      billDate: (r["Bill Date"] ?? "").trim(),
      monthsLabel: (r["Months Label"] ?? "").trim(),
      monthsTotal: Number(r["Months Total"] || 0),
      previousBalance: Number(r["Previous Balance"] || 0),
      totalDue: Number(r["Total Due"] || 0),
      billStatus: (r["Bill Status"] ?? "").trim() || "Active",
      notes: r["Notes"] ?? "",
      createdBy: (r["Created By"] ?? "").trim(),
      createdAt: (r["Created At"] ?? "").trim()
    });
    if (billNumber) {
      billNumToBill.set(billNumber, { id, student: studentId });
    }
  }
  const billMonthRows = readCsvFile(assetsDir, "Bill_Months_-_Grid_view_-_2026-12-17_dd84f41d.csv");
  for (const r of billMonthRows) {
    const id = r["ID"]?.trim();
    if (!id) continue;
    const monthKey = (r["Month Key"] ?? "").trim();
    const billNumber = (r["Bill"] ?? "").trim();
    const billRef = billNumToBill.get(billNumber);
    const keyStu = monthKey.includes("|") ? monthKey.split("|")[0].trim() : "";
    const studentId = (tables.Students.has(keyStu) ? keyStu : "") || billRef?.student || studentNameToId.get((r["Student"] ?? "").trim()) || "";
    tables.BillMonths.set(id, {
      id,
      monthKey,
      bill: billRef?.id ?? "",
      student: studentId,
      academicSession: (r["Academic Session"] ?? "").trim(),
      month: (r["Month"] ?? "").trim(),
      monthOrder: Number(r["Month Order"] || 0),
      feeAmount: Number(r["Fee Amount"] || 0),
      cancelled: (r["Cancelled"] ?? "").trim().toLowerCase() === "true"
    });
  }
  const paymentRows = readCsvFile(assetsDir, "Payments_-_Grid_view_-_2026-12-17_4d97ec46.csv");
  for (const r of paymentRows) {
    const id = r["ID"]?.trim();
    if (!id) continue;
    const receiptNumber = (r["Receipt Number"] ?? "").trim();
    const billNumber = (r["Bill"] ?? "").trim();
    const billRef = billNumToBill.get(billNumber);
    const studentId = billRef?.student || receiptNumToStudentId.get(receiptNumber) || studentNameToId.get((r["Student"] ?? "").trim()) || "";
    tables.Payments.set(id, {
      id,
      receiptNumber,
      bill: billRef?.id ?? "",
      student: studentId,
      amount: Number(r["Amount"] || 0),
      paymentDate: (r["Payment Date"] ?? "").trim(),
      paymentMethod: (r["Payment Method"] ?? "").trim(),
      transactionReference: (r["Transaction Reference"] ?? "").trim(),
      paymentStatus: (r["Payment Status"] ?? "").trim(),
      notes: r["Notes"] ?? "",
      verifiedBy: (r["Verified By"] ?? "").trim() || null,
      verifiedAt: (r["Verified At"] ?? "").trim() || null,
      recordedBy: (r["Recorded By"] ?? "").trim() || null,
      createdAt: (r["Recorded At"] ?? "").trim()
    });
  }
  const extRows = readCsvFile(assetsDir, "External_Fee_Bills_-_Grid_view_-_2026-12-17_8c195795.csv");
  for (const r of extRows) {
    const id = r["ID"]?.trim();
    if (!id) continue;
    const billNumber = (r["Bill Number"] ?? "").trim();
    const rawStudent = (r["Student"] ?? "").trim();
    const studentId = extBillNumToStudentId.get(billNumber) || (rawStudent ? studentNameToId.get(rawStudent) ?? "" : "");
    tables.ExternalFeeBills.set(id, {
      id,
      billNumber,
      student: studentId,
      billDate: (r["Bill Date"] ?? "").trim(),
      items: r["Items"] || "[]",
      totalAmount: Number(r["Total Amount"] || 0),
      amountPaid: Number(r["Amount Paid"] || 0),
      paymentMethod: (r["Payment Method"] ?? "").trim() || "Cash",
      billStatus: (r["Bill Status"] ?? "").trim() || "Active",
      notes: r["Notes"] ?? "",
      editHistory: r["Edit History"] ?? ""
    });
  }
  console.log(
    `[KGN Data] Loaded CSV dataset: ${tables.Students.size} students, ${tables.ClassFees.size} classFees, ${tables.FeeBills.size} feeBills, ${tables.BillMonths.size} billMonths, ${tables.Payments.size} payments, ${tables.ExternalFeeBills.size} externalFeeBills, ${tables.Admins.size} admins`
  );
}
var linkId = (val) => Array.isArray(val) ? String(val[0] ?? "") : String(val ?? "");
function matchFilters(row, filters) {
  if (!filters) return true;
  for (const [k, cond] of Object.entries(filters)) {
    if (cond === void 0) continue;
    const val = row[k];
    if (cond !== null && typeof cond === "object" && !Array.isArray(cond)) {
      if ("contains" in cond && cond.contains !== void 0) {
        if (!String(val ?? "").toLowerCase().includes(String(cond.contains).toLowerCase())) return false;
      }
      if ("not" in cond && cond.not !== void 0) {
        if (cond.not === null ? val == null : val === cond.not) return false;
      }
      if ("in" in cond && Array.isArray(cond.in)) {
        if (!cond.in.includes(val)) return false;
      }
      if ("notIn" in cond && Array.isArray(cond.notIn) && cond.notIn.length > 0) {
        if (cond.notIn.includes(val)) return false;
      }
      if ("lt" in cond && cond.lt !== void 0 && !(val < cond.lt)) return false;
      if ("lte" in cond && cond.lte !== void 0 && !(val <= cond.lte)) return false;
      if ("gt" in cond && cond.gt !== void 0 && !(val > cond.gt)) return false;
      if ("gte" in cond && cond.gte !== void 0 && !(val >= cond.gte)) return false;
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
function sortRows(rows, sort) {
  if (!sort || sort.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const s2 of sort) {
      const av = a[s2.field] ?? "";
      const bv = b[s2.field] ?? "";
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      if (cmp !== 0) return s2.direction === "desc" ? -cmp : cmp;
    }
    return 0;
  });
}
function parseParamIndex(query, pattern) {
  const m = query.match(pattern);
  return m ? Number(m[1]) - 1 : null;
}
function handleSql(query, params = []) {
  const limitMatch = query.match(/LIMIT\s+(\d+)/i);
  const offsetMatch = query.match(/OFFSET\s+(\d+)/i);
  const limit = limitMatch ? Number(limitMatch[1]) : 2e3;
  const offset = offsetMatch ? Number(offsetMatch[1]) : 0;
  if (query.includes('FROM "FeeBillsStudents"') && query.includes('FROM "PaymentsStudents"')) {
    const sid = String(params[0] ?? "");
    const bCount = [...tables.FeeBills.values()].filter((b) => linkId(b.student) === sid).length;
    const pCount = [...tables.Payments.values()].filter((p) => linkId(p.student) === sid).length;
    return { rows: [{ c: bCount + pCount }], columns: [], rowCount: 1, truncated: false };
  }
  if (query.includes('FROM "Students"') && query.includes('LOWER("admissionNumber")')) {
    const adm = String(params[0] ?? "").toLowerCase();
    const rows = [...tables.Students.values()].filter((s2) => String(s2.admissionNumber ?? "").toLowerCase() === adm).slice(0, 5).map((s2) => ({ id: s2.id }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }
  if (query.includes('SELECT COUNT(*) AS c FROM "Students"')) {
    const count = [...tables.Students.values()].filter((s2) => (s2.status || "Active") === "Active").length;
    return { rows: [{ c: count }], columns: [], rowCount: 1, truncated: false };
  }
  if (query.includes('FROM "Students"') && query.includes('"studentName" AS "studentName"')) {
    const searchIdx = parseParamIndex(query, /"studentName"\s+ILIKE\s+\$(\d+)/);
    const classIdx = parseParamIndex(query, /"class"\s*=\s*\$(\d+)/);
    const sessionIdx = parseParamIndex(query, /"academicSession"\s*=\s*\$(\d+)/);
    const statusIdx = parseParamIndex(query, /COALESCE\("status",\s*'Active'\)\s*=\s*\$(\d+)/);
    let rows = [...tables.Students.values()];
    if (searchIdx !== null) {
      const q = String(params[searchIdx] ?? "").replace(/%/g, "").toLowerCase();
      rows = rows.filter(
        (r) => `${r.studentName ?? ""} ${r.admissionNumber ?? ""} ${r.fatherName ?? ""}`.toLowerCase().includes(q)
      );
    }
    if (classIdx !== null) rows = rows.filter((r) => (r.class ?? "") === params[classIdx]);
    if (sessionIdx !== null) rows = rows.filter((r) => (r.academicSession ?? "") === params[sessionIdx]);
    if (statusIdx !== null) rows = rows.filter((r) => (r.status || "Active") === params[statusIdx]);
    rows.sort((a, b) => String(a.studentName ?? "").localeCompare(String(b.studentName ?? "")));
    const sliced = rows.slice(offset, offset + limit).map((r) => ({
      id: r.id,
      studentName: r.studentName ?? "",
      admissionNumber: r.admissionNumber ?? "",
      className: r.class ?? "",
      academicSession: r.academicSession ?? "",
      fatherName: r.fatherName ?? "",
      motherName: r.motherName ?? "",
      phone: r.phone ?? "",
      address: r.address ?? "",
      dateOfBirth: r.dateOfBirth ?? "",
      admissionDate: r.admissionDate ?? "",
      monthlyFee: Number(r.monthlyFee ?? 0),
      openingBalance: Number(r.openingBalance ?? 0),
      status: r.status || "Active"
    }));
    return { rows: sliced, columns: [], rowCount: sliced.length, truncated: false };
  }
  if (query.includes("previousBalance") && query.includes("COUNT(*) AS c")) {
    const sid = String(params[0] ?? "");
    const count = [...tables.FeeBills.values()].filter(
      (b) => linkId(b.student) === sid && (b.billStatus || "Active") !== "Cancelled" && Number(b.previousBalance ?? 0) > 0
    ).length;
    return { rows: [{ c: count }], columns: [], rowCount: 1, truncated: false };
  }
  if (query.includes('FROM "FeeBills" b') && query.includes('JOIN "FeeBillsStudents"')) {
    const includeCancelled = !query.includes(`COALESCE(b."billStatus", 'Active') <> 'Cancelled'`);
    const billIdIdx = parseParamIndex(query, /b\.id::text\s*=\s*\$(\d+)/);
    const studentIdIdx = parseParamIndex(query, /s\.id::text\s*=\s*\$(\d+)/);
    const sessionIdx = parseParamIndex(query, /b\."academicSession"\s*=\s*\$(\d+)/);
    const classIdx = parseParamIndex(query, /s\."class"\s*=\s*\$(\d+)/);
    const monthIdx = parseParamIndex(query, /xm\."month"\s*=\s*\$(\d+)/);
    const searchIdx = parseParamIndex(query, /s\."studentName"\s+ILIKE\s+\$(\d+)/);
    let bills = [...tables.FeeBills.values()];
    if (!includeCancelled) bills = bills.filter((b) => (b.billStatus || "Active") !== "Cancelled");
    if (billIdIdx !== null) bills = bills.filter((b) => b.id === params[billIdIdx]);
    if (sessionIdx !== null) bills = bills.filter((b) => (b.academicSession ?? "") === params[sessionIdx]);
    const mapped = bills.map((b) => {
      const st = tables.Students.get(linkId(b.student));
      if (!st) return null;
      if (studentIdIdx !== null && st.id !== params[studentIdIdx]) return null;
      if (classIdx !== null && (st.class ?? "") !== params[classIdx]) return null;
      if (monthIdx !== null) {
        const hasMonth = [...tables.BillMonths.values()].some(
          (m) => linkId(m.bill) === b.id && m.month === params[monthIdx]
        );
        if (!hasMonth) return null;
      }
      if (searchIdx !== null) {
        const q = String(params[searchIdx] ?? "").replace(/%/g, "").toLowerCase();
        if (!`${st.studentName ?? ""} ${st.admissionNumber ?? ""}`.toLowerCase().includes(q)) return null;
      }
      const billPayments = [...tables.Payments.values()].filter((p) => linkId(p.bill) === b.id);
      const paid = billPayments.filter((p) => p.paymentStatus === "Confirmed").reduce((acc, p) => acc + Number(p.amount ?? 0), 0);
      const pending = billPayments.filter((p) => p.paymentStatus === "Pending Verification").reduce((acc, p) => acc + Number(p.amount ?? 0), 0);
      return {
        id: b.id,
        billNumber: b.billNumber ?? "",
        session: b.academicSession ?? "",
        billDate: b.billDate ?? "",
        monthsLabel: b.monthsLabel ?? "",
        monthsTotal: Number(b.monthsTotal ?? 0),
        previousBalance: Number(b.previousBalance ?? 0),
        totalDue: Number(b.totalDue ?? 0),
        billStatus: b.billStatus || "Active",
        createdAt: b.createdAt ?? "",
        notes: b.notes ?? "",
        studentId: st.id,
        studentName: st.studentName ?? "",
        admissionNumber: st.admissionNumber ?? "",
        className: st.class ?? "",
        paid,
        pendingVerification: pending
      };
    }).filter((x) => x !== null).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const sliced = mapped.slice(offset, offset + limit);
    return { rows: sliced, columns: [], rowCount: sliced.length, truncated: false };
  }
  if (query.includes('FROM "BillMonths" m JOIN "BillMonthsFeeBills"')) {
    const ids = new Set(String(params[0] ?? "").split(",").filter(Boolean));
    const rows = [...tables.BillMonths.values()].filter((m) => ids.has(linkId(m.bill))).sort((a, b) => Number(a.monthOrder ?? 0) - Number(b.monthOrder ?? 0)).slice(offset, offset + limit).map((m) => ({
      billId: linkId(m.bill),
      month: m.month ?? "",
      monthOrder: Number(m.monthOrder ?? 0),
      feeAmount: Number(m.feeAmount ?? 0),
      session: m.academicSession ?? ""
    }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }
  if (query.includes('FROM "BillMonths" m') && query.includes('JOIN "FeeBills" b')) {
    const sid = String(params[0] ?? "");
    const session = String(params[1] ?? "");
    const rows = [...tables.BillMonths.values()].filter((m) => linkId(m.student) === sid && (m.academicSession ?? "") === session).map((m) => {
      const b = tables.FeeBills.get(linkId(m.bill));
      if (!b || (b.billStatus || "Active") === "Cancelled") return null;
      return {
        month: m.month ?? "",
        billNumber: b.billNumber ?? "",
        lineId: m.id,
        createdAt: b.createdAt ?? "",
        billId: b.id
      };
    }).filter((x) => x !== null).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.billId.localeCompare(b.billId)).slice(offset, offset + limit);
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }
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
    const rows = [...tables.Payments.values()].map((p) => {
      const b = tables.FeeBills.get(linkId(p.bill));
      const st = b ? tables.Students.get(linkId(b.student)) : tables.Students.get(linkId(p.student));
      if (!b || !st) return null;
      if (payIdIdx !== null && p.id !== params[payIdIdx]) return null;
      if (billIdIdx !== null && b.id !== params[billIdIdx]) return null;
      if (studentIdIdx !== null && st.id !== params[studentIdIdx]) return null;
      if (sessionIdx !== null && (b.academicSession ?? "") !== params[sessionIdx]) return null;
      if (classIdx !== null && (st.class ?? "") !== params[classIdx]) return null;
      if (methodIdx !== null && (p.paymentMethod ?? "") !== params[methodIdx]) return null;
      if (statusIdx !== null && (p.paymentStatus ?? "") !== params[statusIdx]) return null;
      if (fromIdx !== null && String(p.paymentDate ?? "") < String(params[fromIdx])) return null;
      if (toIdx !== null && String(p.paymentDate ?? "") > String(params[toIdx])) return null;
      if (searchIdx !== null) {
        const q = String(params[searchIdx] ?? "").replace(/%/g, "").toLowerCase();
        if (!`${st.studentName ?? ""} ${st.admissionNumber ?? ""} ${p.receiptNumber ?? ""}`.toLowerCase().includes(q)) return null;
      }
      return {
        id: p.id,
        receiptNumber: p.receiptNumber ?? "",
        amount: Number(p.amount ?? 0),
        paymentDate: p.paymentDate ?? "",
        paymentMethod: p.paymentMethod ?? "",
        transactionReference: p.transactionReference ?? "",
        paymentStatus: p.paymentStatus ?? "",
        notes: p.notes ?? "",
        verifiedAt: p.verifiedAt ?? "",
        recordedAt: p.createdAt ?? "",
        billId: b.id,
        billNumber: b.billNumber ?? "",
        monthsLabel: b.monthsLabel ?? "",
        session: b.academicSession ?? "",
        studentId: st.id,
        studentName: st.studentName ?? "",
        admissionNumber: st.admissionNumber ?? "",
        className: st.class ?? ""
      };
    }).filter((x) => x !== null).sort((a, b) => String(b.paymentDate).localeCompare(String(a.paymentDate)) || String(b.recordedAt).localeCompare(String(a.recordedAt))).slice(offset, offset + limit);
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }
  if (query.includes('SELECT DISTINCT v AS "session"')) {
    const vals = /* @__PURE__ */ new Set();
    for (const s2 of tables.Students.values()) if (s2.academicSession) vals.add(s2.academicSession);
    for (const b of tables.FeeBills.values()) if (b.academicSession) vals.add(b.academicSession);
    for (const c of tables.ClassFees.values()) if (c.academicSession) vals.add(c.academicSession);
    const rows = [...vals].sort((a, b) => b.localeCompare(a)).map((session) => ({ session }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }
  if (query.includes('SELECT DISTINCT v AS "cls"')) {
    const vals = /* @__PURE__ */ new Set();
    for (const s2 of tables.Students.values()) if (s2.class) vals.add(s2.class);
    for (const c of tables.ClassFees.values()) if (c.class) vals.add(c.class);
    const rows = [...vals].sort().map((cls) => ({ cls }));
    return { rows, columns: [], rowCount: rows.length, truncated: false };
  }
  console.warn("[KGN Data DB] Unhandled SQL query:", query);
  return { rows: [], columns: [], rowCount: 0, truncated: false };
}
function initFallbackDataRuntime() {
  getCsvTables();
  registerDbAdapter(async (className, method, params = {}) => {
    if (className === "Db" && method === "executeSql") {
      return handleSql(params.query ?? "", params.params ?? []);
    }
    const table = tables[className];
    if (!table) {
      throw new Error(`Unknown table: ${className}`);
    }
    switch (method) {
      case "findAll": {
        let rows = [...table.values()].filter((r) => matchFilters(r, params.filters));
        rows = sortRows(rows, params.sort);
        const offset = Number(params.offset ?? 0);
        const limit = Number(params.limit ?? 500);
        const sliced = rows.slice(offset, offset + limit);
        return { records: sliced, hasMore: offset + limit < rows.length };
      }
      case "findOne": {
        if (params.id) {
          return table.get(params.id);
        }
        return [...table.values()].find((r) => matchFilters(r, params.filters));
      }
      case "create": {
        const id = crypto.randomUUID();
        const row = {
          ...params.record ?? {},
          id,
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        table.set(id, row);
        return row;
      }
      case "update": {
        const existing = table.get(params.id);
        if (!existing) throw new Error(`Record not found in ${className}: ${params.id}`);
        const updated = { ...existing, ...params.record ?? {}, id: params.id };
        table.set(params.id, updated);
        return { id: params.id, fields: params.record ?? {} };
      }
      case "delete": {
        table.delete(params.id);
        return { success: true, id: params.id };
      }
      case "bulkCreate": {
        const records = params.records ?? [];
        const matchOn = params.matchOn;
        const created = [];
        for (const rec of records) {
          let existing;
          if (matchOn && matchOn.length > 0) {
            existing = [...table.values()].find((r) => matchOn.every((k) => (r[k] ?? null) === (rec[k] ?? null)));
          }
          if (existing) {
            const updated = { ...existing, ...rec, id: existing.id };
            table.set(existing.id, updated);
            created.push(updated);
          } else {
            const id = crypto.randomUUID();
            const row = { ...rec, id, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
            table.set(id, row);
            created.push(row);
          }
        }
        return { success: true, records: created };
      }
      default:
        throw new Error(`Unsupported table method: ${className}.${method}`);
    }
  });
}

// apps/kgn-academy/src/server/supabaseRuntime.ts
import { Pool } from "pg";
var TABLES = {
  Students: {
    pgTable: "public.students",
    fields: {
      studentName: { col: "student_name", type: "text" },
      admissionNumber: { col: "admission_number", type: "text" },
      class: { col: "class", type: "text" },
      academicSession: { col: "academic_session", type: "text" },
      fatherName: { col: "father_name", type: "text" },
      motherName: { col: "mother_name", type: "text" },
      phone: { col: "phone", type: "text" },
      address: { col: "address", type: "text" },
      dateOfBirth: { col: "date_of_birth", type: "date" },
      admissionDate: { col: "admission_date", type: "date" },
      monthlyFee: { col: "monthly_fee", type: "numeric" },
      openingBalance: { col: "opening_balance", type: "numeric" },
      status: { col: "status", type: "text" }
    }
  },
  ClassFees: {
    pgTable: "public.class_fees",
    conflictCols: ["class", "academic_session"],
    fields: {
      class: { col: "class", type: "text" },
      academicSession: { col: "academic_session", type: "text" },
      monthlyFee: { col: "monthly_fee", type: "numeric" }
    }
  },
  FeeBills: {
    pgTable: "public.fee_bills",
    fields: {
      billNumber: { col: "bill_number", type: "text" },
      student: { col: "student_id", type: "uuid" },
      academicSession: { col: "academic_session", type: "text" },
      billDate: { col: "bill_date", type: "date" },
      monthsLabel: { col: "months_label", type: "text" },
      monthsTotal: { col: "months_total", type: "numeric" },
      previousBalance: { col: "previous_balance", type: "numeric" },
      totalDue: { col: "total_due", type: "numeric" },
      billStatus: { col: "bill_status", type: "text" },
      notes: { col: "notes", type: "text" },
      createdBy: { col: "created_by", type: "text" }
    }
  },
  BillMonths: {
    pgTable: "public.bill_months",
    fields: {
      monthKey: { col: "month_key", type: "text" },
      bill: { col: "bill_id", type: "uuid" },
      student: { col: "student_id", type: "uuid" },
      academicSession: { col: "academic_session", type: "text" },
      month: { col: "month", type: "text" },
      monthOrder: { col: "month_order", type: "int" },
      feeAmount: { col: "fee_amount", type: "numeric" },
      cancelled: { col: "cancelled", type: "boolean" }
    }
  },
  Payments: {
    pgTable: "public.payments",
    fields: {
      receiptNumber: { col: "receipt_number", type: "text" },
      bill: { col: "bill_id", type: "uuid" },
      student: { col: "student_id", type: "uuid" },
      amount: { col: "amount", type: "numeric" },
      paymentDate: { col: "payment_date", type: "date" },
      paymentMethod: { col: "payment_method", type: "text" },
      transactionReference: { col: "transaction_reference", type: "text" },
      paymentStatus: { col: "payment_status", type: "text" },
      notes: { col: "notes", type: "text" },
      verifiedBy: { col: "verified_by", type: "text" },
      verifiedAt: { col: "verified_at", type: "timestamptz" },
      recordedBy: { col: "recorded_by", type: "text" }
    }
  },
  Admins: {
    pgTable: "public.admins",
    fields: {
      email: { col: "email", type: "text" },
      user: { col: "user_id", type: "text" },
      role: { col: "role", type: "text" },
      passwordHash: { col: "password_hash", type: "text" }
    }
  },
  ExternalFeeBills: {
    pgTable: "public.external_fee_bills",
    fields: {
      billNumber: { col: "bill_number", type: "text" },
      student: { col: "student_id", type: "uuid" },
      billDate: { col: "bill_date", type: "date" },
      items: { col: "items", type: "jsonb" },
      totalAmount: { col: "total_amount", type: "numeric" },
      amountPaid: { col: "amount_paid", type: "numeric" },
      paymentMethod: { col: "payment_method", type: "text" },
      billStatus: { col: "bill_status", type: "text" },
      notes: { col: "notes", type: "text" },
      editHistory: { col: "edit_history", type: "text" }
    }
  }
};
function selectList(cfg) {
  const cols = ['id::text AS "id"', 'created_at::text AS "createdAt"'];
  for (const [sdkKey, def] of Object.entries(cfg.fields)) {
    if (def.type === "date") {
      cols.push(`to_char(${def.col}, 'YYYY-MM-DD') AS "${sdkKey}"`);
    } else if (def.type === "uuid") {
      cols.push(`${def.col}::text AS "${sdkKey}"`);
    } else if (def.type === "numeric" || def.type === "int") {
      cols.push(`COALESCE(${def.col}, 0)::float8 AS "${sdkKey}"`);
    } else if (def.type === "timestamptz") {
      cols.push(`${def.col}::text AS "${sdkKey}"`);
    } else {
      cols.push(`${def.col} AS "${sdkKey}"`);
    }
  }
  return cols.join(", ");
}
function normalizeOutRow(cfg, row) {
  const out = { id: String(row.id), createdAt: row.createdAt ?? void 0 };
  for (const [sdkKey, def] of Object.entries(cfg.fields)) {
    const val = row[sdkKey];
    if (def.type === "jsonb") {
      out[sdkKey] = typeof val === "string" ? val : JSON.stringify(val ?? []);
    } else if (def.type === "numeric" || def.type === "int") {
      out[sdkKey] = Number(val ?? 0);
    } else if (def.type === "boolean") {
      out[sdkKey] = Boolean(val);
    } else if (def.type === "uuid") {
      out[sdkKey] = val ?? "";
    } else {
      out[sdkKey] = val ?? null;
    }
  }
  return out;
}
function toDbValue(def, raw) {
  const val = Array.isArray(raw) && def.type === "uuid" ? raw[0] : raw;
  if (val === void 0) return void 0;
  if (val === null) return null;
  switch (def.type) {
    case "uuid": {
      const s2 = String(val).trim();
      return s2 || null;
    }
    case "date": {
      const s2 = String(val).trim();
      return s2 || null;
    }
    case "timestamptz": {
      const s2 = String(val).trim();
      return s2 || null;
    }
    case "numeric":
      return Number(val || 0);
    case "int":
      return Math.trunc(Number(val || 0));
    case "boolean":
      return Boolean(val);
    case "jsonb":
      return typeof val === "string" ? val : JSON.stringify(val);
    default:
      return String(val);
  }
}
function parseParamIndex2(query, pattern) {
  const m = query.match(pattern);
  return m ? Number(m[1]) - 1 : null;
}
function initSupabaseRuntime(connectionString) {
  let normalizedUrl = connectionString.trim();
  try {
    const parsed = new URL(normalizedUrl);
    parsed.searchParams.delete("sslmode");
    parsed.searchParams.delete("pgbouncer");
    normalizedUrl = parsed.toString();
  } catch {
  }
  let pool = null;
  const getPool = () => {
    if (!pool) {
      pool = new Pool({
        connectionString: normalizedUrl,
        ssl: { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 3e4,
        connectionTimeoutMillis: 6e3,
        query_timeout: 8e3,
        allowExitOnIdle: true
      });
      pool.on("error", (err) => {
        console.error("[Supabase Pool] Idle client error:", err.message);
      });
    }
    return pool;
  };
  let seedPromise = null;
  async function ensureSeeded() {
    if (!seedPromise) {
      seedPromise = (async () => {
        const p = getPool();
        await p.query(`ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS password_hash text`).catch(() => {
        });
        const check = await p.query(
          `SELECT (SELECT COUNT(*)::int FROM public.students) + (SELECT COUNT(*)::int FROM public.class_fees) + (SELECT COUNT(*)::int FROM public.admins) AS c`
        );
        if (Number(check.rows[0]?.c ?? 0) > 0) return;
        let csv;
        try {
          csv = getCsvTables();
        } catch {
          return;
        }
        const client = await p.connect();
        try {
          await client.query("BEGIN");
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
                admins.map((a) => a.role || "Administrator")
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
                classFees.map((cf) => Number(cf.monthlyFee || 0))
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
                students.map((s2) => s2.id),
                students.map((s2) => s2.studentName),
                students.map((s2) => s2.admissionNumber || null),
                students.map((s2) => s2.class || ""),
                students.map((s2) => s2.academicSession || ""),
                students.map((s2) => s2.fatherName || ""),
                students.map((s2) => s2.motherName || ""),
                students.map((s2) => s2.phone || ""),
                students.map((s2) => s2.address || ""),
                students.map((s2) => s2.dateOfBirth || null),
                students.map((s2) => s2.admissionDate || null),
                students.map((s2) => Number(s2.monthlyFee || 0)),
                students.map((s2) => Number(s2.openingBalance || 0)),
                students.map((s2) => s2.status || "Active")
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
                feeBills.map((b) => b.monthsLabel || ""),
                feeBills.map((b) => Number(b.monthsTotal || 0)),
                feeBills.map((b) => Number(b.previousBalance || 0)),
                feeBills.map((b) => Number(b.totalDue || 0)),
                feeBills.map((b) => b.billStatus || "Active"),
                feeBills.map((b) => b.notes || ""),
                feeBills.map((b) => b.createdBy || null),
                feeBills.map((b) => b.createdAt || null)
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
                billMonths.map((m) => Boolean(m.cancelled))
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
                payments.map((pay) => pay.transactionReference || ""),
                payments.map((pay) => pay.paymentStatus),
                payments.map((pay) => pay.notes || ""),
                payments.map((pay) => pay.verifiedBy || null),
                payments.map((pay) => pay.verifiedAt || null),
                payments.map((pay) => pay.recordedBy || null),
                payments.map((pay) => pay.createdAt || null)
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
                extBills.map((e) => typeof e.items === "string" ? e.items : JSON.stringify(e.items ?? [])),
                extBills.map((e) => Number(e.totalAmount || 0)),
                extBills.map((e) => Number(e.amountPaid || 0)),
                extBills.map((e) => e.paymentMethod || "Cash"),
                extBills.map((e) => e.billStatus || "Active"),
                extBills.map((e) => e.notes || ""),
                extBills.map((e) => e.editHistory || "")
              ]
            );
          }
          await client.query("COMMIT");
          console.log("[Supabase DB] Seeded empty Supabase tables from CSV dataset");
        } catch (err) {
          await client.query("ROLLBACK").catch(() => {
          });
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
  async function queryDb(text, params = []) {
    try {
      await ensureSeeded();
      return await getPool().query(text, params);
    } catch (err) {
      console.error("[Supabase DB] Query error:", err?.message || err);
      throw new Error("Database operation failed", { cause: err });
    }
  }
  async function handleSql2(query, params = []) {
    const limitMatch = query.match(/LIMIT\s+(\d+)/i);
    const offsetMatch = query.match(/OFFSET\s+(\d+)/i);
    const limit = limitMatch ? Number(limitMatch[1]) : 2e3;
    const offset = offsetMatch ? Number(offsetMatch[1]) : 0;
    if (query.includes('FROM "FeeBillsStudents"') && query.includes('FROM "PaymentsStudents"')) {
      const sid = String(params[0] ?? "");
      const res = await queryDb(
        `SELECT (SELECT COUNT(*) FROM public.fee_bills WHERE student_id::text = $1)
              + (SELECT COUNT(*) FROM public.payments WHERE student_id::text = $1) AS c`,
        [sid]
      );
      return { rows: res.rows, columns: [], rowCount: res.rowCount ?? 1, truncated: false };
    }
    if (query.includes('FROM "Students"') && query.includes('LOWER("admissionNumber")')) {
      const adm = String(params[0] ?? "");
      const res = await queryDb(
        `SELECT id::text AS id FROM public.students WHERE LOWER(COALESCE(admission_number, '')) = LOWER($1) LIMIT 5`,
        [adm]
      );
      return { rows: res.rows, columns: [], rowCount: res.rowCount ?? res.rows.length, truncated: false };
    }
    if (query.includes('SELECT COUNT(*) AS c FROM "Students"')) {
      const res = await queryDb(
        `SELECT COUNT(*)::int AS c FROM public.students WHERE COALESCE(status, 'Active') = 'Active'`
      );
      return { rows: res.rows, columns: [], rowCount: 1, truncated: false };
    }
    if (query.includes('FROM "Students"') && query.includes('"studentName" AS "studentName"')) {
      const searchIdx = parseParamIndex2(query, /"studentName"\s+ILIKE\s+\$(\d+)/);
      const classIdx = parseParamIndex2(query, /"class"\s*=\s*\$(\d+)/);
      const sessionIdx = parseParamIndex2(query, /"academicSession"\s*=\s*\$(\d+)/);
      const statusIdx = parseParamIndex2(query, /COALESCE\("status",\s*'Active'\)\s*=\s*\$(\d+)/);
      const where = [];
      const qParams = [];
      const push = (expr, v) => {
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
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY student_name ASC
        LIMIT ${limitRef} OFFSET ${offsetRef}`,
        qParams
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }
    if (query.includes("previousBalance") && query.includes("COUNT(*) AS c")) {
      const sid = String(params[0] ?? "");
      const res = await queryDb(
        `SELECT COUNT(*)::int AS c FROM public.fee_bills
         WHERE student_id::text = $1 AND COALESCE(bill_status, 'Active') <> 'Cancelled' AND COALESCE(previous_balance, 0) > 0`,
        [sid]
      );
      return { rows: res.rows, columns: [], rowCount: 1, truncated: false };
    }
    if (query.includes('FROM "FeeBills" b') && query.includes('JOIN "FeeBillsStudents"')) {
      const includeCancelled = !query.includes(`COALESCE(b."billStatus", 'Active') <> 'Cancelled'`);
      const billIdIdx = parseParamIndex2(query, /b\.id::text\s*=\s*\$(\d+)/);
      const studentIdIdx = parseParamIndex2(query, /s\.id::text\s*=\s*\$(\d+)/);
      const sessionIdx = parseParamIndex2(query, /b\."academicSession"\s*=\s*\$(\d+)/);
      const classIdx = parseParamIndex2(query, /s\."class"\s*=\s*\$(\d+)/);
      const monthIdx = parseParamIndex2(query, /xm\."month"\s*=\s*\$(\d+)/);
      const searchIdx = parseParamIndex2(query, /s\."studentName"\s+ILIKE\s+\$(\d+)/);
      const where = [];
      const qParams = [];
      const push = (expr, v) => {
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
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY b.created_at DESC
        LIMIT ${limitRef} OFFSET ${offsetRef}`,
        qParams
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }
    if (query.includes('FROM "BillMonths" m JOIN "BillMonthsFeeBills"')) {
      const billIdsCsv = String(params[0] ?? "");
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
    if (query.includes('FROM "BillMonths" m') && query.includes('JOIN "FeeBills" b')) {
      const sid = String(params[0] ?? "");
      const session = String(params[1] ?? "");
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
    if (query.includes('FROM "Payments" p') && query.includes('JOIN "FeeBillsPayments"')) {
      const payIdIdx = parseParamIndex2(query, /p\.id::text\s*=\s*\$(\d+)/);
      const billIdIdx = parseParamIndex2(query, /b\.id::text\s*=\s*\$(\d+)/);
      const studentIdIdx = parseParamIndex2(query, /s\.id::text\s*=\s*\$(\d+)/);
      const sessionIdx = parseParamIndex2(query, /b\."academicSession"\s*=\s*\$(\d+)/);
      const classIdx = parseParamIndex2(query, /s\."class"\s*=\s*\$(\d+)/);
      const methodIdx = parseParamIndex2(query, /p\."paymentMethod"\s*=\s*\$(\d+)/);
      const statusIdx = parseParamIndex2(query, /p\."paymentStatus"\s*=\s*\$(\d+)/);
      const fromIdx = parseParamIndex2(query, /p\."paymentDate"\s*>=\s*\$(\d+)::date/);
      const toIdx = parseParamIndex2(query, /p\."paymentDate"\s*<\s*\(\$(\d+)::date\s*\+\s*1\)/);
      const searchIdx = parseParamIndex2(query, /s\."studentName"\s+ILIKE\s+\$(\d+)/);
      const where = [];
      const qParams = [];
      const push = (expr, v) => {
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
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY p.payment_date DESC NULLS LAST, p.created_at DESC
        LIMIT ${limitRef} OFFSET ${offsetRef}`,
        qParams
      );
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }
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
    if (query.includes('SELECT DISTINCT v AS "cls"')) {
      const res = await queryDb(`
        SELECT DISTINCT v AS "cls" FROM (
          SELECT class AS v FROM public.students
          UNION SELECT class FROM public.class_fees
        ) t WHERE v IS NOT NULL AND v <> '' ORDER BY 1
      `);
      return { rows: res.rows, columns: [], rowCount: res.rows.length, truncated: false };
    }
    console.warn("[Supabase DB] Unhandled SQL query:", query);
    return { rows: [], columns: [], rowCount: 0, truncated: false };
  }
  function buildFilters(cfg, filters) {
    if (!filters) return { clause: "", params: [] };
    const where = [];
    const params = [];
    for (const [k, cond] of Object.entries(filters)) {
      if (cond === void 0) continue;
      const def = cfg.fields[k];
      if (!def) continue;
      const col = def.type === "uuid" ? `${def.col}::text` : def.col;
      if (cond !== null && typeof cond === "object" && !Array.isArray(cond)) {
        if ("contains" in cond && cond.contains !== void 0) {
          params.push(`%${String(cond.contains)}%`);
          where.push(`COALESCE(${col}::text, '') ILIKE $${params.length}`);
        }
        if ("not" in cond && cond.not !== void 0) {
          if (cond.not === null) {
            where.push(`${def.col} IS NOT NULL`);
          } else {
            params.push(toDbValue(def, cond.not));
            where.push(`${col} IS DISTINCT FROM $${params.length}`);
          }
        }
        if ("in" in cond && Array.isArray(cond.in)) {
          if (cond.in.length === 0) {
            where.push("FALSE");
          } else {
            params.push(cond.in.map((x) => toDbValue(def, x)));
            where.push(`${col} = ANY($${params.length})`);
          }
        }
        if ("notIn" in cond && Array.isArray(cond.notIn) && cond.notIn.length > 0) {
          params.push(cond.notIn.map((x) => toDbValue(def, x)));
          where.push(`NOT (${col} = ANY($${params.length}))`);
        }
        if ("lt" in cond && cond.lt !== void 0) {
          params.push(toDbValue(def, cond.lt));
          where.push(`${def.col} < $${params.length}`);
        }
        if ("lte" in cond && cond.lte !== void 0) {
          params.push(toDbValue(def, cond.lte));
          where.push(`${def.col} <= $${params.length}`);
        }
        if ("gt" in cond && cond.gt !== void 0) {
          params.push(toDbValue(def, cond.gt));
          where.push(`${def.col} > $${params.length}`);
        }
        if ("gte" in cond && cond.gte !== void 0) {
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
    return { clause: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
  }
  function buildOrderBy(cfg, sort) {
    if (!sort || sort.length === 0) return "";
    const parts = [];
    for (const s2 of sort) {
      const dir = s2.direction === "desc" ? "DESC" : "ASC";
      if (s2.field === "createdAt") {
        parts.push(`created_at ${dir}`);
      } else if (s2.field === "id") {
        parts.push(`id ${dir}`);
      } else if (cfg.fields[s2.field]) {
        parts.push(`${cfg.fields[s2.field].col} ${dir}`);
      }
    }
    return parts.length ? `ORDER BY ${parts.join(", ")}` : "";
  }
  registerDbAdapter(async (className, method, params = {}) => {
    if (className === "Db" && method === "executeSql") {
      return handleSql2(params.query ?? "", params.params ?? []);
    }
    const cfg = TABLES[className];
    if (!cfg) {
      throw new Error(`Unknown table: ${className}`);
    }
    switch (method) {
      case "findAll": {
        const { clause, params: fParams } = buildFilters(cfg, params.filters);
        const orderBy = buildOrderBy(cfg, params.sort);
        const offset = Math.max(0, Number(params.offset ?? 0));
        const limit = Math.max(1, Math.min(2e3, Number(params.limit ?? 500)));
        const qParams = [...fParams, limit + 1, offset];
        const res = await queryDb(
          `SELECT ${selectList(cfg)} FROM ${cfg.pgTable} ${clause} ${orderBy} LIMIT $${qParams.length - 1} OFFSET $${qParams.length}`,
          qParams
        );
        const hasMore = res.rows.length > limit;
        const sliced = res.rows.slice(0, limit).map((r) => normalizeOutRow(cfg, r));
        return { records: sliced, hasMore };
      }
      case "findOne": {
        if (params.id) {
          const res2 = await queryDb(
            `SELECT ${selectList(cfg)} FROM ${cfg.pgTable} WHERE id::text = $1 LIMIT 1`,
            [String(params.id)]
          );
          return res2.rows[0] ? normalizeOutRow(cfg, res2.rows[0]) : void 0;
        }
        const { clause, params: fParams } = buildFilters(cfg, params.filters);
        const res = await queryDb(
          `SELECT ${selectList(cfg)} FROM ${cfg.pgTable} ${clause} LIMIT 1`,
          fParams
        );
        return res.rows[0] ? normalizeOutRow(cfg, res.rows[0]) : void 0;
      }
      case "create": {
        const rec = params.record ?? {};
        const cols = [];
        const placeholders = [];
        const vals = [];
        for (const [k, v] of Object.entries(rec)) {
          const def = cfg.fields[k];
          if (!def || v === void 0) continue;
          const dbVal = toDbValue(def, v);
          vals.push(dbVal);
          cols.push(def.col);
          placeholders.push(def.type === "jsonb" ? `$${vals.length}::jsonb` : `$${vals.length}`);
        }
        const sql = cols.length > 0 ? `INSERT INTO ${cfg.pgTable} (${cols.join(", ")}) VALUES (${placeholders.join(", ")}) RETURNING ${selectList(cfg)}` : `INSERT INTO ${cfg.pgTable} DEFAULT VALUES RETURNING ${selectList(cfg)}`;
        const res = await queryDb(sql, vals);
        return normalizeOutRow(cfg, res.rows[0]);
      }
      case "update": {
        const id = String(params.id ?? "");
        const rec = params.record ?? {};
        const sets = [];
        const vals = [id];
        for (const [k, v] of Object.entries(rec)) {
          const def = cfg.fields[k];
          if (!def || v === void 0) continue;
          vals.push(toDbValue(def, v));
          sets.push(def.type === "jsonb" ? `${def.col} = $${vals.length}::jsonb` : `${def.col} = $${vals.length}`);
        }
        if (sets.length === 0) {
          return { id, fields: {} };
        }
        const res = await queryDb(
          `UPDATE ${cfg.pgTable} SET ${sets.join(", ")} WHERE id::text = $1 RETURNING id::text AS id`,
          vals
        );
        if (res.rowCount === 0) throw new Error(`Record not found in ${className}: ${id}`);
        return { id, fields: rec };
      }
      case "delete": {
        const id = String(params.id ?? "");
        await queryDb(`DELETE FROM ${cfg.pgTable} WHERE id::text = $1`, [id]);
        return { success: true, id };
      }
      case "bulkCreate": {
        const records = params.records ?? [];
        const matchOn = params.matchOn;
        const created = [];
        for (const rec of records) {
          const cols = [];
          const placeholders = [];
          const vals = [];
          for (const [k, v] of Object.entries(rec)) {
            const def = cfg.fields[k];
            if (!def || v === void 0) continue;
            vals.push(toDbValue(def, v));
            cols.push(def.col);
            placeholders.push(def.type === "jsonb" ? `$${vals.length}::jsonb` : `$${vals.length}`);
          }
          if (matchOn && matchOn.length > 0 && cfg.conflictCols) {
            const conflictCols = matchOn.map((m) => cfg.fields[m]?.col).filter(Boolean);
            const updates = cols.filter((c) => !conflictCols.includes(c)).map((c) => `${c} = EXCLUDED.${c}`);
            const sql = `
              INSERT INTO ${cfg.pgTable} (${cols.join(", ")})
              VALUES (${placeholders.join(", ")})
              ON CONFLICT (${conflictCols.join(", ")})
              ${updates.length ? `DO UPDATE SET ${updates.join(", ")}` : "DO NOTHING"}
              RETURNING ${selectList(cfg)}
            `;
            const res = await queryDb(sql, vals);
            if (res.rows[0]) created.push(normalizeOutRow(cfg, res.rows[0]));
          } else {
            const sql = `INSERT INTO ${cfg.pgTable} (${cols.join(", ")}) VALUES (${placeholders.join(", ")}) RETURNING ${selectList(cfg)}`;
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

// apps/kgn-academy/src/server/endpoint.ts
var AppError = class extends Error {
  code;
  userFacingMessage;
  constructor(optionsOrMessage, legacyCode) {
    if (typeof optionsOrMessage === "string") {
      super(optionsOrMessage);
      this.code = legacyCode ?? "INTERNAL_ERROR";
    } else {
      super(optionsOrMessage.message);
      this.code = optionsOrMessage.code;
      this.userFacingMessage = optionsOrMessage.userFacingMessage;
    }
    this.name = "AppError";
  }
};
function createEndpoint(config) {
  return {
    description: config.description,
    authenticated: config.authenticated,
    inputSchema: config.inputSchema,
    outputSchema: config.outputSchema,
    execute: async ({ input, context }) => {
      const parsed = config.inputSchema.safeParse(input ?? {});
      if (!parsed.success) {
        const msg = parsed.error.issues.map((i) => i.message).join("; ") || "Invalid request input.";
        throw new AppError({ code: "BAD_REQUEST", message: msg, userFacingMessage: msg });
      }
      return config.execute({ input: parsed.data, context });
    }
  };
}

// apps/kgn-academy/src/server/fees.ts
var MONTHS = [
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
  "January",
  "February",
  "March"
];
var monthOrder = (m) => MONTHS.indexOf(m) + 1;
var ALLOWED_EMAILS = ["mdtausifraza1459@gmail.com", "sttausif7222@gmail.com", "sabirali8292929156@gmail.com"];
async function isAuthorizedAdminEmail(emailInput) {
  const email = emailInput.trim().toLowerCase();
  if (!email) return false;
  if (ALLOWED_EMAILS.includes(email)) return true;
  const { records } = await db.admins.findAll({ limit: 500 });
  return records.some((a) => (a.email ?? "").trim().toLowerCase() === email);
}
async function requireAdmin(user, _token) {
  if (!user) throw new AppError({ code: "UNAUTHORIZED", message: "Login required", userFacingMessage: "Please sign in." });
  if (ALLOWED_EMAILS.includes(user.email.toLowerCase())) return { id: user.id, email: user.email };
  const { records } = await db.admins.findAll({ limit: 500 });
  const email = user.email.toLowerCase();
  const ok = records.some((a) => {
    const ids = Array.isArray(a.user) ? a.user : a.user ? [a.user] : [];
    return ids.includes(user.id) || (a.email ?? "").toLowerCase() === email;
  });
  if (!ok) {
    throw new AppError({ code: "FORBIDDEN", message: "Not an administrator", userFacingMessage: "You do not have administrator access." });
  }
  return { id: user.id, email: user.email };
}
var badRequest = (msg) => new AppError({ code: "BAD_REQUEST", message: msg, userFacingMessage: msg });
var n = (v) => Math.round(Number(v ?? 0) * 100) / 100;
var s = (v) => v === null || v === void 0 ? "" : String(v);
async function sqlAll(query, params = []) {
  const out = [];
  for (let offset = 0; ; offset += 2e3) {
    const res = await db.sql({ query: `${query} LIMIT 2000 OFFSET ${offset}`, params });
    out.push(...res.rows);
    if (res.rows.length < 2e3) break;
  }
  return out;
}
function billWhere(f) {
  const where = [];
  const params = [];
  const add = (sql, v) => {
    params.push(v);
    where.push(sql.split("?").join(`$${params.length}`));
  };
  if (!f.includeCancelled) where.push(`COALESCE(b."billStatus", 'Active') <> 'Cancelled'`);
  if (f.billId) add(`b.id::text = ?`, f.billId);
  if (f.studentId) add(`s.id::text = ?`, f.studentId);
  if (f.session) add(`b."academicSession" = ?`, f.session);
  if (f.className) add(`s."class" = ?`, f.className);
  if (f.month) add(`EXISTS (SELECT 1 FROM "BillMonthsFeeBills" x JOIN "BillMonths" xm ON xm.id = x."billMonthsId" WHERE x."feeBillsId" = b.id AND xm."month" = ?)`, f.month);
  if (f.search) add(`(s."studentName" ILIKE ? OR s."admissionNumber" ILIKE ?)`, `%${f.search}%`);
  return { clause: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}
function statusOf(totalDue, paid) {
  if (paid >= totalDue - 1e-3) return "Paid";
  if (paid > 0) return "Partially Paid";
  return "Pending";
}
async function fetchBills(f) {
  const { clause, params } = billWhere(f);
  const rows = await sqlAll(`
    SELECT b.id::text AS "id", b."billNumber" AS "billNumber", b."academicSession" AS "session",
      to_char(b."billDate", 'YYYY-MM-DD') AS "billDate", b."monthsLabel" AS "monthsLabel",
      COALESCE(b."monthsTotal", 0) AS "monthsTotal", COALESCE(b."previousBalance", 0) AS "previousBalance",
      COALESCE(b."totalDue", 0) AS "totalDue", COALESCE(b."billStatus", 'Active') AS "billStatus",
      b.created_at AS "createdAt", b."notes" AS "notes",
      s.id::text AS "studentId", s."studentName" AS "studentName", s."admissionNumber" AS "admissionNumber", s."class" AS "className",
      COALESCE(pay.confirmed, 0) AS "paid", COALESCE(pay.pending, 0) AS "pendingVerification"
    FROM "FeeBills" b
    JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
    JOIN "Students" s ON s.id = fs."studentsId"
    LEFT JOIN LATERAL (
      SELECT SUM(p."amount") FILTER (WHERE p."paymentStatus" = 'Confirmed') AS confirmed,
             SUM(p."amount") FILTER (WHERE p."paymentStatus" = 'Pending Verification') AS pending
      FROM "FeeBillsPayments" fp JOIN "Payments" p ON p.id = fp."paymentsId"
      WHERE fp."feeBillsId" = b.id
    ) pay ON true
    ${clause}
    ORDER BY b.created_at DESC`, params);
  return rows.map((r) => {
    const totalDue = n(r.totalDue);
    const paid = n(r.paid);
    const cancelled = s(r.billStatus) === "Cancelled";
    return {
      id: s(r.id),
      billNumber: s(r.billNumber),
      session: s(r.session),
      billDate: s(r.billDate),
      monthsLabel: s(r.monthsLabel),
      monthsTotal: n(r.monthsTotal),
      previousBalance: n(r.previousBalance),
      totalDue,
      billStatus: s(r.billStatus),
      createdAt: s(r.createdAt),
      notes: s(r.notes),
      studentId: s(r.studentId),
      studentName: s(r.studentName),
      admissionNumber: s(r.admissionNumber),
      className: s(r.className),
      paid,
      pendingVerification: n(r.pendingVerification),
      remaining: cancelled ? 0 : Math.max(0, n(totalDue - paid)),
      status: cancelled ? "Cancelled" : statusOf(totalDue, paid)
    };
  });
}
async function fetchMonths(billIds) {
  if (billIds.length === 0) return [];
  const rows = await sqlAll(`
    SELECT bm."feeBillsId"::text AS "billId", m."month" AS "month", COALESCE(m."monthOrder", 0) AS "monthOrder",
      COALESCE(m."feeAmount", 0) AS "feeAmount", m."academicSession" AS "session"
    FROM "BillMonths" m JOIN "BillMonthsFeeBills" bm ON bm."billMonthsId" = m.id
    WHERE bm."feeBillsId"::text = ANY(string_to_array($1, ','))
    ORDER BY m."monthOrder"`, [billIds.join(",")]);
  return rows.map((r) => ({ billId: s(r.billId), month: s(r.month), monthOrder: n(r.monthOrder), feeAmount: n(r.feeAmount), session: s(r.session) }));
}
function allocate(bills, months) {
  const byBill = /* @__PURE__ */ new Map();
  months.forEach((m) => byBill.set(m.billId, [...byBill.get(m.billId) ?? [], m]));
  const out = [];
  for (const b of bills) {
    if (b.status === "Cancelled") continue;
    let pool = b.paid;
    const lines = (byBill.get(b.id) ?? []).sort((a, c) => a.monthOrder - c.monthOrder);
    lines.forEach((m, i) => {
      const prev = i === 0 ? b.previousBalance : 0;
      const total = n(m.feeAmount + prev);
      const paid = n(Math.min(pool, total));
      pool = n(pool - paid);
      out.push({
        billId: b.id,
        billNumber: b.billNumber,
        month: m.month,
        monthOrder: m.monthOrder,
        session: b.session,
        studentId: b.studentId,
        studentName: b.studentName,
        admissionNumber: b.admissionNumber,
        className: b.className,
        feeDue: m.feeAmount,
        previousBalance: prev,
        totalDue: total,
        paid,
        remaining: n(total - paid),
        status: statusOf(total, paid)
      });
    });
  }
  return out;
}
async function fetchPayments(f) {
  const where = [];
  const params = [];
  const add = (sql, v) => {
    params.push(v);
    where.push(sql.split("?").join(`$${params.length}`));
  };
  if (f.paymentId) add(`p.id::text = ?`, f.paymentId);
  if (f.billId) add(`b.id::text = ?`, f.billId);
  if (f.studentId) add(`s.id::text = ?`, f.studentId);
  if (f.session) add(`b."academicSession" = ?`, f.session);
  if (f.className) add(`s."class" = ?`, f.className);
  if (f.method) add(`p."paymentMethod" = ?`, f.method);
  if (f.status) add(`p."paymentStatus" = ?`, f.status);
  if (f.from) add(`p."paymentDate" >= ?::date`, f.from);
  if (f.to) add(`p."paymentDate" < (?::date + 1)`, f.to);
  if (f.search) add(`(s."studentName" ILIKE ? OR s."admissionNumber" ILIKE ? OR p."receiptNumber" ILIKE ?)`, `%${f.search}%`);
  const rows = await sqlAll(`
    SELECT p.id::text AS "id", p."receiptNumber" AS "receiptNumber", COALESCE(p."amount", 0) AS "amount",
      to_char(p."paymentDate", 'YYYY-MM-DD') AS "paymentDate", p."paymentMethod" AS "paymentMethod",
      p."transactionReference" AS "transactionReference", p."paymentStatus" AS "paymentStatus", p."notes" AS "notes",
      p."verifiedAt" AS "verifiedAt", p.created_at AS "recordedAt",
      b.id::text AS "billId", b."billNumber" AS "billNumber", b."monthsLabel" AS "monthsLabel", b."academicSession" AS "session",
      s.id::text AS "studentId", s."studentName" AS "studentName", s."admissionNumber" AS "admissionNumber", s."class" AS "className"
    FROM "Payments" p
    JOIN "FeeBillsPayments" fp ON fp."paymentsId" = p.id
    JOIN "FeeBills" b ON b.id = fp."feeBillsId"
    JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
    JOIN "Students" s ON s.id = fs."studentsId"
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY p."paymentDate" DESC NULLS LAST, p.created_at DESC`, params);
  return rows.map((r) => ({
    id: s(r.id),
    receiptNumber: s(r.receiptNumber),
    amount: n(r.amount),
    paymentDate: s(r.paymentDate),
    paymentMethod: s(r.paymentMethod),
    transactionReference: s(r.transactionReference),
    paymentStatus: s(r.paymentStatus),
    notes: s(r.notes),
    verifiedAt: s(r.verifiedAt),
    recordedAt: s(r.recordedAt),
    billId: s(r.billId),
    billNumber: s(r.billNumber),
    monthsLabel: s(r.monthsLabel),
    session: s(r.session),
    studentId: s(r.studentId),
    studentName: s(r.studentName),
    admissionNumber: s(r.admissionNumber),
    className: s(r.className)
  }));
}
function makeNumber(prefix) {
  const d = /* @__PURE__ */ new Date();
  const ymd = `${d.getUTCFullYear().toString().slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  const rand = (Date.now() % 1e5).toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${ymd}-${rand}`;
}
var todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1e3).toISOString().slice(0, 10);
async function billedMonthKeys(studentId, session) {
  const rows = await sqlAll(`
    SELECT m."month" AS "month", b."billNumber" AS "billNumber", m.id::text AS "lineId", b.created_at AS "createdAt", b.id::text AS "billId"
    FROM "BillMonths" m
    JOIN "BillMonthsFeeBills" bm ON bm."billMonthsId" = m.id
    JOIN "FeeBills" b ON b.id = bm."feeBillsId"
    JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
    WHERE fs."studentsId"::text = $1 AND m."academicSession" = $2
      AND COALESCE(b."billStatus", 'Active') <> 'Cancelled'
    ORDER BY b.created_at ASC, b.id ASC`, [studentId, session]);
  return rows.map((r) => ({ month: s(r.month), billNumber: s(r.billNumber), billId: s(r.billId) }));
}
async function openingBalanceUsed(studentId) {
  const rows = await db.sql({
    query: `SELECT COUNT(*) AS c FROM "FeeBills" b JOIN "FeeBillsStudents" fs ON fs."feeBillsId" = b.id
      WHERE fs."studentsId"::text = $1 AND COALESCE(b."billStatus", 'Active') <> 'Cancelled' AND COALESCE(b."previousBalance", 0) > 0`,
    params: [studentId]
  });
  return Number(rows.rows[0]?.c ?? 0) > 0;
}
async function feeFor(studentId, session) {
  const st = await db.students.findOne({ id: studentId });
  if (!st) throw badRequest("Student not found");
  let fee = Number(st.monthlyFee ?? 0);
  if (!fee && st.class) {
    const cf = await db.classFees.findOne({ filters: { class: st.class, academicSession: session } });
    fee = Number(cf?.monthlyFee ?? 0);
  }
  return { student: st, fee };
}
async function previewBill(studentId, session, months) {
  const { student, fee } = await feeFor(studentId, session);
  const billed = await billedMonthKeys(studentId, session);
  const billedMap = new Map(billed.map((b) => [b.month, b.billNumber]));
  const sorted = [...new Set(months)].filter((m) => MONTHS.includes(m)).sort((a, b) => monthOrder(a) - monthOrder(b));
  const lines = sorted.map((m) => ({ month: m, fee, alreadyBilled: billedMap.has(m), billNumber: billedMap.get(m) ?? "" }));
  const chargeable = lines.filter((l) => !l.alreadyBilled);
  const opening = Number(student.openingBalance ?? 0);
  const previousBalance = opening > 0 && !await openingBalanceUsed(studentId) ? opening : 0;
  const earlier = await fetchBills({ studentId });
  const earlierOutstanding = earlier.reduce((a, b) => a + b.remaining, 0);
  const monthsTotal = n(chargeable.reduce((a, l) => a + l.fee, 0));
  return {
    student: {
      id: student.id,
      name: student.studentName ?? "",
      admissionNumber: student.admissionNumber ?? "",
      className: student.class ?? "",
      session,
      fatherName: student.fatherName ?? ""
    },
    monthlyFee: fee,
    lines,
    monthsTotal,
    previousBalance,
    totalDue: n(monthsTotal + (chargeable.length ? previousBalance : 0)),
    earlierOutstanding: n(earlierOutstanding),
    billedMonths: billed.map((b) => b.month)
  };
}
async function createBill(studentId, session, months, billDate, notes) {
  const p = await previewBill(studentId, session, months);
  const chargeable = p.lines.filter((l) => !l.alreadyBilled);
  if (chargeable.length === 0) throw badRequest("All selected months are already billed for this student and session.");
  if (p.monthlyFee <= 0) throw badRequest("Monthly fee is not set for this student or class. Set it in Fee Settings.");
  const billNumber = makeNumber("KGN-B");
  const bill = await db.feeBills.create({
    record: {
      billNumber,
      student: studentId,
      academicSession: session,
      billDate,
      monthsLabel: chargeable.map((l) => l.month).join(", "),
      monthsTotal: p.monthsTotal,
      previousBalance: p.previousBalance,
      totalDue: p.totalDue,
      billStatus: "Active",
      notes
    }
  });
  await db.billMonths.bulkCreate({
    records: chargeable.map((l) => ({
      monthKey: `${studentId}|${session}|${l.month}`,
      bill: bill.id,
      student: studentId,
      academicSession: session,
      month: l.month,
      monthOrder: monthOrder(l.month),
      feeAmount: l.fee,
      cancelled: false
    }))
  });
  const after = await billedMonthKeys(studentId, session);
  const firstOwner = /* @__PURE__ */ new Map();
  after.forEach((r) => {
    if (!firstOwner.has(r.month)) firstOwner.set(r.month, r.billId);
  });
  const clash = chargeable.some((l) => firstOwner.get(l.month) !== bill.id);
  if (clash) {
    await db.feeBills.update({ id: bill.id, record: { billStatus: "Cancelled", notes: "Auto-cancelled: duplicate month detected during simultaneous billing." } });
    throw new AppError({ code: "CONFLICT", message: "Duplicate", userFacingMessage: "Another bill for one of these months was created at the same time. Please refresh and try again." });
  }
  return { billId: bill.id, billNumber, skipped: p.lines.filter((l) => l.alreadyBilled).map((l) => l.month) };
}
async function sessions() {
  const rows = await db.sql({
    query: `SELECT DISTINCT v AS "session" FROM (
      SELECT "academicSession" AS v FROM "Students" UNION SELECT "academicSession" FROM "FeeBills" UNION SELECT "academicSession" FROM "ClassFees"
    ) t WHERE v IS NOT NULL AND v <> '' ORDER BY 1 DESC`
  });
  return rows.rows.map((r) => s(r.session));
}
async function classes() {
  const rows = await db.sql({
    query: `SELECT DISTINCT v AS "cls" FROM (SELECT "class" AS v FROM "Students" UNION SELECT "class" FROM "ClassFees") t WHERE v IS NOT NULL AND v <> '' ORDER BY 1`
  });
  const order = ["NURSERY", "LKG", "UKG"];
  const rank = (c) => {
    const i = order.indexOf(c.toUpperCase());
    return i >= 0 ? i - 10 : Number(c) || 100;
  };
  return rows.rows.map((r) => s(r.cls)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
function currentSession() {
  const d = new Date(Date.now() + 5.5 * 3600 * 1e3);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

// apps/kgn-academy/src/api/cancelBill.ts
import { z } from "zod";
var cancelBill_default = createEndpoint({
  description: "Cancels a bill that has no confirmed or pending payments (record is kept, never deleted)",
  inputSchema: z.object({ token: z.string().optional(), billId: z.string(), reason: z.string() }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
    if (!bill) throw badRequest("Bill not found.");
    if (bill.status === "Cancelled") throw badRequest("Bill is already cancelled.");
    const pays = await fetchPayments({ billId: bill.id });
    if (pays.some((p) => p.paymentStatus === "Confirmed" || p.paymentStatus === "Pending Verification")) {
      throw badRequest("This bill has payments recorded. Reject or cancel those payments first.");
    }
    await db.feeBills.update({
      id: bill.id,
      record: { billStatus: "Cancelled", notes: `${bill.notes ? `${bill.notes}
` : ""}Cancelled by ${actor.email}: ${input.reason}` }
    });
    return { success: true };
  }
});

// apps/kgn-academy/src/api/collectionReport.ts
import { z as z3 } from "zod";

// apps/kgn-academy/src/server/schemas.ts
import { z as z2 } from "zod";
var billSchema = z2.object({
  id: z2.string(),
  billNumber: z2.string(),
  session: z2.string(),
  billDate: z2.string(),
  monthsLabel: z2.string(),
  monthsTotal: z2.number(),
  previousBalance: z2.number(),
  totalDue: z2.number(),
  billStatus: z2.string(),
  createdAt: z2.string(),
  notes: z2.string(),
  studentId: z2.string(),
  studentName: z2.string(),
  admissionNumber: z2.string(),
  className: z2.string(),
  paid: z2.number(),
  pendingVerification: z2.number(),
  remaining: z2.number(),
  status: z2.string()
});
var monthAllocSchema = z2.object({
  billId: z2.string(),
  billNumber: z2.string(),
  month: z2.string(),
  monthOrder: z2.number(),
  session: z2.string(),
  studentId: z2.string(),
  studentName: z2.string(),
  admissionNumber: z2.string(),
  className: z2.string(),
  feeDue: z2.number(),
  previousBalance: z2.number(),
  totalDue: z2.number(),
  paid: z2.number(),
  remaining: z2.number(),
  status: z2.string()
});
var paymentSchema = z2.object({
  id: z2.string(),
  receiptNumber: z2.string(),
  amount: z2.number(),
  paymentDate: z2.string(),
  paymentMethod: z2.string(),
  transactionReference: z2.string(),
  paymentStatus: z2.string(),
  notes: z2.string(),
  verifiedAt: z2.string(),
  recordedAt: z2.string(),
  billId: z2.string(),
  billNumber: z2.string(),
  monthsLabel: z2.string(),
  session: z2.string(),
  studentId: z2.string(),
  studentName: z2.string(),
  admissionNumber: z2.string(),
  className: z2.string()
});
var studentSchema = z2.object({
  id: z2.string(),
  studentName: z2.string(),
  admissionNumber: z2.string(),
  className: z2.string(),
  academicSession: z2.string(),
  fatherName: z2.string(),
  motherName: z2.string(),
  phone: z2.string(),
  address: z2.string(),
  dateOfBirth: z2.string(),
  admissionDate: z2.string(),
  monthlyFee: z2.number(),
  openingBalance: z2.number(),
  status: z2.string()
});
var lineSchema = z2.object({ month: z2.string(), fee: z2.number(), alreadyBilled: z2.boolean(), billNumber: z2.string() });

// apps/kgn-academy/src/api/collectionReport.ts
var collectionReport_default = createEndpoint({
  description: "Monthly collection report computed only from confirmed payment transactions",
  inputSchema: z3.object({
    token: z3.string().optional(),
    session: z3.string().optional(),
    month: z3.string().optional(),
    from: z3.string().optional(),
    to: z3.string().optional(),
    className: z3.string().optional(),
    method: z3.string().optional()
  }),
  outputSchema: z3.object({
    totals: z3.object({
      total: z3.number(),
      cash: z3.number(),
      upi: z3.number(),
      bank: z3.number(),
      transactions: z3.number(),
      students: z3.number(),
      outstanding: z3.number(),
      awaitingVerification: z3.number(),
      awaitingCount: z3.number()
    }),
    payments: z3.array(paymentSchema)
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    let from = input.from;
    let to = input.to;
    if (!from && !to && input.month) {
      const [y, m] = input.month.split("-").map(Number);
      from = `${input.month}-01`;
      to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    }
    const base = { session: input.session, className: input.className, method: input.method, from, to };
    const [confirmed, awaiting, bills] = await Promise.all([
      fetchPayments({ ...base, status: "Confirmed" }),
      fetchPayments({ ...base, status: "Pending Verification" }),
      fetchBills({ session: input.session, className: input.className })
    ]);
    const sum = (arr) => Math.round(arr.reduce((a, p) => a + p.amount, 0) * 100) / 100;
    return {
      totals: {
        total: sum(confirmed),
        cash: sum(confirmed.filter((p) => p.paymentMethod === "Cash")),
        upi: sum(confirmed.filter((p) => p.paymentMethod === "UPI")),
        bank: sum(confirmed.filter((p) => p.paymentMethod === "Bank Transfer")),
        transactions: confirmed.length,
        students: new Set(confirmed.map((p) => p.studentId)).size,
        outstanding: Math.round(bills.reduce((a, b) => a + b.remaining, 0) * 100) / 100,
        awaitingVerification: sum(awaiting),
        awaitingCount: awaiting.length
      },
      payments: confirmed
    };
  }
});

// apps/kgn-academy/src/api/deleteStudent.ts
import { z as z4 } from "zod";
var deleteStudent_default = createEndpoint({
  description: "Deletes a student only if they have no fee bills or payments",
  inputSchema: z4.object({ token: z4.string().optional(), id: z4.string() }),
  outputSchema: z4.object({ success: z4.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const res = await db.sql({
      query: `SELECT (SELECT COUNT(*) FROM "FeeBillsStudents" WHERE "studentsId"::text = $1) + (SELECT COUNT(*) FROM "PaymentsStudents" WHERE "studentsId"::text = $1) AS c`,
      params: [input.id]
    });
    if (Number(res.rows[0]?.c ?? 0) > 0) throw badRequest("This student has fee history and cannot be deleted. Mark them Inactive instead.");
    await db.students.delete({ id: input.id });
    return { success: true };
  }
});

// apps/kgn-academy/src/api/feeDashboard.ts
import { z as z5 } from "zod";
var feeDashboard_default = createEndpoint({
  description: "Fee dashboard summary for a session",
  inputSchema: z5.object({ token: z5.string().optional(), session: z5.string().optional() }),
  outputSchema: z5.object({
    students: z5.number(),
    billed: z5.number(),
    collected: z5.number(),
    outstanding: z5.number(),
    thisMonth: z5.number(),
    awaitingCount: z5.number(),
    billCounts: z5.object({ paid: z5.number(), partial: z5.number(), pending: z5.number() }),
    byClass: z5.array(z5.object({ className: z5.string(), billed: z5.number(), collected: z5.number(), outstanding: z5.number() })),
    recent: z5.array(paymentSchema)
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const today = todayIST();
    const [bills, pays, awaiting, st] = await Promise.all([
      fetchBills({ session: input.session }),
      fetchPayments({ session: input.session, status: "Confirmed" }),
      fetchPayments({ session: input.session, status: "Pending Verification" }),
      db.sql({ query: `SELECT COUNT(*) AS c FROM "Students" WHERE COALESCE("status", 'Active') = 'Active'` })
    ]);
    const r2 = (x) => Math.round(x * 100) / 100;
    const classMap = /* @__PURE__ */ new Map();
    bills.forEach((b) => {
      const c = classMap.get(b.className || "\u2014") ?? { billed: 0, collected: 0, outstanding: 0 };
      c.billed += b.totalDue;
      c.collected += b.paid;
      c.outstanding += b.remaining;
      classMap.set(b.className || "\u2014", c);
    });
    return {
      students: Number(st.rows[0]?.c ?? 0),
      billed: r2(bills.reduce((a, b) => a + b.totalDue, 0)),
      collected: r2(pays.reduce((a, p) => a + p.amount, 0)),
      outstanding: r2(bills.reduce((a, b) => a + b.remaining, 0)),
      thisMonth: r2(pays.filter((p) => p.paymentDate.slice(0, 7) === today.slice(0, 7)).reduce((a, p) => a + p.amount, 0)),
      awaitingCount: awaiting.length,
      billCounts: {
        paid: bills.filter((b) => b.status === "Paid").length,
        partial: bills.filter((b) => b.status === "Partially Paid").length,
        pending: bills.filter((b) => b.status === "Pending").length
      },
      byClass: [...classMap.entries()].map(([className, v]) => ({ className, billed: r2(v.billed), collected: r2(v.collected), outstanding: r2(v.outstanding) })).sort((a, b) => a.className.localeCompare(b.className, void 0, { numeric: true })),
      recent: pays.slice(0, 8)
    };
  }
});

// apps/kgn-academy/src/api/generateBill.ts
import { z as z6 } from "zod";
var generateBill_default = createEndpoint({
  description: "Generates one fee bill for a student covering one or more months (skips already billed months)",
  inputSchema: z6.object({
    token: z6.string().optional(),
    studentId: z6.string(),
    session: z6.string(),
    months: z6.array(z6.string()),
    billDate: z6.string().optional(),
    notes: z6.string().optional()
  }),
  outputSchema: z6.object({ billId: z6.string(), billNumber: z6.string(), skipped: z6.array(z6.string()) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    if (!input.session.trim()) throw badRequest("Academic session is required.");
    if (input.months.length === 0) throw badRequest("Select at least one month.");
    return createBill(input.studentId, input.session.trim(), input.months, input.billDate || todayIST(), input.notes ?? "");
  }
});

// apps/kgn-academy/src/api/generateClassBills.ts
import { z as z7 } from "zod";
var generateClassBills_default = createEndpoint({
  description: "Generates bills for every active student of a class for the selected months, skipping already billed months",
  inputSchema: z7.object({ token: z7.string().optional(), className: z7.string(), session: z7.string(), months: z7.array(z7.string()), billDate: z7.string().optional() }),
  outputSchema: z7.object({
    created: z7.number(),
    skipped: z7.number(),
    results: z7.array(z7.object({ studentName: z7.string(), outcome: z7.string() }))
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    if (!input.className || !input.session || input.months.length === 0) throw badRequest("Class, session and months are required.");
    const { records } = await db.students.findAll({ filters: { class: input.className }, limit: 2e3 });
    const active = records.filter((s2) => (s2.status ?? "Active") !== "Inactive");
    const results = [];
    let created = 0;
    for (const st of active) {
      try {
        const r = await createBill(st.id, input.session, input.months, input.billDate || todayIST(), "");
        created++;
        results.push({ studentName: st.studentName ?? "", outcome: `Bill ${r.billNumber}${r.skipped.length ? ` (skipped ${r.skipped.join(", ")})` : ""}` });
      } catch (e) {
        const msg = e.userFacingMessage ?? e.message;
        results.push({ studentName: st.studentName ?? "", outcome: `Skipped: ${msg}` });
      }
    }
    return { created, skipped: active.length - created, results };
  }
});

// apps/kgn-academy/src/api/getBill.ts
import { z as z8 } from "zod";
var getBill_default = createEndpoint({
  description: "Gets one fee bill with month breakdown and payment history",
  inputSchema: z8.object({ token: z8.string().optional(), billId: z8.string() }),
  outputSchema: z8.object({
    bill: billSchema,
    months: z8.array(monthAllocSchema),
    payments: z8.array(paymentSchema),
    student: z8.object({ fatherName: z8.string(), phone: z8.string(), address: z8.string() })
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
    if (!bill) throw badRequest("Bill not found.");
    const months = await fetchMonths([bill.id]);
    const alloc = bill.status === "Cancelled" ? months.map((m, i) => ({ ...bill, billId: bill.id, month: m.month, monthOrder: m.monthOrder, feeDue: m.feeAmount, previousBalance: i === 0 ? bill.previousBalance : 0, totalDue: m.feeAmount + (i === 0 ? bill.previousBalance : 0), paid: 0, remaining: 0, status: "Cancelled" })) : allocate([bill], months);
    const st = await db.students.findOne({ id: bill.studentId });
    return {
      bill,
      months: alloc.map((a) => ({
        billId: a.billId,
        billNumber: a.billNumber,
        month: a.month,
        monthOrder: a.monthOrder,
        session: a.session,
        studentId: a.studentId,
        studentName: a.studentName,
        admissionNumber: a.admissionNumber,
        className: a.className,
        feeDue: a.feeDue,
        previousBalance: a.previousBalance,
        totalDue: a.totalDue,
        paid: a.paid,
        remaining: a.remaining,
        status: a.status
      })),
      payments: await fetchPayments({ billId: bill.id }),
      student: { fatherName: st?.fatherName ?? "", phone: st?.phone ?? "", address: st?.address ?? "" }
    };
  }
});

// apps/kgn-academy/src/api/getFeeSettings.ts
import { z as z9 } from "zod";
var getFeeSettings_default = createEndpoint({
  description: "Lists class-wise monthly fees and administrators",
  inputSchema: z9.object({ token: z9.string().optional() }),
  outputSchema: z9.object({
    classFees: z9.array(z9.object({ id: z9.string(), className: z9.string(), session: z9.string(), monthlyFee: z9.number() })),
    admins: z9.array(z9.object({ id: z9.string(), email: z9.string() }))
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [fees, admins] = await Promise.all([db.classFees.findAll({ limit: 2e3 }), db.admins.findAll({ limit: 500 })]);
    return {
      classFees: fees.records.map((f) => ({ id: f.id, className: f.class ?? "", session: f.academicSession ?? "", monthlyFee: Number(f.monthlyFee ?? 0) })).sort((a, b) => b.session.localeCompare(a.session) || a.className.localeCompare(b.className, void 0, { numeric: true })),
      admins: admins.records.map((a) => ({ id: a.id, email: a.email ?? "" }))
    };
  }
});

// apps/kgn-academy/src/api/getLedger.ts
import { z as z10 } from "zod";
var getLedger_default = createEndpoint({
  description: "Builds a student fee ledger with month-wise balances and payment history",
  inputSchema: z10.object({ token: z10.string().optional(), studentId: z10.string(), session: z10.string().optional() }),
  outputSchema: z10.object({
    student: studentSchema,
    bills: z10.array(billSchema),
    months: z10.array(monthAllocSchema),
    payments: z10.array(paymentSchema),
    totals: z10.object({ totalDue: z10.number(), totalPaid: z10.number(), outstanding: z10.number(), previousBalance: z10.number(), pendingVerification: z10.number() })
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const st = await db.students.findOne({ id: input.studentId });
    if (!st) throw badRequest("Student not found.");
    const bills = await fetchBills({ studentId: st.id, session: input.session, includeCancelled: true });
    const active = bills.filter((b) => b.status !== "Cancelled");
    const months = allocate(active, await fetchMonths(active.map((b) => b.id))).sort((a, b) => a.session.localeCompare(b.session) || a.monthOrder - b.monthOrder);
    const payments = await fetchPayments({ studentId: st.id, session: input.session });
    const r2 = (x) => Math.round(x * 100) / 100;
    return {
      student: {
        id: st.id,
        studentName: st.studentName ?? "",
        admissionNumber: st.admissionNumber ?? "",
        className: st.class ?? "",
        academicSession: st.academicSession ?? "",
        fatherName: st.fatherName ?? "",
        motherName: st.motherName ?? "",
        phone: st.phone ?? "",
        address: st.address ?? "",
        dateOfBirth: st.dateOfBirth ?? "",
        admissionDate: st.admissionDate ?? "",
        monthlyFee: Number(st.monthlyFee ?? 0),
        openingBalance: Number(st.openingBalance ?? 0),
        status: st.status ?? "Active"
      },
      bills,
      months,
      payments,
      totals: {
        totalDue: r2(active.reduce((a, b) => a + b.totalDue, 0)),
        totalPaid: r2(active.reduce((a, b) => a + b.paid, 0)),
        outstanding: r2(active.reduce((a, b) => a + b.remaining, 0)),
        previousBalance: r2(active.reduce((a, b) => a + b.previousBalance, 0)),
        pendingVerification: r2(active.reduce((a, b) => a + b.pendingVerification, 0))
      }
    };
  }
});

// apps/kgn-academy/src/api/getMe.ts
import { z as z11 } from "zod";
var getMe_default = createEndpoint({
  description: "Checks whether the signed-in user is an authorised administrator",
  authenticated: true,
  inputSchema: z11.object({}),
  outputSchema: z11.object({ isAdmin: z11.boolean(), email: z11.string() }),
  execute: async ({ context }) => {
    try {
      const admin = await requireAdmin(context.user);
      return { isAdmin: true, email: admin.email };
    } catch {
      return { isAdmin: false, email: context.user?.email ?? "" };
    }
  }
});

// apps/kgn-academy/src/api/getOptions.ts
import { z as z12 } from "zod";
var getOptions_default = createEndpoint({
  description: "Lists academic sessions, classes and months for filters",
  inputSchema: z12.object({ token: z12.string().optional() }),
  outputSchema: z12.object({ sessions: z12.array(z12.string()), classes: z12.array(z12.string()), currentSession: z12.string(), months: z12.array(z12.string()) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const cur = currentSession();
    const ss = await sessions();
    return { sessions: ss.includes(cur) ? ss : [cur, ...ss], classes: await classes(), currentSession: cur, months: MONTHS };
  }
});

// apps/kgn-academy/src/api/listBills.ts
import { z as z13 } from "zod";
var listBills_default = createEndpoint({
  description: "Lists fee bills with confirmed paid amounts and remaining balances",
  inputSchema: z13.object({
    token: z13.string().optional(),
    session: z13.string().optional(),
    className: z13.string().optional(),
    month: z13.string().optional(),
    search: z13.string().optional(),
    status: z13.string().optional(),
    studentId: z13.string().optional()
  }),
  outputSchema: z13.object({ bills: z13.array(billSchema) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const bills = await fetchBills({ ...input, includeCancelled: input.status === "Cancelled" || input.status === "All" });
    return { bills: input.status && input.status !== "All" ? bills.filter((b) => b.status === input.status) : bills };
  }
});

// apps/kgn-academy/src/api/listExternalFees.ts
import { z as z14 } from "zod";
var item = z14.object({ name: z14.string(), amount: z14.number() });
var listExternalFees_default = createEndpoint({
  description: "Lists external fee bills (dress, books, etc.) with student details",
  inputSchema: z14.object({ id: z14.string().optional(), studentId: z14.string().optional(), search: z14.string().optional() }),
  outputSchema: z14.object({
    bills: z14.array(z14.object({
      id: z14.string(),
      billNumber: z14.string(),
      billDate: z14.string(),
      studentId: z14.string(),
      studentName: z14.string(),
      admissionNumber: z14.string(),
      className: z14.string(),
      fatherName: z14.string(),
      items: z14.array(item),
      totalAmount: z14.number(),
      amountPaid: z14.number(),
      balance: z14.number(),
      paymentMethod: z14.string(),
      status: z14.string(),
      notes: z14.string(),
      editHistory: z14.string()
    }))
  }),
  execute: async ({ input, context }) => {
    await requireAdmin(context.user);
    const [{ records }, { records: students }] = await Promise.all([
      db.externalFeeBills.findAll({ limit: 2e3, sort: [{ field: "billDate", direction: "desc" }] }),
      db.students.findAll({ limit: 2e3 })
    ]);
    const sMap = new Map(students.map((s2) => [s2.id, s2]));
    const q = input.search?.trim().toLowerCase();
    const bills = records.filter((r) => !input.id || r.id === input.id).map((r) => {
      const sid = Array.isArray(r.student) ? r.student[0] : r.student ?? "";
      const s2 = sMap.get(sid ?? "");
      let items = [];
      try {
        items = JSON.parse(r.items || "[]");
      } catch {
        items = [];
      }
      const total = r.totalAmount ?? 0, paid = r.amountPaid ?? 0;
      const cancelled = r.billStatus === "Cancelled";
      return {
        id: r.id,
        billNumber: r.billNumber ?? "",
        billDate: r.billDate ?? "",
        studentId: sid ?? "",
        studentName: s2?.studentName ?? "\u2014",
        admissionNumber: s2?.admissionNumber ?? "",
        className: s2?.class ?? "",
        fatherName: s2?.fatherName ?? "",
        items,
        totalAmount: total,
        amountPaid: paid,
        balance: cancelled ? 0 : Math.max(0, Math.round((total - paid) * 100) / 100),
        paymentMethod: r.paymentMethod ?? "",
        status: cancelled ? "Cancelled" : paid >= total ? "Paid" : paid > 0 ? "Partially Paid" : "Pending",
        notes: r.notes ?? "",
        editHistory: r.editHistory ?? ""
      };
    }).filter((b) => !input.studentId || b.studentId === input.studentId).filter((b) => !q || `${b.studentName} ${b.admissionNumber} ${b.billNumber} ${b.className}`.toLowerCase().includes(q)).sort((a, b) => b.billDate.localeCompare(a.billDate));
    return { bills };
  }
});

// apps/kgn-academy/src/api/listPayments.ts
import { z as z15 } from "zod";
var listPayments_default = createEndpoint({
  description: "Lists payment transactions with filters",
  inputSchema: z15.object({
    token: z15.string().optional(),
    session: z15.string().optional(),
    className: z15.string().optional(),
    method: z15.string().optional(),
    status: z15.string().optional(),
    from: z15.string().optional(),
    to: z15.string().optional(),
    search: z15.string().optional(),
    paymentId: z15.string().optional()
  }),
  outputSchema: z15.object({ payments: z15.array(paymentSchema) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    return { payments: await fetchPayments(input) };
  }
});

// apps/kgn-academy/src/api/listStudents.ts
import { z as z16 } from "zod";
var listStudents_default = createEndpoint({
  description: "Searches student admission records",
  inputSchema: z16.object({
    token: z16.string().optional(),
    search: z16.string().optional(),
    className: z16.string().optional(),
    session: z16.string().optional(),
    status: z16.string().optional()
  }),
  outputSchema: z16.object({ students: z16.array(studentSchema) }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const where = [];
    const params = [];
    const add = (sql, v) => {
      params.push(v);
      where.push(sql.split("?").join(`$${params.length}`));
    };
    if (input.search) add(`("studentName" ILIKE ? OR "admissionNumber" ILIKE ? OR "fatherName" ILIKE ?)`, `%${input.search}%`);
    if (input.className) add(`"class" = ?`, input.className);
    if (input.session) add(`"academicSession" = ?`, input.session);
    if (input.status) add(`COALESCE("status", 'Active') = ?`, input.status);
    const rows = await sqlAll(`
      SELECT id::text AS "id", "studentName" AS "studentName", "admissionNumber" AS "admissionNumber", "class" AS "className",
        "academicSession" AS "academicSession", "fatherName" AS "fatherName", "motherName" AS "motherName", "phone" AS "phone",
        "address" AS "address", to_char("dateOfBirth", 'YYYY-MM-DD') AS "dateOfBirth", to_char("admissionDate", 'YYYY-MM-DD') AS "admissionDate",
        COALESCE("monthlyFee", 0) AS "monthlyFee", COALESCE("openingBalance", 0) AS "openingBalance", COALESCE("status", 'Active') AS "status"
      FROM "Students" ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY "studentName"`, params);
    const str = (v) => v == null ? "" : String(v);
    return {
      students: rows.map((r) => ({
        id: str(r.id),
        studentName: str(r.studentName),
        admissionNumber: str(r.admissionNumber),
        className: str(r.className),
        academicSession: str(r.academicSession),
        fatherName: str(r.fatherName),
        motherName: str(r.motherName),
        phone: str(r.phone),
        address: str(r.address),
        dateOfBirth: str(r.dateOfBirth),
        admissionDate: str(r.admissionDate),
        monthlyFee: Number(r.monthlyFee),
        openingBalance: Number(r.openingBalance),
        status: str(r.status)
      }))
    };
  }
});

// apps/kgn-academy/src/api/manageAdmin.ts
import { z as z17 } from "zod";
var manageAdmin_default = createEndpoint({
  description: "Adds or removes a fee administrator by email",
  inputSchema: z17.object({ token: z17.string().optional(), email: z17.string().optional(), removeId: z17.string().optional() }),
  outputSchema: z17.object({ success: z17.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const { records } = await db.admins.findAll({ limit: 500 });
    if (input.removeId) {
      const target = records.find((r) => r.id === input.removeId);
      if (!target) throw badRequest("Administrator not found.");
      if (records.length <= 1) throw badRequest("At least one administrator is required.");
      if ((target.email ?? "").toLowerCase() === actor.email.toLowerCase()) throw badRequest("You cannot remove yourself.");
      await db.admins.delete({ id: target.id });
      return { success: true };
    }
    const email = (input.email ?? "").trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw badRequest("Enter a valid email.");
    if (records.some((r) => (r.email ?? "").toLowerCase() === email)) throw badRequest("Already an administrator.");
    await db.admins.create({ record: { email, role: "Administrator" } });
    return { success: true };
  }
});

// apps/kgn-academy/src/api/pendingReport.ts
import { z as z18 } from "zod";
var pendingReport_default = createEndpoint({
  description: "Lists genuine outstanding month-wise balances (excludes paid and cancelled bills)",
  inputSchema: z18.object({
    token: z18.string().optional(),
    session: z18.string().optional(),
    className: z18.string().optional(),
    month: z18.string().optional(),
    search: z18.string().optional()
  }),
  outputSchema: z18.object({
    rows: z18.array(monthAllocSchema),
    totals: z18.object({ outstanding: z18.number(), students: z18.number(), unpaid: z18.number(), partial: z18.number() })
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const bills = (await fetchBills({ session: input.session, className: input.className, search: input.search })).filter((b) => b.remaining > 0);
    let rows = allocate(bills, await fetchMonths(bills.map((b) => b.id))).filter((r) => r.remaining > 0);
    if (input.month) rows = rows.filter((r) => r.month === input.month);
    rows.sort((a, b) => a.className.localeCompare(b.className, void 0, { numeric: true }) || a.studentName.localeCompare(b.studentName) || a.monthOrder - b.monthOrder);
    return {
      rows,
      totals: {
        outstanding: Math.round(rows.reduce((a, r) => a + r.remaining, 0) * 100) / 100,
        students: new Set(rows.map((r) => r.studentId)).size,
        unpaid: rows.filter((r) => r.status === "Pending").length,
        partial: rows.filter((r) => r.status === "Partially Paid").length
      }
    };
  }
});

// apps/kgn-academy/src/api/previewBill.ts
import { z as z19 } from "zod";
var previewBill_default = createEndpoint({
  description: "Calculates a bill breakdown for a student and selected months from database records",
  inputSchema: z19.object({ token: z19.string().optional(), studentId: z19.string(), session: z19.string(), months: z19.array(z19.string()) }),
  outputSchema: z19.object({
    student: z19.object({ id: z19.string(), name: z19.string(), admissionNumber: z19.string(), className: z19.string(), session: z19.string(), fatherName: z19.string() }),
    monthlyFee: z19.number(),
    lines: z19.array(lineSchema),
    monthsTotal: z19.number(),
    previousBalance: z19.number(),
    totalDue: z19.number(),
    earlierOutstanding: z19.number(),
    billedMonths: z19.array(z19.string())
  }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    return previewBill(input.studentId, input.session, input.months);
  }
});

// apps/kgn-academy/src/api/recordPayment.ts
import { z as z20 } from "zod";
var recordPayment_default = createEndpoint({
  description: "Records a full or partial payment against a bill with a unique receipt number",
  inputSchema: z20.object({
    token: z20.string().optional(),
    billId: z20.string(),
    amount: z20.number(),
    paymentDate: z20.string().optional(),
    paymentMethod: z20.enum(["Cash", "UPI", "Bank Transfer"]),
    transactionReference: z20.string().optional(),
    notes: z20.string().optional(),
    verified: z20.boolean().optional()
  }),
  outputSchema: z20.object({ paymentId: z20.string(), receiptNumber: z20.string(), paymentStatus: z20.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [bill] = await fetchBills({ billId: input.billId, includeCancelled: true });
    if (!bill) throw badRequest("Bill not found.");
    if (bill.status === "Cancelled") throw badRequest("Cannot record payment on a cancelled bill.");
    const amount = Math.round(input.amount * 100) / 100;
    if (!(amount > 0)) throw badRequest("Amount must be greater than zero.");
    const open = Math.round((bill.totalDue - bill.paid - bill.pendingVerification) * 100) / 100;
    if (amount > open + 1e-3) {
      throw badRequest(`Amount exceeds the remaining balance of \u20B9${open.toFixed(2)}${bill.pendingVerification ? " (including payments awaiting verification)" : ""}.`);
    }
    const ref = (input.transactionReference ?? "").trim();
    if (input.paymentMethod !== "Cash" && !ref) throw badRequest("Transaction reference is required for UPI and bank transfer.");
    const confirmed = input.paymentMethod === "Cash" || input.verified === true;
    const receiptNumber = makeNumber("KGN-R");
    const p = await db.payments.create({
      record: {
        receiptNumber,
        bill: bill.id,
        student: bill.studentId,
        amount,
        paymentDate: input.paymentDate || todayIST(),
        paymentMethod: input.paymentMethod,
        transactionReference: ref,
        paymentStatus: confirmed ? "Confirmed" : "Pending Verification",
        notes: input.notes ?? "",
        verifiedBy: confirmed ? actor.id : null,
        verifiedAt: confirmed ? (/* @__PURE__ */ new Date()).toISOString() : null
      }
    });
    const [after] = await fetchBills({ billId: bill.id, includeCancelled: true });
    if (after && after.paid + after.pendingVerification > after.totalDue + 1e-3) {
      await db.payments.update({ id: p.id, record: { paymentStatus: "Cancelled", notes: "Auto-cancelled: simultaneous entry exceeded bill total." } });
      throw badRequest("Another payment was recorded at the same time and the bill would be over-paid. Please refresh.");
    }
    return { paymentId: p.id, receiptNumber, paymentStatus: confirmed ? "Confirmed" : "Pending Verification" };
  }
});

// apps/kgn-academy/src/api/saveClassFee.ts
import { z as z21 } from "zod";
var saveClassFee_default = createEndpoint({
  description: "Creates, updates or removes a class-wise monthly fee",
  inputSchema: z21.object({
    token: z21.string().optional(),
    id: z21.string().optional(),
    className: z21.string(),
    session: z21.string(),
    monthlyFee: z21.number(),
    remove: z21.boolean().optional()
  }),
  outputSchema: z21.object({ success: z21.boolean() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    if (input.remove && input.id) {
      await db.classFees.delete({ id: input.id });
      return { success: true };
    }
    if (!input.className.trim() || !input.session.trim() || input.monthlyFee <= 0) throw badRequest("Class, session and a positive fee are required.");
    await db.classFees.bulkCreate({
      records: [{ class: input.className.trim(), academicSession: input.session.trim(), monthlyFee: input.monthlyFee }],
      matchOn: ["class", "academicSession"]
    });
    return { success: true };
  }
});

// apps/kgn-academy/src/api/saveExternalFee.ts
import { z as z22 } from "zod";
var saveExternalFee_default = createEndpoint({
  description: "Creates, edits or cancels an external fee bill (dress, books, etc.)",
  inputSchema: z22.object({
    id: z22.string().optional(),
    cancel: z22.boolean().optional(),
    studentId: z22.string().optional(),
    billDate: z22.string().optional(),
    items: z22.array(z22.object({ name: z22.string(), amount: z22.number() })).optional(),
    amountPaid: z22.number().optional(),
    paymentMethod: z22.enum(["Cash", "UPI", "Bank Transfer"]).optional(),
    notes: z22.string().optional()
  }),
  outputSchema: z22.object({ id: z22.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user);
    const stamp = `${(/* @__PURE__ */ new Date()).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} \u2014 ${actor.email}`;
    if (input.id && input.cancel) {
      const cur = await db.externalFeeBills.findOne({ id: input.id });
      await db.externalFeeBills.update({ id: input.id, record: { billStatus: "Cancelled", editHistory: `${cur?.editHistory ? cur.editHistory + "\n" : ""}${stamp}: cancelled` } });
      return { id: input.id };
    }
    const items = (input.items ?? []).filter((i) => i.name.trim() && i.amount > 0).map((i) => ({ name: i.name.trim(), amount: Math.round(i.amount * 100) / 100 }));
    if (!input.studentId) throw badRequest("Please select a student.");
    if (items.length === 0) throw badRequest("Add at least one item with an amount.");
    const total = Math.round(items.reduce((s2, i) => s2 + i.amount, 0) * 100) / 100;
    const paid = Math.max(0, input.amountPaid ?? 0);
    if (paid > total) throw badRequest("Amount paid cannot be more than the total.");
    const record = {
      student: input.studentId,
      billDate: input.billDate || todayIST(),
      items: JSON.stringify(items),
      totalAmount: total,
      amountPaid: paid,
      paymentMethod: input.paymentMethod ?? "Cash",
      notes: input.notes ?? ""
    };
    if (input.id) {
      const cur = await db.externalFeeBills.findOne({ id: input.id });
      if (!cur) throw badRequest("Bill not found.");
      if (cur.billStatus === "Cancelled") throw badRequest("A cancelled bill cannot be edited.");
      const change = `${stamp}: edited (total ${cur.totalAmount ?? 0} \u2192 ${total}, paid ${cur.amountPaid ?? 0} \u2192 ${paid})`;
      await db.externalFeeBills.update({ id: input.id, record: { ...record, editHistory: `${cur.editHistory ? cur.editHistory + "\n" : ""}${change}` } });
      return { id: input.id };
    }
    const created = await db.externalFeeBills.create({
      record: { ...record, billNumber: makeNumber("KGN-X"), billStatus: "Active", editHistory: `${stamp}: created (total ${total}, paid ${paid})` }
    });
    return { id: created.id };
  }
});

// apps/kgn-academy/src/api/saveStudent.ts
import { z as z23 } from "zod";
var saveStudent_default = createEndpoint({
  description: "Creates or updates a student admission record",
  inputSchema: z23.object({
    token: z23.string().optional(),
    id: z23.string().optional(),
    studentName: z23.string(),
    admissionNumber: z23.string(),
    className: z23.string(),
    academicSession: z23.string(),
    fatherName: z23.string(),
    motherName: z23.string(),
    phone: z23.string(),
    address: z23.string(),
    dateOfBirth: z23.string(),
    admissionDate: z23.string(),
    monthlyFee: z23.number(),
    openingBalance: z23.number(),
    status: z23.string()
  }),
  outputSchema: z23.object({ id: z23.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const adm = input.admissionNumber.trim();
    if (!input.studentName.trim()) throw badRequest("Student name is required.");
    if (input.monthlyFee < 0 || input.openingBalance < 0) throw badRequest("Amounts cannot be negative.");
    const dup = !adm ? { rows: [] } : await db.sql({
      query: `SELECT id::text AS id FROM "Students" WHERE LOWER("admissionNumber") = LOWER($1) LIMIT 5`,
      params: [adm]
    });
    if (dup.rows.some((r) => String(r.id) !== input.id)) throw badRequest(`Admission number ${adm} already belongs to another student.`);
    const record = {
      studentName: input.studentName.trim(),
      admissionNumber: adm,
      class: input.className.trim(),
      academicSession: input.academicSession.trim(),
      fatherName: input.fatherName,
      motherName: input.motherName,
      phone: input.phone || null,
      address: input.address,
      dateOfBirth: input.dateOfBirth || null,
      admissionDate: input.admissionDate || null,
      monthlyFee: input.monthlyFee,
      openingBalance: input.openingBalance,
      status: input.status || "Active"
    };
    if (input.id) {
      await db.students.update({ id: input.id, record });
      return { id: input.id };
    }
    const created = await db.students.create({ record });
    return { id: created.id };
  }
});

// apps/kgn-academy/src/api/verifyPayment.ts
import { z as z24 } from "zod";
var verifyPayment_default = createEndpoint({
  description: "Confirms, rejects or cancels a payment (admins only)",
  inputSchema: z24.object({ token: z24.string().optional(), paymentId: z24.string(), action: z24.enum(["Confirm", "Reject", "Cancel"]), reason: z24.string().optional() }),
  outputSchema: z24.object({ paymentStatus: z24.string() }),
  execute: async ({ input, context }) => {
    const actor = await requireAdmin(context.user, input.token);
    const [p] = await fetchPayments({ paymentId: input.paymentId });
    if (!p) throw badRequest("Payment not found.");
    if (input.action !== "Cancel" && p.paymentStatus !== "Pending Verification") throw badRequest("Only payments awaiting verification can be confirmed or rejected.");
    if (input.action === "Cancel" && (p.paymentStatus === "Cancelled" || p.paymentStatus === "Rejected")) throw badRequest("Payment is already void.");
    if (input.action === "Confirm") {
      const [bill] = await fetchBills({ billId: p.billId, includeCancelled: true });
      if (bill && bill.paid + p.amount > bill.totalDue + 1e-3) throw badRequest("Confirming would exceed the bill total.");
    }
    const status = input.action === "Confirm" ? "Confirmed" : input.action === "Reject" ? "Rejected" : "Cancelled";
    const note = input.reason ? `${p.notes ? `${p.notes}
` : ""}${status} by ${actor.email}: ${input.reason}` : p.notes;
    await db.payments.update({
      id: p.id,
      record: { paymentStatus: status, verifiedBy: actor.id, verifiedAt: (/* @__PURE__ */ new Date()).toISOString(), notes: note }
    });
    return { paymentStatus: status };
  }
});

// apps/kgn-academy/src/server/app.ts
var dbInitialized = false;
function ensureDbRuntime() {
  if (dbInitialized) return;
  dbInitialized = true;
  const supabaseDbUrl = process.env.SUPABASE_DB_URL?.trim();
  if (supabaseDbUrl) {
    initSupabaseRuntime(supabaseDbUrl);
    console.log("[KGN DB] Connected to Supabase PostgreSQL runtime");
  } else {
    initFallbackDataRuntime();
    console.log("[KGN DB] SUPABASE_DB_URL not set; using local CSV data runtime");
  }
}
var COOKIE_NAME = "kgn_session";
var endpoints = {
  cancelBill: cancelBill_default,
  collectionReport: collectionReport_default,
  deleteStudent: deleteStudent_default,
  feeDashboard: feeDashboard_default,
  generateBill: generateBill_default,
  generateClassBills: generateClassBills_default,
  getBill: getBill_default,
  getFeeSettings: getFeeSettings_default,
  getLedger: getLedger_default,
  getMe: getMe_default,
  getOptions: getOptions_default,
  listBills: listBills_default,
  listExternalFees: listExternalFees_default,
  listPayments: listPayments_default,
  listStudents: listStudents_default,
  manageAdmin: manageAdmin_default,
  pendingReport: pendingReport_default,
  previewBill: previewBill_default,
  recordPayment: recordPayment_default,
  saveClassFee: saveClassFee_default,
  saveExternalFee: saveExternalFee_default,
  saveStudent: saveStudent_default,
  verifyPayment: verifyPayment_default
};
function getSessionSecret() {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) return configured;
  const dbSecret = process.env.SUPABASE_DB_URL?.trim();
  if (dbSecret) {
    return crypto2.createHmac("sha256", "kgn-session-derivation").update(dbSecret).digest("hex");
  }
  if (!globalThis.__kgnEphemeralSecret) {
    globalThis.__kgnEphemeralSecret = crypto2.randomBytes(32).toString("hex");
  }
  return globalThis.__kgnEphemeralSecret;
}
function signSession(email) {
  const sig = crypto2.createHmac("sha256", getSessionSecret()).update(email).digest("base64url");
  return `${email}|${sig}`;
}
function verifySession(token) {
  const idx = token.lastIndexOf("|");
  if (idx <= 0) return null;
  const email = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto2.createHmac("sha256", getSessionSecret()).update(email).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto2.timingSafeEqual(a, b)) return null;
  return email;
}
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyScryptPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto2.scryptSync(password, salt, 64);
    const stored = Buffer.from(hashHex, "hex");
    return derived.length === stored.length && crypto2.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}
function constantTimeEquals(a, b) {
  const ha = crypto2.createHash("sha256").update(a).digest();
  const hb = crypto2.createHash("sha256").update(b).digest();
  return crypto2.timingSafeEqual(ha, hb);
}
async function needsInitialPasswordSetup() {
  if (process.env.ADMIN_PASSWORD?.trim()) return false;
  const { records } = await db.admins.findAll({ limit: 500 });
  return !records.some((r) => Boolean(r.passwordHash));
}
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const expectedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!expectedHost) return false;
  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}
function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}
function getSessionEmail(req) {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[COOKIE_NAME]?.trim();
  if (!raw) return null;
  return verifySession(raw);
}
function setSessionCookie(req, res, email) {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  const attrs = ["Path=/", "HttpOnly", isHttps ? "SameSite=None; Secure; Partitioned" : "SameSite=Lax"];
  if (email) {
    res.setHeader("Set-Cookie", `${COOKIE_NAME}=${encodeURIComponent(signSession(email))}; Max-Age=604800; ${attrs.join("; ")}`);
  } else {
    res.setHeader("Set-Cookie", `${COOKIE_NAME}=; Max-Age=0; ${attrs.join("; ")}`);
  }
}
function formatUser(email) {
  return {
    id: `usr-${email.toLowerCase()}`,
    email,
    name: email.split("@")[0]
  };
}
var STATUS_BY_CODE = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_ERROR: 500
};
function formatDbAuthError(err, fallback) {
  const causeMsg = String(err?.cause?.message || err?.message || "");
  const code = String(err?.cause?.code || err?.code || "");
  if (/ENOTFOUND|ENETUNREACH|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|timeout/i.test(code + " " + causeMsg)) {
    return "Cannot reach Supabase database. On Vercel, use the Supabase Pooler URL (pooler.supabase.com) instead of the direct db.*.supabase.co URL.";
  }
  if (/password authentication failed|28P01/i.test(code + " " + causeMsg)) {
    return "Supabase database password in SUPABASE_DB_URL is incorrect.";
  }
  if (/relation .* does not exist|42P01/i.test(code + " " + causeMsg)) {
    return "Supabase tables are missing. Run the SQL schema in Supabase first.";
  }
  return fallback;
}
function createExpressApp() {
  ensureDbRuntime();
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.use((req, _res, next) => {
    const raw = (req.url || "").split("?")[0];
    if (raw === "/api/index.mjs" || raw === "/api/index") {
      const matched = String(
        req.headers["x-vercel-matched-path"] || req.headers["x-matched-path"] || ""
      );
      if (matched && matched.startsWith("/api/") && !matched.startsWith("/api/index")) {
        const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
        req.url = matched + qs;
      }
    }
    next();
  });
  app2.use((req, res, next) => {
    if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0) {
      return next();
    }
    express.json()(req, res, next);
  });
  app2.use((req, res, next) => {
    if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0) {
      return next();
    }
    express.urlencoded({ extended: true })(req, res, next);
  });
  app2.get("/api/health", async (_req, res) => {
    const dbConfigured = Boolean(process.env.SUPABASE_DB_URL?.trim());
    const adminPasswordSet = Boolean(process.env.ADMIN_PASSWORD?.trim());
    const sessionSecretSet = Boolean(process.env.SESSION_SECRET?.trim());
    try {
      await db.admins.findAll({ limit: 1 });
      return res.json({ ok: true, dbConfigured, dbConnected: true, adminPasswordSet, sessionSecretSet });
    } catch (err) {
      return res.status(503).json({
        ok: false,
        dbConfigured,
        dbConnected: false,
        adminPasswordSet,
        sessionSecretSet,
        dbError: formatDbAuthError(err, String(err?.cause?.message || err?.message || "Database error"))
      });
    }
  });
  app2.get("/api/auth/me", async (req, res) => {
    try {
      const email = getSessionEmail(req);
      const needsPasswordSetup = await needsInitialPasswordSetup();
      if (!email) {
        return res.json({ user: null, needsPasswordSetup });
      }
      return res.json({ user: formatUser(email), needsPasswordSetup });
    } catch {
      return res.json({ user: null, needsPasswordSetup: false });
    }
  });
  app2.post("/api/auth/setup-password", async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }
    try {
      const allowedSetup = await needsInitialPasswordSetup();
      if (!allowedSetup) {
        return res.status(403).json({ error: "Admin password is already configured. Please sign in." });
      }
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
        return res.status(400).json({ error: "Enter a valid administrator email." });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters." });
      }
      const isAdmin = await isAuthorizedAdminEmail(email);
      if (!isAdmin) {
        return res.status(403).json({ error: "This email is not an authorised administrator." });
      }
      const passwordHash = hashPassword(password);
      const { records } = await db.admins.findAll({ limit: 500 });
      const existing = records.find((r) => (r.email ?? "").trim().toLowerCase() === email);
      if (existing) {
        await db.admins.update({ id: existing.id, record: { passwordHash } });
      } else {
        await db.admins.create({ record: { email, role: "Administrator", passwordHash } });
      }
      setSessionCookie(req, res, email);
      return res.json({ user: formatUser(email) });
    } catch (err) {
      return res.status(500).json({ error: formatDbAuthError(err, err?.message || "Failed to set password.") });
    }
  });
  app2.post("/api/auth/login", async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }
    try {
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required." });
      }
      const isAdmin = await isAuthorizedAdminEmail(email);
      if (!isAdmin) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
      const { records } = await db.admins.findAll({ limit: 500 });
      const adminRow = records.find((r) => (r.email ?? "").trim().toLowerCase() === email);
      const envPassword = process.env.ADMIN_PASSWORD?.trim();
      let verified = false;
      if (adminRow?.passwordHash) {
        verified = verifyScryptPassword(password, adminRow.passwordHash);
      } else if (envPassword) {
        verified = constantTimeEquals(password, envPassword);
      } else {
        const anyHash = records.find((r) => Boolean(r.passwordHash))?.passwordHash;
        if (anyHash) {
          verified = verifyScryptPassword(password, anyHash);
        } else {
          return res.status(400).json({ error: "No admin password is set yet. Create your password first." });
        }
      }
      if (!verified) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
      setSessionCookie(req, res, email);
      return res.json({ user: formatUser(email) });
    } catch (err) {
      return res.status(500).json({ error: formatDbAuthError(err, err?.message || "Sign in failed.") });
    }
  });
  app2.post("/api/auth/change-password", async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }
    try {
      const sessionEmail = getSessionEmail(req);
      if (!sessionEmail) {
        return res.status(401).json({ error: "Please sign in first." });
      }
      const isAdmin = await isAuthorizedAdminEmail(sessionEmail);
      if (!isAdmin) {
        return res.status(403).json({ error: "Administrator access required." });
      }
      const currentPassword = String(req.body?.currentPassword ?? "");
      const newPassword = String(req.body?.newPassword ?? "");
      if (newPassword.length < 6) {
        return res.status(400).json({ error: "New password must be at least 6 characters." });
      }
      const { records } = await db.admins.findAll({ limit: 500 });
      const adminRow = records.find((r) => (r.email ?? "").trim().toLowerCase() === sessionEmail.toLowerCase());
      const envPassword = process.env.ADMIN_PASSWORD?.trim();
      const fallbackHash = records.find((r) => Boolean(r.passwordHash))?.passwordHash;
      let currentOk = false;
      if (adminRow?.passwordHash) {
        currentOk = verifyScryptPassword(currentPassword, adminRow.passwordHash);
      } else if (envPassword) {
        currentOk = constantTimeEquals(currentPassword, envPassword);
      } else if (fallbackHash) {
        currentOk = verifyScryptPassword(currentPassword, fallbackHash);
      }
      if (!currentOk) {
        return res.status(401).json({ error: "Current password is incorrect." });
      }
      const passwordHash = hashPassword(newPassword);
      if (adminRow) {
        await db.admins.update({ id: adminRow.id, record: { passwordHash } });
      } else {
        await db.admins.create({ record: { email: sessionEmail.toLowerCase(), role: "Administrator", passwordHash } });
      }
      return res.json({ success: true });
    } catch (err) {
      return res.status(500).json({ error: formatDbAuthError(err, err?.message || "Failed to update password.") });
    }
  });
  app2.post("/api/auth/logout", (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }
    setSessionCookie(req, res, null);
    res.json({ success: true });
  });
  app2.post("/api/:name", async (req, res) => {
    if (!isSameOrigin(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }
    const ep = endpoints[req.params.name];
    if (!ep) {
      return res.status(404).json({ error: `Unknown endpoint: ${req.params.name}` });
    }
    const email = getSessionEmail(req);
    const user = email ? { id: `usr-${email.toLowerCase()}`, email, roles: [] } : void 0;
    const input = req.body && "inputs" in req.body ? req.body.inputs : req.body ?? {};
    try {
      const result = await ep.execute({ input, context: { user } });
      return res.json(result);
    } catch (err) {
      const status = err instanceof AppError ? STATUS_BY_CODE[err.code] ?? 400 : 500;
      const msg = err?.userFacingMessage || err?.message || "Internal Server Error";
      return res.status(status).json({ error: msg, message: msg, userFacingMessage: err?.userFacingMessage });
    }
  });
  app2.use("/api", (req, res) => {
    return res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });
  return app2;
}

// apps/kgn-academy/src/server/prodServer.ts
var __dirname = path2.dirname(fileURLToPath2(import.meta.url));
var PORT = Number(process.env.PORT || 3e3);
var app = createExpressApp();
var distCandidates = [
  path2.resolve(__dirname, "dist"),
  path2.resolve(process.cwd(), "dist"),
  path2.resolve(__dirname, "apps/kgn-academy/dist"),
  path2.resolve(process.cwd(), "apps/kgn-academy/dist")
];
var distDir = distCandidates.find((dir) => fs2.existsSync(path2.join(dir, "index.html"))) || distCandidates[0];
app.use(express2.static(distDir));
app.get("*", (req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  }
  const indexPath = path2.join(distDir, "index.html");
  if (!fs2.existsSync(indexPath)) {
    return res.status(500).send("Frontend build not found.");
  }
  return res.sendFile(indexPath);
});
app.listen(PORT, "0.0.0.0", () => {
  console.log(`KGN Academy server listening on http://0.0.0.0:${PORT} (serving ${distDir})`);
});
