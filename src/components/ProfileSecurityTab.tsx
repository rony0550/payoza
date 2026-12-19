import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { AuthUser } from '../lib/supabase.ts';
import {
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Laptop,
  LifeBuoy,
  Lock,
  MailCheck,
  Moon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  UserCheck,
} from 'lucide-react';
import { formatUtcTimestamp } from '../lib/format.ts';
import { changeAccountPassword, sendPasswordReset } from '../lib/supabase.ts';
import {
  changePasswordSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type UpdateProfileInput,
} from '../lib/validation.ts';
import type {
  CentralWallet,
  PayNovaUser,
  ServerVerifiedSession,
  SupportedTheme,
  UserPrivateInfo,
  UserSessionRecord,
} from '../types/paynova.ts';

interface ProfileSecurityTabProps {
  authUser: AuthUser;
  account: PayNovaUser | null;
  privateInfo: UserPrivateInfo | null;
  wallet: CentralWallet | null;
  sessions: UserSessionRecord[];
  serverVerification: ServerVerifiedSession | null;
  theme: SupportedTheme;
  savingProfile: boolean;
  onSaveProfile: (values: UpdateProfileInput) => Promise<void>;
  onToggleTheme: () => Promise<void>;
  onRevokeSession: (sessionId: string) => Promise<void>;
  onRevokeOtherSessions: (sessionIds: string[]) => Promise<void>;
  onOpenSupportTab: () => void;
  onNotify: (toast: { type: 'success' | 'error'; text: string }) => void;
}

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Dubai',
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

function parseUserAgentSummary(ua: string): {
  device: string;
  browser: string;
  isMobile: boolean;
} {
  const lower = ua.toLowerCase();
  const isMobile =
    lower.includes('iphone') ||
    lower.includes('android') ||
    lower.includes('mobile');

  let os = 'Desktop';
  if (lower.includes('iphone')) os = 'iPhone';
  else if (lower.includes('ipad')) os = 'iPad';
  else if (lower.includes('android')) os = 'Android';
  else if (lower.includes('mac os x') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('linux')) os = 'Linux';

  let browser = 'Web Browser';
  if (lower.includes('edg/')) browser = 'Microsoft Edge';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';
  else if (lower.includes('firefox/')) browser = 'Firefox';

  return { device: os, browser, isMobile };
}

function formatProviderName(providerId: string): string {
  switch (providerId) {
    case 'google.com':
      return 'Google Sign-In';
    case 'password':
      return 'Email & Password';
    default:
      return providerId;
  }
}

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/invalid-credential')
  ) {
    return 'Your current password is incorrect. Please check and try again.';
  }
  if (msg.includes('auth/requires-recent-login')) {
    return 'For security, please sign out and sign back in before changing your password.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Choose a stronger password with at least 8 characters, including letters and numbers.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  return msg;
}

export function ProfileSecurityTab({
  authUser,
  account,
  privateInfo,
  wallet,
  sessions,
  serverVerification,
  theme,
  savingProfile,
  onSaveProfile,
  onToggleTheme,
  onRevokeSession,
  onRevokeOtherSessions,
  onOpenSupportTab,
  onNotify,
}: ProfileSecurityTabProps) {
  const [copiedField, setCopiedField] = useState<'uid' | 'email' | null>(null);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [sessionFilter, setSessionFilter] = useState<'all' | 'active' | 'revoked'>(
    'all'
  );
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingBulk, setRevokingBulk] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const detectedTimezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    []
  );

  const profileForm = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      fullName: account?.fullName ?? '',
      phone: privateInfo?.phone ?? '',
      timezone: account?.timezone || detectedTimezone || 'UTC',
    },
  });

  useEffect(() => {
    if (account) {
      profileForm.reset({
        fullName: account.fullName,
        phone: privateInfo?.phone ?? '',
        timezone: account.timezone || detectedTimezone || 'UTC',
      });
    }
  }, [account, privateInfo, detectedTimezone, profileForm]);

  const watchedTimezone = profileForm.watch('timezone');

  const timezoneOptions = useMemo(() => {
    const set = new Set<string>(COMMON_TIMEZONES);
    if (detectedTimezone) set.add(detectedTimezone);
    if (account?.timezone) set.add(account.timezone);
    return Array.from(set);
  }, [detectedTimezone, account?.timezone]);

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const email = privateInfo?.email ?? authUser.email ?? '';
  const providers = authUser.providerData.map((p) => p.providerId);
  const hasPasswordProvider = providers.includes('password');
  const initials = (account?.fullName || email || 'P')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const activeSessions = useMemo(
    () => sessions.filter((s) => s.status === 'active'),
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    if (sessionFilter === 'all') return sessions;
    return sessions.filter((s) => s.status === sessionFilter);
  }, [sessions, sessionFilter]);

  const handleCopy = (field: 'uid' | 'email', value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  const handleSendPasswordReset = async () => {
    if (!email) return;
    setSendingResetEmail(true);
    try {
      await sendPasswordReset(email);
      setResetEmailSent(true);
      onNotify({
        type: 'success',
        text: `Password reset email sent to ${email}. Check your inbox.`,
      });
    } catch (err) {
      onNotify({
        type: 'error',
        text: formatAuthError(err),
      });
    } finally {
      setSendingResetEmail(false);
    }
  };

  const onSubmitPasswordChange = async (values: ChangePasswordInput) => {
    setUpdatingPassword(true);
    try {
      await changeAccountPassword(values.currentPassword, values.newPassword);
      passwordForm.reset();
      onNotify({
        type: 'success',
        text: 'Your account password has been updated.',
      });
    } catch (err) {
      onNotify({
        type: 'error',
        text: formatAuthError(err),
      });
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleExportSummary = () => {
    const payload = {
      exportedAtUtc: new Date().toISOString(),
      account: {
        uid: account?.uid ?? authUser.uid,
        fullName: account?.fullName ?? authUser.displayName ?? '',
        email,
        emailVerified: authUser.emailVerified,
        role: serverVerification?.role ?? account?.role ?? 'customer',
        accountStatus: account?.accountStatus ?? 'active',
        walletStatus: wallet?.status ?? 'active',
        timezone: account?.timezone ?? 'UTC',
        preferredTheme: theme,
        providers: providers.map(formatProviderName),
      },
      sessions: sessions.map((s) => ({
        sessionId: s.sessionId,
        status: s.status,
        device: parseUserAgentSummary(s.userAgent),
        createdAt: formatUtcTimestamp(s.createdAt, account?.timezone),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `payoza-profile-${(account?.uid ?? authUser.uid).slice(0, 8)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify({
      type: 'success',
      text: 'Profile & security summary downloaded.',
    });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Account Identity & Security Posture Header */}
      <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 md:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            {privateInfo?.avatarUrl && !avatarLoadError ? (
              <img
                src={privateInfo.avatarUrl}
                alt={account?.fullName || 'Account avatar'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarLoadError(true)}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#2563EB] text-white font-display text-lg sm:text-xl font-bold flex items-center justify-center shrink-0">
                {initials || 'P'}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white truncate">
                  {account?.fullName ?? authUser.displayName ?? 'Payoza User'}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B] dark:text-slate-400">
                <span className="truncate max-w-full">{email}</span>
                <button
                  type="button"
                  onClick={() => handleCopy('email', email)}
                  className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium shrink-0"
                >
                  {copiedField === 'email' ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <span aria-hidden="true">·</span>
                <span className="capitalize">
                  {serverVerification?.role ?? account?.role ?? 'customer'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Member since{' '}
                  {formatUtcTimestamp(account?.createdAt, account?.timezone)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                <span className="truncate max-w-[220px] sm:max-w-none">
                  UID: {account?.uid ?? authUser.uid}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy('uid', account?.uid ?? authUser.uid)
                  }
                  className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-sans font-medium"
                >
                  {copiedField === 'uid' ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy UID</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportSummary}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-white bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Summary</span>
            </button>
            <button
              type="button"
              onClick={onOpenSupportTab}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <LifeBuoy className="w-3.5 h-3.5" />
              <span>Security Help</span>
            </button>
          </div>
        </div>

        {/* Clean Hairline Summary Strip (No Nested Card Boxes) */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
          <div className="flex items-start gap-3">
            <MailCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Email Verification
              </p>
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                {authUser.emailVerified ? 'Verified Owner' : 'Pending'}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Private info isolated for owner access
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <KeyRound className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Sign-In Provider
              </p>
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">
                {providers.length > 0
                  ? providers.map(formatProviderName).join(' · ')
                  : 'Verified Session'}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                6-digit OTP active for checkout
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                account?.accountStatus === 'active' &&
                wallet?.status === 'active'
                  ? 'text-[#16A34A]'
                  : 'text-[#D97706]'
              }`}
            />
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Account & Wallet Status
              </p>
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white capitalize">
                Account: {account?.accountStatus ?? 'active'} · Wallet:{' '}
                {wallet?.status ?? 'active'}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Active sessions: <span className="font-mono tabular-nums">{activeSessions.length}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Grid: Profile & Preferences + Security Controls */}
      <div className="grid lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Profile & Regional Preferences */}
        <section className="lg:col-span-7 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 md:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#2563EB]" />
                <span>Personal Details & Preferences</span>
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                Keep your contact details and local display timezone up to date.
              </p>
            </div>
          </div>

          <form
            onSubmit={profileForm.handleSubmit(onSaveProfile)}
            className="space-y-5"
            noValidate
          >
            <div className="grid sm:grid-cols-2 gap-4 sm:gap-5">
              <div>
                <label
                  htmlFor="dash-fullName"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="dash-fullName"
                  type="text"
                  autoComplete="name"
                  {...profileForm.register('fullName')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
                {profileForm.formState.errors.fullName && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {profileForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="dash-phone"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                >
                  Phone Number
                </label>
                <input
                  id="dash-phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+1 555 010 9988"
                  {...profileForm.register('phone')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
                {profileForm.formState.errors.phone && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {profileForm.formState.errors.phone.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="dash-timezone"
                  className="text-xs font-semibold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-[#64748B]" />
                  <span>Display Timezone</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    profileForm.setValue('timezone', detectedTimezone, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Use device timezone ({detectedTimezone})
                </button>
              </div>
              <select
                id="dash-timezone"
                {...profileForm.register('timezone')}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
              >
                {timezoneOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              {profileForm.formState.errors.timezone && (
                <p className="text-xs text-[#DC2626] mt-1">
                  {profileForm.formState.errors.timezone.message}
                </p>
              )}
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1.5 flex items-center gap-1.5 font-mono tabular-nums">
                <Clock className="w-3 h-3 shrink-0" />
                <span>
                  Preview: {formatUtcTimestamp(new Date(), watchedTimezone || 'UTC')}
                </span>
              </p>
            </div>

            {/* Appearance Theme Toggle (Accessible directly on Mobile & Desktop) */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                  Interface Appearance
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                  Syncs across your Payoza sessions.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => {
                    if (theme !== 'light') void onToggleTheme();
                  }}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    theme === 'light'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400 hover:text-white'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (theme !== 'dark') void onToggleTheme();
                  }}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    theme === 'dark'
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3">
              <button
                type="button"
                disabled={!profileForm.formState.isDirty || savingProfile}
                onClick={() => profileForm.reset()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-[#64748B] dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Password & Account Recovery */}
        <section className="lg:col-span-5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 md:p-8 space-y-6">
          <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#2563EB]" />
                <span>Password & Account Recovery</span>
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                Manage your sign-in credentials and recovery email.
              </p>
            </div>
            <button
              type="button"
              disabled={sendingResetEmail || !email}
              onClick={() => void handleSendPasswordReset()}
              className="text-xs font-semibold text-[#2563EB] hover:underline disabled:opacity-60 whitespace-nowrap"
            >
              {sendingResetEmail
                ? 'Sending Email...'
                : resetEmailSent
                  ? 'Reset Link Sent'
                  : 'Send Reset Email'}
            </button>
          </div>

          <div className="space-y-4">

            {hasPasswordProvider ? (
              <form
                onSubmit={passwordForm.handleSubmit(onSubmitPasswordChange)}
                className="space-y-3.5"
                noValidate
              >
                <div>
                  <label
                    htmlFor="current-password"
                    className="block text-xs font-semibold mb-1"
                  >
                    Current Password
                  </label>
                  <div className="relative">
                    <input
                      id="current-password"
                      type={showCurrentPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      {...passwordForm.register('currentPassword')}
                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-base sm:text-sm bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((p) => !p)}
                      aria-label={
                        showCurrentPw ? 'Hide current password' : 'Show current password'
                      }
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                    >
                      {showCurrentPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {passwordForm.formState.errors.currentPassword && (
                    <p className="text-xs text-[#DC2626] mt-1">
                      {passwordForm.formState.errors.currentPassword.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-xs font-semibold mb-1"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showNewPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      {...passwordForm.register('newPassword')}
                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-base sm:text-sm bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((p) => !p)}
                      aria-label={
                        showNewPw ? 'Hide new password' : 'Show new password'
                      }
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                    >
                      {showNewPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {passwordForm.formState.errors.newPassword && (
                    <p className="text-xs text-[#DC2626] mt-1">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="block text-xs font-semibold mb-1"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-new-password"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    {...passwordForm.register('confirmNewPassword')}
                    className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  {passwordForm.formState.errors.confirmNewPassword && (
                    <p className="text-xs text-[#DC2626] mt-1">
                      {passwordForm.formState.errors.confirmNewPassword.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-[#0F172A] dark:bg-[#2563EB] hover:opacity-90 disabled:opacity-60 rounded-lg transition-opacity"
                >
                  {updatingPassword ? 'Updating Password...' : 'Update Password'}
                </button>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs font-semibold text-[#0F172A] dark:text-white">
                  Protected by Google Sign-In
                </p>
                <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                  Your login is secured through your verified Google account. You can use &ldquo;Send Reset Email&rdquo; above if you also want to set a Payoza email password.
                </p>
              </div>
            )}
          </div>

          {/* Account Notice / Support Link */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              <span>Spot suspicious activity?</span>
            </span>
            <Link
              to="/support"
              className="font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Open Security Ticket
            </Link>
          </div>
        </section>
      </div>

      {/* Active & Recent Login Sessions */}
      <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 md:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white">
              Active Devices & Login Sessions
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
              Review devices signed into your wallet and revoke unfamiliar sessions immediately.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg">
              {(
                [
                  ['all', `All (${sessions.length})`],
                  ['active', `Active (${activeSessions.length})`],
                  ['revoked', 'Revoked'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSessionFilter(key)}
                  className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    sessionFilter === key
                      ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeSessions.length > 1 && (
              <button
                type="button"
                disabled={revokingBulk}
                onClick={async () => {
                  const olderIds = activeSessions.slice(1).map((s) => s.sessionId);
                  if (olderIds.length === 0) return;
                  setRevokingBulk(true);
                  try {
                    await onRevokeOtherSessions(olderIds);
                  } finally {
                    setRevokingBulk(false);
                  }
                }}
                className="inline-flex items-center justify-center min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-[#DC2626] border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {revokingBulk
                  ? 'Revoking...'
                  : `Revoke Other Active (${activeSessions.length - 1})`}
              </button>
            )}
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
            No login sessions match this filter.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Session Cards */}
            <div className="md:hidden space-y-3">
              {filteredSessions.map((session, idx) => {
                const parsed = parseUserAgentSummary(session.userAgent);
                const DeviceIcon = parsed.isMobile ? Smartphone : Laptop;
                const isLatestActive =
                  session.status === 'active' && idx === 0 && sessionFilter !== 'revoked';
                return (
                  <div
                    key={session.sessionId}
                    className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <DeviceIcon className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                            {parsed.browser} · {parsed.device}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                            {formatUtcTimestamp(
                              session.createdAt,
                              account?.timezone
                            )}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold capitalize shrink-0 ${
                          session.status === 'active'
                            ? 'text-[#16A34A]'
                            : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        {isLatestActive ? 'Current' : session.status}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#64748B] dark:text-slate-400 break-all">
                      {session.userAgent}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <span className="font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400 truncate">
                        {session.sessionId}
                      </span>
                      {session.status === 'active' ? (
                        <button
                          type="button"
                          disabled={revokingSessionId === session.sessionId}
                          onClick={async () => {
                            setRevokingSessionId(session.sessionId);
                            try {
                              await onRevokeSession(session.sessionId);
                            } finally {
                              setRevokingSessionId(null);
                            }
                          }}
                          className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-[#DC2626] border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg shrink-0"
                        >
                          {revokingSessionId === session.sessionId
                            ? 'Revoking...'
                            : 'Revoke'}
                        </button>
                      ) : (
                        <span className="text-xs text-[#64748B] dark:text-slate-500">
                          Revoked
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Data Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[#64748B] dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-semibold">Device & Browser</th>
                    <th className="py-2.5 pr-4 font-semibold">Session ID</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 font-semibold">Signed In</th>
                    <th className="py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredSessions.map((session, idx) => {
                    const parsed = parseUserAgentSummary(session.userAgent);
                    const DeviceIcon = parsed.isMobile ? Smartphone : Laptop;
                    const isLatestActive =
                      session.status === 'active' &&
                      idx === 0 &&
                      sessionFilter !== 'revoked';
                    return (
                      <tr
                        key={session.sessionId}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <DeviceIcon className="w-4 h-4 text-[#2563EB] shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0F172A] dark:text-white">
                                {parsed.browser} · {parsed.device}
                              </p>
                              <p className="text-[11px] text-[#64748B] dark:text-slate-400 max-w-sm truncate">
                                {session.userAgent}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                          {session.sessionId}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`font-semibold capitalize ${
                              session.status === 'active'
                                ? 'text-[#16A34A]'
                                : 'text-[#64748B] dark:text-slate-400'
                            }`}
                          >
                            {isLatestActive ? 'Current' : session.status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-[#64748B] dark:text-slate-400 whitespace-nowrap">
                          {formatUtcTimestamp(
                            session.createdAt,
                            account?.timezone
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {session.status === 'active' ? (
                            <button
                              type="button"
                              disabled={revokingSessionId === session.sessionId}
                              onClick={async () => {
                                setRevokingSessionId(session.sessionId);
                                try {
                                  await onRevokeSession(session.sessionId);
                                } finally {
                                  setRevokingSessionId(null);
                                }
                              }}
                              className="text-xs font-semibold text-[#DC2626] hover:underline disabled:opacity-60"
                            >
                              {revokingSessionId === session.sessionId
                                ? 'Revoking...'
                                : 'Revoke'}
                            </button>
                          ) : (
                            <span className="text-[#64748B] dark:text-slate-500">
                              Revoked
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
