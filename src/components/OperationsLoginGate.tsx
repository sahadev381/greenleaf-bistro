import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChefHat,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  ShoppingCart,
  User,
  Users,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { HERO_IMAGE_URL } from '../data/starterWorkbook';
import { isOwnerSetupRequired, setupOwnerPassword, testConnection, usernameFromEmail } from '../firebase';
import type { AppView } from '../types';

interface OperationsLoginGateProps {
  onBackToStorefront: (view: AppView) => void;
}

export function OperationsLoginGate({ onBackToStorefront }: OperationsLoginGateProps) {
  const { user, authReady, authChecking, settings, signInWithPassword, signOut } = useRestaurant();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);

  // First-run owner password setup (no passwordless quick login exists).
  const [ownerSetupNeeded, setOwnerSetupNeeded] = useState(() => isOwnerSetupRequired());
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerConfirm, setOwnerConfirm] = useState('');
  const [ownerSetupBusy, setOwnerSetupBusy] = useState(false);
  const [ownerSetupError, setOwnerSetupError] = useState<string | null>(null);

  // The sync initializer can run before the API probe finishes; re-check afterwards.
  useEffect(() => {
    let mounted = true;
    void testConnection().then(() => {
      if (mounted) setOwnerSetupNeeded(isOwnerSetupRequired());
    });
    return () => {
      mounted = false;
    };
  }, []);

  const needsAuthProviderSetup =
    errorCode === 'auth/operation-not-allowed' ||
    errorCode === 'auth/configuration-not-found' ||
    errorCode === 'auth/admin-restricted-operation';

  const isCredentialMismatch =
    errorCode === 'auth/invalid-credential' ||
    errorCode === 'auth/wrong-password' ||
    errorCode === 'auth/user-not-found';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorCode(undefined);
    if (!username.trim() || !password) {
      setErrorMsg('Enter both username and password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await signInWithPassword(username, password);
      if (!res.ok) {
        setErrorMsg(res.error || 'Invalid username or password.');
        setErrorCode(res.code);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOwnerSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerSetupError(null);
    if (ownerPassword.length < 8) {
      setOwnerSetupError('Owner password must be at least 8 characters.');
      return;
    }
    if (ownerPassword !== ownerConfirm) {
      setOwnerSetupError('Passwords do not match.');
      return;
    }
    setOwnerSetupBusy(true);
    try {
      await setupOwnerPassword(ownerPassword);
      setOwnerSetupNeeded(false);
      setOwnerPassword('');
      setOwnerConfirm('');
    } catch (err) {
      setOwnerSetupError(err instanceof Error ? err.message : 'Owner setup failed.');
    } finally {
      setOwnerSetupBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#121A16] grid lg:grid-cols-12">
      {/* Left Brand & Module Overview Panel */}
      <div className="lg:col-span-7 bg-[#064E3B] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-15 bg-cover bg-center"
          style={{ backgroundImage: `url(${HERO_IMAGE_URL})` }}
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#064E3B]/95 via-[#064E3B]/90 to-[#022C22]/95" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-[#6EE7B7]" />
            </div>
            <div>
              <p className="font-display font-bold text-lg leading-tight">{settings.restaurantName}</p>
              <p className="text-[11px] text-[#A7F3D0] tracking-wide uppercase">Operations Console</p>
            </div>
          </div>

          <button
            onClick={() => onBackToStorefront('storefront')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D1FAE5] hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Storefront
          </button>
        </div>

        <div className="relative z-10 my-12 max-w-xl space-y-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight tracking-tight">
            One secured workspace for your entire organization.
          </h1>
          <p className="text-sm sm:text-base text-[#D1FAE5] leading-relaxed">
            Sign in with your assigned staff username and password to manage sales invoices, supplier purchase orders,
            customer CRM, live Excel workbooks, kitchen displays, accounting P&amp;L, and your public storefront.
          </p>

          <div className="grid sm:grid-cols-2 gap-3 pt-2 text-xs text-[#ECFDF5]">
            {[
              { icon: ShoppingCart, label: 'Purchases, GRN & Inventory Sync' },
              { icon: Users, label: 'Customers CRM & Supplier Payables' },
              { icon: Globe, label: 'Visual Frontpage Builder' },
              { icon: ChefHat, label: 'POS, Kitchen Display & Voice Alerts' },
              { icon: FileSpreadsheet, label: '22-Sheet Live Excel Workbook' },
              { icon: ShieldCheck, label: 'Role-Based Staff Permissions' },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.label}
                  className="flex items-center gap-2.5 p-3 rounded-lg bg-white/10 border border-white/10"
                >
                  <Icon className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                  <span className="font-medium">{feat.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 text-xs text-[#A7F3D0] flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-white/15">
          <span>{settings.address}</span>
          <span>{settings.hours}</span>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-[#DCE3DF] rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#047857]">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#121A16]">
              {!authReady || authChecking
                ? 'Checking access...'
                : user
                  ? 'Staff Access Pending'
                  : 'Operations Sign-In'}
            </h2>
            <p className="text-sm text-[#4B5B54] leading-relaxed">
              {!authReady || authChecking
                ? 'Please wait while we verify your organization credentials.'
                : user
                  ? 'Your account is signed in, but it does not have active staff permissions yet.'
                  : 'Enter your staff username and password to open the Operations Console.'}
            </p>
          </div>

          {!authReady || authChecking ? (
            <div className="h-12 rounded-lg bg-[#EFF4F1] animate-pulse" />
          ) : user ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs space-y-1">
                <p className="font-semibold text-[#92400E]">Signed in as</p>
                <p className="font-mono text-[#121A16] break-all">{usernameFromEmail(user.email)}</p>
                <p className="text-[#92400E] pt-1">
                  Ask your organization admin to activate your account under <strong>Team &amp; Roles</strong>, then sign in again.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => void signOut()}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCE3DF] bg-white text-sm font-medium text-[#121A16] hover:bg-[#F6F8F7] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out &amp; Switch Account
                </button>
                <button
                  onClick={() => onBackToStorefront('storefront')}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer"
                >
                  Back to Online Storefront
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="ops-username" className="block text-xs font-medium text-[#4B5B54]">
                    Username
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ops-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. admin, cashier1, kitchen1"
                      className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm text-[#121A16] focus:outline-none focus:border-[#047857] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ops-password" className="block text-xs font-medium text-[#4B5B54]">
                    Password
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ops-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-11 pl-9 pr-10 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm text-[#121A16] focus:outline-none focus:border-[#047857] focus:bg-white transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-1.5 text-[#6D7D76] hover:text-[#121A16] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{errorMsg}</p>
                      {errorCode && (
                        <span className="font-mono text-[10px] text-[#B91C1C] shrink-0">{errorCode}</span>
                      )}
                    </div>
                    {needsAuthProviderSetup && (
                      <p className="text-[#7F1D1D]">
                        Local sign-in is unavailable. Reload the page to reset local storage.
                      </p>
                    )}
                    {isCredentialMismatch && (
                      <p className="text-[#7F1D1D]">
                        No account matches. On first run, set the owner password below; otherwise check your username and password.
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>

              {ownerSetupNeeded ? (
                <form
                  onSubmit={(e) => void handleOwnerSetup(e)}
                  className="space-y-3 p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]"
                >
                  <div className="flex items-center gap-2 text-[#92400E]">
                    <ShieldCheck className="w-4 h-4" />
                    <p className="text-xs font-semibold">First-run owner setup</p>
                  </div>
                  <p className="text-xs text-[#92400E] leading-relaxed">
                    Set the owner password (min 8 characters). After that, sign in with username <strong>admin</strong> (or the owner email) and this password.
                  </p>
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Owner password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#FDE68A] bg-white text-sm text-[#121A16] focus:outline-none focus:border-[#B45309] transition-colors"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Confirm password"
                    value={ownerConfirm}
                    onChange={(e) => setOwnerConfirm(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#FDE68A] bg-white text-sm text-[#121A16] focus:outline-none focus:border-[#B45309] transition-colors"
                  />
                  {ownerSetupError && <p className="text-xs text-[#991B1B]">{ownerSetupError}</p>}
                  <button
                    type="submit"
                    disabled={ownerSetupBusy}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#B45309] text-white text-xs font-semibold hover:bg-[#92400E] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {ownerSetupBusy ? 'Saving...' : 'Set Owner Password & Sign In'}
                  </button>
                </form>
              ) : (
                <div className="p-3.5 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] text-xs text-[#4B5B54] space-y-1">
                  <p className="font-medium text-[#121A16]">Offline mode</p>
                  <p>
                    No cloud database needed — everything is saved in this browser. Sign in with your staff username and password; admins manage accounts under <strong>Team &amp; Roles</strong>.
                  </p>
                </div>
              )}

              <button
                onClick={() => onBackToStorefront('storefront')}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#4B5B54] hover:text-[#121A16] pt-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Return to Customer Storefront
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
