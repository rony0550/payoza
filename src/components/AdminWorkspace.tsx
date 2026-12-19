import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  ImagePlus,
  KeyRound,
  LifeBuoy,
  PlusCircle,
  Power,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  UserCog,
  Users,
  Webhook,
  X,
  XCircle,
} from 'lucide-react';
import {
  calculatePayableMinor,
  DEFAULT_WALLET_BALANCE_MINOR,
  formatCentsToUSD,
  formatPayableAmount,
  formatRatePerUsd,
  formatUtcTimestamp,
  getEffectiveMethodRate,
  parseUSDStringToCents,
} from '../lib/format.ts';
import { WebsiteLogo } from './WebsiteLogo.tsx';
import {
  getCategoryLabel,
  getStatusLabel,
  getStatusTextClass,
} from './SupportCenter.tsx';
import {
  fetchTicketMessages,
  sendSupportMessage,
  updateSupportTicketAdmin,
} from '../services/supportService.ts';
import type { AdminManagedUser } from '../services/accountService.ts';
import type {
  ConnectedWebsite,
  ExternalWebsiteSummary,
  PaymentMethodConfig,
  SupportedLanguage,
  SupportTicket,
  SupportTicketStatus,
  SystemConfigRecord,
  TopUpRequest,
  UserPrivateInfo,
  WalletStatus,
} from '../types/paynova.ts';

export type AdminTabKey =
  | 'admin-topups'
  | 'admin-users'
  | 'admin-methods'
  | 'admin-rates'
  | 'admin-websites'
  | 'admin-support'
  | 'admin-settings';

interface AdminWorkspaceProps {
  language: SupportedLanguage;
  activeAdminTab: AdminTabKey;
  currentAdminUid: string;
  timezone?: string;
  adminTopUps: TopUpRequest[];
  adminUsers: AdminManagedUser[];
  loadingAdminUsers: boolean;
  adminPaymentMethods: PaymentMethodConfig[];
  adminWebsites: ConnectedWebsite[];
  backendWebsites: ExternalWebsiteSummary[];
  adminSupportTickets: SupportTicket[];
  systemConfig?: SystemConfigRecord | null;
  onGoToAdminTab: (tab: AdminTabKey) => void;
  onRefreshSupportTickets: () => Promise<void>;
  onNotifyAdmin?: (toast: { type: 'success' | 'error'; text: string }) => void;
  // Top-up actions
  processingAdminId: string | null;
  rejectTargetId: string | null;
  rejectReason: string;
  onSetRejectTargetId: (id: string | null) => void;
  onSetRejectReason: (reason: string) => void;
  onAdminApprove: (requestId: string) => void;
  onAdminReject: (requestId: string) => void;
  onOpenProofPreview: (proofUrl: string) => void;
  onSyncDefaults: () => void;
  // Payment method & rate actions
  updatingMethodId: string | null;
  creatingMethod?: boolean;
  onUpdatePaymentMethod: (
    methodId: string,
    updates: {
      displayName?: string;
      accountNumber?: string;
      instructions?: string;
      isEnabled?: boolean;
      payableCurrency?: string;
      ratePerUsd?: number;
      minAmountMinor?: number;
      maxAmountMinor?: number;
    }
  ) => void;
  onCreatePaymentMethod?: (input: {
    code: string;
    displayName: string;
    accountNumber: string;
    accountTitle?: string;
    instructions: string;
    payableCurrency: string;
    ratePerUsd: number;
    minAmountMinor?: number;
    maxAmountMinor?: number;
  }) => Promise<void>;
  // Website integration states & actions
  extWebsiteId: string;
  extWebsiteName: string;
  extWebsiteDomain: string;
  extWebsiteDescription: string;
  extWebsiteLogoUrl: string;
  extWebsiteWebhookUrl: string;
  extWebsitePlansUrl: string;
  uploadingExtLogo: boolean;
  extDefaultService: string;
  extRequireApiKey: boolean;
  registeringExtSite: boolean;
  togglingWebsiteId: string | null;
  deletingWebsiteId: string | null;
  updatingLogoWebsiteId: string | null;
  updatingWebhookWebsiteId: string | null;
  testingWebhookWebsiteId: string | null;
  lastIssuedApiKey: { websiteId: string; apiKey: string } | null;
  lastIssuedWebhookSecret: { websiteId: string; webhookSecret: string } | null;
  selectedPromptSiteId: string;
  promptMode: 'webhook' | 'api' | 'redirect';
  generatedIntegrationPrompt: string;
  onSetExtWebsiteId: (val: string) => void;
  onSetExtWebsiteName: (val: string) => void;
  onSetExtWebsiteDomain: (val: string) => void;
  onSetExtWebsiteDescription: (val: string) => void;
  onSetExtWebsiteLogoUrl: (val: string) => void;
  onSetExtWebsiteWebhookUrl: (val: string) => void;
  onSetExtWebsitePlansUrl: (val: string) => void;
  onUploadExtWebsiteLogo: (file: File) => Promise<void>;
  onUpdateExistingWebsiteLogo: (
    websiteId: string,
    logoInput: { file?: File; logoUrl?: string }
  ) => Promise<void>;
  onUpdateExistingWebsiteWebhook: (
    websiteId: string,
    webhookUrl: string
  ) => Promise<void>;
  onRotateWebhookSecret: (websiteId: string) => Promise<void>;
  onTestWebhook: (websiteId: string) => Promise<void>;
  onSetExtDefaultService: (val: string) => void;
  onSetExtRequireApiKey: (val: boolean) => void;
  onRegisterExternalWebsite: (e: React.FormEvent) => void;
  onToggleWebsiteStatus: (
    websiteId: string,
    nextStatus: 'active' | 'disabled'
  ) => Promise<void>;
  onDeleteWebsite: (websiteId: string, websiteName: string) => Promise<void>;
  onSetSelectedPromptSiteId: (id: string) => void;
  onSetPromptMode: (mode: 'webhook' | 'api' | 'redirect') => void;
  // Settings states & actions
  defaultBalanceInput: string;
  applyDefaultToMyWallet: boolean;
  savingDefaultBalance: boolean;
  onSetDefaultBalanceInput: (val: string) => void;
  onSetApplyDefaultToMyWallet: (val: boolean) => void;
  onSaveDefaultBalance: () => void;
  // User management actions
  onRefreshUsers: () => void;
  onInspectUserPrivateInfo: (targetUid: string) => Promise<UserPrivateInfo | null>;
  onUpdateUserAccountStatus: (
    targetUid: string,
    newStatus: 'active' | 'suspended'
  ) => Promise<void>;
  onUpdateUserWalletStatus: (
    targetUid: string,
    newStatus: WalletStatus
  ) => Promise<void>;
  onAdjustUserWalletBalance: (
    targetUid: string,
    params: { direction: 'credit' | 'debit'; amountMinor: number; reason: string }
  ) => Promise<void>;
}

export function AdminWorkspace({
  language,
  activeAdminTab,
  currentAdminUid,
  timezone,
  adminTopUps,
  adminUsers,
  loadingAdminUsers,
  adminPaymentMethods,
  adminWebsites,
  backendWebsites,
  adminSupportTickets,
  systemConfig,
  onGoToAdminTab,
  onRefreshSupportTickets,
  onNotifyAdmin,
  processingAdminId,
  rejectTargetId,
  rejectReason,
  onSetRejectTargetId,
  onSetRejectReason,
  onAdminApprove,
  onAdminReject,
  onOpenProofPreview,
  onSyncDefaults,
  updatingMethodId,
  creatingMethod = false,
  onUpdatePaymentMethod,
  onCreatePaymentMethod,
  extWebsiteId,
  extWebsiteName,
  extWebsiteDomain,
  extWebsiteDescription,
  extWebsiteLogoUrl,
  extWebsiteWebhookUrl,
  extWebsitePlansUrl,
  uploadingExtLogo,
  extDefaultService,
  extRequireApiKey,
  registeringExtSite,
  togglingWebsiteId,
  deletingWebsiteId,
  updatingLogoWebsiteId,
  updatingWebhookWebsiteId,
  testingWebhookWebsiteId,
  lastIssuedApiKey,
  lastIssuedWebhookSecret,
  selectedPromptSiteId,
  promptMode,
  generatedIntegrationPrompt,
  onSetExtWebsiteId,
  onSetExtWebsiteName,
  onSetExtWebsiteDomain,
  onSetExtWebsiteDescription,
  onSetExtWebsiteLogoUrl,
  onSetExtWebsiteWebhookUrl,
  onSetExtWebsitePlansUrl,
  onUploadExtWebsiteLogo,
  onUpdateExistingWebsiteLogo,
  onUpdateExistingWebsiteWebhook,
  onRotateWebhookSecret,
  onTestWebhook,
  onSetExtDefaultService,
  onSetExtRequireApiKey,
  onRegisterExternalWebsite,
  onToggleWebsiteStatus,
  onDeleteWebsite,
  onSetSelectedPromptSiteId,
  onSetPromptMode,
  defaultBalanceInput,
  applyDefaultToMyWallet,
  savingDefaultBalance,
  onSetDefaultBalanceInput,
  onSetApplyDefaultToMyWallet,
  onSaveDefaultBalance,
  onRefreshUsers,
  onInspectUserPrivateInfo,
  onUpdateUserAccountStatus,
  onUpdateUserWalletStatus,
  onAdjustUserWalletBalance,
}: AdminWorkspaceProps) {
  const [websiteIdEditedManually, setWebsiteIdEditedManually] = useState(false);
  const [editingLogoSiteId, setEditingLogoSiteId] = useState<string | null>(null);
  const [editLogoUrlInput, setEditLogoUrlInput] = useState('');
  const [editingWebhookSiteId, setEditingWebhookSiteId] = useState<string | null>(
    null
  );
  const [editWebhookUrlInput, setEditWebhookUrlInput] = useState('');
  const [confirmDeleteSiteId, setConfirmDeleteSiteId] = useState<string | null>(
    null
  );
  const [topUpFilter, setTopUpFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [topUpSearch, setTopUpSearch] = useState('');
  const [userFilter, setUserFilter] = useState<
    'all' | 'active' | 'suspended' | 'admin'
  >('all');
  const [userSearch, setUserSearch] = useState('');
  const [managedUserUid, setManagedUserUid] = useState<string | null>(null);
  const [managedPrivateInfo, setManagedPrivateInfo] =
    useState<UserPrivateInfo | null>(null);
  const [loadingPrivateInfo, setLoadingPrivateInfo] = useState(false);
  const [savingUserAction, setSavingUserAction] = useState(false);
  const [adjustDirection, setAdjustDirection] = useState<'credit' | 'debit'>(
    'credit'
  );
  const [adjustAmountUsd, setAdjustAmountUsd] = useState('10.00');
  const [adjustReason, setAdjustReason] = useState('');
  const [userModalError, setUserModalError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedApiKey, setCopiedApiKey] = useState(false);
  const [copiedCredential, setCopiedCredential] = useState<
    'base_url' | 'website_id' | 'env' | string | null
  >(null);

  // USD Exchange Rates & Payment Method Creation states
  const [rateDrafts, setRateDrafts] = useState<
    Record<string, { payableCurrency: string; ratePerUsd: string }>
  >({});
  const [rateSimulatorUsd, setRateSimulatorUsd] = useState('25.00');
  const [showAddMethodForm, setShowAddMethodForm] = useState(false);
  const [newMethodName, setNewMethodName] = useState('');
  const [newMethodCode, setNewMethodCode] = useState('');
  const [newMethodAccount, setNewMethodAccount] = useState('');
  const [newMethodCurrency, setNewMethodCurrency] = useState('USD');
  const [newMethodRate, setNewMethodRate] = useState('1.00');
  const [newMethodMinUsd, setNewMethodMinUsd] = useState('1.00');
  const [newMethodMaxUsd, setNewMethodMaxUsd] = useState('5000.00');
  const [newMethodInstructions, setNewMethodInstructions] = useState('');

  useEffect(() => {
    setRateDrafts((prev) => {
      const next: Record<string, { payableCurrency: string; ratePerUsd: string }> = {};
      for (const m of adminPaymentMethods) {
        const eff = getEffectiveMethodRate(m);
        next[m.methodId] = {
          payableCurrency: eff.payableCurrency,
          ratePerUsd: String(eff.ratePerUsd),
        };
      }
      return Object.keys(next).length > 0 ? next : prev;
    });
  }, [adminPaymentMethods]);

  const payozaBaseUrl =
    typeof window !== 'undefined' ? window.location.origin : '';
  const activeWebsiteId =
    selectedPromptSiteId || adminWebsites[0]?.websiteId || '';
  const selectedBackendSite = backendWebsites.find(
    (w) => w.websiteId === activeWebsiteId
  );

  const copyWithFeedback = (key: string, text: string) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopiedCredential(key);
    window.setTimeout(() => {
      setCopiedCredential((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  // Admin Support Desk states
  const queryClient = useQueryClient();
  const [supportFilter, setSupportFilter] = useState<
    'all' | 'open' | 'waiting' | 'closed'
  >('all');
  const [supportSearch, setSupportSearch] = useState('');
  const [selectedSupportTicketId, setSelectedSupportTicketId] = useState<
    string | null
  >(null);
  const [adminSupportPane, setAdminSupportPane] = useState<'list' | 'thread'>(
    'list'
  );
  const [adminReplyBody, setAdminReplyBody] = useState('');
  const [adminReplyNextStatus, setAdminReplyNextStatus] =
    useState<SupportTicketStatus>('waiting_for_user');
  const [sendingAdminReply, setSendingAdminReply] = useState(false);
  const [updatingSupportStatus, setUpdatingSupportStatus] = useState(false);

  const openSupportCount = useMemo(
    () =>
      adminSupportTickets.filter(
        (tkt) =>
          tkt.status === 'open' ||
          tkt.status === 'in_progress' ||
          tkt.status === 'waiting_for_user'
      ).length,
    [adminSupportTickets]
  );

  const filteredSupportTickets = useMemo(() => {
    return adminSupportTickets.filter((tkt) => {
      if (
        supportFilter === 'open' &&
        tkt.status !== 'open' &&
        tkt.status !== 'in_progress'
      ) {
        return false;
      }
      if (supportFilter === 'waiting' && tkt.status !== 'waiting_for_user') {
        return false;
      }
      if (
        supportFilter === 'closed' &&
        tkt.status !== 'resolved' &&
        tkt.status !== 'closed'
      ) {
        return false;
      }
      if (supportSearch.trim()) {
        const q = supportSearch.toLowerCase();
        return (
          tkt.ticketId.toLowerCase().includes(q) ||
          tkt.subject.toLowerCase().includes(q) ||
          tkt.userId.toLowerCase().includes(q) ||
          tkt.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [adminSupportTickets, supportFilter, supportSearch]);

  useEffect(() => {
    if (
      filteredSupportTickets.length > 0 &&
      (!selectedSupportTicketId ||
        !filteredSupportTickets.some(
          (tkt) => tkt.ticketId === selectedSupportTicketId
        ))
    ) {
      setSelectedSupportTicketId(filteredSupportTickets[0].ticketId);
    } else if (filteredSupportTickets.length === 0) {
      setSelectedSupportTicketId(null);
    }
  }, [filteredSupportTickets, selectedSupportTicketId]);

  const selectedSupportTicket = useMemo(
    () =>
      adminSupportTickets.find(
        (tkt) => tkt.ticketId === selectedSupportTicketId
      ) ?? null,
    [adminSupportTickets, selectedSupportTicketId]
  );

  const {
    data: selectedTicketMessages = [],
    isLoading: loadingAdminMessages,
    refetch: refetchAdminMessages,
  } = useQuery({
    queryKey: ['ticket-messages', selectedSupportTicketId],
    queryFn: () => fetchTicketMessages(selectedSupportTicketId!),
    enabled:
      activeAdminTab === 'admin-support' && Boolean(selectedSupportTicketId),
  });

  const userNameMap = useMemo(
    () => new Map(adminUsers.map((entry) => [entry.user.uid, entry.user.fullName])),
    [adminUsers]
  );

  const userSummary = useMemo(() => {
    let active = 0;
    let suspended = 0;
    let totalBalanceMinor = 0;
    for (const item of adminUsers) {
      if (item.user.accountStatus === 'suspended') suspended += 1;
      else active += 1;
      if (item.wallet) totalBalanceMinor += item.wallet.availableBalanceMinor;
    }
    return {
      total: adminUsers.length,
      active,
      suspended,
      totalBalanceMinor,
    };
  }, [adminUsers]);

  const filteredUsers = useMemo(() => {
    return adminUsers.filter(({ user }) => {
      if (userFilter === 'active' && user.accountStatus !== 'active') return false;
      if (userFilter === 'suspended' && user.accountStatus !== 'suspended') {
        return false;
      }
      if (userFilter === 'admin' && user.role !== 'admin') return false;
      if (userSearch.trim()) {
        const q = userSearch.toLowerCase();
        return (
          user.fullName.toLowerCase().includes(q) ||
          user.uid.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [adminUsers, userFilter, userSearch]);

  const managedEntry = useMemo(
    () =>
      managedUserUid
        ? adminUsers.find((u) => u.user.uid === managedUserUid) ?? null
        : null,
    [adminUsers, managedUserUid]
  );

  const openManageUser = async (targetUid: string) => {
    setManagedUserUid(targetUid);
    setManagedPrivateInfo(null);
    setUserModalError(null);
    setAdjustReason('');
    setAdjustAmountUsd('10.00');
    setLoadingPrivateInfo(true);
    try {
      const info = await onInspectUserPrivateInfo(targetUid);
      setManagedPrivateInfo(info);
    } catch (err) {
      setUserModalError(
        err instanceof Error ? err.message : 'Unable to load contact info.'
      );
    } finally {
      setLoadingPrivateInfo(false);
    }
  };

  const pendingCount = useMemo(
    () =>
      adminTopUps.filter(
        (r) => r.status === 'pending' || r.status === 'under_review'
      ).length,
    [adminTopUps]
  );

  const filteredTopUps = useMemo(() => {
    return adminTopUps.filter((req) => {
      if (
        topUpFilter === 'pending' &&
        req.status !== 'pending' &&
        req.status !== 'under_review'
      ) {
        return false;
      }
      if (topUpFilter === 'approved' && req.status !== 'approved') return false;
      if (topUpFilter === 'rejected' && req.status !== 'rejected') return false;
      if (topUpSearch.trim()) {
        const q = topUpSearch.toLowerCase();
        return (
          req.requestId.toLowerCase().includes(q) ||
          req.userId.toLowerCase().includes(q) ||
          req.externalTransactionId.toLowerCase().includes(q) ||
          req.senderReference.toLowerCase().includes(q) ||
          req.paymentMethodCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [adminTopUps, topUpFilter, topUpSearch]);

  return (
    <div className="space-y-6">
      {/* ADMIN TOP-UP APPROVALS SECTION */}
      {activeAdminTab === 'admin-topups' && (
        <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white">
                Administrator Add Money Review Queue
              </h1>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
                Verify transaction IDs and payment proof before crediting customer USD wallets.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onGoToAdminTab('admin-websites')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add Own Website</span>
              </button>
              <button
                type="button"
                onClick={onSyncDefaults}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Payment Methods</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg overflow-x-auto max-w-full w-full sm:w-fit">
              {(
                [
                  ['all', `All (${adminTopUps.length})`],
                  ['pending', `Pending (${pendingCount})`],
                  ['approved', 'Approved'],
                  ['rejected', 'Rejected'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTopUpFilter(key)}
                  className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    topUpFilter === key
                      ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={topUpSearch}
              onChange={(e) => setTopUpSearch(e.target.value)}
              placeholder="Search user ID, txn ID, sender..."
              className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg w-full sm:w-72"
            />
          </div>

          {filteredTopUps.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-slate-400 py-8 text-center">
              No Add Money requests match this filter.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredTopUps.map((req) => (
                <div
                  key={req.requestId}
                  className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono text-base font-bold tabular-nums text-[#0F172A] dark:text-white">
                        {formatCentsToUSD(req.amountMinor)}
                      </span>
                      {typeof req.payableAmountMinor === 'number' &&
                        req.payableCurrency && (
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                            Payable:{' '}
                            {formatPayableAmount(
                              req.payableAmountMinor,
                              req.payableCurrency
                            )}
                            {typeof req.ratePerUsd === 'number'
                              ? ` (${formatRatePerUsd(
                                  req.ratePerUsd,
                                  req.payableCurrency
                                )})`
                              : ''}
                          </span>
                        )}
                      <span
                        className={`font-semibold capitalize ${
                          req.status === 'approved'
                            ? 'text-[#16A34A]'
                            : req.status === 'rejected'
                              ? 'text-[#DC2626]'
                              : 'text-[#F59E0B]'
                        }`}
                      >
                        {req.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="font-mono text-[#64748B] dark:text-slate-400 break-all">
                      {req.requestId} · User: {req.userId} ·{' '}
                      {formatUtcTimestamp(req.createdAt, timezone)}
                    </p>
                    <p className="text-[#64748B] dark:text-slate-400 break-words">
                      Method: {req.paymentMethodCode} · Sender:{' '}
                      {req.senderReference} · Txn:{' '}
                      <span className="font-mono break-all">{req.externalTransactionId}</span>
                    </p>
                    {req.note && (
                      <p className="text-[#64748B] dark:text-slate-400">
                        Note: {req.note}
                      </p>
                    )}
                    {req.proofUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenProofPreview(req.proofUrl!)}
                        className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 text-[#2563EB] font-semibold hover:underline pt-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Inspect Payment Proof</span>
                      </button>
                    )}
                  </div>

                  {(req.status === 'pending' || req.status === 'under_review') && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      {rejectTargetId === req.requestId ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => onSetRejectReason(e.target.value)}
                            placeholder="Rejection reason..."
                            className="flex-1 min-w-[160px] min-h-[42px] sm:min-h-0 px-3 py-1.5 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                          />
                          <button
                            type="button"
                            disabled={processingAdminId === req.requestId}
                            onClick={() => onAdminReject(req.requestId)}
                            className="min-h-[42px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg whitespace-nowrap"
                          >
                            Confirm Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSetRejectTargetId(null);
                              onSetRejectReason('');
                            }}
                            className="min-h-[42px] sm:min-h-0 text-xs text-[#64748B] px-2 py-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={processingAdminId === req.requestId}
                            onClick={() => onAdminApprove(req.requestId)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve & Credit</span>
                          </button>
                          <button
                            type="button"
                            disabled={processingAdminId === req.requestId}
                            onClick={() => onSetRejectTargetId(req.requestId)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-[#DC2626] border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ADMIN PAYMENT METHODS CONTROL */}
      {activeAdminTab === 'admin-methods' && (
        <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white">
                Payment Methods Control (bKash, Skrill, Neteller & Rizon)
              </h1>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                Control receiving numbers/emails, USD exchange rates, instructions, and active status for customer Add Money requests in real-time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onGoToAdminTab('admin-rates')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-lg whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>USD Exchange Rates</span>
              </button>
              {onCreatePaymentMethod && (
                <button
                  type="button"
                  onClick={() => setShowAddMethodForm((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>{showAddMethodForm ? 'Close Form' : 'Add Payment Method'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onSyncDefaults}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Defaults</span>
              </button>
            </div>
          </div>

          {showAddMethodForm && onCreatePaymentMethod && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const parsedRate = Number.parseFloat(newMethodRate);
                if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
                  onNotifyAdmin?.({
                    type: 'error',
                    text: 'Enter a valid exchange rate per $1 USD greater than 0.',
                  });
                  return;
                }
                const parsedMinUsd = Number.parseFloat(newMethodMinUsd);
                const parsedMaxUsd = Number.parseFloat(newMethodMaxUsd);
                const minAmountMinor = Math.round(
                  (Number.isFinite(parsedMinUsd) ? parsedMinUsd : 0) * 100
                );
                const maxAmountMinor = Math.round(
                  (Number.isFinite(parsedMaxUsd) ? parsedMaxUsd : 0) * 100
                );
                if (minAmountMinor < 0 || maxAmountMinor < minAmountMinor) {
                  onNotifyAdmin?.({
                    type: 'error',
                    text: 'Max USD must be greater than or equal to Min USD.',
                  });
                  return;
                }
                await onCreatePaymentMethod({
                  code: newMethodCode,
                  displayName: newMethodName,
                  accountNumber: newMethodAccount,
                  instructions: newMethodInstructions,
                  payableCurrency: newMethodCurrency,
                  ratePerUsd: parsedRate,
                  minAmountMinor,
                  maxAmountMinor,
                });
                setShowAddMethodForm(false);
                setNewMethodName('');
                setNewMethodCode('');
                setNewMethodAccount('');
                setNewMethodCurrency('USD');
                setNewMethodRate('1.00');
                setNewMethodMinUsd('1.00');
                setNewMethodMaxUsd('5000.00');
                setNewMethodInstructions('');
              }}
              className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-[#2563EB]/40 space-y-4 text-xs"
            >
              <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                Add Custom Payment Method
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Display Name</label>
                  <input
                    type="text"
                    required
                    value={newMethodName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewMethodName(val);
                      if (!newMethodCode) {
                        const auto = val
                          .trim()
                          .toUpperCase()
                          .replace(/[^A-Z0-9]+/g, '_')
                          .replace(/^_+|_+$/g, '')
                          .slice(0, 32);
                        if (auto) setNewMethodCode(auto);
                      }
                    }}
                    placeholder="e.g. Nagad Personal"
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Method Code</label>
                  <input
                    type="text"
                    required
                    value={newMethodCode}
                    onChange={(e) => setNewMethodCode(e.target.value.toUpperCase())}
                    placeholder="e.g. NAGAD_PERSONAL"
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Payable Currency</label>
                  <input
                    type="text"
                    required
                    value={newMethodCurrency}
                    onChange={(e) => setNewMethodCurrency(e.target.value.toUpperCase())}
                    placeholder="BDT or USD"
                    maxLength={10}
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 font-mono uppercase bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Rate per $1.00 USD</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    required
                    value={newMethodRate}
                    onChange={(e) => setNewMethodRate(e.target.value)}
                    placeholder="122 or 1.05"
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Receiving Number / Email / ID</label>
                  <input
                    type="text"
                    required
                    value={newMethodAccount}
                    onChange={(e) => setNewMethodAccount(e.target.value)}
                    placeholder="e.g. 01700000000 or pay@example.com"
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Instructions for Users</label>
                  <input
                    type="text"
                    required
                    value={newMethodInstructions}
                    onChange={(e) => setNewMethodInstructions(e.target.value)}
                    placeholder="Send funds to the account above and submit your TrxID."
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Min Add Amount (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={newMethodMinUsd}
                    onChange={(e) => setNewMethodMinUsd(e.target.value)}
                    placeholder="1.00"
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Max Add Amount (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={newMethodMaxUsd}
                    onChange={(e) => setNewMethodMaxUsd(e.target.value)}
                    placeholder="5000.00"
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creatingMethod}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-5 py-2 font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg"
                >
                  {creatingMethod ? 'Creating...' : 'Create Payment Method'}
                </button>
              </div>
            </form>
          )}

          <div className="grid md:grid-cols-2 gap-4 sm:gap-6">
            {adminPaymentMethods.map((m) => {
              const effRate = getEffectiveMethodRate(m);
              return (
                <div
                  key={m.methodId}
                  className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const displayName = (
                        form.elements.namedItem('displayName') as HTMLInputElement
                      ).value;
                      const accountNumber = (
                        form.elements.namedItem('accountNumber') as HTMLInputElement
                      ).value;
                      const payableCurrency = (
                        form.elements.namedItem('payableCurrency') as HTMLInputElement
                      ).value
                        .trim()
                        .toUpperCase();
                      const rawRate = Number.parseFloat(
                        (
                          form.elements.namedItem('ratePerUsd') as HTMLInputElement
                        ).value
                      );
                      const instructions = (
                        form.elements.namedItem(
                          'instructions'
                        ) as HTMLTextAreaElement
                      ).value;
                      const isEnabled = (
                        form.elements.namedItem('isEnabled') as HTMLInputElement
                      ).checked;
                      const rawMinUsd = Number.parseFloat(
                        (
                          form.elements.namedItem('minAmountUsd') as HTMLInputElement
                        ).value
                      );
                      const rawMaxUsd = Number.parseFloat(
                        (
                          form.elements.namedItem('maxAmountUsd') as HTMLInputElement
                        ).value
                      );
                      if (!Number.isFinite(rawRate) || rawRate <= 0) {
                        onNotifyAdmin?.({
                          type: 'error',
                          text: 'Rate per $1.00 USD must be greater than 0.',
                        });
                        return;
                      }
                      const minAmountMinor = Math.round(
                        (Number.isFinite(rawMinUsd) ? rawMinUsd : 0) * 100
                      );
                      const maxAmountMinor = Math.round(
                        (Number.isFinite(rawMaxUsd) ? rawMaxUsd : 0) * 100
                      );
                      if (minAmountMinor < 0 || maxAmountMinor < minAmountMinor) {
                        onNotifyAdmin?.({
                          type: 'error',
                          text: 'Max USD must be greater than or equal to Min USD.',
                        });
                        return;
                      }
                      onUpdatePaymentMethod(m.methodId, {
                        displayName,
                        accountNumber,
                        payableCurrency,
                        ratePerUsd: rawRate,
                        instructions,
                        isEnabled,
                        minAmountMinor,
                        maxAmountMinor,
                      });
                    }}
                    className="space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-sm text-[#0F172A] dark:text-white">
                          {m.displayName} ({m.code})
                        </span>
                        <p className="font-mono text-[11px] text-[#2563EB] mt-0.5">
                          {formatRatePerUsd(effRate.ratePerUsd, effRate.payableCurrency)}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 min-h-[36px] cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          name="isEnabled"
                          defaultChecked={m.isEnabled}
                          className="rounded border-slate-300"
                        />
                        <span className="font-semibold text-emerald-600">
                          Active
                        </span>
                      </label>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          name="displayName"
                          defaultValue={m.displayName}
                          required
                          className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">
                          {m.code === 'BKASH_PERSONAL'
                            ? 'bKash Personal Number'
                            : m.code === 'RIZON_USD'
                              ? 'Rizon Username'
                              : m.code === 'SKRILL_USD'
                                ? 'Skrill Email / Account'
                                : m.code === 'NETELLER_USD'
                                  ? 'Neteller Email / Account'
                                  : 'Account / Reference Number'}
                        </label>
                        <input
                          type="text"
                          name="accountNumber"
                          defaultValue={m.accountNumber}
                          required
                          className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">
                          Payable Currency
                        </label>
                        <input
                          type="text"
                          name="payableCurrency"
                          defaultValue={effRate.payableCurrency}
                          required
                          maxLength={10}
                          className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 font-mono uppercase bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">
                          Rate per $1.00 USD
                        </label>
                        <input
                          type="number"
                          name="ratePerUsd"
                          step="0.0001"
                          min="0.0001"
                          defaultValue={effRate.ratePerUsd}
                          required
                          className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">
                          Min Add Amount (USD)
                        </label>
                        <input
                          type="number"
                          name="minAmountUsd"
                          step="0.01"
                          min="0"
                          defaultValue={(m.minAmountMinor / 100).toFixed(2)}
                          required
                          className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">
                          Max Add Amount (USD)
                        </label>
                        <input
                          type="number"
                          name="maxAmountUsd"
                          step="0.01"
                          min="0"
                          defaultValue={(m.maxAmountMinor / 100).toFixed(2)}
                          required
                          className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">
                        Instructions for Users
                      </label>
                      <textarea
                        name="instructions"
                        rows={3}
                        defaultValue={m.instructions}
                        required
                        className="w-full p-2.5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs leading-relaxed"
                      />
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={updatingMethodId === m.methodId}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg"
                      >
                        {updatingMethodId === m.methodId
                          ? 'Saving...'
                          : `Update ${m.displayName}`}
                      </button>
                    </div>
                  </form>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ADMIN USD EXCHANGE & PAYMENT RATES */}
      {activeAdminTab === 'admin-rates' && (
        <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <ArrowLeftRight className="w-5 h-5 text-[#2563EB] shrink-0" />
                <span>USD Exchange & Payment Rates</span>
              </h1>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                Fix how much a customer must pay per $1.00 USD wallet credit for each gateway—such as the BDT rate for bKash in Bangladesh or the USD payable amount for Skrill, Neteller, and Rizon.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onGoToAdminTab('admin-methods')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <span>Edit Accounts & Methods</span>
              </button>
              <button
                type="button"
                onClick={onSyncDefaults}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Gateways</span>
              </button>
            </div>
          </div>

          {/* Live Simulator Bar */}
          {(() => {
            const simMinor = parseUSDStringToCents(rateSimulatorUsd) ?? 2500;
            return (
              <div className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                      Live Customer Payment Preview
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Test any USD deposit amount to verify exact payable totals shown to customers.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-32">
                      <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-xs font-mono text-[#64748B]">
                        $
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Test deposit USD amount"
                        value={rateSimulatorUsd}
                        onChange={(e) => setRateSimulatorUsd(e.target.value)}
                        className="w-full min-h-[38px] sm:min-h-0 pl-6 pr-2.5 py-1.5 text-base sm:text-xs font-mono font-semibold bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    {(['1.00', '10.00', '25.00', '50.00', '100.00'] as const).map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setRateSimulatorUsd(preset)}
                          className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors ${
                            rateSimulatorUsd.trim() === preset
                              ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] font-semibold'
                              : 'border-slate-200 dark:border-slate-700 text-[#64748B] dark:text-slate-300'
                          }`}
                        >
                          ${preset}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {adminPaymentMethods.map((m) => {
                    const draft = rateDrafts[m.methodId];
                    const eff = getEffectiveMethodRate(m);
                    const cur = (draft?.payableCurrency || eff.payableCurrency)
                      .trim()
                      .toUpperCase();
                    const parsedRate = Number.parseFloat(draft?.ratePerUsd ?? '');
                    const liveRate =
                      Number.isFinite(parsedRate) && parsedRate > 0
                        ? parsedRate
                        : eff.ratePerUsd;
                    const payableMinor = calculatePayableMinor(simMinor, liveRate);
                    return (
                      <div
                        key={m.methodId}
                        className="p-3 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0F172A] dark:text-white truncate">
                            {m.displayName}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              m.isEnabled ? 'text-[#16A34A]' : 'text-[#64748B]'
                            }`}
                          >
                            {m.isEnabled ? 'Active' : 'Off'}
                          </span>
                        </div>
                        <p className="font-mono text-sm font-bold tabular-nums text-[#2563EB]">
                          {formatPayableAmount(payableMinor, cur)}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                          for {formatCentsToUSD(simMinor)} ({formatRatePerUsd(liveRate, cur)})
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Per-Method Fixed Rate Controls */}
          <div className="grid md:grid-cols-2 gap-4 sm:gap-6">
            {adminPaymentMethods.map((m) => {
              const eff = getEffectiveMethodRate(m);
              const draft = rateDrafts[m.methodId] ?? {
                payableCurrency: eff.payableCurrency,
                ratePerUsd: String(eff.ratePerUsd),
              };
              const cur = (draft.payableCurrency || eff.payableCurrency)
                .trim()
                .toUpperCase();
              const parsedDraftRate = Number.parseFloat(draft.ratePerUsd);
              const effectivePreviewRate =
                Number.isFinite(parsedDraftRate) && parsedDraftRate > 0
                  ? parsedDraftRate
                  : eff.ratePerUsd;
              const simMinor = parseUSDStringToCents(rateSimulatorUsd) ?? 2500;
              const previewPayableMinor = calculatePayableMinor(
                simMinor,
                effectivePreviewRate
              );
              const oneUsdPayableMinor = calculatePayableMinor(
                100,
                effectivePreviewRate
              );
              const isDirty =
                cur !== eff.payableCurrency ||
                Math.abs(effectivePreviewRate - eff.ratePerUsd) > 0.00001;

              return (
                <form
                  key={m.methodId}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!/^[A-Z0-9]{2,10}$/.test(cur)) {
                      onNotifyAdmin?.({
                        type: 'error',
                        text: 'Currency code must be 2–10 uppercase letters (e.g. BDT, USD).',
                      });
                      return;
                    }
                    if (!Number.isFinite(parsedDraftRate) || parsedDraftRate <= 0) {
                      onNotifyAdmin?.({
                        type: 'error',
                        text: `Enter a valid rate per $1.00 USD for ${m.displayName}.`,
                      });
                      return;
                    }
                    onUpdatePaymentMethod(m.methodId, {
                      payableCurrency: cur,
                      ratePerUsd: parsedDraftRate,
                    });
                  }}
                  className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                        {m.displayName}
                      </h2>
                      <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                        {m.code} · {m.accountNumber || 'No account set'}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        m.isEnabled ? 'text-[#16A34A]' : 'text-[#64748B]'
                      }`}
                    >
                      {m.isEnabled ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">
                        Payment Currency
                      </label>
                      <select
                        value={
                          ['BDT', 'USD', 'EUR', 'GBP'].includes(cur) ? cur : 'CUSTOM'
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'CUSTOM') return;
                          setRateDrafts((prev) => ({
                            ...prev,
                            [m.methodId]: {
                              payableCurrency: val,
                              ratePerUsd: draft.ratePerUsd,
                            },
                          }));
                        }}
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs font-semibold"
                      >
                        <option value="BDT">BDT (Bangladeshi Taka)</option>
                        <option value="USD">USD (US Dollar)</option>
                        <option value="EUR">EUR (Euro)</option>
                        <option value="GBP">GBP (British Pound)</option>
                        {!['BDT', 'USD', 'EUR', 'GBP'].includes(cur) && (
                          <option value="CUSTOM">{cur}</option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">
                        {`1 USD = How much ${cur}?`}
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        max="1000000"
                        required
                        value={draft.ratePerUsd}
                        onChange={(e) =>
                          setRateDrafts((prev) => ({
                            ...prev,
                            [m.methodId]: {
                              payableCurrency: cur,
                              ratePerUsd: e.target.value,
                            },
                          }))
                        }
                        className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 font-mono font-bold bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg text-base sm:text-xs"
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">
                        Per $1.00 USD Credit
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#0F172A] dark:text-white">
                        {formatPayableAmount(oneUsdPayableMinor, cur)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">
                        For {formatCentsToUSD(simMinor)} Credit
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#2563EB]">
                        {formatPayableAmount(previewPayableMinor, cur)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                      {isDirty ? 'Unsaved rate change' : 'Saved & live for users'}
                    </span>
                    <button
                      type="submit"
                      disabled={updatingMethodId === m.methodId}
                      className="min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
                    >
                      {updatingMethodId === m.methodId
                        ? 'Saving Rate...'
                        : `Save ${m.displayName} Rate`}
                    </button>
                  </div>
                </form>
              );
            })}
          </div>
        </section>
      )}

      {/* ADMIN CONNECTED WEBSITES & INTEGRATION PROMPT */}
      {activeAdminTab === 'admin-websites' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                  <Globe className="w-5 h-5 text-[#2563EB] shrink-0" />
                  <span>Add &amp; Manage Original Websites</span>
                </h1>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                  Register and manage your real websites here. Active websites appear immediately on the dashboard Overview and Make Payment tabs for OTP checkout and wallet settlement.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                setWebsiteIdEditedManually(false);
                onRegisterExternalWebsite(e);
              }}
              className="p-4 sm:p-5 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                Add a New Website
              </p>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label
                    htmlFor="ext-site-name"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Website Name
                  </label>
                  <input
                    id="ext-site-name"
                    type="text"
                    required
                    value={extWebsiteName}
                    onChange={(e) => {
                      const val = e.target.value;
                      onSetExtWebsiteName(val);
                      if (!websiteIdEditedManually) {
                        const slug = val
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '_')
                          .replace(/^_+|_+$/g, '')
                          .slice(0, 48);
                        onSetExtWebsiteId(slug ? `site_${slug}` : '');
                      }
                    }}
                    placeholder="My SaaS Store"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ext-site-domain"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Website URL / Domain
                  </label>
                  <input
                    id="ext-site-domain"
                    type="text"
                    required
                    value={extWebsiteDomain}
                    onChange={(e) => onSetExtWebsiteDomain(e.target.value)}
                    placeholder="https://my-website.com"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ext-site-id"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Website ID (auto / custom)
                  </label>
                  <input
                    id="ext-site-id"
                    type="text"
                    required
                    value={extWebsiteId}
                    onChange={(e) => {
                      setWebsiteIdEditedManually(true);
                      onSetExtWebsiteId(e.target.value);
                    }}
                    placeholder="site_my_store"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ext-site-service"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Default Service Name
                  </label>
                  <input
                    id="ext-site-service"
                    type="text"
                    value={extDefaultService}
                    onChange={(e) => onSetExtDefaultService(e.target.value)}
                    placeholder="Order Checkout"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-6">
                  <label
                    htmlFor="ext-site-desc"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Short Description (optional)
                  </label>
                  <input
                    id="ext-site-desc"
                    type="text"
                    value={extWebsiteDescription}
                    onChange={(e) => onSetExtWebsiteDescription(e.target.value)}
                    placeholder="e.g. Official billing portal for my SaaS tools"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div className="md:col-span-6">
                  <label
                    htmlFor="ext-site-webhook"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Fulfillment Webhook URL (for direct Payoza auto-activation)
                  </label>
                  <input
                    id="ext-site-webhook"
                    type="url"
                    value={extWebsiteWebhookUrl}
                    onChange={(e) => onSetExtWebsiteWebhookUrl(e.target.value)}
                    placeholder="https://my-website.com/api/payoza/webhook"
                    className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ext-site-plans-url"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Plans API URL (optional — live plans on Make Payment)
                </label>
                <input
                  id="ext-site-plans-url"
                  type="url"
                  value={extWebsitePlansUrl}
                  onChange={(e) => onSetExtWebsitePlansUrl(e.target.value)}
                  placeholder="https://my-website.com/api/payoza/plans"
                  className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs font-mono bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1">
                  Payoza calls this public endpoint (GET) to show your real subscription plans &amp; credit packs when a user selects this website on Make Payment. Return JSON like{' '}
                  <span className="font-mono">{'{ "plans": [{ "name": "Pro", "amountUsd": "29.00" }] }'}</span>.
                </p>
              </div>

              <div>
                <label
                  htmlFor="ext-site-logo-url"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Website Logo (Upload or URL)
                </label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <WebsiteLogo
                    name={extWebsiteName || 'W'}
                    logoUrl={extWebsiteLogoUrl}
                    size="sm"
                  />
                  <input
                    id="ext-site-logo-url"
                    type="text"
                    value={extWebsiteLogoUrl}
                    onChange={(e) => onSetExtWebsiteLogoUrl(e.target.value)}
                    placeholder="https://example.com/logo.png"
                    className="flex-1 min-w-[150px] min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 py-2 text-xs font-semibold bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>{uploadingExtLogo ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingExtLogo}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void onUploadExtWebsiteLogo(f);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                  {extWebsiteLogoUrl && (
                    <button
                      type="button"
                      onClick={() => onSetExtWebsiteLogoUrl('')}
                      aria-label="Clear website logo"
                      className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 text-[#64748B] hover:text-[#DC2626] rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <label
                  htmlFor="ext-require-key"
                  className="inline-flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 cursor-pointer"
                >
                  <input
                    id="ext-require-key"
                    type="checkbox"
                    checked={extRequireApiKey}
                    onChange={(e) => onSetExtRequireApiKey(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600"
                  />
                  <span>
                    Require <span className="font-mono">X-Payoza-Key</span> header (recommended for server-to-server calls)
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={registeringExtSite}
                  className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>
                    {registeringExtSite ? 'Adding Website...' : 'Add My Website'}
                  </span>
                </button>
              </div>
            </form>

            {(lastIssuedApiKey || lastIssuedWebhookSecret) && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-3">
                {lastIssuedWebhookSecret && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#16A34A]">
                        Webhook Signing Secret ({lastIssuedWebhookSecret.websiteId}) — copy into your site&apos;s PAYOZA_WEBHOOK_SECRET
                      </p>
                      <p className="font-mono text-[#0F172A] dark:text-slate-200 mt-0.5 break-all">
                        {lastIssuedWebhookSecret.webhookSecret}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyWithFeedback(
                          'issued_whsec',
                          lastIssuedWebhookSecret.webhookSecret
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {copiedCredential === 'issued_whsec'
                          ? 'Copied Secret'
                          : 'Copy Secret'}
                      </span>
                    </button>
                  </div>
                )}

                {lastIssuedApiKey && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs pt-2 border-t border-emerald-200/70 dark:border-emerald-900/60">
                    <div className="min-w-0">
                      <p className="font-bold text-[#16A34A]">
                        Checkout API Key ({lastIssuedApiKey.websiteId})
                      </p>
                      <p className="font-mono text-[#0F172A] dark:text-slate-200 mt-0.5 break-all">
                        {lastIssuedApiKey.apiKey}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(lastIssuedApiKey.apiKey);
                        setCopiedApiKey(true);
                        window.setTimeout(() => setCopiedApiKey(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedApiKey ? 'Copied Key' : 'Copy API Key'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Registered Websites List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  {`My Registered Websites (${adminWebsites.length})`}
                </h2>
              </div>

              {adminWebsites.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 text-center text-xs text-[#64748B] dark:text-slate-400">
                  No websites added yet. Use the form above to add your first website.
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-3">
                  {adminWebsites.map((site) => {
                    const isActive = site.status === 'active';
                    const isBusy = togglingWebsiteId === site.websiteId;
                    const isSelectedPrompt = selectedPromptSiteId === site.websiteId;
                    return (
                      <div
                        key={site.websiteId}
                        className={`p-4 rounded-xl border text-xs flex flex-col justify-between gap-3 ${
                          isSelectedPrompt
                            ? 'bg-blue-50/40 dark:bg-blue-950/20 border-[#2563EB]'
                            : 'bg-[#F8FAFC] dark:bg-[#0B1120] border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <WebsiteLogo
                            name={site.name}
                            logoUrl={site.logoUrl}
                            size="md"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                                {site.name}
                              </span>
                              <span
                                className={`font-semibold capitalize shrink-0 ${
                                  isActive ? 'text-[#16A34A]' : 'text-[#64748B]'
                                }`}
                              >
                                {site.status}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                              <span className="break-all">{site.websiteId}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyWithFeedback(
                                    `card_${site.websiteId}`,
                                    site.websiteId
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-sans font-semibold shrink-0"
                              >
                                {copiedCredential === `card_${site.websiteId}` ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy ID</span>
                                  </>
                                )}
                              </button>
                              <span aria-hidden="true">·</span>
                              <span className="break-all">{site.domain}</span>
                            </div>
                            <p className="text-[#64748B] dark:text-slate-400 line-clamp-2">
                              {site.description}
                            </p>
                            {(() => {
                              const bSite = backendWebsites.find(
                                (bw) => bw.websiteId === site.websiteId
                              );
                              const activeWhUrl = bSite?.webhookUrl || site.webhookUrl;
                              const activePlansUrl = bSite?.plansUrl;
                              return (
                                <>
                                  <p className="font-mono text-[11px] truncate pt-0.5">
                                    {activeWhUrl ? (
                                      <span className="text-[#16A34A] dark:text-emerald-400">
                                        Webhook: {activeWhUrl}
                                      </span>
                                    ) : (
                                      <span className="text-[#64748B] dark:text-slate-500">
                                        Webhook URL not configured
                                      </span>
                                    )}
                                  </p>
                                  <p className="font-mono text-[11px] truncate">
                                    {activePlansUrl ? (
                                      <span className="text-[#2563EB]">
                                        Plans API: {activePlansUrl}
                                      </span>
                                    ) : (
                                      <span className="text-[#64748B] dark:text-slate-500">
                                        Plans API not configured (demo plans shown)
                                      </span>
                                    )}
                                  </p>
                                </>
                              );
                            })()}
                          </div>
                        </div>

                        {editingWebhookSiteId === site.websiteId && (
                          <div className="p-3 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 space-y-2.5">
                            <p className="text-[11px] font-semibold text-[#0F172A] dark:text-white">
                              Auto-Activation Webhook URL &amp; Secret
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="url"
                                value={editWebhookUrlInput}
                                onChange={(e) => setEditWebhookUrlInput(e.target.value)}
                                placeholder="https://my-website.com/api/payoza/webhook"
                                className="flex-1 min-w-[180px] min-h-[40px] sm:min-h-0 px-2.5 py-1.5 font-mono text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-md"
                              />
                              <button
                                type="button"
                                disabled={updatingWebhookWebsiteId === site.websiteId}
                                onClick={() =>
                                  void onUpdateExistingWebsiteWebhook(
                                    site.websiteId,
                                    editWebhookUrlInput
                                  ).then(() => setEditingWebhookSiteId(null))
                                }
                                className="min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap disabled:opacity-60"
                              >
                                {updatingWebhookWebsiteId === site.websiteId
                                  ? 'Saving...'
                                  : 'Save URL'}
                              </button>
                              <button
                                type="button"
                                disabled={testingWebhookWebsiteId === site.websiteId}
                                onClick={() => void onTestWebhook(site.websiteId)}
                                className="min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-[#16A34A] border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-md whitespace-nowrap disabled:opacity-60"
                              >
                                {testingWebhookWebsiteId === site.websiteId
                                  ? 'Pinging...'
                                  : 'Test Ping'}
                              </button>
                              <button
                                type="button"
                                disabled={updatingWebhookWebsiteId === site.websiteId}
                                onClick={() => void onRotateWebhookSecret(site.websiteId)}
                                className="min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] rounded-md whitespace-nowrap disabled:opacity-60"
                              >
                                Rotate Secret
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingWebhookSiteId(null)}
                                className="min-h-[38px] sm:min-h-0 px-2 py-1.5 text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                              >
                                Close
                              </button>
                            </div>
                          </div>
                        )}

                        {editingLogoSiteId === site.websiteId && (
                          <div className="p-3 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 space-y-2">
                            <p className="text-[11px] font-semibold text-[#0F172A] dark:text-white">
                              Update Website Logo
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editLogoUrlInput}
                                onChange={(e) => setEditLogoUrlInput(e.target.value)}
                                placeholder="https://example.com/logo.png"
                                className="flex-1 min-w-[160px] min-h-[40px] sm:min-h-0 px-2.5 py-1.5 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-md"
                              />
                              <label className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] rounded-md cursor-pointer whitespace-nowrap">
                                <Upload className="w-3 h-3 text-[#2563EB]" />
                                <span>Upload</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  disabled={updatingLogoWebsiteId === site.websiteId}
                                  className="sr-only"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      void onUpdateExistingWebsiteLogo(
                                        site.websiteId,
                                        { file: f }
                                      ).then(() => setEditingLogoSiteId(null));
                                    }
                                    e.currentTarget.value = '';
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                disabled={updatingLogoWebsiteId === site.websiteId}
                                onClick={() =>
                                  void onUpdateExistingWebsiteLogo(
                                    site.websiteId,
                                    { logoUrl: editLogoUrlInput }
                                  ).then(() => setEditingLogoSiteId(null))
                                }
                                className="min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap disabled:opacity-60"
                              >
                                {updatingLogoWebsiteId === site.websiteId
                                  ? '...'
                                  : 'Save'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingLogoSiteId(null)}
                                className="min-h-[38px] sm:min-h-0 px-2 py-1.5 text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => onSetSelectedPromptSiteId(site.websiteId)}
                            className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 font-semibold rounded-lg border whitespace-nowrap ${
                              isSelectedPrompt
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-200'
                            }`}
                          >
                            {isSelectedPrompt ? 'Guide Selected' : 'Integration Guide'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (editingWebhookSiteId === site.websiteId) {
                                setEditingWebhookSiteId(null);
                              } else {
                                const bSite = backendWebsites.find(
                                  (bw) => bw.websiteId === site.websiteId
                                );
                                setEditingWebhookSiteId(site.websiteId);
                                setEditWebhookUrlInput(
                                  bSite?.webhookUrl ?? site.webhookUrl ?? ''
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 font-semibold rounded-lg border bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-200 hover:border-[#2563EB] whitespace-nowrap"
                          >
                            <Webhook className="w-3 h-3 text-[#2563EB]" />
                            <span>Webhook</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (editingLogoSiteId === site.websiteId) {
                                setEditingLogoSiteId(null);
                              } else {
                                setEditingLogoSiteId(site.websiteId);
                                setEditLogoUrlInput(site.logoUrl ?? '');
                              }
                            }}
                            className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 font-semibold rounded-lg border bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-200 hover:border-[#2563EB] whitespace-nowrap"
                          >
                            <ImagePlus className="w-3 h-3 text-[#2563EB]" />
                            <span>Logo</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy || deletingWebsiteId === site.websiteId}
                            onClick={() =>
                              void onToggleWebsiteStatus(
                                site.websiteId,
                                isActive ? 'disabled' : 'active'
                              )
                            }
                            className={`inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 font-semibold rounded-lg border whitespace-nowrap disabled:opacity-60 ${
                              isActive
                                ? 'border-amber-200 dark:border-amber-900 text-[#B45309] dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                : 'border-emerald-200 dark:border-emerald-900 text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            <span>
                              {isBusy ? '...' : isActive ? 'Disable' : 'Enable'}
                            </span>
                          </button>

                          {confirmDeleteSiteId === site.websiteId ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingWebsiteId === site.websiteId}
                                onClick={() =>
                                  void onDeleteWebsite(
                                    site.websiteId,
                                    site.name
                                  ).finally(() => setConfirmDeleteSiteId(null))
                                }
                                className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 font-semibold rounded-lg bg-[#DC2626] hover:bg-red-700 text-white whitespace-nowrap disabled:opacity-60"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>
                                  {deletingWebsiteId === site.websiteId
                                    ? 'Deleting...'
                                    : 'Confirm Delete'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingWebsiteId === site.websiteId}
                                onClick={() => setConfirmDeleteSiteId(null)}
                                className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 font-semibold text-[#64748B] hover:text-[#0F172A] dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 whitespace-nowrap"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy || deletingWebsiteId === site.websiteId}
                              onClick={() => setConfirmDeleteSiteId(site.websiteId)}
                              className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 font-semibold rounded-lg border border-red-200 dark:border-red-900 text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap disabled:opacity-60"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}

                          {isActive && /^https?:\/\//i.test(site.domain) && (
                            <a
                              href={site.domain}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-1.5 font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                            >
                              <span>Visit Site</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* PAYOZA_BASE_URL & PAYOZA_WEBSITE_ID CREDENTIALS */}
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span>Environment Credentials (PAYOZA_BASE_URL &amp; PAYOZA_WEBSITE_ID)</span>
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                  Copy these exact values into your connected website&apos;s environment variables or API configuration.
                </p>
              </div>

              <button
                type="button"
                disabled={!activeWebsiteId}
                onClick={() => {
                  const envLines = [
                    `PAYOZA_BASE_URL=${payozaBaseUrl}`,
                    `PAYOZA_WEBSITE_ID=${activeWebsiteId}`,
                  ];
                  if (lastIssuedWebhookSecret?.websiteId === activeWebsiteId) {
                    envLines.push(
                      `PAYOZA_WEBHOOK_SECRET=${lastIssuedWebhookSecret.webhookSecret}`
                    );
                  }
                  if (lastIssuedApiKey?.websiteId === activeWebsiteId) {
                    envLines.push(`PAYOZA_API_KEY=${lastIssuedApiKey.apiKey}`);
                  }
                  copyWithFeedback('env', envLines.join('\n'));
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
              >
                {copiedCredential === 'env' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied .env Snippet</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy .env Variables</span>
                  </>
                )}
              </button>
            </div>

            {adminWebsites.length > 0 && (
              <div className="max-w-sm">
                <label
                  htmlFor="admin-cred-site-select"
                  className="block text-xs font-semibold mb-1.5 text-[#0F172A] dark:text-slate-200"
                >
                  Select Website for PAYOZA_WEBSITE_ID
                </label>
                <select
                  id="admin-cred-site-select"
                  value={activeWebsiteId}
                  onChange={(e) => onSetSelectedPromptSiteId(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[42px] px-3 py-2 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {adminWebsites.map((site) => (
                    <option key={site.websiteId} value={site.websiteId}>
                      {site.name} ({site.websiteId})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-white">
                    PAYOZA_BASE_URL
                  </span>
                  <button
                    type="button"
                    onClick={() => copyWithFeedback('base_url', payozaBaseUrl)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline shrink-0"
                  >
                    {copiedCredential === 'base_url' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-xs text-[#64748B] dark:text-slate-300 break-all select-all">
                  {payozaBaseUrl || 'Unavailable outside browser context'}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-white">
                    PAYOZA_WEBSITE_ID
                  </span>
                  <button
                    type="button"
                    disabled={!activeWebsiteId}
                    onClick={() =>
                      copyWithFeedback('website_id', activeWebsiteId)
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline disabled:opacity-50 shrink-0"
                  >
                    {copiedCredential === 'website_id' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-xs text-[#64748B] dark:text-slate-300 break-all select-all">
                  {activeWebsiteId || 'Add a website above to generate its Website ID'}
                </p>
                {selectedBackendSite?.requireApiKey && (
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    API key header required:{' '}
                    <span className="font-mono">
                      X-Payoza-Key
                      {selectedBackendSite.apiKeyPrefix
                        ? ` (${selectedBackendSite.apiKeyPrefix})`
                        : ''}
                    </span>
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-white">
                    PAYOZA_WEBHOOK_SECRET
                  </span>
                  {activeWebsiteId && (
                    <button
                      type="button"
                      onClick={() => void onRotateWebhookSecret(activeWebsiteId)}
                      className="text-xs font-semibold text-[#2563EB] hover:underline shrink-0"
                    >
                      Rotate
                    </button>
                  )}
                </div>
                <p className="font-mono text-xs text-[#64748B] dark:text-slate-300 break-all">
                  {lastIssuedWebhookSecret?.websiteId === activeWebsiteId
                    ? lastIssuedWebhookSecret.webhookSecret
                    : selectedBackendSite?.webhookSecretPrefix ||
                      'Click Rotate to reveal secret'}
                </p>
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Website Connection Guide &amp; Integration Prompt
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5 break-all">
                  {selectedPromptSiteId
                    ? `Selected Website ID: ${selectedPromptSiteId}`
                    : 'Add or select a website above to generate its webhook auto-activation or OTP checkout integration prompt.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSetPromptMode('webhook')}
                  className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    promptMode === 'webhook'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-[#64748B]'
                  }`}
                >
                  Wallet Auto-Activation (Webhook)
                </button>
                <button
                  type="button"
                  onClick={() => onSetPromptMode('api')}
                  className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    promptMode === 'api'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-[#64748B]'
                  }`}
                >
                  OTP Checkout API
                </button>
                <button
                  type="button"
                  onClick={() => onSetPromptMode('redirect')}
                  className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    promptMode === 'redirect'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 text-[#64748B]'
                  }`}
                >
                  Hosted Redirect Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(generatedIntegrationPrompt);
                    setCopiedPrompt(true);
                    window.setTimeout(() => setCopiedPrompt(false), 2000);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-emerald-700 rounded-lg whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedPrompt ? 'Prompt Copied!' : 'Copy Integration Prompt'}</span>
                </button>
              </div>
            </div>

            {promptMode === 'webhook' && (
              <div className="grid sm:grid-cols-3 gap-3 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    1. Add Webhook on Your Site
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    Copy the prompt below into your target website project to expose <span className="font-mono">/api/payoza/webhook</span>.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    2. Save URL &amp; Test Ping
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    Click <span className="font-semibold">Webhook</span> on your website card above, save the URL, and click <span className="font-semibold">Test Ping</span>.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    3. Instant Auto-Activation
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    When a customer pays in Payoza (wallet pay or OTP checkout), Payoza signs &amp; dispatches the activation event immediately.
                  </p>
                </div>
              </div>
            )}

            {promptMode === 'api' && (
              <div className="grid sm:grid-cols-3 gap-3 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    1. Copy Website ID &amp; API Key
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    Select your website above — its Website ID is filled in automatically. If{' '}
                    <span className="font-mono">X-Payoza-Key</span> is required, copy the{' '}
                    <span className="font-semibold">Checkout API Key</span> (shown once) into your
                    server environment.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    2. Paste the Prompt in Your Project
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    Paste the prompt below into your website codebase so your backend exposes{' '}
                    <span className="font-mono">create → OTP → verify-otp</span>.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    3. Verify = Instant Settle
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    Verifying the OTP debits the customer's wallet AND fires the signed{' '}
                    <span className="font-mono">payment.succeeded</span> webhook — unlock the order on{' '}
                    <span className="font-mono">settled: true</span>.
                  </p>
                </div>
              </div>
            )}

            {promptMode === 'redirect' && (
              <div className="grid sm:grid-cols-3 gap-3 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-lg p-3.5">
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    1. Create Request Server-Side
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    POST <span className="font-mono">/api/v1/checkout/requests</span> with your Website
                    ID, customer email, amount and order ID.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    2. Send Customer to Payoza
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    Open the Payoza OTP Requests tab so the customer copies their 1-minute 6-digit OTP
                    and pastes it back on your page.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#0F172A] dark:text-white">
                    3. Verify = Instant Settle
                  </p>
                  <p className="text-[#64748B] dark:text-slate-400 mt-0.5">
                    Submit the OTP to <span className="font-mono">/verify-otp</span> — a{' '}
                    <span className="font-mono">settled: true</span> response (or the webhook) means the
                    order is fully paid.
                  </p>
                </div>
              </div>
            )}

            <textarea
              readOnly
              rows={18}
              value={generatedIntegrationPrompt}
              className="w-full p-3 text-xs font-mono leading-relaxed bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg text-[#0F172A] dark:text-slate-200"
            />
          </section>
        </div>
      )}

      {/* ADMIN WALLET & PLATFORM SETTINGS */}
      {activeAdminTab === 'admin-settings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Pending Top-Up Reviews
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#F59E0B] mt-2">
                {pendingCount}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Enabled Payment Methods
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A] dark:text-white mt-2">
                {adminPaymentMethods.filter((m) => m.isEnabled).length} /{' '}
                {adminPaymentMethods.length}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  My Connected Websites
                </p>
                <p className="font-mono tabular-nums text-2xl font-bold text-[#2563EB] mt-2">
                  {adminWebsites.filter((w) => w.status === 'active').length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onGoToAdminTab('admin-websites')}
                className="inline-flex items-center justify-center gap-1 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add Site</span>
              </button>
            </div>
          </div>

          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white">
                  Default Initial Wallet Balance (USD)
                </h1>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
                  Current default for new accounts:{' '}
                  <span className="font-mono font-semibold text-[#0F172A] dark:text-white">
                    {formatCentsToUSD(
                      typeof systemConfig?.defaultWalletBalanceMinor === 'number'
                        ? systemConfig.defaultWalletBalanceMinor
                        : DEFAULT_WALLET_BALANCE_MINOR
                    )}
                  </span>
                  . Change this anytime as needed.
                </p>
              </div>
              <button
                type="button"
                onClick={onSyncDefaults}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Payment Methods</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-4 pt-1">
              <div className="w-full sm:w-56">
                <label
                  htmlFor="admin-default-balance"
                  className="block text-xs font-semibold mb-1.5"
                >
                  Default Balance (USD)
                </label>
                <input
                  id="admin-default-balance"
                  type="text"
                  inputMode="decimal"
                  value={defaultBalanceInput}
                  onChange={(e) => onSetDefaultBalanceInput(e.target.value)}
                  placeholder="1000.00"
                  className="w-full min-h-[44px] sm:min-h-0 px-3.5 py-2 text-base sm:text-sm font-mono tabular-nums bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyDefaultToMyWallet}
                  onChange={(e) =>
                    onSetApplyDefaultToMyWallet(e.target.checked)
                  }
                  className="rounded border-slate-300 dark:border-slate-600"
                />
                <span>Also set my admin wallet balance to this amount</span>
              </label>

              <button
                type="button"
                disabled={savingDefaultBalance}
                onClick={onSaveDefaultBalance}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                {savingDefaultBalance ? 'Saving...' : 'Save Default Balance'}
              </button>
            </div>
          </section>
        </div>
      )}
      {/* ADMIN USER MANAGEMENT */}
      {activeAdminTab === 'admin-users' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Total Accounts
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0F172A] dark:text-white mt-2">
                {userSummary.total}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Active Users
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#16A34A] mt-2">
                {userSummary.active}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Suspended Accounts
              </p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#DC2626] mt-2">
                {userSummary.suspended}
              </p>
            </div>
            <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Total Wallet Balances
              </p>
              <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#2563EB] mt-2">
                {formatCentsToUSD(userSummary.totalBalanceMinor)}
              </p>
            </div>
          </div>

          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#2563EB] shrink-0" />
                  <span>User & Wallet Management</span>
                </h1>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
                  Inspect customer accounts, toggle account or wallet status, and perform audited USD wallet credit/debit adjustments.
                </p>
              </div>
              <button
                type="button"
                onClick={onRefreshUsers}
                disabled={loadingAdminUsers}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingAdminUsers ? 'animate-spin' : ''}`}
                />
                <span>Refresh Users</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg overflow-x-auto max-w-full w-full sm:w-fit">
                {(
                  [
                    ['all', `All (${adminUsers.length})`],
                    ['active', `Active (${userSummary.active})`],
                    ['suspended', `Suspended (${userSummary.suspended})`],
                    ['admin', 'Admins'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setUserFilter(key)}
                    className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      userFilter === key
                        ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm'
                        : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search customer name or UID..."
                className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg w-full sm:w-72"
              />
            </div>

            {loadingAdminUsers && adminUsers.length === 0 ? (
              <p className="text-sm text-[#64748B] dark:text-slate-400 py-8 text-center">
                Loading customer accounts...
              </p>
            ) : filteredUsers.length === 0 ? (
              <p className="text-sm text-[#64748B] dark:text-slate-400 py-8 text-center">
                No customer accounts match this filter.
              </p>
            ) : (
              <>
                <div className="md:hidden space-y-3">
                  {filteredUsers.map(({ user, wallet }) => (
                    <div
                      key={user.uid}
                      className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#0F172A] dark:text-white truncate">
                            {user.fullName}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400 break-all mt-0.5">
                            {user.uid}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-sm font-bold text-[#0F172A] dark:text-white shrink-0">
                          {wallet
                            ? formatCentsToUSD(wallet.availableBalanceMinor)
                            : '$0.00'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                        <span
                          className={`capitalize font-semibold ${
                            user.role === 'admin'
                              ? 'text-[#2563EB]'
                              : 'text-[#64748B] dark:text-slate-300'
                          }`}
                        >
                          Role: {user.role}
                        </span>
                        <span
                          className={`capitalize font-semibold ${
                            user.accountStatus === 'active'
                              ? 'text-[#16A34A]'
                              : 'text-[#DC2626]'
                          }`}
                        >
                          Account: {user.accountStatus}
                        </span>
                        <span
                          className={`capitalize font-semibold ${
                            wallet?.status === 'active'
                              ? 'text-[#16A34A]'
                              : wallet?.status === 'restricted'
                                ? 'text-[#F59E0B]'
                                : 'text-[#DC2626]'
                          }`}
                        >
                          Wallet: {wallet?.status ?? 'missing'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-slate-400">
                          {formatUtcTimestamp(user.createdAt, timezone)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void openManageUser(user.uid)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-lg whitespace-nowrap shrink-0"
                        >
                          <UserCog className="w-3.5 h-3.5" />
                          <span>Manage</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[#64748B] dark:text-slate-400">
                        <th className="py-3 pr-4 font-semibold">User</th>
                        <th className="py-3 pr-4 font-semibold">Role</th>
                        <th className="py-3 pr-4 font-semibold">Account</th>
                        <th className="py-3 pr-4 font-semibold text-right">
                          USD Balance
                        </th>
                        <th className="py-3 pr-4 font-semibold">Wallet</th>
                        <th className="py-3 pr-4 font-semibold">Joined</th>
                        <th className="py-3 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {filteredUsers.map(({ user, wallet }) => (
                        <tr key={user.uid}>
                          <td className="py-3.5 pr-4">
                            <p className="font-semibold text-[#0F172A] dark:text-white">
                              {user.fullName}
                            </p>
                            <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                              {user.uid}
                            </p>
                          </td>
                          <td className="py-3.5 pr-4 capitalize font-medium">
                            <span
                              className={
                                user.role === 'admin'
                                  ? 'text-[#2563EB] font-semibold'
                                  : 'text-[#64748B] dark:text-slate-300'
                              }
                            >
                              {user.role}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 capitalize font-semibold">
                            <span
                              className={
                                user.accountStatus === 'active'
                                  ? 'text-[#16A34A]'
                                  : 'text-[#DC2626]'
                              }
                            >
                              {user.accountStatus}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 text-right font-mono tabular-nums font-bold text-[#0F172A] dark:text-white">
                            {wallet
                              ? formatCentsToUSD(wallet.availableBalanceMinor)
                              : '$0.00'}
                          </td>
                          <td className="py-3.5 pr-4 capitalize font-semibold">
                            <span
                              className={
                                wallet?.status === 'active'
                                  ? 'text-[#16A34A]'
                                  : wallet?.status === 'restricted'
                                    ? 'text-[#F59E0B]'
                                    : 'text-[#DC2626]'
                              }
                            >
                              {wallet?.status ?? 'missing'}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 font-mono tabular-nums text-[#64748B] dark:text-slate-400 whitespace-nowrap">
                            {formatUtcTimestamp(user.createdAt, timezone)}
                          </td>
                          <td className="py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => void openManageUser(user.uid)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-lg whitespace-nowrap"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                              <span>Manage</span>
                            </button>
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
      )}

      {/* Manage Selected User Modal */}
      {managedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white break-words">
                  Manage User: {managedEntry.user.fullName}
                </h2>
                <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 break-all">
                  UID: {managedEntry.user.uid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagedUserUid(null)}
                aria-label="Close user details"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {userModalError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-[#DC2626] dark:text-red-300">
                {userModalError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div>
                <p className="text-[#64748B] dark:text-slate-400">
                  Private Email
                </p>
                <p className="font-mono font-semibold text-[#0F172A] dark:text-white mt-0.5 break-all">
                  {loadingPrivateInfo
                    ? 'Loading...'
                    : managedPrivateInfo?.email ?? 'Unavailable'}
                </p>
              </div>
              <div>
                <p className="text-[#64748B] dark:text-slate-400">Phone</p>
                <p className="font-mono font-semibold text-[#0F172A] dark:text-white mt-0.5">
                  {loadingPrivateInfo
                    ? 'Loading...'
                    : managedPrivateInfo?.phone || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="text-[#64748B] dark:text-slate-400">
                  Available USD Balance
                </p>
                <p className="font-mono tabular-nums text-sm font-bold text-[#2563EB] mt-0.5">
                  {managedEntry.wallet
                    ? formatCentsToUSD(managedEntry.wallet.availableBalanceMinor)
                    : '$0.00'}
                </p>
              </div>
              <div>
                <p className="text-[#64748B] dark:text-slate-400">
                  Added / Spent Lifetime
                </p>
                <p className="font-mono tabular-nums font-semibold text-[#0F172A] dark:text-white mt-0.5">
                  {managedEntry.wallet
                    ? `${formatCentsToUSD(
                        managedEntry.wallet.totalAddedMinor
                      )} / ${formatCentsToUSD(
                        managedEntry.wallet.totalSpentMinor
                      )}`
                    : '$0.00 / $0.00'}
                </p>
              </div>
            </div>

            {/* Account & Wallet Status Controls */}
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="font-semibold text-[#0F172A] dark:text-white">
                  Account Status:{' '}
                  <span
                    className={`capitalize ${
                      managedEntry.user.accountStatus === 'active'
                        ? 'text-[#16A34A]'
                        : 'text-[#DC2626]'
                    }`}
                  >
                    {managedEntry.user.accountStatus}
                  </span>
                </p>
                <button
                  type="button"
                  disabled={
                    savingUserAction ||
                    managedEntry.user.uid === currentAdminUid
                  }
                  onClick={async () => {
                    setSavingUserAction(true);
                    setUserModalError(null);
                    try {
                      await onUpdateUserAccountStatus(
                        managedEntry.user.uid,
                        managedEntry.user.accountStatus === 'active'
                          ? 'suspended'
                          : 'active'
                      );
                    } catch (err) {
                      setUserModalError(
                        err instanceof Error ? err.message : 'Update failed.'
                      );
                    } finally {
                      setSavingUserAction(false);
                    }
                  }}
                  className={`w-full min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 font-semibold rounded-lg disabled:opacity-50 ${
                    managedEntry.user.accountStatus === 'active'
                      ? 'text-[#DC2626] border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30'
                      : 'text-white bg-[#16A34A] hover:bg-emerald-700'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>
                    {managedEntry.user.uid === currentAdminUid
                      ? 'Current Admin (Protected)'
                      : managedEntry.user.accountStatus === 'active'
                        ? 'Suspend Account'
                        : 'Reactivate Account'}
                  </span>
                </button>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="font-semibold text-[#0F172A] dark:text-white">
                  Wallet Status:{' '}
                  <span className="capitalize text-[#2563EB]">
                    {managedEntry.wallet?.status ?? 'missing'}
                  </span>
                </p>
                <div className="flex items-center gap-1.5">
                  {(['active', 'restricted', 'suspended'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={
                          savingUserAction ||
                          !managedEntry.wallet ||
                          managedEntry.wallet.status === st
                        }
                        onClick={async () => {
                          setSavingUserAction(true);
                          setUserModalError(null);
                          try {
                            await onUpdateUserWalletStatus(
                              managedEntry.user.uid,
                              st
                            );
                          } catch (err) {
                            setUserModalError(
                              err instanceof Error
                                ? err.message
                                : 'Wallet update failed.'
                            );
                          } finally {
                            setSavingUserAction(false);
                          }
                        }}
                        className={`flex-1 min-h-[40px] sm:min-h-0 py-2 text-[11px] font-semibold capitalize rounded-lg border transition-colors disabled:opacity-50 ${
                          managedEntry.wallet?.status === st
                            ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                            : 'border-slate-200 dark:border-slate-700 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Audited Manual Wallet Adjustment */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUserModalError(null);
                const cents = parseUSDStringToCents(adjustAmountUsd);
                if (!cents || cents <= 0) {
                  setUserModalError('Enter a valid USD amount above $0.00.');
                  return;
                }
                if (adjustReason.trim().length < 3) {
                  setUserModalError(
                    'Enter an adjustment reason (at least 3 characters).'
                  );
                  return;
                }
                setSavingUserAction(true);
                try {
                  await onAdjustUserWalletBalance(managedEntry.user.uid, {
                    direction: adjustDirection,
                    amountMinor: cents,
                    reason: adjustReason,
                  });
                  setAdjustReason('');
                } catch (err) {
                  setUserModalError(
                    err instanceof Error ? err.message : 'Adjustment failed.'
                  );
                } finally {
                  setSavingUserAction(false);
                }
              }}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="font-bold text-[#0F172A] dark:text-white">
                  Manual USD Wallet Adjustment (Ledger Audited)
                </p>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setAdjustDirection('credit')}
                    className={`min-h-[36px] sm:min-h-0 px-3 py-1 font-semibold rounded-md ${
                      adjustDirection === 'credit'
                        ? 'bg-white dark:bg-[#0F172A] text-[#16A34A] shadow-sm'
                        : 'text-[#64748B]'
                    }`}
                  >
                    + Credit
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustDirection('debit')}
                    className={`min-h-[36px] sm:min-h-0 px-3 py-1 font-semibold rounded-md ${
                      adjustDirection === 'debit'
                        ? 'bg-white dark:bg-[#0F172A] text-[#DC2626] shadow-sm'
                        : 'text-[#64748B]'
                    }`}
                  >
                    - Debit
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Amount (USD)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={adjustAmountUsd}
                    onChange={(e) => setAdjustAmountUsd(e.target.value)}
                    placeholder="10.00"
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 text-base sm:text-xs font-mono tabular-nums bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">
                    Audit Reason
                  </label>
                  <input
                    type="text"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Bonus credit, manual correction, refund adjustment..."
                    className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingUserAction || !managedEntry.wallet}
                  className={`w-full sm:w-auto min-h-[42px] sm:min-h-0 px-4 py-2 font-semibold text-white rounded-lg disabled:opacity-50 whitespace-nowrap ${
                    adjustDirection === 'credit'
                      ? 'bg-[#16A34A] hover:bg-emerald-700'
                      : 'bg-[#DC2626] hover:bg-red-700'
                  }`}
                >
                  {savingUserAction
                    ? 'Processing...'
                    : adjustDirection === 'credit'
                      ? 'Apply USD Credit'
                      : 'Apply USD Debit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ADMIN SUPPORT DESK */}
      {activeAdminTab === 'admin-support' && (
        <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <LifeBuoy className="w-5 h-5 text-[#2563EB] shrink-0" />
                <span>Administrator Support Desk</span>
              </h1>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
                {`Total tickets: ${adminSupportTickets.length} · Active queue: ${openSupportCount}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                void onRefreshSupportTickets();
                if (selectedSupportTicketId) void refetchAdminMessages();
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Queue</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg overflow-x-auto max-w-full w-full sm:w-fit">
              {(
                [
                  ['all', `All (${adminSupportTickets.length})`],
                  ['open', 'Open / Active'],
                  ['waiting', 'Waiting User'],
                  ['closed', 'Resolved / Closed'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSupportFilter(key)}
                  className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    supportFilter === key
                      ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={supportSearch}
              onChange={(e) => setSupportSearch(e.target.value)}
              placeholder="Search ticket ID, subject, user UID..."
              className="min-h-[44px] sm:min-h-0 px-3.5 py-2 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg w-full sm:w-72"
            />
          </div>

          {filteredSupportTickets.length === 0 ? (
            <p className="text-sm text-[#64748B] dark:text-slate-400 py-8 text-center">
              No support tickets match this filter.
            </p>
          ) : (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <div
                className={`lg:col-span-5 space-y-2.5 max-h-[560px] overflow-y-auto pr-1 ${
                  adminSupportPane === 'thread' && selectedSupportTicket
                    ? 'hidden lg:block'
                    : 'block'
                }`}
              >
                {filteredSupportTickets.map((tkt) => {
                  const selected = tkt.ticketId === selectedSupportTicketId;
                  const customerName = userNameMap.get(tkt.userId);
                  return (
                    <button
                      key={tkt.ticketId}
                      type="button"
                      onClick={() => {
                        setSelectedSupportTicketId(tkt.ticketId);
                        setAdminSupportPane('thread');
                      }}
                      className={`w-full text-left p-4 rounded-xl border transition-colors space-y-1.5 ${
                        selected
                          ? 'bg-blue-50/50 dark:bg-blue-950/25 border-[#2563EB]'
                          : 'bg-[#F8FAFC] dark:bg-[#0B1120] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-medium text-[#64748B] dark:text-slate-400">
                          {getCategoryLabel(tkt.category, language)}
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span
                            className={`font-semibold ${getStatusTextClass(
                              tkt.status
                            )}`}
                          >
                            {getStatusLabel(tkt.status, language)}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#64748B] lg:hidden" />
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white line-clamp-1">
                        {tkt.subject}
                      </p>
                      <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                        {customerName ? `${customerName} · ` : ''}
                        {tkt.userId}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                        {tkt.ticketId} ·{' '}
                        {formatUtcTimestamp(
                          tkt.updatedAt ?? tkt.createdAt,
                          timezone
                        )}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div
                className={`lg:col-span-7 bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 ${
                  adminSupportPane === 'list' && selectedSupportTicket
                    ? 'hidden lg:block'
                    : 'block'
                }`}
              >
                {selectedSupportTicket && (
                  <>
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 lg:hidden">
                      <button
                        type="button"
                        onClick={() => setAdminSupportPane('list')}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB]/10 rounded-lg"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>All Tickets</span>
                      </button>
                      <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                        {selectedSupportTicket.ticketId}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-medium text-[#64748B] dark:text-slate-400">
                            {getCategoryLabel(
                              selectedSupportTicket.category,
                              language
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${getStatusTextClass(
                              selectedSupportTicket.status
                            )}`}
                          >
                            {getStatusLabel(
                              selectedSupportTicket.status,
                              language
                            )}
                          </span>
                        </div>
                        <h2 className="text-base font-bold text-[#0F172A] dark:text-white break-words">
                          {selectedSupportTicket.subject}
                        </h2>
                        <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400 break-all">
                          {selectedSupportTicket.ticketId} · User:{' '}
                          {userNameMap.get(selectedSupportTicket.userId)
                            ? `${userNameMap.get(
                                selectedSupportTicket.userId
                              )} (${selectedSupportTicket.userId})`
                            : selectedSupportTicket.userId}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label="Ticket status"
                          disabled={updatingSupportStatus}
                          value={selectedSupportTicket.status}
                          onChange={async (e) => {
                            const nextStatus = e.target
                              .value as SupportTicketStatus;
                            setUpdatingSupportStatus(true);
                            try {
                              await updateSupportTicketAdmin(
                                currentAdminUid,
                                selectedSupportTicket.ticketId,
                                { status: nextStatus, assignToSelf: true }
                              );
                              await onRefreshSupportTickets();
                              onNotifyAdmin?.({
                                type: 'success',
                                text: `Ticket ${selectedSupportTicket.ticketId} updated to ${nextStatus}.`,
                              });
                            } catch (err) {
                              onNotifyAdmin?.({
                                type: 'error',
                                text:
                                  err instanceof Error
                                    ? err.message
                                    : 'Unable to update ticket status.',
                              });
                            } finally {
                              setUpdatingSupportStatus(false);
                            }
                          }}
                          className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-1.5 text-base sm:text-xs font-semibold bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="waiting_for_user">
                            Waiting User
                          </option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {loadingAdminMessages ? (
                        <p className="text-xs text-[#64748B] dark:text-slate-400 py-6 text-center">
                          Loading conversation...
                        </p>
                      ) : selectedTicketMessages.length === 0 ? (
                        <p className="text-xs text-[#64748B] dark:text-slate-400 py-6 text-center">
                          No messages in this thread yet.
                        </p>
                      ) : (
                        selectedTicketMessages.map((msg) => {
                          const isAdminMsg = msg.senderRole === 'admin';
                          return (
                            <div
                              key={msg.messageId}
                              className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                                isAdminMsg
                                  ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/70'
                                  : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span
                                  className={`font-bold ${
                                    isAdminMsg
                                      ? 'text-[#2563EB]'
                                      : 'text-[#0F172A] dark:text-white'
                                  }`}
                                >
                                  {isAdminMsg
                                    ? 'Payoza Admin Reply'
                                    : 'Customer Message'}
                                </span>
                                <span className="font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                                  {formatUtcTimestamp(msg.createdAt, timezone)}
                                </span>
                              </div>
                              <p className="text-[#0F172A] dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                                {msg.body}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!adminReplyBody.trim()) return;
                        setSendingAdminReply(true);
                        try {
                          await sendSupportMessage({
                            ticketId: selectedSupportTicket.ticketId,
                            senderUid: currentAdminUid,
                            senderRole: 'admin',
                            body: adminReplyBody,
                            nextStatusForAdmin: adminReplyNextStatus,
                          });
                          setAdminReplyBody('');
                          await queryClient.invalidateQueries({
                            queryKey: [
                              'ticket-messages',
                              selectedSupportTicket.ticketId,
                            ],
                          });
                          await onRefreshSupportTickets();
                          onNotifyAdmin?.({
                            type: 'success',
                            text: `Admin reply sent on ${selectedSupportTicket.ticketId}.`,
                          });
                        } catch (err) {
                          onNotifyAdmin?.({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Unable to send admin reply.',
                          });
                        } finally {
                          setSendingAdminReply(false);
                        }
                      }}
                      className="space-y-3 pt-2"
                    >
                      <textarea
                        rows={3}
                        maxLength={2000}
                        required
                        value={adminReplyBody}
                        onChange={(e) => setAdminReplyBody(e.target.value)}
                        placeholder="Write an administrator response to the customer..."
                        className="w-full p-3 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg leading-relaxed"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 text-xs w-full sm:w-auto">
                          <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                            Set status after reply:
                          </span>
                          <select
                            value={adminReplyNextStatus}
                            onChange={(e) =>
                              setAdminReplyNextStatus(
                                e.target.value as SupportTicketStatus
                              )
                            }
                            className="flex-1 sm:flex-initial min-h-[42px] sm:min-h-0 px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg"
                          >
                            <option value="waiting_for_user">
                              Waiting User
                            </option>
                            <option value="in_progress">In Progress</option>
                            <option value="resolved">Resolved</option>
                            <option value="closed">Closed</option>
                          </select>
                        </div>
                        <button
                          type="submit"
                          disabled={sendingAdminReply || !adminReplyBody.trim()}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {sendingAdminReply
                              ? 'Sending...'
                              : 'Send Admin Reply'}
                          </span>
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
