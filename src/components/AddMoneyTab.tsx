import { useState, type ChangeEvent } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  History,
  PlusCircle,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  calculatePayableMinor,
  formatCentsToUSD,
  formatPayableAmount,
  formatRatePerUsd,
  getEffectiveMethodRate,
  parseUSDStringToCents,
} from '../lib/format.ts';
import type { AddMoneyInput } from '../lib/validation.ts';
import type {
  PaymentMethodConfig,
  SupportedLanguage,
  TopUpRequest,
} from '../types/paynova.ts';

interface AddMoneyTabProps {
  language: SupportedLanguage;
  availableBalanceMinor: number;
  paymentMethods: PaymentMethodConfig[];
  selectedMethod: PaymentMethodConfig | null;
  selectedMethodCode: string;
  addMoneyForm: UseFormReturn<AddMoneyInput>;
  onSubmitAddMoney: (values: AddMoneyInput) => Promise<void>;
  uploadingProof: boolean;
  uploadedProofUrl: string;
  onProofFileChange: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onClearProof: () => void;
  submittingTopUp: boolean;
  topUpRequests: TopUpRequest[];
  onCancelTopUp: (requestId: string) => Promise<void>;
  onOpenProofPreview: (proofUrl: string) => Promise<void>;
  onCopyAccount: (text: string) => void;
}

function MethodThumb({ code, displayName }: { code: string; displayName: string }) {
  const [imgError, setImgError] = useState(false);

  if (!imgError && code === 'BKASH_PERSONAL') {
    return (
      <img
        src="/assets/aistudio/bkash_2bd6f6fd.png"
        alt={displayName}
        onError={() => setImgError(true)}
        className="w-7 h-7 sm:w-9 sm:h-9 object-contain rounded-lg bg-white p-0.5 sm:p-1 border border-slate-200 dark:border-slate-700 shrink-0"
        referrerPolicy="no-referrer"
      />
    );
  }
  if (!imgError && code === 'RIZON_USD') {
    return (
      <img
        src="/assets/aistudio/download_d89c58ad.png"
        alt={displayName}
        onError={() => setImgError(true)}
        className="w-7 h-7 sm:w-9 sm:h-9 object-contain rounded-lg bg-[#FFFF00] p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
        referrerPolicy="no-referrer"
      />
    );
  }
  if (!imgError && code === 'SKRILL_USD') {
    return (
      <img
        src="/assets/aistudio/images_5d9c0f93.jpg"
        alt={displayName}
        onError={() => setImgError(true)}
        className="w-7 h-7 sm:w-9 sm:h-9 object-contain rounded-lg bg-white p-0.5 sm:p-1 border border-slate-200 dark:border-slate-700 shrink-0"
        referrerPolicy="no-referrer"
      />
    );
  }
  if (code === 'NETELLER_USD') {
    return (
      <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#78BE20] text-white flex items-center justify-center font-bold text-xs sm:text-sm shrink-0">
        N
      </div>
    );
  }
  return (
    <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center font-semibold text-xs sm:text-sm shrink-0">
      {displayName.charAt(0).toUpperCase()}
    </div>
  );
}

const QUICK_AMOUNTS = ['10.00', '25.00', '50.00', '100.00', '250.00'] as const;

export function AddMoneyTab({
  language: _language,
  availableBalanceMinor: _availableBalanceMinor,
  paymentMethods,
  selectedMethod,
  selectedMethodCode,
  addMoneyForm,
  onSubmitAddMoney,
  uploadingProof,
  uploadedProofUrl,
  onProofFileChange,
  onClearProof,
  submittingTopUp,
  topUpRequests,
  onCancelTopUp,
  onOpenProofPreview,
  onCopyAccount,
}: AddMoneyTabProps) {
  void _language;
  void _availableBalanceMinor;
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [mobileView, setMobileView] = useState<'form' | 'history'>('form');
  const [showInstructionsMobile, setShowInstructionsMobile] = useState(false);
  const [showDateMobile, setShowDateMobile] = useState(false);
  const [showNoteField, setShowNoteField] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'pending' | 'approved'>('all');

  const watchedAmountUsd = addMoneyForm.watch('amountUsd') ?? '';
  const watchedPaymentDate = addMoneyForm.watch('paymentDate') ?? '';
  const amountCentsPreview = parseUSDStringToCents(watchedAmountUsd) ?? 0;
  const selectedRate = selectedMethod
    ? getEffectiveMethodRate(selectedMethod)
    : null;
  const payableMinorPreview =
    selectedRate && amountCentsPreview > 0
      ? calculatePayableMinor(amountCentsPreview, selectedRate.ratePerUsd)
      : 0;

  const isAmountOutOfRange = Boolean(
    selectedMethod &&
      amountCentsPreview > 0 &&
      (amountCentsPreview < selectedMethod.minAmountMinor ||
        amountCentsPreview > selectedMethod.maxAmountMinor)
  );

  const filteredRequests = topUpRequests.filter((req) => {
    if (historyFilter === 'pending') {
      return req.status === 'pending' || req.status === 'under_review';
    }
    if (historyFilter === 'approved') {
      return req.status === 'approved';
    }
    return true;
  });

  const handleCopy = (accountNum: string) => {
    onCopyAccount(accountNum);
    setCopiedAccount(true);
    window.setTimeout(() => setCopiedAccount(false), 1800);
  };

  const getMethodInstructions = (method: PaymentMethodConfig): string => {
    const raw = method.instructions?.trim() || '';
    if (raw && !/[\u0980-\u09FF]/.test(raw)) return raw;
    if (method.code === 'BKASH_PERSONAL') {
      return 'Send money to the bKash Personal number above, then enter your sender bKash number and Transaction ID (TrxID) below.';
    }
    if (method.code === 'SKRILL_USD') {
      return 'Send USD to the Skrill email above, then enter your Skrill email and Transaction ID below.';
    }
    if (method.code === 'NETELLER_USD') {
      return 'Send USD to the Neteller email above, then enter your Neteller email and Transaction ID below.';
    }
    if (method.code === 'RIZON_USD') {
      return 'Send USD to the Rizon username above inside the Rizon app, then enter your Rizon username and Transaction ID below.';
    }
    return 'Send funds to the account above and submit your sender reference and Transaction ID below for verification.';
  };

  const renderStatusLabel = (status: TopUpRequest['status']) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Approved</span>
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Rejected</span>
        </span>
      );
    }
    if (status === 'cancelled') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
          <X className="w-3.5 h-3.5 shrink-0" />
          <span>Cancelled</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706]">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{status === 'under_review' ? 'Under Review' : 'Pending'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6 w-full min-w-0">

      {/* Mobile-only Compact Section Switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-xl w-full min-w-0">
        <button
          type="button"
          onClick={() => setMobileView('form')}
          className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            mobileView === 'form'
              ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
              : 'text-[#64748B] dark:text-slate-400'
          }`}
        >
          New Deposit
        </button>
        <button
          type="button"
          onClick={() => setMobileView('history')}
          className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
            mobileView === 'history'
              ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
              : 'text-[#64748B] dark:text-slate-400'
          }`}
        >
          <span>Deposit History</span>
          <span className="font-mono text-[11px] opacity-75">
            {topUpRequests.length}
          </span>
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start w-full min-w-0">
        {/* Left: Guided Deposit Form */}
        <form
          onSubmit={addMoneyForm.handleSubmit(onSubmitAddMoney)}
          className={`${
            mobileView === 'form' ? 'block' : 'hidden lg:block'
          } lg:col-span-7 min-w-0 w-full bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden`}
          noValidate
        >
          {/* Step 1: Compact Payment Method Selector */}
          <div className="p-3.5 sm:p-6 space-y-3 sm:space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <h2 className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white shrink-0">
                1. Payment Method
              </h2>
              {selectedMethod && (
                <span className="text-[11px] sm:text-xs font-mono tabular-nums text-[#64748B] dark:text-slate-400 truncate">
                  {formatCentsToUSD(selectedMethod.minAmountMinor)} –{' '}
                  {formatCentsToUSD(selectedMethod.maxAmountMinor)}
                </span>
              )}
            </div>

            {paymentMethods.length === 0 ? (
              <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                No active payment methods configured yet. Contact an administrator.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:gap-3 w-full min-w-0">
                {paymentMethods.map((method) => {
                  const isSelected = selectedMethodCode === method.code;
                  const methodRate = getEffectiveMethodRate(method);
                  return (
                    <button
                      key={method.methodId}
                      type="button"
                      onClick={() => addMoneyForm.setValue('paymentMethodCode', method.code)}
                      className={`min-w-0 w-full flex items-center gap-2 sm:gap-3 p-2.5 sm:p-3.5 rounded-xl sm:rounded-lg border text-left transition-colors ${
                        isSelected
                          ? 'border-[#2563EB] bg-[#2563EB]/8 ring-1 ring-[#2563EB]/30 text-[#0F172A] dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-[#0F172A] dark:text-slate-200'
                      }`}
                    >
                      <MethodThumb code={method.code} displayName={method.displayName} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] sm:text-xs font-semibold truncate">
                          {method.displayName}
                        </p>
                        <p className="hidden sm:block text-[11px] font-mono text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                          {method.accountNumber || method.code}
                        </p>
                        <p className="text-[10px] sm:text-[11px] font-mono font-semibold text-[#2563EB] truncate mt-0.5">
                          {formatRatePerUsd(
                            methodRate.ratePerUsd,
                            methodRate.payableCurrency
                          )}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {addMoneyForm.formState.errors.paymentMethodCode && (
              <p className="text-xs text-[#DC2626]">
                {addMoneyForm.formState.errors.paymentMethodCode.message}
              </p>
            )}

            {/* Compact Destination Account Strip */}
            {selectedMethod && selectedRate && (
              <div className="p-3 sm:p-0 sm:pt-4 rounded-xl sm:rounded-none bg-[#F8FAFC] sm:bg-transparent dark:bg-[#0B1120] sm:dark:bg-transparent border border-slate-200 dark:border-slate-800 sm:border-0 sm:border-t sm:border-slate-100 sm:dark:border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                      Send to ({selectedMethod.accountTitle || selectedMethod.displayName})
                    </p>
                    <p className="font-mono font-semibold text-sm text-[#0F172A] dark:text-white break-all mt-0.5">
                      {selectedMethod.accountNumber}
                    </p>
                  </div>

                  {selectedMethod.accountNumber && (
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedMethod.accountNumber ?? '')}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedAccount ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                          <span className="text-[#16A34A]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] sm:text-xs font-mono font-semibold text-[#2563EB]">
                    Rate:{' '}
                    {formatRatePerUsd(
                      selectedRate.ratePerUsd,
                      selectedRate.payableCurrency
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowInstructionsMobile((v) => !v)}
                    className="sm:hidden text-[11px] font-medium text-[#64748B] dark:text-slate-400 underline underline-offset-2"
                  >
                    {showInstructionsMobile ? 'Hide guide' : 'How to send?'}
                  </button>
                </div>

                <p
                  className={`${
                    showInstructionsMobile ? 'block' : 'hidden sm:block'
                  } text-xs text-[#64748B] dark:text-slate-400 leading-relaxed`}
                >
                  {getMethodInstructions(selectedMethod)}
                </p>
              </div>
            )}
          </div>

          {/* Step 2: Compact Amount */}
          <div className="p-3.5 sm:p-6 space-y-3 sm:space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <label
                htmlFor="add-amount"
                className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white"
              >
                2. Deposit Amount (USD)
              </label>
              {amountCentsPreview > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums shrink-0 ${
                    isAmountOutOfRange
                      ? 'text-[#DC2626] font-medium'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  {formatCentsToUSD(amountCentsPreview)}
                </span>
              )}
            </div>

            <div className="relative w-full min-w-0">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none font-mono text-sm font-semibold text-[#64748B]">
                $
              </span>
              <input
                id="add-amount"
                type="text"
                inputMode="decimal"
                placeholder="25.00"
                {...addMoneyForm.register('amountUsd')}
                className="w-full min-w-0 min-h-[44px] pl-8 pr-14 py-2 text-base font-mono font-semibold tabular-nums bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-xs font-mono text-[#64748B]">
                USD
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:gap-2 w-full min-w-0">
              {QUICK_AMOUNTS.map((amt) => {
                const isActive = watchedAmountUsd.trim() === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() =>
                      addMoneyForm.setValue('amountUsd', amt, { shouldValidate: true })
                    }
                    className={`min-h-[38px] sm:min-h-0 px-1 sm:px-3 py-1.5 text-[11px] sm:text-xs font-mono font-medium rounded-lg border transition-colors whitespace-nowrap text-center ${
                      isActive
                        ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                        : 'border-slate-200 dark:border-slate-700 text-[#64748B] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="sm:hidden">${Number(amt)}</span>
                    <span className="hidden sm:inline">${amt}</span>
                  </button>
                );
              })}
            </div>

            {selectedMethod && selectedRate && payableMinorPreview > 0 && (
              <div className="p-3 sm:p-4 rounded-lg bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 w-full min-w-0">
                <div className="text-xs min-w-0 flex-1">
                  <p className="font-semibold text-[#0F172A] dark:text-white truncate">
                    Payable via {selectedMethod.displayName}
                  </p>
                  <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                    {formatCentsToUSD(amountCentsPreview)} ×{' '}
                    {formatRatePerUsd(
                      selectedRate.ratePerUsd,
                      selectedRate.payableCurrency
                    )}
                  </p>
                </div>
                <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[#2563EB] shrink-0">
                  {formatPayableAmount(
                    payableMinorPreview,
                    selectedRate.payableCurrency
                  )}
                </p>
              </div>
            )}

            {isAmountOutOfRange && selectedMethod && (
              <p className="text-xs text-[#DC2626]">
                {`Amount must be between ${formatCentsToUSD(selectedMethod.minAmountMinor)} and ${formatCentsToUSD(selectedMethod.maxAmountMinor)}.`}
              </p>
            )}
            {addMoneyForm.formState.errors.amountUsd && (
              <p className="text-xs text-[#DC2626]">
                {addMoneyForm.formState.errors.amountUsd.message}
              </p>
            )}
          </div>

          {/* Step 3: Compact Transfer Details & Submit */}
          <div className="p-3.5 sm:p-6 space-y-3.5 sm:space-y-5 min-w-0">
            <h2 className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white">
              3. Transfer Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full min-w-0">
              <div>
                <label
                  htmlFor="add-sender"
                  className="block text-xs font-medium text-[#0F172A] dark:text-slate-200 mb-1"
                >
                  {selectedMethod?.code === 'RIZON_USD'
                    ? 'Your Rizon Username'
                    : 'Sender Number or Email'}
                </label>
                <input
                  id="add-sender"
                  type="text"
                  placeholder={
                    selectedMethod?.code === 'RIZON_USD'
                      ? 'e.g. @your_rizon_username'
                      : 'e.g. 01712345678 or you@skrill.com'
                  }
                  {...addMoneyForm.register('senderReference')}
                  className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                {addMoneyForm.formState.errors.senderReference && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {addMoneyForm.formState.errors.senderReference.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="add-txn"
                  className="block text-xs font-medium text-[#0F172A] dark:text-slate-200 mb-1"
                >
                  Transaction ID (TrxID)
                </label>
                <input
                  id="add-txn"
                  type="text"
                  placeholder="e.g. 9G87H654KL"
                  {...addMoneyForm.register('externalTransactionId')}
                  className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm font-mono bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                {addMoneyForm.formState.errors.externalTransactionId && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {addMoneyForm.formState.errors.externalTransactionId.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full min-w-0">
              <div className={`${showDateMobile ? 'block' : 'hidden sm:block'} min-w-0`}>
                <label
                  htmlFor="add-date"
                  className="block text-xs font-medium text-[#0F172A] dark:text-slate-200 mb-1"
                >
                  Payment Date
                </label>
                <input
                  id="add-date"
                  type="date"
                  {...addMoneyForm.register('paymentDate')}
                  className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="add-proof-file"
                  className="block text-xs font-medium text-[#0F172A] dark:text-slate-200 mb-1"
                >
                  Receipt Screenshot (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="add-proof-file"
                    className={`flex-1 min-h-[44px] flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0B1120] border rounded-lg cursor-pointer transition-colors min-w-0 ${
                      uploadedProofUrl
                        ? 'border-[#16A34A] text-[#16A34A]'
                        : 'border-slate-200 dark:border-slate-700 text-[#64748B] dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {uploadingProof
                        ? 'Uploading...'
                        : uploadedProofUrl
                          ? 'Proof attached'
                          : 'Upload PNG, JPG or PDF'}
                    </span>
                  </label>
                  {uploadedProofUrl && (
                    <button
                      type="button"
                      onClick={onClearProof}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 border border-slate-200 dark:border-slate-700 rounded-lg text-[#64748B] hover:text-[#DC2626] transition-colors shrink-0"
                      aria-label="Remove proof file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <input
                  id="add-proof-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={onProofFileChange}
                  className="sr-only"
                />
              </div>
            </div>

            {/* Compact Optional Toggles Row */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowDateMobile((v) => !v)}
                  className="sm:hidden text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white font-mono"
                >
                  Date: {watchedPaymentDate || 'Today'}{' '}
                  <span className="font-sans text-[#2563EB] font-medium ml-1">
                    {showDateMobile ? 'Hide' : 'Change'}
                  </span>
                </button>

                {!showNoteField && (
                  <button
                    type="button"
                    onClick={() => setShowNoteField(true)}
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    + Add optional note
                  </button>
                )}
              </div>

              {showNoteField && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="add-note"
                      className="text-xs font-medium text-[#0F172A] dark:text-slate-200"
                    >
                      Note (Optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        addMoneyForm.setValue('note', '');
                        setShowNoteField(false);
                      }}
                      className="text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                    >
                      Hide
                    </button>
                  </div>
                  <input
                    id="add-note"
                    type="text"
                    placeholder="Any extra context for verification..."
                    {...addMoneyForm.register('note')}
                    className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={
                submittingTopUp ||
                uploadingProof ||
                paymentMethods.length === 0
              }
              className="w-full min-h-[46px] py-3 px-6 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span>
                {submittingTopUp
                  ? 'Submitting Request...'
                  : 'Submit Add Money Request'}
              </span>
            </button>
          </div>
        </form>

        {/* Right: Clean Deposit History */}
        <div
          className={`${
            mobileView === 'history' ? 'block' : 'hidden lg:block'
          } lg:col-span-5 min-w-0 w-full bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}
        >
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                Deposit History
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                {topUpRequests.length} total
              </span>
            </div>

            {topUpRequests.length > 0 && (
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'pending', label: 'Pending' },
                    { key: 'approved', label: 'Approved' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setHistoryFilter(item.key)}
                    className={`min-h-[38px] sm:min-h-0 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      historyFilter === item.key
                        ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
                        : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <History className="w-6 h-6 text-[#64748B] dark:text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-[#0F172A] dark:text-white">
                No deposit requests yet
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400 max-w-xs mx-auto">
                Submitted requests and their verification status will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {filteredRequests.map((req) => (
                <div key={req.requestId} className="p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {formatCentsToUSD(req.amountMinor)}
                    </span>
                    {renderStatusLabel(req.status)}
                  </div>

                  {typeof req.payableAmountMinor === 'number' &&
                    req.payableCurrency && (
                      <p className="text-xs font-mono font-semibold tabular-nums text-[#2563EB]">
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
                      </p>
                    )}

                  <p className="text-xs text-[#64748B] dark:text-slate-400 font-mono break-all">
                    {req.paymentMethodCode} · {req.externalTransactionId} · {req.paymentDate}
                  </p>

                  {req.rejectionReason && (
                    <p className="text-xs text-[#DC2626] pt-0.5">
                      Reason: {req.rejectionReason}
                    </p>
                  )}

                  {(req.proofUrl || req.status === 'pending') && (
                    <div className="flex items-center justify-between gap-4 pt-1">
                      {req.proofUrl ? (
                        <button
                          type="button"
                          onClick={() => onOpenProofPreview(req.proofUrl ?? '')}
                          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View Proof</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      {req.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onCancelTopUp(req.requestId)}
                          className="min-h-[36px] sm:min-h-0 text-xs font-medium text-[#DC2626] hover:underline whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
