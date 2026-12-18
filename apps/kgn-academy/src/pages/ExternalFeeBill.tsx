import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { listExternalFees, saveExternalFee, ListExternalFeesOutputType } from '../lib/api';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@project/components/ui/alert-dialog';
import { ArrowLeft, Pencil, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Letterhead, StatusBadge, inr, fmtDate, errMsg } from '../lib/ui';
import ExternalFeeForm from '../components/ExternalFeeForm';

type Bill = ListExternalFeesOutputType['bills'][0];
const NL = String.fromCharCode(10);

export default function ExternalFeeBill() {
  const { id } = useParams();
  const nav = useNavigate();
  const [b, setB] = useState<Bill | null>(null);
  const [edit, setEdit] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const load = useCallback(() => {
    listExternalFees({ id }).then((r) => r.bills[0] ? setB(r.bills[0]) : toast.error('Bill not found')).catch((e) => toast.error(errMsg(e)));
  }, [id]);
  useEffect(load, [load]);
  if (!b) return <Skeleton className="h-[500px]" />;

  const cancel = async () => {
    try { await saveExternalFee({ id: b.id, cancel: true }); toast.success('Bill cancelled'); load(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => nav('/external-fees')}><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button>
        {b.status !== 'Cancelled' && <>
          <Button variant="outline" onClick={() => setEdit(true)}><Pencil className="mr-2 h-4 w-4" />Edit</Button>
          <Button variant="outline" className="text-destructive" onClick={() => setCancelOpen(true)}>Cancel bill</Button>
        </>}
      </div>
      <div className="a4-doc print-area mx-auto max-w-[210mm] rounded-xl border bg-white p-8 shadow-sm">
        <Letterhead title="External Fee Bill" />
        <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
          <div><span className="text-muted-foreground">Bill No:</span> <b>{b.billNumber}</b></div>
          <div className="text-right"><span className="text-muted-foreground">Bill Date:</span> {fmtDate(b.billDate)}</div>
          <div><span className="text-muted-foreground">Student:</span> <b>{b.studentName}</b></div>
          <div className="text-right"><span className="text-muted-foreground">Admission No:</span> {b.admissionNumber || '—'}</div>
          <div><span className="text-muted-foreground">Father:</span> {b.fatherName || '—'}</div>
          <div className="text-right"><span className="text-muted-foreground">Class:</span> {b.className || '—'}</div>
        </div>
        <table className="mb-4 w-full border text-sm">
          <thead className="bg-primary text-primary-foreground"><tr><th className="w-12 p-2 text-left">#</th><th className="p-2 text-left">Item</th><th className="p-2 text-right">Amount</th></tr></thead>
          <tbody>{b.items.map((i, k) => <tr key={k} className="border-b"><td className="p-2">{k + 1}</td><td className="p-2">{i.name}</td><td className="p-2 text-right tabular-nums">{inr(i.amount)}</td></tr>)}</tbody>
        </table>
        <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between border-t-2 border-primary pt-1 font-bold"><span>Total</span><span>{inr(b.totalAmount)}</span></div>
          <div className="flex justify-between border-b py-1"><span>Paid ({b.paymentMethod})</span><span>{inr(b.amountPaid)}</span></div>
          <div className="flex justify-between font-bold"><span>Balance</span><span>{inr(b.balance)}</span></div>
          <div className="flex justify-between pt-1"><span>Status</span><StatusBadge status={b.status} /></div>
        </div>
        {b.notes && <p className="mt-4 text-sm"><span className="text-muted-foreground">Notes:</span> {b.notes}</p>}
        <div className="mt-16 flex justify-between text-xs text-muted-foreground"><span>Parent's signature</span><span>Authorised signatory</span></div>
      </div>
      {b.editHistory && (
        <div className="no-print mx-auto mt-6 max-w-[210mm] rounded-xl border bg-card p-4">
          <h3 className="mb-2 text-sm font-bold text-primary">Change history</h3>
          <ul className="space-y-1 text-xs text-muted-foreground">{b.editHistory.split(NL).reverse().map((l, k) => <li key={k}>• {l}</li>)}</ul>
        </div>
      )}
      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Edit external fee bill</DialogTitle></DialogHeader>
          <ExternalFeeForm bill={b} onSaved={() => { setEdit(false); load(); }} />
        </DialogContent>
      </Dialog>
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Cancel this bill?</AlertDialogTitle>
            <AlertDialogDescription>The bill stays in history marked as cancelled and no longer counts toward totals.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep</AlertDialogCancel><AlertDialogAction onClick={cancel}>Cancel bill</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
