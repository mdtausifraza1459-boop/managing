import { ReactNode } from 'react';
import { Badge } from '@project/components/ui/badge';
import { Button } from '@project/components/ui/button';
import { Printer, Download } from 'lucide-react';
import { cn } from '@project/components/lib/utils';

export const LOGO =
  'https://images.fillout.com/orgid-902922/flowpublicid-default/widgetid-default/2A2ihL59c3hkWLkP5MSRbZ/pasted-image-1792750647040-2c6l96cy.jpg';

export const SCHOOL = {
  name: 'KGN ACADEMY',
  tagline: 'Education: Faith & Excellence',
  address: 'Bedma, Babhandih, Palamu, Jharkhand',
  estd: 'Estd. 2025',
};

export const inr = (v: number) =>
  '₹' + (v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtDate = (d?: string) => {
  if (!d) return '—';
  const x = new Date(d.length === 10 ? d + 'T00:00:00' : d);
  return isNaN(x.getTime()) ? d : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const errMsg = (e: unknown) =>
  (e as { userFacingMessage?: string })?.userFacingMessage || (e as Error)?.message || 'Something went wrong';

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Paid: 'bg-accent/15 text-accent border-accent/30',
    Confirmed: 'bg-accent/15 text-accent border-accent/30',
    'Partially Paid': 'bg-amber-100 text-amber-800 border-amber-300',
    'Pending Verification': 'bg-amber-100 text-amber-800 border-amber-300',
    Pending: 'bg-red-50 text-red-700 border-red-200',
    Rejected: 'bg-red-50 text-red-700 border-red-200',
    Cancelled: 'bg-muted text-muted-foreground border-border',
  };
  return <Badge variant="outline" className={cn('whitespace-nowrap font-semibold', map[status])}>{status}</Badge>;
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between no-print">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-primary">{title}</h1>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'green' | 'red' | 'blue' }) {
  const c = tone === 'green' ? 'text-accent' : tone === 'red' ? 'text-destructive' : 'text-primary';
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={cn('mt-1 text-xl font-bold tabular-nums', c)}>{value}</div>
    </div>
  );
}

export function Letterhead({ title }: { title: string }) {
  return (
    <div className="mb-4 border-b-2 border-primary pb-3">
      <div className="flex items-center gap-4">
        <img src={LOGO} alt="KGN Academy" className="h-20 w-20 object-contain" />
        <div className="flex-1">
          <div className="text-2xl font-extrabold tracking-wide text-primary">{SCHOOL.name}</div>
          <div className="text-xs italic text-accent">{SCHOOL.tagline}</div>
          <div className="text-xs text-muted-foreground">{SCHOOL.address} · {SCHOOL.estd}</div>
        </div>
        <div className="rounded-md bg-primary px-3 py-1.5 text-sm font-bold uppercase tracking-wider text-primary-foreground">{title}</div>
      </div>
    </div>
  );
}

export function PrintButtons({ csv, filename }: { csv?: () => (string | number)[][]; filename?: string }) {
  return (
    <>
      <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button>
      {csv && (
        <Button variant="outline" onClick={() => downloadCsv(csv(), filename ?? 'report.csv')}>
          <Download className="mr-2 h-4 w-4" />Download CSV
        </Button>
      )}
    </>
  );
}

export function downloadCsv(rows: (string | number)[][], filename: string) {
  const text = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">{text}</div>;
}
