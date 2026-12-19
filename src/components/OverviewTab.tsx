import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  CreditCard,
  Globe,
  KeyRound,
  LifeBuoy,
  Plus,
  Wallet,
} from 'lucide-react';
import { formatCentsToUSD, formatUtcTimestamp } from '../lib/format.ts';
import type {
  CentralWallet,
  NotificationItem,
  PaymentMethodConfig,
  PaymentRecord,
  PayNovaUser,
  TopUpRequest,
  WalletLedgerEntry,
} from '../types/paynova.ts';

type ActivityFilter = 'all' | 'credit' | 'debit';

interface OverviewTabProps {
  account: PayNovaUser | null;
  wallet: CentralWallet | null;
  userEmail: string;
  userRole: string;
  isAdmin: boolean;
  topUpRequests: TopUpRequest[];
  payments: PaymentRecord[];
  ledgerEntries: WalletLedgerEntry[];
  paymentMethods: PaymentMethodConfig[];
  notifications: NotificationItem[];
  activeOtpRequestsCount: number;
  activeSupportCount: number;
  pendingTopUpCount: number;
  onGoToAddMoney: () => void;
  onGoToOtp: () => void;
  onGoToTransactions: () => void;
  onGoToProfile: () => void;
  onGoToSupport: () => void;
  onGoToAdminWebsites: () => void;
  onMarkNotificationRead: (notificationId: string) => Promise<void>;
}

export function OverviewTab({
  account,
  wallet,
  userEmail,
  userRole,
  isAdmin,
  topUpRequests,
  payments,
  ledgerEntries,
  paymentMethods,
  notifications,
  activeOtpRequestsCount,
  activeSupportCount,
  pendingTopUpCount,
  onGoToAddMoney,
  onGoToOtp,
  onGoToTransactions,
  onGoToProfile,
  onGoToSupport,
  onGoToAdminWebsites,
  onMarkNotificationRead,
}: OverviewTabProps) {
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [markingAllRead, setMarkingAllRead] = useState(false);

  const approvedTopUpCount = useMemo(
    () => topUpRequests.filter((r) => r.status === 'approved').length,
    [topUpRequests]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead),
    [notifications]
  );

  const filteredLedgerEntries = useMemo(() => {
    if (activityFilter === 'credit') {
      return ledgerEntries.filter((entry) => entry.entryType === 'credit');
    }
    if (activityFilter === 'debit') {
      return ledgerEntries.filter((entry) => entry.entryType === 'debit');
    }
    return ledgerEntries;
  }, [activityFilter, ledgerEntries]);

  const walletStatusLabel = wallet?.status ?? 'active';
  const isWalletActive = walletStatusLabel === 'active';

  const handleMarkAllRead = async () => {
    if (unreadNotifications.length === 0 || markingAllRead) return;
    setMarkingAllRead(true);
    try {
      await Promise.all(
        unreadNotifications.map((n) => onMarkNotificationRead(n.notificationId))
      );
    } finally {
      setMarkingAllRead(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary Wallet Summary Surface */}
      <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 lg:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0 space-y-1.5">
            <div className="pt-1">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                {account?.fullName ? `${account.fullName} — Available Balance` : 'Available Balance'}
              </p>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mt-1">
                <h1 className="font-mono tabular-nums text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] dark:text-white">
                  {formatCentsToUSD(wallet?.availableBalanceMinor ?? 0)}
                </h1>
                <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                  Updated {formatUtcTimestamp(wallet?.updatedAt, account?.timezone)}
                </span>
              </div>
            </div>
          </div>

          {/* Clear Primary & Secondary Action Controls */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onGoToAddMoney}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add Money</span>
            </button>

            <button
              type="button"
              onClick={onGoToOtp}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span>OTP Requests</span>
              {activeOtpRequestsCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#2563EB] text-white">
                  {activeOtpRequestsCount}
                </span>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onGoToAdminWebsites}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="w-4 h-4 shrink-0" />
                <span>Add Website</span>
              </button>
            )}
          </div>
        </div>

        {/* Hairline-Separated Metric Bar */}
        <div className="border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-[#F8FAFC]/70 dark:bg-[#0B1120]/40">
          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Total Deposited
            </p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0F172A] dark:text-white">
              {formatCentsToUSD(wallet?.totalAddedMinor ?? 0)}
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
              {approvedTopUpCount} approved deposit{approvedTopUpCount === 1 ? '' : 's'}
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Total Payments
            </p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0F172A] dark:text-white">
              {formatCentsToUSD(wallet?.totalSpentMinor ?? 0)}
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
              {payments.length} completed order{payments.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Pending Deposits
            </p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0F172A] dark:text-white">
              {pendingTopUpCount}
            </p>
            <button
              type="button"
              onClick={onGoToAddMoney}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              {pendingTopUpCount > 0 ? 'Track review status' : 'Submit deposit'}
            </button>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Active OTP Requests
            </p>
            <p className="font-mono tabular-nums text-lg font-bold text-[#0F172A] dark:text-white">
              {activeOtpRequestsCount}
            </p>
            <button
              type="button"
              onClick={onGoToOtp}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              {activeOtpRequestsCount > 0 ? 'Authorize checkout' : 'Open OTP inbox'}
            </button>
          </div>
        </div>
      </section>

      {/* Actionable Pending OTP Notice (only visible when an external checkout awaits OTP) */}
      {activeOtpRequestsCount > 0 && (
        <div className="bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-900 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
              {activeOtpRequestsCount} external checkout request{activeOtpRequestsCount === 1 ? '' : 's'} waiting for your 6-digit OTP
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Copy the 1-minute code from OTP Requests and paste it on the merchant checkout page.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToOtp}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open OTP Requests</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Recent Ledger & Connected Original Websites */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {/* Recent Activity Section */}
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Recent Activity
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                  Latest credits and debits recorded on your USD ledger.
                </p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
                  {(
                    [
                      { key: 'all', label: 'All' },
                      { key: 'credit', label: 'Deposits' },
                      { key: 'debit', label: 'Payments' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActivityFilter(item.key)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        activityFilter === item.key
                          ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
                          : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onGoToTransactions}
                  className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
                >
                  View all
                </button>
              </div>
            </div>

            {filteredLedgerEntries.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-3">
                <Wallet className="w-7 h-7 text-[#64748B] dark:text-slate-500 mx-auto" />
                <div className="space-y-1 max-w-sm mx-auto">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                    {activityFilter === 'all'
                      ? 'No wallet transactions yet'
                      : `No ${activityFilter === 'credit' ? 'deposit' : 'payment'} entries yet`}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                    Once you fund your USD wallet or pay on a connected website, every entry appears here with an audit reference.
                  </p>
                </div>
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={onGoToAddMoney}
                    className="min-h-[38px] px-4 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Add Money
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Mobile List */}
                <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredLedgerEntries.slice(0, 6).map((entry) => (
                    <div key={entry.ledgerId} className="px-5 py-3.5 space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs font-semibold text-[#0F172A] dark:text-white line-clamp-2 min-w-0">
                          {entry.description}
                        </p>
                        <span
                          className={`font-mono tabular-nums text-xs font-bold shrink-0 ${
                            entry.entryType === 'credit'
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : 'text-[#0F172A] dark:text-white'
                          }`}
                        >
                          {entry.entryType === 'credit'
                            ? `+${formatCentsToUSD(entry.creditMinor)}`
                            : `-${formatCentsToUSD(entry.debitMinor)}`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                        <span className="truncate">{entry.transactionId}</span>
                        <span className="shrink-0">
                          Bal {formatCentsToUSD(entry.balanceAfterMinor)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-[#F8FAFC]/80 dark:bg-[#0B1120]/50 text-[#64748B] dark:text-slate-400">
                        <th className="py-3 pl-5 pr-3 font-semibold">Description</th>
                        <th className="py-3 px-3 font-semibold">Reference</th>
                        <th className="py-3 px-3 font-semibold">Type</th>
                        <th className="py-3 px-3 font-semibold text-right">Amount</th>
                        <th className="py-3 pl-3 pr-5 font-semibold text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredLedgerEntries.slice(0, 6).map((entry) => (
                        <tr
                          key={entry.ledgerId}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-3 pl-5 pr-3 text-[#0F172A] dark:text-slate-200 font-medium max-w-[240px] truncate">
                            {entry.description}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-[#64748B] dark:text-slate-400 whitespace-nowrap">
                            {entry.transactionId}
                          </td>
                          <td className="py-3 px-3 capitalize text-[#64748B] dark:text-slate-400 whitespace-nowrap">
                            {entry.entryType}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                              entry.entryType === 'credit'
                                ? 'text-[#16A34A] dark:text-emerald-400'
                                : 'text-[#0F172A] dark:text-white'
                            }`}
                          >
                            {entry.entryType === 'credit'
                              ? `+${formatCentsToUSD(entry.creditMinor)}`
                              : `-${formatCentsToUSD(entry.debitMinor)}`}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-[#64748B] dark:text-slate-400 whitespace-nowrap">
                            {formatCentsToUSD(entry.balanceAfterMinor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Right Column: Wallet Status & Notifications */}
        <div className="lg:col-span-4 space-y-6 min-w-0">
          {/* Wallet & Security Overview */}
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Wallet & Security
              </h2>
              <button
                type="button"
                onClick={onGoToProfile}
                className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Settings
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span className="text-[#64748B] dark:text-slate-400">
                  Email Status
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#16A34A] dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{account?.emailVerified !== false ? 'Verified' : 'Pending'}</span>
                </span>
              </div>

              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span className="text-[#64748B] dark:text-slate-400">
                  Deposit Methods
                </span>
                <button
                  type="button"
                  onClick={onGoToAddMoney}
                  className="font-semibold text-[#0F172A] dark:text-white hover:text-[#2563EB] tabular-nums"
                >
                  {paymentMethods.length} available
                </button>
              </div>

              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span className="text-[#64748B] dark:text-slate-400">
                  Support Desk
                </span>
                <button
                  type="button"
                  onClick={onGoToSupport}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                >
                  <LifeBuoy className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeSupportCount > 0
                      ? `${activeSupportCount} active ticket${activeSupportCount === 1 ? '' : 's'}`
                      : 'Open Support'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* Notifications Feed */}
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-4 h-4 text-[#64748B] dark:text-slate-400 shrink-0" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                  Notifications
                </h2>
                {unreadNotifications.length > 0 && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#2563EB]">
                    ({unreadNotifications.length})
                  </span>
                )}
              </div>

              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  disabled={markingAllRead}
                  onClick={handleMarkAllRead}
                  className="text-xs font-semibold text-[#2563EB] hover:underline disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {markingAllRead ? 'Clearing...' : 'Mark all read'}
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="px-5 py-6 text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                No notifications yet. Deposit approvals, OTP alerts, and payment confirmations appear here.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {notifications.slice(0, 4).map((n) => (
                  <div
                    key={n.notificationId}
                    className={`px-5 py-3.5 text-xs space-y-1 ${
                      n.isRead
                        ? ''
                        : 'bg-blue-50/40 dark:bg-blue-950/15'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#0F172A] dark:text-white truncate">
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead(n.notificationId)}
                          className="text-[11px] font-semibold text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="text-[#64748B] dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {n.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
