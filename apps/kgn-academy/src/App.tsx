import { FormEvent, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { getMe } from './lib/api';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Loader2, Lock, ShieldAlert } from 'lucide-react';
import { LOGO, SCHOOL } from './lib/ui';
import { OptionsProvider } from './lib/options';
import AdminLayout from './components/AdminLayout';
import FeeDashboard from './pages/FeeDashboard';
import GenerateBills from './pages/GenerateBills';
import StudentLedger from './pages/StudentLedger';
import AllBills from './pages/AllBills';
import RecordPayments from './pages/RecordPayments';
import PaymentHistory from './pages/PaymentHistory';
import CollectionReport from './pages/CollectionReport';
import PendingReport from './pages/PendingReport';
import FeeSettings from './pages/FeeSettings';
import Admissions from './pages/Admissions';
import BillView from './pages/BillView';
import ReceiptView from './pages/ReceiptView';
import ExternalFees from './pages/ExternalFees';
import CombinedBill from './pages/CombinedBill';
import ExternalFeeBill from './pages/ExternalFeeBill';

function Watercolor({ children }: { children: React.ReactNode }) {
  return (
    <div className="watercolor-bg relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <img src={LOGO} alt="" aria-hidden className="watercolor-logo pointer-events-none absolute left-1/2 top-1/2 w-[140vmin] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-[0.10]" />
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  );
}

function LoginPage() {
  const { needsPasswordSetup, login, setupPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (needsPasswordSetup && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (needsPasswordSetup) {
        await setupPassword(email, password);
      } else {
        await login(email, password);
      }
    } catch (err: any) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Watercolor>
      <div className="rounded-2xl border border-white/60 bg-white/85 p-8 shadow-2xl backdrop-blur-md">
        <div className="text-center">
          <img src={LOGO} alt="KGN Academy logo" className="mx-auto h-28 w-28 object-contain" />
          <h1 className="font-display mt-3 text-3xl font-bold text-primary">{SCHOOL.name}</h1>
          <p className="text-sm italic text-accent">{SCHOOL.tagline}</p>
          <p className="mt-1 text-xs text-muted-foreground">{SCHOOL.address}</p>
        </div>
        <div className="my-5 h-px bg-border" />
        <div className="mb-1 text-center text-xs font-bold uppercase tracking-widest text-primary">
          {needsPasswordSetup ? 'Set Admin Password' : 'Official Admin Portal'}
        </div>
        <p className="mb-4 text-center text-xs text-muted-foreground">
          {needsPasswordSetup
            ? 'First-time setup: enter your authorised administrator email and create a password.'
            : 'Sign in with your administrator email and password.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3 text-left">
          <div>
            <Label htmlFor="login-email" className="text-xs font-semibold">Administrator Email</Label>
            <Input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="admin@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="login-password" className="text-xs font-semibold">
              {needsPasswordSetup ? 'New Password (min 6 characters)' : 'Password'}
            </Label>
            <Input
              id="login-password"
              type="password"
              required
              minLength={needsPasswordSetup ? 6 : 1}
              autoComplete={needsPasswordSetup ? 'new-password' : 'current-password'}
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {needsPasswordSetup && (
            <div>
              <Label htmlFor="login-confirm" className="text-xs font-semibold">Confirm Password</Label>
              <Input
                id="login-confirm"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}
            {needsPasswordSetup ? 'Save Password & Sign In' : 'Sign In'}
          </Button>
        </form>
      </div>
    </Watercolor>
  );
}

function Denied({ email, onLogout }: { email: string; onLogout: () => void }) {
  return (
    <Watercolor>
      <div className="rounded-2xl bg-white/85 p-8 text-center shadow-xl backdrop-blur">
        <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
        <h2 className="mt-3 text-xl font-bold text-primary">Access restricted</h2>
        <p className="mt-2 text-sm text-muted-foreground">{email} is not an authorised email for this portal.</p>
        <Button variant="outline" className="mt-6" onClick={onLogout}>Sign out</Button>
      </div>
    </Watercolor>
  );
}

export default function App() {
  const { user, isLoading, logout } = useAuth();
  const [admin, setAdmin] = useState<{ isAdmin: boolean; email: string } | null>(null);

  useEffect(() => {
    if (!user) {
      setAdmin(null);
      return;
    }
    getMe({}).then(setAdmin).catch(() => setAdmin({ isAdmin: false, email: user.email }));
  }, [user]);

  if (isLoading || (user && !admin)) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (!user) return <LoginPage />;
  if (!admin?.isAdmin) return <Denied email={admin?.email ?? user.email} onLogout={() => { void logout(); }} />;

  return (
    <OptionsProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AdminLayout />}>
            <Route path="/" element={<FeeDashboard />} />
            <Route path="/admissions" element={<Admissions />} />
            <Route path="/generate" element={<GenerateBills />} />
            <Route path="/ledger" element={<StudentLedger />} />
            <Route path="/ledger/:studentId" element={<StudentLedger />} />
            <Route path="/bills" element={<AllBills />} />
            <Route path="/bills/:billId" element={<BillView />} />
            <Route path="/payments/new" element={<RecordPayments />} />
            <Route path="/payments" element={<PaymentHistory />} />
            <Route path="/receipts/:paymentId" element={<ReceiptView />} />
            <Route path="/reports/collection" element={<CollectionReport />} />
            <Route path="/reports/pending" element={<PendingReport />} />
            <Route path="/settings" element={<FeeSettings />} />
            <Route path="/external-fees" element={<ExternalFees />} />
            <Route path="/combined-bill" element={<CombinedBill />} />
            <Route path="/combined-bill/:studentId" element={<CombinedBill />} />
            <Route path="/external-fees/:id" element={<ExternalFeeBill />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster />
    </OptionsProvider>
  );
}
