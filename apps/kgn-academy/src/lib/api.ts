import type { default as _CancelBillEp } from '../api/cancelBill';
import type { default as _CollectionReportEp } from '../api/collectionReport';
import type { default as _DeleteStudentEp } from '../api/deleteStudent';
import type { default as _FeeDashboardEp } from '../api/feeDashboard';
import type { default as _GenerateBillEp } from '../api/generateBill';
import type { default as _GenerateClassBillsEp } from '../api/generateClassBills';
import type { default as _GetBillEp } from '../api/getBill';
import type { default as _GetFeeSettingsEp } from '../api/getFeeSettings';
import type { default as _GetLedgerEp } from '../api/getLedger';
import type { default as _GetMeEp } from '../api/getMe';
import type { default as _GetOptionsEp } from '../api/getOptions';
import type { default as _ListBillsEp } from '../api/listBills';
import type { default as _ListExternalFeesEp } from '../api/listExternalFees';
import type { default as _ListPaymentsEp } from '../api/listPayments';
import type { default as _ListStudentsEp } from '../api/listStudents';
import type { default as _ManageAdminEp } from '../api/manageAdmin';
import type { default as _PendingReportEp } from '../api/pendingReport';
import type { default as _PreviewBillEp } from '../api/previewBill';
import type { default as _RecordPaymentEp } from '../api/recordPayment';
import type { default as _SaveClassFeeEp } from '../api/saveClassFee';
import type { default as _SaveExternalFeeEp } from '../api/saveExternalFee';
import type { default as _SaveStudentEp } from '../api/saveStudent';
import type { default as _VerifyPaymentEp } from '../api/verifyPayment';

export class ApiError extends Error {
  status: number;
  userFacingMessage?: string;

  constructor(message: string, status: number, userFacingMessage?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.userFacingMessage = userFacingMessage;
  }
}

function createCaller<TInput, TOutput>(name: string) {
  return async (input: TInput): Promise<TOutput> => {
    const res = await fetch(`/api/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input ?? {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.userFacingMessage || data?.error || data?.message || `Request failed (${res.status})`;
      throw new ApiError(msg, res.status, data?.userFacingMessage || msg);
    }
    return data as TOutput;
  };
}

type _CancelBillCfg = typeof _CancelBillEp;
export type CancelBillInputType = NonNullable<_CancelBillCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_CancelBillCfg['execute']>[0]['input'];
export type CancelBillOutputType = Awaited<ReturnType<_CancelBillCfg['execute']>>;
export const cancelBill = createCaller<CancelBillInputType, CancelBillOutputType>('cancelBill');

type _CollectionReportCfg = typeof _CollectionReportEp;
export type CollectionReportInputType = NonNullable<_CollectionReportCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_CollectionReportCfg['execute']>[0]['input'];
export type CollectionReportOutputType = Awaited<ReturnType<_CollectionReportCfg['execute']>>;
export const collectionReport = createCaller<CollectionReportInputType, CollectionReportOutputType>('collectionReport');

type _DeleteStudentCfg = typeof _DeleteStudentEp;
export type DeleteStudentInputType = NonNullable<_DeleteStudentCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_DeleteStudentCfg['execute']>[0]['input'];
export type DeleteStudentOutputType = Awaited<ReturnType<_DeleteStudentCfg['execute']>>;
export const deleteStudent = createCaller<DeleteStudentInputType, DeleteStudentOutputType>('deleteStudent');

type _FeeDashboardCfg = typeof _FeeDashboardEp;
export type FeeDashboardInputType = NonNullable<_FeeDashboardCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_FeeDashboardCfg['execute']>[0]['input'];
export type FeeDashboardOutputType = Awaited<ReturnType<_FeeDashboardCfg['execute']>>;
export const feeDashboard = createCaller<FeeDashboardInputType, FeeDashboardOutputType>('feeDashboard');

type _GenerateBillCfg = typeof _GenerateBillEp;
export type GenerateBillInputType = NonNullable<_GenerateBillCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_GenerateBillCfg['execute']>[0]['input'];
export type GenerateBillOutputType = Awaited<ReturnType<_GenerateBillCfg['execute']>>;
export const generateBill = createCaller<GenerateBillInputType, GenerateBillOutputType>('generateBill');

type _GenerateClassBillsCfg = typeof _GenerateClassBillsEp;
export type GenerateClassBillsInputType = NonNullable<_GenerateClassBillsCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_GenerateClassBillsCfg['execute']>[0]['input'];
export type GenerateClassBillsOutputType = Awaited<ReturnType<_GenerateClassBillsCfg['execute']>>;
export const generateClassBills = createCaller<GenerateClassBillsInputType, GenerateClassBillsOutputType>('generateClassBills');

type _GetBillCfg = typeof _GetBillEp;
export type GetBillInputType = NonNullable<_GetBillCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_GetBillCfg['execute']>[0]['input'];
export type GetBillOutputType = Awaited<ReturnType<_GetBillCfg['execute']>>;
export const getBill = createCaller<GetBillInputType, GetBillOutputType>('getBill');

type _GetFeeSettingsCfg = typeof _GetFeeSettingsEp;
export type GetFeeSettingsInputType = NonNullable<_GetFeeSettingsCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_GetFeeSettingsCfg['execute']>[0]['input'];
export type GetFeeSettingsOutputType = Awaited<ReturnType<_GetFeeSettingsCfg['execute']>>;
export const getFeeSettings = createCaller<GetFeeSettingsInputType, GetFeeSettingsOutputType>('getFeeSettings');

type _GetLedgerCfg = typeof _GetLedgerEp;
export type GetLedgerInputType = NonNullable<_GetLedgerCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_GetLedgerCfg['execute']>[0]['input'];
export type GetLedgerOutputType = Awaited<ReturnType<_GetLedgerCfg['execute']>>;
export const getLedger = createCaller<GetLedgerInputType, GetLedgerOutputType>('getLedger');

type _GetMeCfg = typeof _GetMeEp;
export type GetMeInputType = NonNullable<_GetMeCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_GetMeCfg['execute']>[0]['input'];
export type GetMeOutputType = Awaited<ReturnType<_GetMeCfg['execute']>>;
export const getMe = createCaller<GetMeInputType, GetMeOutputType>('getMe');

type _GetOptionsCfg = typeof _GetOptionsEp;
export type GetOptionsInputType = NonNullable<_GetOptionsCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_GetOptionsCfg['execute']>[0]['input'];
export type GetOptionsOutputType = Awaited<ReturnType<_GetOptionsCfg['execute']>>;
export const getOptions = createCaller<GetOptionsInputType, GetOptionsOutputType>('getOptions');

type _ListBillsCfg = typeof _ListBillsEp;
export type ListBillsInputType = NonNullable<_ListBillsCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_ListBillsCfg['execute']>[0]['input'];
export type ListBillsOutputType = Awaited<ReturnType<_ListBillsCfg['execute']>>;
export const listBills = createCaller<ListBillsInputType, ListBillsOutputType>('listBills');

type _ListExternalFeesCfg = typeof _ListExternalFeesEp;
export type ListExternalFeesInputType = NonNullable<_ListExternalFeesCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_ListExternalFeesCfg['execute']>[0]['input'];
export type ListExternalFeesOutputType = Awaited<ReturnType<_ListExternalFeesCfg['execute']>>;
export const listExternalFees = createCaller<ListExternalFeesInputType, ListExternalFeesOutputType>('listExternalFees');

type _ListPaymentsCfg = typeof _ListPaymentsEp;
export type ListPaymentsInputType = NonNullable<_ListPaymentsCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_ListPaymentsCfg['execute']>[0]['input'];
export type ListPaymentsOutputType = Awaited<ReturnType<_ListPaymentsCfg['execute']>>;
export const listPayments = createCaller<ListPaymentsInputType, ListPaymentsOutputType>('listPayments');

type _ListStudentsCfg = typeof _ListStudentsEp;
export type ListStudentsInputType = NonNullable<_ListStudentsCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_ListStudentsCfg['execute']>[0]['input'];
export type ListStudentsOutputType = Awaited<ReturnType<_ListStudentsCfg['execute']>>;
export const listStudents = createCaller<ListStudentsInputType, ListStudentsOutputType>('listStudents');

type _ManageAdminCfg = typeof _ManageAdminEp;
export type ManageAdminInputType = NonNullable<_ManageAdminCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_ManageAdminCfg['execute']>[0]['input'];
export type ManageAdminOutputType = Awaited<ReturnType<_ManageAdminCfg['execute']>>;
export const manageAdmin = createCaller<ManageAdminInputType, ManageAdminOutputType>('manageAdmin');

type _PendingReportCfg = typeof _PendingReportEp;
export type PendingReportInputType = NonNullable<_PendingReportCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_PendingReportCfg['execute']>[0]['input'];
export type PendingReportOutputType = Awaited<ReturnType<_PendingReportCfg['execute']>>;
export const pendingReport = createCaller<PendingReportInputType, PendingReportOutputType>('pendingReport');

type _PreviewBillCfg = typeof _PreviewBillEp;
export type PreviewBillInputType = NonNullable<_PreviewBillCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_PreviewBillCfg['execute']>[0]['input'];
export type PreviewBillOutputType = Awaited<ReturnType<_PreviewBillCfg['execute']>>;
export const previewBill = createCaller<PreviewBillInputType, PreviewBillOutputType>('previewBill');

type _RecordPaymentCfg = typeof _RecordPaymentEp;
export type RecordPaymentInputType = NonNullable<_RecordPaymentCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_RecordPaymentCfg['execute']>[0]['input'];
export type RecordPaymentOutputType = Awaited<ReturnType<_RecordPaymentCfg['execute']>>;
export const recordPayment = createCaller<RecordPaymentInputType, RecordPaymentOutputType>('recordPayment');

type _SaveClassFeeCfg = typeof _SaveClassFeeEp;
export type SaveClassFeeInputType = NonNullable<_SaveClassFeeCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_SaveClassFeeCfg['execute']>[0]['input'];
export type SaveClassFeeOutputType = Awaited<ReturnType<_SaveClassFeeCfg['execute']>>;
export const saveClassFee = createCaller<SaveClassFeeInputType, SaveClassFeeOutputType>('saveClassFee');

type _SaveExternalFeeCfg = typeof _SaveExternalFeeEp;
export type SaveExternalFeeInputType = NonNullable<_SaveExternalFeeCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_SaveExternalFeeCfg['execute']>[0]['input'];
export type SaveExternalFeeOutputType = Awaited<ReturnType<_SaveExternalFeeCfg['execute']>>;
export const saveExternalFee = createCaller<SaveExternalFeeInputType, SaveExternalFeeOutputType>('saveExternalFee');

type _SaveStudentCfg = typeof _SaveStudentEp;
export type SaveStudentInputType = NonNullable<_SaveStudentCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_SaveStudentCfg['execute']>[0]['input'];
export type SaveStudentOutputType = Awaited<ReturnType<_SaveStudentCfg['execute']>>;
export const saveStudent = createCaller<SaveStudentInputType, SaveStudentOutputType>('saveStudent');

type _VerifyPaymentCfg = typeof _VerifyPaymentEp;
export type VerifyPaymentInputType = NonNullable<_VerifyPaymentCfg['inputSchema']> extends { _input: infer I } ? I : Parameters<_VerifyPaymentCfg['execute']>[0]['input'];
export type VerifyPaymentOutputType = Awaited<ReturnType<_VerifyPaymentCfg['execute']>>;
export const verifyPayment = createCaller<VerifyPaymentInputType, VerifyPaymentOutputType>('verifyPayment');

export const api = {
  cancelBill,
  collectionReport,
  deleteStudent,
  feeDashboard,
  generateBill,
  generateClassBills,
  getBill,
  getFeeSettings,
  getLedger,
  getMe,
  getOptions,
  listBills,
  listExternalFees,
  listPayments,
  listStudents,
  manageAdmin,
  pendingReport,
  previewBill,
  recordPayment,
  saveClassFee,
  saveExternalFee,
  saveStudent,
  verifyPayment,
};
