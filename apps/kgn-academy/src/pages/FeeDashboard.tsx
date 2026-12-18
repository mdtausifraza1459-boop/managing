import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { feeDashboard, FeeDashboardOutputType } from '../lib/api';
import { Skeleton } from '@project/components/ui/skeleton';
import { Button } from '@project/components/ui/button';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader, Stat, inr, fmtDate, StatusBadge, errMsg } from '../lib/ui';
import { FilterSelect, useOptions } from '../lib/options';
import { toast } from 'sonner';

export default function FeeDashboard() {
  const { opts } = useOptions();
  const [session, setSession] = useState('');
  const [d, setD] = useState<FeeDashboardOutputType | null>(null);
  useEffect(() => { if (opts.currentSession && !session) setSession(opts.currentSession); }, [opts.currentSession, session]);
  useEffect(() => {
    if (!session) return;
    setD(null);
    feeDashboard({ session }).then(setD).catch((e) => toast.error(errMsg(e)));
  }, [session]);

  return (
    <div>
      <PageHeader title="Fee Dashboard" sub="Overview of billing and confirmed collections"
        actions={<div className="w-44"><FilterSelect label="Session" value={session} onChange={setSession} items={opts.sessions} allLabel="All sessions" /></div>} />
      {!d ? <Skeleton className="h-64 w-full" /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Active students" value={d.students} />
            <Stat label="Total billed" value={inr(d.billed)} />
            <Stat label="Collected (confirmed)" value={inr(d.collected)} tone="green" />
            <Stat label="Outstanding" value={inr(d.outstanding)} tone="red" />
            <Stat label="Collected this month" value={inr(d.thisMonth)} tone="green" />
            <Stat label="Awaiting verification" value={d.awaitingCount} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild><Link to="/generate">Generate bills</Link></Button>
            <Button asChild className="bg-accent hover:bg-accent/90"><Link to="/payments/new">Record payment</Link></Button>
            <Button asChild variant="outline"><Link to="/reports/pending">Pending fees</Link></Button>
            {d.awaitingCount > 0 && <Button asChild variant="outline"><Link to="/payments?status=Pending Verification">Verify {d.awaitingCount} payment(s)</Link></Button>}
          </div>
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="rounded-xl border bg-card p-4 lg:col-span-3">
              <div className="mb-3 font-semibold">Class-wise billing</div>
              <div className="h-72">
                <ResponsiveContainer>
                  <BarChart data={d.byClass}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="className" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip formatter={(v: number) => inr(v)} />
                    <Legend />
                    <Bar dataKey="collected" name="Collected" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="outstanding" name="Outstanding" fill="hsl(var(--chart-5))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
                <span>Paid bills: {d.billCounts.paid}</span><span>Partially paid: {d.billCounts.partial}</span><span>Pending: {d.billCounts.pending}</span>
              </div>
            </div>
            <div className="rounded-xl border bg-card p-4 lg:col-span-2">
              <div className="mb-3 font-semibold">Recent confirmed payments</div>
              {d.recent.length === 0 && <div className="text-sm text-muted-foreground">No payments yet.</div>}
              {d.recent.map((p) => (
                <Link key={p.id} to={`/receipts/${p.id}`} className="flex items-center justify-between border-b py-2 text-sm last:border-0 hover:bg-secondary">
                  <div><div className="font-medium">{p.studentName}</div><div className="text-xs text-muted-foreground">{fmtDate(p.paymentDate)} · {p.paymentMethod}</div></div>
                  <div className="text-right"><div className="font-semibold text-accent">{inr(p.amount)}</div><StatusBadge status={p.paymentStatus} /></div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
