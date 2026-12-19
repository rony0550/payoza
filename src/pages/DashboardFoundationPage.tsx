import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowLeftRight,
  ClipboardCheck,
  CreditCard,
  Globe,
  History,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Printer,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AddMoneyTab } from '../components/AddMoneyTab.tsx';
import {
  AdminWorkspace,
  type AdminTabKey,
} from '../components/AdminWorkspace.tsx';
import { OtpRequestsTab } from '../components/OtpRequestsTab.tsx';
import { OverviewTab } from '../components/OverviewTab.tsx';
import { PayNovaLogo } from '../components/PayNovaLogo.tsx';
import { ProfileSecurityTab } from '../components/ProfileSecurityTab.tsx';
import { SupportCenter } from '../components/SupportCenter.tsx';
import { TransactionsTab } from '../components/TransactionsTab.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { t } from '../lib/i18n.ts';
import {
  calculatePayableMinor,
  DEFAULT_WALLET_BALANCE_MINOR,
  formatCentsToUSD,
  formatUtcTimestamp,
  generateUniqueId,
  getEffectiveMethodRate,
  parseUSDStringToCents,
} from '../lib/format.ts';
import { authFetch } from '../lib/supabase.ts';
import {
  addMoneySchema,
  type AddMoneyInput,
  type UpdateProfileInput,
} from '../lib/validation.ts';
import {
  adjustUserWalletBalanceAdmin,
  fetchAllUsersAdmin,
  fetchUserPrivateInfoAdmin,
  revokeOtherUserSessions,
  revokeUserSession,
  updateCustomerPreferences,
  updateUserAccountStatusAdmin,
  updateUserWalletStatusAdmin,
} from '../services/accountService.ts';
import {
  approveTopUpRequestAdmin,
  cancelTopUpRequest,
  createPaymentMethodAdmin,
  deleteWebsiteAdmin,
  ensureDefaultCatalogForAdmin,
  executeCentralPayment,
  fetchActiveWebsites,
  fetchAllPaymentMethodsAdmin,
  fetchAllTopUpRequestsAdmin,
  fetchAllWebsitesAdmin,
  fetchEnabledPaymentMethods,
  fetchSystemConfig,
  fetchUserLedger,
  fetchUserNotifications,
  fetchUserPayments,
  fetchUserTopUpRequests,
  markNotificationRead,
  registerExternalWebsiteAdmin,
  rejectTopUpRequestAdmin,
  setWebsiteStatusAdmin,
  submitAddMoneyRequest,
  updateDefaultWalletBalanceAdmin,
  updatePaymentMethodAdmin,
  updateWebsiteLogoAdmin,
  updateWebsiteWebhookAdmin,
  uploadPaymentProofFile,
  uploadWebsiteLogoFile,
} from '../services/walletService.ts';
import {
  confirmCheckoutRequestSettled,
  dispatchPaymentFulfillment,
  fetchConnectedWebsitesList,
  fetchMyCheckoutRequests,
  generateOtpForCheckoutRequest,
  resendOtpForCheckoutRequest,
  rotateWebsiteWebhookSecretBackend,
  testConnectedWebsiteWebhookBackend,
} from '../services/checkoutService.ts';
import {
  fetchAllSupportTicketsAdmin,
  fetchUserSupportTickets,
} from '../services/supportService.ts';
import type { PaymentRecord } from '../types/paynova.ts';

type TabKey =
  | 'overview'
  | 'add-money'
  | 'otp'
  | 'transactions'
  | 'support'
  | 'profile';

export function DashboardFoundationPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    authReady,
    authUser,
    account,
    privateInfo,
    wallet,
    sessions,
    serverVerification,
    loadingWorkspace,
    authError,
    signOut,
    refreshWorkspace,
  } = useAuth();
  const { language } = useLanguage();
  const { theme, setTheme } = useTheme();
  const dict = t(language);

  const isAdmin =
    serverVerification?.role === 'admin' || account?.role === 'admin';

  const [workspaceMode, setWorkspaceMode] = useState<'customer' | 'admin'>(
    'customer'
  );
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [activeAdminTab, setActiveAdminTab] =
    useState<AdminTabKey>('admin-topups');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add Money states
  const [uploadingProof, setUploadingProof] = useState(false);
  const [uploadedProofUrl, setUploadedProofUrl] = useState('');
  const [submittingTopUp, setSubmittingTopUp] = useState(false);

  // Payment states
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<PaymentRecord | null>(null);

  // Admin Review states
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingAdminId, setProcessingAdminId] = useState<string | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofPreviewIsPdf, setProofPreviewIsPdf] = useState(false);
  const [defaultBalanceInput, setDefaultBalanceInput] = useState('1000.00');
  const [applyDefaultToMyWallet, setApplyDefaultToMyWallet] = useState(false);
  const [savingDefaultBalance, setSavingDefaultBalance] = useState(false);

  // External Website Integration states
  const [extWebsiteId, setExtWebsiteId] = useState('');
  const [extWebsiteName, setExtWebsiteName] = useState('');
  const [extWebsiteDomain, setExtWebsiteDomain] = useState('');
  const [extWebsiteDescription, setExtWebsiteDescription] = useState('');
  const [extWebsiteLogoUrl, setExtWebsiteLogoUrl] = useState('');
  const [extWebsiteWebhookUrl, setExtWebsiteWebhookUrl] = useState('');
  const [extWebsitePlansUrl, setExtWebsitePlansUrl] = useState('');
  const [uploadingExtLogo, setUploadingExtLogo] = useState(false);
  const [extDefaultService, setExtDefaultService] = useState('');
  const [extRequireApiKey, setExtRequireApiKey] = useState(false);
  const [registeringExtSite, setRegisteringExtSite] = useState(false);
  const [togglingWebsiteId, setTogglingWebsiteId] = useState<string | null>(null);
  const [deletingWebsiteId, setDeletingWebsiteId] = useState<string | null>(null);
  const [updatingLogoWebsiteId, setUpdatingLogoWebsiteId] = useState<string | null>(null);
  const [updatingWebhookWebsiteId, setUpdatingWebhookWebsiteId] = useState<string | null>(null);
  const [testingWebhookWebsiteId, setTestingWebhookWebsiteId] = useState<string | null>(null);
  const [lastIssuedApiKey, setLastIssuedApiKey] = useState<{
    websiteId: string;
    apiKey: string;
  } | null>(null);
  const [lastIssuedWebhookSecret, setLastIssuedWebhookSecret] = useState<{
    websiteId: string;
    webhookSecret: string;
  } | null>(null);
  const [selectedPromptSiteId, setSelectedPromptSiteId] = useState('');
  const [promptMode, setPromptMode] = useState<'webhook' | 'api' | 'redirect'>('webhook');

  // Profile states
  const [savingProfile, setSavingProfile] = useState(false);

  // Incoming Website Requests & One-Time OTP states
  const [generatedOtps, setGeneratedOtps] = useState<
    Record<string, { otpCode: string; otpExpiresAtUtc: string }>
  >({});
  const [expiredOtpIds, setExpiredOtpIds] = useState<Record<string, boolean>>({});
  const [otpNowMs, setOtpNowMs] = useState(() => Date.now());
  const [generatingOtpId, setGeneratingOtpId] = useState<string | null>(null);
  const [updatingMethodId, setUpdatingMethodId] = useState<string | null>(null);
  const [creatingMethod, setCreatingMethod] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const autoGeneratedReqIds = useRef<Set<string>>(new Set());
  const autoSettlingReqIds = useRef<Set<string>>(new Set());
  const adminCatalogSyncedUid = useRef<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!authUser) {
      navigate('/login', { replace: true });
    }
  }, [authReady, authUser, navigate]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [mobileDrawerOpen]);

  // Seed default ecosystem catalog automatically when verified admin opens workspace
  useEffect(() => {
    if (
      isAdmin &&
      authUser?.uid &&
      adminCatalogSyncedUid.current !== authUser.uid
    ) {
      adminCatalogSyncedUid.current = authUser.uid;
      ensureDefaultCatalogForAdmin(authUser.uid)
        .then(async () => {
          await refreshWorkspace();
          await queryClient.invalidateQueries({ queryKey: ['active-websites'] });
          await queryClient.invalidateQueries({ queryKey: ['payment-methods'] });
          await queryClient.invalidateQueries({ queryKey: ['system-config'] });
          await queryClient.invalidateQueries({
            queryKey: ['user-ledger', authUser.uid],
          });
        })
        .catch(() => {});
    }
  }, [isAdmin, authUser?.uid, queryClient, refreshWorkspace]);

  const uid = authUser?.uid ?? '';
  const enabledDataFetch = Boolean(authReady && uid);

  const { data: websites = [] } = useQuery({
    queryKey: ['active-websites'],
    queryFn: fetchActiveWebsites,
    enabled: enabledDataFetch,
  });

  const { data: paymentMethods = [] } = useQuery({
    queryKey: ['payment-methods'],
    queryFn: fetchEnabledPaymentMethods,
    enabled: enabledDataFetch,
  });

  const { data: topUpRequests = [] } = useQuery({
    queryKey: ['user-topups', uid],
    queryFn: () => fetchUserTopUpRequests(uid),
    enabled: enabledDataFetch,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['user-payments', uid],
    queryFn: () => fetchUserPayments(uid),
    enabled: enabledDataFetch,
  });

  const { data: ledgerEntries = [] } = useQuery({
    queryKey: ['user-ledger', uid],
    queryFn: () => fetchUserLedger(uid),
    enabled: enabledDataFetch,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ['user-notifications', uid],
    queryFn: () => fetchUserNotifications(uid),
    enabled: enabledDataFetch,
  });

  const { data: adminTopUps = [] } = useQuery({
    queryKey: ['admin-topups'],
    queryFn: fetchAllTopUpRequestsAdmin,
    enabled: enabledDataFetch && isAdmin,
  });

  const { data: systemConfig } = useQuery({
    queryKey: ['system-config'],
    queryFn: fetchSystemConfig,
    enabled: enabledDataFetch,
  });

  const { data: backendWebsites = [] } = useQuery({
    queryKey: ['backend-websites'],
    queryFn: fetchConnectedWebsitesList,
    enabled: enabledDataFetch && isAdmin,
  });

  const { data: adminWebsites = [] } = useQuery({
    queryKey: ['admin-websites'],
    queryFn: fetchAllWebsitesAdmin,
    enabled: enabledDataFetch && isAdmin,
  });

  const { data: adminPaymentMethods = [] } = useQuery({
    queryKey: ['admin-payment-methods'],
    queryFn: fetchAllPaymentMethodsAdmin,
    enabled: enabledDataFetch && isAdmin,
  });

  const {
    data: adminUsers = [],
    isFetching: loadingAdminUsers,
    refetch: refetchAdminUsers,
  } = useQuery({
    queryKey: ['admin-users'],
    queryFn: fetchAllUsersAdmin,
    enabled: enabledDataFetch && isAdmin && workspaceMode === 'admin',
  });

  const { data: userSupportTickets = [] } = useQuery({
    queryKey: ['user-support-tickets', uid],
    queryFn: () => fetchUserSupportTickets(uid),
    enabled: enabledDataFetch,
  });

  const {
    data: adminSupportTickets = [],
    refetch: refetchAdminSupportTickets,
  } = useQuery({
    queryKey: ['admin-support-tickets'],
    queryFn: fetchAllSupportTicketsAdmin,
    enabled: enabledDataFetch && isAdmin,
  });

  useEffect(() => {
    if (!selectedPromptSiteId && adminWebsites.length > 0) {
      setSelectedPromptSiteId(adminWebsites[0].websiteId);
    }
  }, [adminWebsites, selectedPromptSiteId]);

  useEffect(() => {
    const minor =
      typeof systemConfig?.defaultWalletBalanceMinor === 'number'
        ? systemConfig.defaultWalletBalanceMinor
        : DEFAULT_WALLET_BALANCE_MINOR;
    setDefaultBalanceInput((minor / 100).toFixed(2));
  }, [systemConfig?.defaultWalletBalanceMinor]);

  const { data: incomingCheckoutRequests = [] } = useQuery({
    queryKey: ['my-checkout-requests', uid],
    queryFn: fetchMyCheckoutRequests,
    enabled: enabledDataFetch,
    refetchInterval: 2500,
  });

  const refreshAllData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await refreshWorkspace();
      await queryClient.invalidateQueries();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  }, [queryClient, refreshWorkspace]);

  const handleGenerateOtp = useCallback(async (requestId: string) => {
    setGeneratingOtpId(requestId);
    try {
      const res = await generateOtpForCheckoutRequest(requestId);
      setExpiredOtpIds((prev) => {
        if (!prev[requestId]) return prev;
        const next = { ...prev };
        delete next[requestId];
        return next;
      });
      setGeneratedOtps((prev) => ({
        ...prev,
        [requestId]: {
          otpCode: res.otpCode,
          otpExpiresAtUtc: res.otpExpiresAtUtc,
        },
      }));
      setOtpNowMs(Date.now());
      await queryClient.invalidateQueries({
        queryKey: ['my-checkout-requests', uid],
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to generate One-Time OTP.',
      });
    } finally {
      setGeneratingOtpId(null);
    }
  }, [queryClient, uid]);

  const handleResendOtp = useCallback(async (requestId: string) => {
    setGeneratingOtpId(requestId);
    try {
      const res = await resendOtpForCheckoutRequest(requestId);
      setExpiredOtpIds((prev) => {
        if (!prev[requestId]) return prev;
        const next = { ...prev };
        delete next[requestId];
        return next;
      });
      setGeneratedOtps((prev) => ({
        ...prev,
        [requestId]: {
          otpCode: res.otpCode,
          otpExpiresAtUtc: res.otpExpiresAtUtc,
        },
      }));
      setOtpNowMs(Date.now());
      await queryClient.invalidateQueries({
        queryKey: ['my-checkout-requests', uid],
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to resend One-Time OTP.',
      });
    } finally {
      setGeneratingOtpId(null);
    }
  }, [queryClient, uid]);

  // 1-second countdown ticker while any 1-minute OTP is active; purges expired OTPs from UI & triggers DB cleanup
  useEffect(() => {
    const hasActiveOtp =
      Object.keys(generatedOtps).length > 0 ||
      incomingCheckoutRequests.some((r) => r.status === 'otp_generated');
    if (!hasActiveOtp) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      setOtpNowMs(now);

      const newlyExpiredIds: string[] = [];
      for (const [reqId, otpEntry] of Object.entries(generatedOtps)) {
        if (now >= new Date(otpEntry.otpExpiresAtUtc).getTime()) {
          newlyExpiredIds.push(reqId);
        }
      }

      for (const req of incomingCheckoutRequests) {
        if (
          req.status === 'otp_generated' &&
          req.otpExpiresAtUtc &&
          now >= new Date(req.otpExpiresAtUtc).getTime() &&
          !newlyExpiredIds.includes(req.requestId)
        ) {
          newlyExpiredIds.push(req.requestId);
        }
      }

      if (newlyExpiredIds.length > 0) {
        setGeneratedOtps((prev) => {
          const next = { ...prev };
          for (const id of newlyExpiredIds) {
            delete next[id];
          }
          return next;
        });
        setExpiredOtpIds((prev) => {
          const next = { ...prev };
          for (const id of newlyExpiredIds) {
            next[id] = true;
          }
          return next;
        });
        void queryClient.invalidateQueries({
          queryKey: ['my-checkout-requests', uid],
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [generatedOtps, incomingCheckoutRequests, queryClient, uid]);

  // Auto-generate 6-digit OTP when a new website request arrives for this Gmail (if balance covers it),
  // and automatically settle Firestore wallet when the website verifies the pasted OTP!
  useEffect(() => {
    if (!enabledDataFetch || !uid || !wallet) return;

    for (const req of incomingCheckoutRequests) {
      if (req.status === 'otp_generated') {
        autoGeneratedReqIds.current.add(req.requestId);
      }

      if (
        req.status === 'awaiting_otp' &&
        wallet.availableBalanceMinor >= req.amountMinor &&
        !autoGeneratedReqIds.current.has(req.requestId)
      ) {
        autoGeneratedReqIds.current.add(req.requestId);
        void handleGenerateOtp(req.requestId);
      }

      if (
        req.status === 'otp_verified' &&
        !autoSettlingReqIds.current.has(req.requestId)
      ) {
        autoSettlingReqIds.current.add(req.requestId);
        void (async () => {
          try {
            const paymentRecord = await executeCentralPayment(uid, {
              websiteId: req.websiteId,
              orderId: req.orderId,
              serviceName: req.serviceName,
              amountMinor: req.amountMinor,
              idempotencyKey: `otpchk_${req.requestId}`,
            });
            await confirmCheckoutRequestSettled(req.requestId, {
              paymentId: paymentRecord.paymentId,
              transactionId: paymentRecord.transactionId,
              receiptNumber: paymentRecord.receiptNumber,
            });
            // Activate the paid order on the connecting website (signed
            // webhook). Fallback path only — the server settles instantly at
            // OTP verification, but this keeps the merchant in sync if the
            // customer's dashboard settles it instead.
            await dispatchPaymentFulfillment({
              paymentId: paymentRecord.paymentId,
              customerAccount: req.customerEmail || uid,
              orderKind: /credit/i.test(req.serviceName) ? 'credits' : 'plan',
            });
            setGeneratedOtps((prev) => {
              const next = { ...prev };
              delete next[req.requestId];
              return next;
            });
            setActiveReceipt(paymentRecord);
            await refreshAllData();
            setToast({
              type: 'success',
              text: `${dict.otpAutoSettled}: ${formatCentsToUSD(
                req.amountMinor
              )} (${paymentRecord.receiptNumber})`,
            });
          } catch (err) {
            autoSettlingReqIds.current.delete(req.requestId);
            setToast({
              type: 'error',
              text:
                err instanceof Error
                  ? err.message
                  : 'Automatic OTP settlement failed.',
            });
          }
        })();
      }
    }
  }, [
    dict.otpAutoSettled,
    enabledDataFetch,
    handleGenerateOtp,
    incomingCheckoutRequests,
    refreshAllData,
    uid,
    wallet,
  ]);

  // Add Money Form
  const addMoneyForm = useForm<AddMoneyInput>({
    resolver: zodResolver(addMoneySchema),
    defaultValues: {
      amountUsd: '25.00',
      paymentMethodCode: '',
      senderReference: '',
      externalTransactionId: '',
      paymentDate: new Date().toISOString().slice(0, 10),
      proofUrl: '',
      note: '',
    },
  });

  useEffect(() => {
    const currentCode = addMoneyForm.getValues('paymentMethodCode');
    if (
      paymentMethods.length > 0 &&
      (!currentCode || !paymentMethods.some((m) => m.code === currentCode))
    ) {
      addMoneyForm.setValue('paymentMethodCode', paymentMethods[0].code);
    }
  }, [paymentMethods, addMoneyForm]);

  const selectedMethodCode = addMoneyForm.watch('paymentMethodCode');
  const selectedMethod = useMemo(
    () => paymentMethods.find((m) => m.code === selectedMethodCode) ?? null,
    [paymentMethods, selectedMethodCode]
  );

  if (!authReady || (authUser && loadingWorkspace && !wallet)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] p-6 md:p-10">
        <div className="max-w-6xl mx-auto space-y-6 animate-pulse">
          <div className="h-12 bg-slate-200 dark:bg-slate-800 rounded-xl w-48" />
          <div className="grid md:grid-cols-3 gap-6">
            <div className="h-36 bg-slate-200 dark:bg-slate-800 rounded-xl" />
            <div className="h-36 bg-slate-200 dark:bg-slate-800 rounded-xl" />
            <div className="h-36 bg-slate-200 dark:bg-slate-800 rounded-xl" />
          </div>
          <div className="h-72 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!authUser) {
    return null;
  }

  const handleProofFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    setToast(null);
    try {
      const url = await uploadPaymentProofFile(file);
      setUploadedProofUrl(url);
      addMoneyForm.setValue('proofUrl', url);
      setToast({ type: 'success', text: 'Payment proof uploaded safely.' });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Proof upload failed.',
      });
    } finally {
      setUploadingProof(false);
    }
  };

  const onSubmitAddMoney = async (values: AddMoneyInput) => {
    const cents = parseUSDStringToCents(values.amountUsd);
    if (!cents || cents <= 0) {
      setToast({ type: 'error', text: 'Enter a valid USD amount above $0.00.' });
      return;
    }
    if (selectedMethod) {
      if (
        cents < selectedMethod.minAmountMinor ||
        cents > selectedMethod.maxAmountMinor
      ) {
        setToast({
          type: 'error',
          text: `Amount must be between ${formatCentsToUSD(
            selectedMethod.minAmountMinor
          )} and ${formatCentsToUSD(selectedMethod.maxAmountMinor)} for ${
            selectedMethod.displayName
          }.`,
        });
        return;
      }
    }

    setSubmittingTopUp(true);
    setToast(null);
    try {
      const effectiveRate = selectedMethod
        ? getEffectiveMethodRate(selectedMethod)
        : undefined;
      const payableAmountMinor = effectiveRate
        ? calculatePayableMinor(cents, effectiveRate.ratePerUsd)
        : undefined;

      const reqId = await submitAddMoneyRequest(uid, {
        amountMinor: cents,
        paymentMethodCode: values.paymentMethodCode,
        senderReference: values.senderReference,
        externalTransactionId: values.externalTransactionId,
        paymentDate: values.paymentDate,
        payableCurrency: effectiveRate?.payableCurrency,
        ratePerUsd: effectiveRate?.ratePerUsd,
        payableAmountMinor,
        proofUrl: values.proofUrl || uploadedProofUrl,
        note: values.note,
      });
      addMoneyForm.reset({
        amountUsd: '25.00',
        paymentMethodCode: values.paymentMethodCode,
        senderReference: '',
        externalTransactionId: '',
        paymentDate: new Date().toISOString().slice(0, 10),
        proofUrl: '',
        note: '',
      });
      setUploadedProofUrl('');
      await refreshAllData();
      setToast({
        type: 'success',
        text: `Add Money request (${reqId}) submitted for administrator verification.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to submit Add Money request.',
      });
    } finally {
      setSubmittingTopUp(false);
    }
  };

  const handleExecuteServicePayment = async (values: {
    websiteId: string;
    serviceName: string;
    subscriptionPlan?: string;
    orderId: string;
    amountUsd: string;
    customerAccount: string;
    workspaceLabel?: string;
    orderKind: 'plan' | 'credits';
  }) => {
    const cents = parseUSDStringToCents(values.amountUsd);
    if (!cents || cents <= 0) {
      setToast({ type: 'error', text: 'Enter a valid USD payment amount.' });
      return;
    }
    if ((wallet?.availableBalanceMinor ?? 0) < cents) {
      setToast({
        type: 'error',
        text: 'Insufficient USD wallet balance. Please submit an Add Money request first.',
      });
      return;
    }

    setSubmittingPayment(true);
    setToast(null);
    try {
      const receipt = await executeCentralPayment(uid, {
        websiteId: values.websiteId,
        orderId: values.orderId,
        serviceName: values.serviceName,
        subscriptionPlan: values.subscriptionPlan,
        amountMinor: cents,
        idempotencyKey: generateUniqueId('idemp'),
      });
      const dispatchResult = await dispatchPaymentFulfillment({
        paymentId: receipt.paymentId,
        customerAccount: values.customerAccount,
        workspaceLabel: values.workspaceLabel,
        orderKind: values.orderKind,
      });
      setActiveReceipt(receipt);
      await refreshAllData();
      if (dispatchResult.status === 'delivered') {
        setToast({
          type: 'success',
          text: `Paid & auto-activated (${receipt.receiptNumber}). ${dispatchResult.message}`,
        });
      } else if (dispatchResult.status === 'failed') {
        setToast({
          type: 'error',
          text: `Payment succeeded (${receipt.receiptNumber}), but website activation failed: ${dispatchResult.message}`,
        });
      } else {
        setToast({
          type: 'success',
          text: `Payment successful! Receipt ${receipt.receiptNumber} generated.`,
        });
      }
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Payment failed.',
      });
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleCancelTopUp = async (requestId: string) => {
    setToast(null);
    try {
      await cancelTopUpRequest(requestId);
      await refreshAllData();
      setToast({ type: 'success', text: `Request ${requestId} cancelled.` });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to cancel request.',
      });
    }
  };

  const handleAdminApprove = async (requestId: string) => {
    setProcessingAdminId(requestId);
    setToast(null);
    try {
      await approveTopUpRequestAdmin(requestId, uid);
      await refreshAllData();
      setToast({
        type: 'success',
        text: `Approved ${requestId} and credited customer USD wallet atomically.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Approval failed.',
      });
    } finally {
      setProcessingAdminId(null);
    }
  };

  const handleAdminReject = async (requestId: string) => {
    if (rejectReason.trim().length < 3) {
      setToast({ type: 'error', text: 'Enter a rejection reason (min 3 chars).' });
      return;
    }
    setProcessingAdminId(requestId);
    setToast(null);
    try {
      await rejectTopUpRequestAdmin(requestId, uid, rejectReason);
      setRejectTargetId(null);
      setRejectReason('');
      await refreshAllData();
      setToast({
        type: 'success',
        text: `Rejected ${requestId}. Wallet was not credited.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Rejection failed.',
      });
    } finally {
      setProcessingAdminId(null);
    }
  };

  const handleSaveDefaultBalance = async () => {
    const cents = parseUSDStringToCents(defaultBalanceInput);
    if (cents === null || cents < 0 || cents > 100_000_000) {
      setToast({
        type: 'error',
        text: 'Enter a valid USD default balance between 0.00 and 1,000,000.00.',
      });
      return;
    }
    setSavingDefaultBalance(true);
    setToast(null);
    try {
      await updateDefaultWalletBalanceAdmin(uid, cents, {
        alsoSetMyWalletBalance: applyDefaultToMyWallet,
      });
      await refreshAllData();
      setToast({
        type: 'success',
        text: `Default initial wallet balance saved as ${formatCentsToUSD(cents)}.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to update default wallet balance.',
      });
    } finally {
      setSavingDefaultBalance(false);
    }
  };

  const handleUpdatePaymentMethod = async (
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
  ) => {
    if (!uid) return;
    setUpdatingMethodId(methodId);
    setToast(null);
    try {
      await updatePaymentMethodAdmin(uid, methodId, updates);
      await refreshAllData();
      await queryClient.invalidateQueries({ queryKey: ['payment-methods'] });
      await queryClient.invalidateQueries({
        queryKey: ['admin-payment-methods'],
      });
      setToast({
        type: 'success',
        text:
          updates.ratePerUsd !== undefined && updates.displayName === undefined
            ? 'USD exchange rate updated successfully.'
            : 'Payment method updated successfully.',
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to update payment method.',
      });
    } finally {
      setUpdatingMethodId(null);
    }
  };

  const handleCreatePaymentMethod = async (input: {
    code: string;
    displayName: string;
    accountNumber: string;
    accountTitle?: string;
    instructions: string;
    payableCurrency: string;
    ratePerUsd: number;
    minAmountMinor?: number;
    maxAmountMinor?: number;
  }) => {
    if (!uid) return;
    setCreatingMethod(true);
    setToast(null);
    try {
      await createPaymentMethodAdmin(uid, input);
      await refreshAllData();
      await queryClient.invalidateQueries({ queryKey: ['payment-methods'] });
      await queryClient.invalidateQueries({
        queryKey: ['admin-payment-methods'],
      });
      setToast({
        type: 'success',
        text: `Added payment method "${input.displayName}".`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to create payment method.',
      });
    } finally {
      setCreatingMethod(false);
    }
  };

  const handleUploadExtWebsiteLogo = async (file: File) => {
    setUploadingExtLogo(true);
    setToast(null);
    try {
      const logoUrl = await uploadWebsiteLogoFile(file);
      setExtWebsiteLogoUrl(logoUrl);
      setToast({
        type: 'success',
        text: 'Website logo uploaded.',
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Logo upload failed.',
      });
    } finally {
      setUploadingExtLogo(false);
    }
  };

  const handleUpdateExistingWebsiteLogo = async (
    websiteId: string,
    logoInput: { file?: File; logoUrl?: string }
  ) => {
    if (!uid) return;
    setUpdatingLogoWebsiteId(websiteId);
    setToast(null);
    try {
      const nextUrl = logoInput.file
        ? await uploadWebsiteLogoFile(logoInput.file)
        : (logoInput.logoUrl ?? '').trim();
      await updateWebsiteLogoAdmin(uid, websiteId, nextUrl);
      await refreshAllData();
      setToast({
        type: 'success',
        text: 'Website logo updated.',
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to update website logo.',
      });
    } finally {
      setUpdatingLogoWebsiteId(null);
    }
  };

  const handleUpdateExistingWebsiteWebhook = async (
    websiteId: string,
    webhookUrl: string
  ) => {
    if (!uid) return;
    setUpdatingWebhookWebsiteId(websiteId);
    setToast(null);
    try {
      const updated = await updateWebsiteWebhookAdmin(uid, websiteId, webhookUrl);
      await refreshAllData();
      setToast({
        type: 'success',
        text: updated.webhookUrl
          ? `Saved fulfillment webhook URL for ${websiteId}.`
          : `Cleared webhook URL for ${websiteId}.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to save webhook URL.',
      });
    } finally {
      setUpdatingWebhookWebsiteId(null);
    }
  };

  const handleRotateWebhookSecret = async (websiteId: string) => {
    setUpdatingWebhookWebsiteId(websiteId);
    setToast(null);
    try {
      const res = await rotateWebsiteWebhookSecretBackend(websiteId);
      setLastIssuedWebhookSecret({
        websiteId: res.website.websiteId,
        webhookSecret: res.webhookSecret,
      });
      setSelectedPromptSiteId(res.website.websiteId);
      await refreshAllData();
      setToast({
        type: 'success',
        text: `Rotated Webhook Secret for ${res.website.name}. Copy the new secret now.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to rotate webhook secret.',
      });
    } finally {
      setUpdatingWebhookWebsiteId(null);
    }
  };

  const handleTestWebhook = async (websiteId: string) => {
    setTestingWebhookWebsiteId(websiteId);
    setToast(null);
    try {
      const result = await testConnectedWebsiteWebhookBackend(websiteId);
      setToast({
        type: result.status === 'delivered' ? 'success' : 'error',
        text: result.message,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Webhook test failed.',
      });
    } finally {
      setTestingWebhookWebsiteId(null);
    }
  };

  const handleRegisterExternalWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setRegisteringExtSite(true);
    setToast(null);
    try {
      const res = await registerExternalWebsiteAdmin(uid, {
        websiteId: extWebsiteId,
        name: extWebsiteName,
        domain: extWebsiteDomain,
        description: extWebsiteDescription.trim() || undefined,
        logoUrl: extWebsiteLogoUrl.trim() || undefined,
        webhookUrl: extWebsiteWebhookUrl.trim() || undefined,
        plansUrl: extWebsitePlansUrl.trim() || undefined,
        defaultServiceName: extDefaultService || undefined,
        requireApiKey: extRequireApiKey,
      });
      setLastIssuedApiKey({
        websiteId: res.website.websiteId,
        apiKey: res.apiKey,
      });
      setLastIssuedWebhookSecret({
        websiteId: res.website.websiteId,
        webhookSecret: res.webhookSecret,
      });
      setSelectedPromptSiteId(res.website.websiteId);
      setExtWebsiteId('');
      setExtWebsiteName('');
      setExtWebsiteDomain('');
      setExtWebsiteDescription('');
      setExtWebsiteLogoUrl('');
      setExtWebsiteWebhookUrl('');
      setExtWebsitePlansUrl('');
      setExtDefaultService('');
      await refreshAllData();
      setToast({
        type: 'success',
        text: `Connected website "${res.website.name}" (${res.website.websiteId}) to Payoza.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to register external website.',
      });
    } finally {
      setRegisteringExtSite(false);
    }
  };

  const handleToggleWebsiteStatus = async (
    websiteId: string,
    nextStatus: 'active' | 'disabled'
  ) => {
    if (!uid) return;
    setTogglingWebsiteId(websiteId);
    setToast(null);
    try {
      await setWebsiteStatusAdmin(uid, websiteId, nextStatus);
      await refreshAllData();
      setToast({
        type: 'success',
        text:
          nextStatus === 'active'
            ? `Website ${websiteId} enabled.`
            : `Website ${websiteId} disabled.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to update website status.',
      });
    } finally {
      setTogglingWebsiteId(null);
    }
  };

  const handleDeleteWebsite = async (
    websiteId: string,
    websiteName: string
  ) => {
    if (!uid) return;
    setDeletingWebsiteId(websiteId);
    setToast(null);
    try {
      await deleteWebsiteAdmin(uid, websiteId);
      setLastIssuedApiKey((prev) =>
        prev?.websiteId === websiteId ? null : prev
      );
      setLastIssuedWebhookSecret((prev) =>
        prev?.websiteId === websiteId ? null : prev
      );
      setSelectedPromptSiteId((prev) => (prev === websiteId ? '' : prev));
      await refreshAllData();
      setToast({
        type: 'success',
        text: `Deleted website "${websiteName}" (${websiteId}) from Payoza.`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to delete connected website.',
      });
    } finally {
      setDeletingWebsiteId(null);
    }
  };

  const payozaBaseUrl =
    typeof window !== 'undefined' ? window.location.origin : '';
  const activePromptSiteId = selectedPromptSiteId || 'site_your_website';
  const activePromptApiKey =
    lastIssuedApiKey?.websiteId === activePromptSiteId
      ? lastIssuedApiKey.apiKey
      : '<YOUR_PAYOZA_API_KEY>';
  const activePromptWebhookSecret =
    lastIssuedWebhookSecret?.websiteId === activePromptSiteId
      ? lastIssuedWebhookSecret.webhookSecret
      : '<YOUR_PAYOZA_WEBHOOK_SECRET>';
  const selectedExtWebsite = backendWebsites.find(
    (w) => w.websiteId === activePromptSiteId
  );

  const generatedIntegrationPrompt =
    promptMode === 'webhook'
      ? `Add a Payoza Wallet Webhook Fulfillment endpoint to this website/app so whenever a customer pays with their Payoza USD wallet — either from the Payoza Dashboard Pay tab (${payozaBaseUrl}/dashboard?tab=pay) or through the OTP checkout flow — their subscription or credits are activated instantly here in real time.

Payoza Website ID: ${activePromptSiteId}
Payoza Server Origin: ${payozaBaseUrl}
Environment Secret: PAYOZA_WEBHOOK_SECRET=${activePromptWebhookSecret}

Implement this exact backend POST webhook handler (e.g. POST /api/payoza/webhook):
1. Read the raw JSON body string AND these headers:
   - X-Payoza-Signature (format: "t=<unix_seconds>,v1=<hex_hmac>")
   - X-Payoza-Timestamp
   - X-Payoza-Event ("payment.succeeded" or "payment.test")
   - X-Payoza-Delivery (unique delivery id, useful for logging)
2. Verify the HMAC-SHA256 signature BEFORE trusting anything (reject 401 when invalid):
   - Check the timestamp is within 5 minutes (Math.abs(Date.now()/1000 - Number(timestamp)) <= 300).
   - Compute expected = crypto.createHmac("sha256", process.env.PAYOZA_WEBHOOK_SECRET).update(\`\${timestamp}.\${rawBody}\`).digest("hex").
   - Compare with crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected)).
3. For event === "payment.test", return HTTP 200 { ok: true, received: "test" }.
4. For event === "payment.succeeded", read payload.data:
   - data.paymentId (idempotency key: return 200 immediately if already processed!)
   - data.websiteId (must equal "${activePromptSiteId}")
   - data.orderId, data.serviceName, data.orderKind ("plan" or "credits")
   - data.customerEmail & data.customerAccount (look up the matching user in your database)
   - data.amountUsd, data.amountMinor, data.currency
   - data.transactionId, data.receiptNumber
5. Atomically activate the purchased subscription plan or add the credit amount for the matching user, persist data.paymentId so duplicates are ignored, and return HTTP 200 { ok: true, activated: true }.
6. Respond within 8 seconds (Payoza times out after 8s) and run any slow work asynchronously.`
      : promptMode === 'api'
        ? `Add a "Pay with Payoza (USD Wallet)" payment option to this website/app so customers can pay straight from their Payoza USD balance (funded via bKash, Payoneer or Skrill inside Payoza) without leaving your checkout.

Payoza Server Base URL: ${payozaBaseUrl}
Website ID: ${activePromptSiteId}${selectedExtWebsite?.requireApiKey ? `\nAPI Key Header: X-Payoza-Key: ${activePromptApiKey}` : ''}

Implement this exact server-side checkout flow:

1. Create the payment request (call from your server):
   POST ${payozaBaseUrl}/api/v1/checkout/requests
   Headers: Content-Type: application/json${selectedExtWebsite?.requireApiKey ? `, X-Payoza-Key: ${activePromptApiKey}` : ''}
   JSON Body: { "websiteId": "${activePromptSiteId}", "customerEmail": "<email>", "amountUsd": "25.00", "serviceName": "<item or plan>", "orderId": "<unique order id>" }
   Response: 201 { success: true, request: { requestId, status: "awaiting_otp", amountMinor, currency: "USD", expiresAtUtc, ... } }
   (Amount must be between $0.50 and $10,000.00 USD.)

2. Show a 6-digit OTP input and tell the customer: "Open your Payoza Dashboard (${payozaBaseUrl}/dashboard?tab=otp-requests), copy the 1-minute 6-digit OTP for this payment, and paste it here." You may show a 60-second countdown from request.otpExpiresAtUtc.

3. Verify the OTP — this ALSO settles the payment instantly (the wallet debit AND the merchant webhook happen inside this call):
   POST ${payozaBaseUrl}/api/v1/checkout/requests/<requestId>/verify-otp
   JSON Body: { "otp": "<6_digit_code>" }
   Success response:
   {
     "success": true,
     "verified": true,
     "settled": true,
     "settlement": { "attempted": true, "settled": true, "paymentId": "...", "transactionId": "...", "receiptNumber": "...", "webhookStatus": "delivered" },
     "request": { "status": "settled", "paymentId": "...", "transactionId": "...", "receiptNumber": "..." }
   }

4. Handle the result:
   - settled === true → mark the order PAID immediately (do NOT wait or poll). Show request.receiptNumber and request.transactionId.
   - settled === false → the wallet could not be charged; show settlement.error (e.g. "Insufficient USD wallet balance.") and tell the customer to top up then request a fresh OTP. The request returns to "awaiting_otp". Do NOT fulfil the order.
   - OTP problems return HTTP 400 { success: false, error } (wrong OTP, expired OTP, or 5 wrong attempts = locked). Show that message.

5. Activate the order with EITHER of these (both are safe together — activation is idempotent by paymentId):
   (a) The verify-otp response above (settled === true with settlement.paymentId) — fastest.
   (b) The signed "payment.succeeded" webhook Payoza sends to your site URL (see the Wallet Auto-Activation guide) — recommended as the source of truth so activation never depends on the customer's browser.

6. Optional fallback: if a response was lost, poll GET ${payozaBaseUrl}/api/v1/checkout/requests/<requestId> until request.status === "settled". Status flow: awaiting_otp → otp_generated → otp_verified → settled (or expired / locked).`
        : `Add a "Pay with Payoza (USD)" button that creates a Payoza payment request server-side, then guides the customer to their Payoza dashboard to copy the OTP and paste it back on your page.

Payoza Server Base URL: ${payozaBaseUrl}
Website ID: ${activePromptSiteId}${selectedExtWebsite?.requireApiKey ? `\nAPI Key Header: X-Payoza-Key: ${activePromptApiKey}` : ''}

1. When the customer submits their Payoza email and clicks Pay, call from your server:
   POST ${payozaBaseUrl}/api/v1/checkout/requests
   Headers: Content-Type: application/json${selectedExtWebsite?.requireApiKey ? `, X-Payoza-Key: ${activePromptApiKey}` : ''}
   JSON Body: { "websiteId": "${activePromptSiteId}", "customerEmail": "<email>", "amountUsd": "<amount>", "serviceName": "<item or plan>", "orderId": "<unique order id>" }
   Keep the returned request.requestId.

2. Open ${payozaBaseUrl}/dashboard?tab=otp-requests in a new tab so the customer can copy their 1-minute 6-digit OTP.

3. On your checkout page, collect the OTP and submit:
   POST ${payozaBaseUrl}/api/v1/checkout/requests/<requestId>/verify-otp
   JSON Body: { "otp": "<6_digit_code>" }
   → If the response has "settled": true, the wallet is already debited and Payoza dispatched the activation webhook — unlock the order right away using settlement.paymentId / request.receiptNumber.
   → If "settled": false, show settlement.error and let the customer retry with a fresh OTP (the request goes back to "awaiting_otp").

4. The signed "payment.succeeded" webhook to your site URL is the recommended source of truth for final activation.`;

  const handleOpenProofPreview = async (proofUrl: string) => {
    if (!proofUrl.startsWith('/api/v1/uploads/proof/')) {
      setToast({ type: 'error', text: `Proof reference: ${proofUrl}` });
      return;
    }
    try {
      const resp = await authFetch(proofUrl);
      if (!resp.ok) throw new Error('Unable to load proof file.');
      const blob = await resp.blob();
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
      const objUrl = URL.createObjectURL(blob);
      setProofPreviewIsPdf(
        blob.type === 'application/pdf' || proofUrl.toLowerCase().endsWith('.pdf')
      );
      setProofPreviewUrl(objUrl);
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load proof.',
      });
    }
  };

  const onSaveProfile = async (values: UpdateProfileInput) => {
    if (!account) return;
    setSavingProfile(true);
    setToast(null);
    try {
      await updateCustomerPreferences(account.uid, {
        fullName: values.fullName,
        phone: values.phone,
        timezone: values.timezone,
        preferredLanguage: 'en',
        preferredTheme: theme,
      });
      await refreshWorkspace();
      setToast({ type: 'success', text: 'Profile and preferences updated.' });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleTheme = async () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    if (account) {
      await updateCustomerPreferences(account.uid, {
        preferredTheme: nextTheme,
      }).catch(() => {});
    }
  };

  const pendingTopUpCount = topUpRequests.filter(
    (r) => r.status === 'pending' || r.status === 'under_review'
  ).length;

  const activeOtpRequestsCount = incomingCheckoutRequests.filter(
    (r) =>
      r.status === 'awaiting_otp' ||
      r.status === 'otp_generated' ||
      r.status === 'otp_verified'
  ).length;
  const activeSupportCount = userSupportTickets.filter(
    (tkt) =>
      tkt.status === 'open' ||
      tkt.status === 'in_progress' ||
      tkt.status === 'waiting_for_user'
  ).length;
  const pendingAdminTopUpCount = adminTopUps.filter(
    (r) => r.status === 'pending' || r.status === 'under_review'
  ).length;
  const openAdminSupportCount = adminSupportTickets.filter(
    (tkt) =>
      tkt.status === 'open' ||
      tkt.status === 'in_progress' ||
      tkt.status === 'waiting_for_user'
  ).length;
  const inAdminWorkspace = Boolean(isAdmin && workspaceMode === 'admin');

  const navItems: {
    key: TabKey;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { key: 'overview', label: dict.overviewTab, icon: LayoutDashboard },
    { key: 'add-money', label: dict.addMoney, icon: PlusCircle },
    {
      key: 'otp',
      label: dict.otpRequestsTab,
      icon: KeyRound,
      count: activeOtpRequestsCount,
    },
    { key: 'transactions', label: dict.transactions, icon: History },
    {
      key: 'support',
      label: dict.supportTab,
      icon: LifeBuoy,
      count: activeSupportCount,
    },
    { key: 'profile', label: dict.profileSecurity, icon: UserCheck },
  ];

  const adminNavItems: {
    key: AdminTabKey;
    label: string;
    icon: typeof ClipboardCheck;
    count?: number;
  }[] = [
    {
      key: 'admin-topups',
      label: dict.adminTopUpsTab,
      icon: ClipboardCheck,
      count: pendingAdminTopUpCount,
    },
    {
      key: 'admin-users',
      label: dict.adminUsersTab,
      icon: Users,
      count: adminUsers.length > 0 ? adminUsers.length : undefined,
    },
    {
      key: 'admin-methods',
      label: dict.adminMethodsTab,
      icon: CreditCard,
    },
    {
      key: 'admin-rates',
      label: dict.adminRatesTab,
      icon: ArrowLeftRight,
    },
    {
      key: 'admin-websites',
      label: dict.adminWebsitesTab,
      icon: Globe,
    },
    {
      key: 'admin-support',
      label: dict.adminSupportTab,
      icon: LifeBuoy,
      count: openAdminSupportCount,
    },
    {
      key: 'admin-settings',
      label: dict.adminSettingsTab,
      icon: SlidersHorizontal,
    },
  ];

  const websiteMap = new Map(websites.map((w) => [w.websiteId, w]));
  const websiteLogoMap = new Map(websites.map((w) => [w.websiteId, w.logoUrl]));

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] pb-24 lg:pb-0">
      {/* Desktop Fixed Sidebar: Separate Customer Sidebar vs. Dedicated Admin Sidebar */}
      {inAdminWorkspace ? (
        <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:z-40 lg:flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md p-5 justify-between overflow-y-auto shadow-xs">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100 dark:border-slate-800/80">
              <Link to="/" className="block focus:outline-none">
                <PayNovaLogo size="sm" />
              </Link>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60">
                Admin
              </span>
            </div>

            <button
              type="button"
              onClick={() => setWorkspaceMode('customer')}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-200 bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{dict.backToWallet}</span>
            </button>

            <div>
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-slate-500">
                Administration
              </p>
              <nav className="space-y-1 text-xs font-semibold">
                {adminNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeAdminTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setActiveAdminTab(item.key)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#2563EB] text-white shadow-xs font-semibold'
                          : 'text-[#64748B] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#64748B] dark:text-slate-400'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                          active ? 'bg-white text-[#2563EB]' : 'bg-[#F59E0B] text-slate-950'
                        }`}>
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            {/* Admin identity capsule */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 to-amber-700 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                  {authUser.email ? authUser.email[0].toUpperCase() : 'A'}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                    {account?.fullName || authUser.email?.split('@')[0]}
                  </p>
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold uppercase">
                    Admin Console
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  aria-label="Toggle theme"
                  className="p-1.5 rounded-lg text-[#64748B] dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
                >
                  {theme === 'light' ? (
                    <Moon className="w-3.5 h-3.5" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={signOut}
                  aria-label={dict.signOut}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </aside>
      ) : (
        <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:z-40 lg:flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md p-5 justify-between overflow-y-auto shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100 dark:border-slate-800/80">
              <Link to="/" className="block focus:outline-none">
                <PayNovaLogo size="sm" />
              </Link>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900/50">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>

            {/* Interactive Wallet Snapshot Card */}
            <div className="p-3.5 rounded-xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white shadow-sm shadow-blue-500/10 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-blue-100/90 font-medium">
                <span className="flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Wallet Balance</span>
                </span>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 bg-white/15 rounded">
                  USD
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-xl font-bold tabular-nums tracking-tight">
                  {formatCentsToUSD(wallet?.availableBalanceMinor ?? 0)}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('add-money')}
                  className="px-2.5 py-1 text-[11px] font-semibold text-blue-900 bg-white hover:bg-blue-50 active:scale-95 rounded-lg shadow-xs transition-all whitespace-nowrap"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Categorized Navigation */}
            <div className="space-y-4 pt-1">
              <div>
                <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-slate-500">
                  Platform Menu
                </p>
                <nav className="space-y-1 text-xs font-semibold">
                  {navItems.slice(0, 5).map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.key);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-all whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#2563EB] text-white shadow-xs font-semibold'
                            : 'text-[#64748B] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-[#0F172A] dark:hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#64748B] dark:text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                            active ? 'bg-white text-[#2563EB]' : 'bg-[#2563EB] text-white'
                          }`}>
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div>
                <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-slate-500">
                  Account & Support
                </p>
                <nav className="space-y-1 text-xs font-semibold">
                  {navItems.slice(5).map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setActiveTab(item.key)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-all whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#2563EB] text-white shadow-xs font-semibold'
                            : 'text-[#64748B] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-[#0F172A] dark:hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#64748B] dark:text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                            active ? 'bg-white text-[#2563EB]' : 'bg-[#F59E0B] text-slate-900'
                          }`}>
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setWorkspaceMode('admin')}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-white bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-2xs"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span>{dict.adminReview}</span>
                </span>
                {pendingAdminTopUpCount > 0 && (
                  <span className="font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#F59E0B] text-slate-950 shrink-0">
                    {pendingAdminTopUpCount}
                  </span>
                )}
              </button>
            )}

            {/* Customer user capsule */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity"
              >
                <span className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                  {authUser.email ? authUser.email[0].toUpperCase() : 'U'}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                    {account?.fullName || authUser.email?.split('@')[0]}
                  </p>
                  <p className="text-[10px] text-[#64748B] dark:text-slate-400 capitalize truncate">
                    {serverVerification?.role ?? account?.role ?? 'Customer'}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  aria-label="Toggle theme"
                  className="p-1.5 rounded-lg text-[#64748B] dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
                >
                  {theme === 'light' ? (
                    <Moon className="w-3.5 h-3.5" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={signOut}
                  aria-label={dict.signOut}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content with Fixed Top Navbar */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 pt-12 lg:pt-16">
        <header className="fixed top-0 right-0 left-0 lg:left-64 z-30 h-12 lg:h-16 bg-white/90 dark:bg-[#0F172A]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 shadow-2xs transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden shrink-0">
              <Link to="/">
                <PayNovaLogo size="sm" />
              </Link>
            </div>
            
            {/* Desktop dynamic breadcrumb with icon */}
            <div className="hidden lg:flex items-center gap-2 text-xs font-semibold text-[#64748B] dark:text-slate-400 truncate">
              {inAdminWorkspace ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Admin Console</span>
                  <span className="text-slate-300 dark:text-slate-600">/</span>
                  <span className="text-[#0F172A] dark:text-white font-bold">
                    {adminNavItems.find((i) => i.key === activeAdminTab)?.label}
                  </span>
                </>
              ) : (
                <>
                  {(() => {
                    const activeItem = navItems.find((i) => i.key === activeTab);
                    const ActiveIcon = activeItem?.icon || LayoutDashboard;
                    return (
                      <>
                        <ActiveIcon className="w-4 h-4 text-[#2563EB] shrink-0" />
                        <span>Payoza Wallet</span>
                        <span className="text-slate-300 dark:text-slate-600">/</span>
                        <span className="text-[#0F172A] dark:text-white font-bold">
                          {activeItem?.label}
                        </span>
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Quick Live Wallet Balance Chip */}
            <div className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs">
              <span className="text-[11px] text-[#64748B] dark:text-slate-400 hidden sm:inline">Balance:</span>
              <span className="font-mono tabular-nums font-bold text-[#0F172A] dark:text-white text-xs sm:text-sm">
                {formatCentsToUSD(wallet?.availableBalanceMinor ?? 0)}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (inAdminWorkspace) setWorkspaceMode('customer');
                  setActiveTab('add-money');
                }}
                className="text-[10px] font-bold text-[#2563EB] hover:underline uppercase pl-1 border-l border-slate-200 dark:border-slate-700"
              >
                +Add
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMode(inAdminWorkspace ? 'customer' : 'admin');
                  setMobileDrawerOpen(false);
                }}
                className="lg:hidden inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {inAdminWorkspace ? (
                  <>
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    <span className="sm:hidden">Wallet</span>
                    <span className="hidden sm:inline">{dict.backToWallet}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span className="sm:hidden">Admin</span>
                    <span className="hidden sm:inline">{dict.adminReview}</span>
                  </>
                )}
              </button>
            )}

            {!inAdminWorkspace && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profile');
                  setMobileDrawerOpen(false);
                }}
                aria-label={dict.profileSecurity}
                className={`lg:hidden inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-2 border rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'profile'
                    ? 'border-[#2563EB] text-[#2563EB] bg-[#2563EB]/10'
                    : 'border-slate-200 dark:border-slate-700 text-[#64748B] dark:text-slate-400'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" />
              </button>
            )}

            {/* Sync button with spin animation */}
            <button
              type="button"
              onClick={refreshAllData}
              disabled={isRefreshing}
              aria-label={dict.syncBtn}
              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isRefreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
              <span className="hidden sm:inline">{isRefreshing ? 'Syncing...' : dict.syncBtn}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-8 space-y-6 sm:space-y-8">
          {(authError || toast) && (
            <div
              role="status"
              className={`p-3.5 sm:p-4 rounded-xl border text-xs flex items-center justify-between gap-3 sm:gap-4 ${
                authError || toast?.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-[#DC2626] dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-[#16A34A] dark:text-emerald-300'
              }`}
            >
              <span className="break-words min-w-0">{authError || toast?.text}</span>
              {toast && (
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center shrink-0 hover:opacity-75"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {!inAdminWorkspace && activeTab === 'overview' && (
            <OverviewTab
              account={account}
              wallet={wallet}
              userEmail={privateInfo?.email ?? authUser.email ?? ''}
              userRole={serverVerification?.role ?? account?.role ?? 'customer'}
              isAdmin={isAdmin}
              topUpRequests={topUpRequests}
              payments={payments}
              ledgerEntries={ledgerEntries}
              paymentMethods={paymentMethods}
              notifications={notifications}
              activeOtpRequestsCount={activeOtpRequestsCount}
              activeSupportCount={activeSupportCount}
              pendingTopUpCount={pendingTopUpCount}
              onGoToAddMoney={() => setActiveTab('add-money')}
              onGoToOtp={() => setActiveTab('otp')}
              onGoToTransactions={() => setActiveTab('transactions')}
              onGoToProfile={() => setActiveTab('profile')}
              onGoToSupport={() => setActiveTab('support')}
              onGoToAdminWebsites={() => {
                setWorkspaceMode('admin');
                setActiveAdminTab('admin-websites');
              }}
              onMarkNotificationRead={async (notificationId) => {
                await markNotificationRead(notificationId);
                await refreshAllData();
              }}
            />
          )}

          {/* ADD MONEY TAB */}
          {!inAdminWorkspace && activeTab === 'add-money' && (
            <AddMoneyTab
              language={language}
              availableBalanceMinor={wallet?.availableBalanceMinor ?? 0}
              paymentMethods={paymentMethods}
              selectedMethod={selectedMethod}
              selectedMethodCode={selectedMethodCode}
              addMoneyForm={addMoneyForm}
              onSubmitAddMoney={onSubmitAddMoney}
              uploadingProof={uploadingProof}
              uploadedProofUrl={uploadedProofUrl}
              onProofFileChange={handleProofFileChange}
              onClearProof={() => {
                setUploadedProofUrl('');
                addMoneyForm.setValue('proofUrl', '');
              }}
              submittingTopUp={submittingTopUp}
              topUpRequests={topUpRequests}
              onCancelTopUp={handleCancelTopUp}
              onOpenProofPreview={handleOpenProofPreview}
              onCopyAccount={(accountNum) => {
                void navigator.clipboard?.writeText(accountNum);
                setToast({
                  type: 'success',
                  text: 'Account number copied to clipboard.',
                });
              }}
            />
          )}

          {/* DEDICATED OTP REQUESTS TAB */}
          {!inAdminWorkspace && activeTab === 'otp' && (
            <OtpRequestsTab
              language={language}
              timezone={account?.timezone}
              availableBalanceMinor={wallet?.availableBalanceMinor ?? 0}
              incomingCheckoutRequests={incomingCheckoutRequests}
              websiteLogoMap={websiteLogoMap}
              generatedOtps={generatedOtps}
              expiredOtpIds={expiredOtpIds}
              otpNowMs={otpNowMs}
              generatingOtpId={generatingOtpId}
              autoGeneratedReqIds={autoGeneratedReqIds.current}
              onGenerateOtp={handleGenerateOtp}
              onResendOtp={handleResendOtp}
              onRefresh={refreshAllData}
              onGoToAddMoney={() => setActiveTab('add-money')}
            />
          )}

          {/* TRANSACTIONS TAB */}
          {!inAdminWorkspace && activeTab === 'transactions' && (
            <TransactionsTab
              timezone={account?.timezone}
              availableBalanceMinor={wallet?.availableBalanceMinor ?? 0}
              ledgerEntries={ledgerEntries}
              topUpRequests={topUpRequests}
              payments={payments}
              websites={websites}
              onViewReceipt={(p) => setActiveReceipt(p)}
              onOpenProofPreview={handleOpenProofPreview}
              onCancelTopUp={handleCancelTopUp}
              onGoToAddMoney={() => setActiveTab('add-money')}
            />
          )}

          {/* PROFILE & SECURITY TAB */}
          {!inAdminWorkspace && activeTab === 'profile' && (
            <ProfileSecurityTab
              authUser={authUser}
              account={account}
              privateInfo={privateInfo}
              wallet={wallet}
              sessions={sessions}
              serverVerification={serverVerification}
              theme={theme}
              savingProfile={savingProfile}
              onSaveProfile={onSaveProfile}
              onToggleTheme={handleToggleTheme}
              onRevokeSession={async (sessionId) => {
                await revokeUserSession(sessionId);
                await refreshAllData();
                setToast({
                  type: 'success',
                  text: 'Login session revoked.',
                });
              }}
              onRevokeOtherSessions={async (sessionIds) => {
                const count = await revokeOtherUserSessions(sessionIds);
                await refreshAllData();
                setToast({
                  type: 'success',
                  text: `Revoked ${count} older active session${count === 1 ? '' : 's'}.`,
                });
              }}
              onOpenSupportTab={() => setActiveTab('support')}
              onNotify={setToast}
            />
          )}

          {/* SUPPORT TAB */}
          {!inAdminWorkspace && activeTab === 'support' && (
            <SupportCenter
              uid={uid}
              language={language}
              timezone={account?.timezone}
              showDedicatedPageLink
              onNotify={setToast}
            />
          )}

          {/* SEPARATE ADMIN SIDEBAR WORKSPACE */}
          {inAdminWorkspace && (
            <AdminWorkspace
              language={language}
              activeAdminTab={activeAdminTab}
              currentAdminUid={uid}
              timezone={account?.timezone}
              adminTopUps={adminTopUps}
              adminUsers={adminUsers}
              loadingAdminUsers={loadingAdminUsers}
              adminPaymentMethods={adminPaymentMethods}
              adminWebsites={adminWebsites}
              backendWebsites={backendWebsites}
              adminSupportTickets={adminSupportTickets}
              systemConfig={systemConfig}
              onGoToAdminTab={(tab) => setActiveAdminTab(tab)}
              onRefreshSupportTickets={async () => {
                await refetchAdminSupportTickets();
              }}
              onNotifyAdmin={setToast}
              processingAdminId={processingAdminId}
              rejectTargetId={rejectTargetId}
              rejectReason={rejectReason}
              onSetRejectTargetId={setRejectTargetId}
              onSetRejectReason={setRejectReason}
              onAdminApprove={handleAdminApprove}
              onAdminReject={handleAdminReject}
              onOpenProofPreview={handleOpenProofPreview}
              onSyncDefaults={() =>
                ensureDefaultCatalogForAdmin(uid).then(refreshAllData)
              }
              updatingMethodId={updatingMethodId}
              creatingMethod={creatingMethod}
              onUpdatePaymentMethod={handleUpdatePaymentMethod}
              onCreatePaymentMethod={handleCreatePaymentMethod}
              extWebsiteId={extWebsiteId}
              extWebsiteName={extWebsiteName}
              extWebsiteDomain={extWebsiteDomain}
              extWebsiteDescription={extWebsiteDescription}
              extWebsiteLogoUrl={extWebsiteLogoUrl}
              extWebsiteWebhookUrl={extWebsiteWebhookUrl}
              extWebsitePlansUrl={extWebsitePlansUrl}
              uploadingExtLogo={uploadingExtLogo}
              extDefaultService={extDefaultService}
              extRequireApiKey={extRequireApiKey}
              registeringExtSite={registeringExtSite}
              togglingWebsiteId={togglingWebsiteId}
              deletingWebsiteId={deletingWebsiteId}
              updatingLogoWebsiteId={updatingLogoWebsiteId}
              updatingWebhookWebsiteId={updatingWebhookWebsiteId}
              testingWebhookWebsiteId={testingWebhookWebsiteId}
              lastIssuedApiKey={lastIssuedApiKey}
              lastIssuedWebhookSecret={lastIssuedWebhookSecret}
              selectedPromptSiteId={activePromptSiteId}
              promptMode={promptMode}
              generatedIntegrationPrompt={generatedIntegrationPrompt}
              onSetExtWebsiteId={setExtWebsiteId}
              onSetExtWebsiteName={setExtWebsiteName}
              onSetExtWebsiteDomain={setExtWebsiteDomain}
              onSetExtWebsiteDescription={setExtWebsiteDescription}
              onSetExtWebsiteLogoUrl={setExtWebsiteLogoUrl}
              onSetExtWebsiteWebhookUrl={setExtWebsiteWebhookUrl}
              onSetExtWebsitePlansUrl={setExtWebsitePlansUrl}
              onUploadExtWebsiteLogo={handleUploadExtWebsiteLogo}
              onUpdateExistingWebsiteLogo={handleUpdateExistingWebsiteLogo}
              onUpdateExistingWebsiteWebhook={handleUpdateExistingWebsiteWebhook}
              onRotateWebhookSecret={handleRotateWebhookSecret}
              onTestWebhook={handleTestWebhook}
              onSetExtDefaultService={setExtDefaultService}
              onSetExtRequireApiKey={setExtRequireApiKey}
              onRegisterExternalWebsite={handleRegisterExternalWebsite}
              onToggleWebsiteStatus={handleToggleWebsiteStatus}
              onDeleteWebsite={handleDeleteWebsite}
              onSetSelectedPromptSiteId={setSelectedPromptSiteId}
              onSetPromptMode={setPromptMode}
              defaultBalanceInput={defaultBalanceInput}
              applyDefaultToMyWallet={applyDefaultToMyWallet}
              savingDefaultBalance={savingDefaultBalance}
              onSetDefaultBalanceInput={setDefaultBalanceInput}
              onSetApplyDefaultToMyWallet={setApplyDefaultToMyWallet}
              onSaveDefaultBalance={handleSaveDefaultBalance}
              onRefreshUsers={() => void refetchAdminUsers()}
              onInspectUserPrivateInfo={fetchUserPrivateInfoAdmin}
              onUpdateUserAccountStatus={async (targetUid, newStatus) => {
                await updateUserAccountStatusAdmin(uid, targetUid, newStatus);
                await refreshAllData();
                setToast({
                  type: 'success',
                  text: `Account status updated to ${newStatus}.`,
                });
              }}
              onUpdateUserWalletStatus={async (targetUid, newStatus) => {
                await updateUserWalletStatusAdmin(uid, targetUid, newStatus);
                await refreshAllData();
                setToast({
                  type: 'success',
                  text: `Wallet status updated to ${newStatus}.`,
                });
              }}
              onAdjustUserWalletBalance={async (targetUid, params) => {
                await adjustUserWalletBalanceAdmin(uid, targetUid, params);
                await refreshAllData();
                setToast({
                  type: 'success',
                  text: `Applied ${params.direction} of ${formatCentsToUSD(
                    params.amountMinor
                  )}.`,
                });
              }}
            />
          )}
        </main>
      </div>

      {/* Responsive 5-Slot Mobile Bottom Navigation Bar + Slide-Up Menu Sheet */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile workspace navigation menu"
          className="lg:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex flex-col justify-end"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85vh] overflow-y-auto bg-white dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 rounded-t-2xl px-4 pt-3 pb-6 pb-safe space-y-5 shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" />

            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-bold text-[#0F172A] dark:text-white truncate">
                  {account?.fullName ?? authUser.email}
                </p>
                <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                  {inAdminWorkspace
                    ? 'Administrator Console'
                    : `Wallet Balance: ${formatCentsToUSD(
                        wallet?.availableBalanceMinor ?? 0
                      )}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close menu"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                {inAdminWorkspace ? 'Admin Sections' : 'Wallet & Account'}
              </p>
              {inAdminWorkspace
                ? adminNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeAdminTab === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setActiveAdminTab(item.key);
                          setMobileDrawerOpen(false);
                        }}
                        className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                          active
                            ? 'bg-[#2563EB]/10 text-[#2563EB] font-semibold'
                            : 'text-[#0F172A] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="font-mono tabular-nums text-xs font-bold text-[#F59E0B] shrink-0">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })
                : navItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.key);
                          setMobileDrawerOpen(false);
                        }}
                        className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                          active
                            ? 'bg-[#2563EB]/10 text-[#2563EB] font-semibold'
                            : 'text-[#0F172A] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="font-mono tabular-nums text-xs font-bold text-[#2563EB] shrink-0">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2.5">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceMode(inAdminWorkspace ? 'customer' : 'admin');
                    setMobileDrawerOpen(false);
                  }}
                  className="col-span-2 min-h-[46px] flex items-center justify-between gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-white bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-xl"
                >
                  <span className="flex items-center gap-2">
                    {inAdminWorkspace ? (
                      <ArrowLeft className="w-4 h-4 text-[#2563EB]" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                    )}
                    <span>
                      {inAdminWorkspace ? dict.backToWallet : dict.adminReview}
                    </span>
                  </span>
                  {!inAdminWorkspace && pendingAdminTopUpCount > 0 && (
                    <span className="font-mono tabular-nums text-xs font-bold text-[#F59E0B]">
                      {pendingAdminTopUpCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleToggleTheme()}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="w-4 h-4" />
                    <span>Dark Mode</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-4 h-4" />
                    <span>Light Mode</span>
                  </>
                )}
              </button>



              <Link
                to="/"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#64748B] dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <span>Payoza Home</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  void signOut();
                }}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#DC2626] border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl"
              >
                <LogOut className="w-4 h-4" />
                <span>{dict.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label={inAdminWorkspace ? 'Admin mobile navigation' : 'Mobile navigation'}
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px] max-w-lg mx-auto px-1">
          {inAdminWorkspace
            ? (
                [
                  {
                    key: 'admin-topups' as AdminTabKey,
                    shortLabel: 'Top-Ups',
                    icon: ClipboardCheck,
                    badge: pendingAdminTopUpCount,
                  },
                  {
                    key: 'admin-users' as AdminTabKey,
                    shortLabel: 'Users',
                    icon: Users,
                    badge: 0,
                  },
                  {
                    key: 'admin-websites' as AdminTabKey,
                    shortLabel: 'Sites',
                    icon: Globe,
                    badge: 0,
                  },
                  {
                    key: 'admin-support' as AdminTabKey,
                    shortLabel: 'Support',
                    icon: LifeBuoy,
                    badge: openAdminSupportCount,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = !mobileDrawerOpen && activeAdminTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveAdminTab(item.key);
                      setMobileDrawerOpen(false);
                    }}
                    className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 rounded-lg transition-colors ${
                      active
                        ? 'text-[#2563EB]'
                        : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#2563EB]"
                      />
                    )}
                    <div className="relative">
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {item.badge > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F59E0B] text-[#0F172A] text-[10px] font-mono font-bold tabular-nums leading-4 text-center">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                      {item.shortLabel}
                    </span>
                  </button>
                );
              })
            : (
                [
                  {
                    key: 'overview' as TabKey,
                    shortLabel: 'Home',
                    icon: LayoutDashboard,
                    badge: 0,
                  },
                  {
                    key: 'add-money' as TabKey,
                    shortLabel: 'Add',
                    icon: PlusCircle,
                    badge: 0,
                  },
                  {
                    key: 'otp' as TabKey,
                    shortLabel: 'OTP',
                    icon: KeyRound,
                    badge: activeOtpRequestsCount,
                  },
                  {
                    key: 'transactions' as TabKey,
                    shortLabel: 'History',
                    icon: History,
                    badge: 0,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = !mobileDrawerOpen && activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileDrawerOpen(false);
                    }}
                    className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 rounded-lg transition-colors ${
                      active
                        ? 'text-[#2563EB]'
                        : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#2563EB]"
                      />
                    )}
                    <div className="relative">
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {item.badge > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-mono font-bold tabular-nums leading-4 text-center">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                      {item.shortLabel}
                    </span>
                  </button>
                );
              })}

          {(() => {
            const isDrawerTabActive = inAdminWorkspace
              ? activeAdminTab === 'admin-methods' ||
                activeAdminTab === 'admin-rates' ||
                activeAdminTab === 'admin-settings'
              : activeTab === 'support' || activeTab === 'profile';
            const active = mobileDrawerOpen || isDrawerTabActive;
            const menuBadgeCount = inAdminWorkspace ? 0 : activeSupportCount;
            return (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen((prev) => !prev)}
                aria-expanded={mobileDrawerOpen}
                aria-label="Open full workspace menu"
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 rounded-lg transition-colors ${
                  active
                    ? 'text-[#2563EB]'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#2563EB]"
                  />
                )}
                <div className="relative">
                  {mobileDrawerOpen ? (
                    <X className="w-[18px] h-[18px] shrink-0" />
                  ) : (
                    <Menu className="w-[18px] h-[18px] shrink-0" />
                  )}
                  {!mobileDrawerOpen && menuBadgeCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2563EB] text-white text-[10px] font-mono font-bold tabular-nums leading-4 text-center">
                      {menuBadgeCount > 99 ? '99+' : menuBadgeCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                  Menu
                </span>
              </button>
            );
          })()}
        </div>
      </nav>

      {/* Printable Payment Receipt Modal */}
      {activeReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <PayNovaLogo />
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                aria-label="Close receipt"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] shrink-0">Receipt Number</span>
                <span className="font-mono font-semibold text-right break-all">
                  {activeReceipt.receiptNumber}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] shrink-0">Transaction ID</span>
                <span className="font-mono text-right break-all">{activeReceipt.transactionId}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] shrink-0">Customer</span>
                <span className="text-right break-all">{account?.fullName ?? privateInfo?.email}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] shrink-0">Website</span>
                <span className="text-right break-words">
                  {websiteMap.get(activeReceipt.websiteId)?.name ??
                    activeReceipt.websiteId}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] shrink-0">Service</span>
                <span className="text-right break-words">{activeReceipt.serviceName}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B] shrink-0">Order ID</span>
                <span className="font-mono text-right break-all">{activeReceipt.orderId}</span>
              </div>
              <div className="flex justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
                <span className="font-bold">Amount Paid</span>
                <span className="font-mono tabular-nums font-bold text-[#16A34A]">
                  {formatCentsToUSD(activeReceipt.amountMinor)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Status</span>
                <span className="font-semibold text-[#16A34A] capitalize">
                  {activeReceipt.status}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Proof Preview Modal */}
      {proofPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold">Uploaded Payment Proof</h3>
              <button
                type="button"
                aria-label="Close proof preview"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                onClick={() => {
                  URL.revokeObjectURL(proofPreviewUrl);
                  setProofPreviewUrl(null);
                  setProofPreviewIsPdf(false);
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {proofPreviewIsPdf ? (
              <iframe
                src={proofPreviewUrl}
                title="Uploaded payment proof PDF"
                className="w-full h-80 sm:h-96 rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
              />
            ) : (
              <img
                src={proofPreviewUrl}
                alt="Uploaded payment proof"
                referrerPolicy="no-referrer"
                className="w-full max-h-[65vh] object-contain rounded-lg border border-slate-200 dark:border-slate-800"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
