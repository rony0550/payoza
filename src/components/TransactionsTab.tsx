import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  History,
  PlusCircle,
  Printer,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatCentsToUSD,
  formatPayableAmount,
  formatRatePerUsd,
  formatUtcTimestamp,
} from '../lib/format.ts';
import { WebsiteLogo } from './WebsiteLogo.tsx';
import type {
  ConnectedWebsite,
  PaymentRecord,
  TopUpRequest,
  TopUpStatus,
  WalletLedgerEntry,
} from '../types/paynova.ts';

export type TxFilterType =
  | 'all'
  | 'credit'
  | 'debit'
  | 'pending'
  | 'approved'
  | 'rejected';

type DateRangeFilter = 'all' | '7d' | '30d' | '90d';
type SortOrder = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

interface TransactionsTabProps {
  timezone?: string;
  availableBalanceMinor: number;
  ledgerEntries: WalletLedgerEntry[];
  topUpRequests: TopUpRequest[];
  payments: PaymentRecord[];
  websites: ConnectedWebsite[];
  onViewReceipt: (payment: PaymentRecord) => void;
  onOpenProofPreview: (proofUrl: string) => Promise<void>;
  onCancelTopUp: (requestId: string) => Promise<void>;
  onGoToAddMoney: () => void;
}

interface UnifiedTransactionRow {
  id: string;
  kind: 'ledger' | 'topup';
  filterBucket: 'credit' | 'debit' | 'pending' | 'approved' | 'rejected';
  isApprovedTopUp: boolean;
  title: string;
  subtitle: string;
  description: string;
  primaryReference: string;
  timestampMs: number;
  createdAtRaw: unknown;
  displayAmountMinor: number;
  signedAmountMinor: number;
  direction: 'credit' | 'debit' | 'neutral';
  balanceAfterMinor?: number;
  statusLabel: string;
  statusTone: 'success' | 'danger' | 'warning' | 'muted';
  ledgerEntry?: WalletLedgerEntry;
  payment?: PaymentRecord;
  website?: ConnectedWebsite;
  topUp?: TopUpRequest;
}

function extractTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().getTime();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'seconds' in value &&
    typeof (value as { seconds: number }).seconds === 'number'
  ) {
    return (value as { seconds: number }).seconds * 1000;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function TransactionsTab({
  timezone,
  availableBalanceMinor,
  ledgerEntries,
  topUpRequests,
  payments,
  websites,
  onViewReceipt,
  onOpenProofPreview,
  onCancelTopUp,
  onGoToAddMoney,
}: TransactionsTabProps) {
  const [txFilter, setTxFilter] = useState<TxFilterType>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [txSearch, setTxSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(25);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const websiteMap = useMemo(
    () => new Map(websites.map((w) => [w.websiteId, w])),
    [websites]
  );
  const paymentMap = useMemo(
    () => new Map(payments.map((p) => [p.paymentId, p])),
    [payments]
  );
  const topUpMap = useMemo(
    () => new Map(topUpRequests.map((t) => [t.requestId, t])),
    [topUpRequests]
  );

  const unifiedRows = useMemo<UnifiedTransactionRow[]>(() => {
    const representedTopUpIds = new Set<string>();
    const rows: UnifiedTransactionRow[] = [];

    for (const entry of ledgerEntries) {
      const payment =
        entry.referenceType === 'payment'
          ? paymentMap.get(entry.referenceId)
          : undefined;
      const topUp =
        entry.referenceType === 'topup'
          ? topUpMap.get(entry.referenceId)
          : undefined;
      if (topUp) {
        representedTopUpIds.add(topUp.requestId);
      }

      const website = payment ? websiteMap.get(payment.websiteId) : undefined;
      const isCredit = entry.entryType === 'credit' || entry.creditMinor > 0;
      const displayMinor = isCredit ? entry.creditMinor : entry.debitMinor;
      const signedMinor = isCredit ? entry.creditMinor : -entry.debitMinor;

      let title = isCredit ? 'Wallet Credit' : 'Wallet Debit';
      if (entry.referenceType === 'payment') {
        title = website?.name ?? payment?.serviceName ?? 'Service Payment';
      } else if (entry.referenceType === 'topup') {
        title = topUp
          ? `Add Money (${topUp.paymentMethodCode})`
          : 'Add Money Deposit';
      } else if (entry.referenceType === 'refund') {
        title = 'Refund Credit';
      } else if (entry.referenceType === 'adjustment') {
        title = isCredit ? 'Balance Credit Adjustment' : 'Balance Adjustment';
      }

      const subtitle = payment
        ? `${payment.serviceName} · Receipt ${payment.receiptNumber}`
        : topUp
          ? `TrxID ${topUp.externalTransactionId} · Sender ${topUp.senderReference}`
          : entry.description;

      rows.push({
        id: `led_${entry.ledgerId}`,
        kind: 'ledger',
        filterBucket: isCredit ? 'credit' : 'debit',
        isApprovedTopUp: entry.referenceType === 'topup' && isCredit,
        title,
        subtitle,
        description: entry.description,
        primaryReference: entry.transactionId,
        timestampMs: extractTimestampMs(entry.createdAt),
        createdAtRaw: entry.createdAt,
        displayAmountMinor: displayMinor,
        signedAmountMinor: signedMinor,
        direction: isCredit ? 'credit' : 'debit',
        balanceAfterMinor: entry.balanceAfterMinor,
        statusLabel: 'Settled',
        statusTone: 'success',
        ledgerEntry: entry,
        payment,
        website,
        topUp,
      });
    }

    for (const req of topUpRequests) {
      if (representedTopUpIds.has(req.requestId)) {
        continue;
      }

      const statusMeta: Record<
        TopUpStatus,
        {
          bucket: UnifiedTransactionRow['filterBucket'];
          label: string;
          tone: UnifiedTransactionRow['statusTone'];
        }
      > = {
        pending: { bucket: 'pending', label: 'Pending', tone: 'warning' },
        under_review: {
          bucket: 'pending',
          label: 'Under Review',
          tone: 'warning',
        },
        approved: { bucket: 'approved', label: 'Approved', tone: 'success' },
        rejected: { bucket: 'rejected', label: 'Rejected', tone: 'danger' },
        cancelled: { bucket: 'rejected', label: 'Cancelled', tone: 'muted' },
      };

      const meta = statusMeta[req.status];

      rows.push({
        id: `topup_${req.requestId}`,
        kind: 'topup',
        filterBucket: meta.bucket,
        isApprovedTopUp: req.status === 'approved',
        title: `Add Money (${req.paymentMethodCode})`,
        subtitle: `TrxID ${req.externalTransactionId} · Sender ${req.senderReference}`,
        description: req.note || `Deposit request via ${req.paymentMethodCode}`,
        primaryReference: req.requestId,
        timestampMs: extractTimestampMs(req.createdAt),
        createdAtRaw: req.createdAt,
        displayAmountMinor: req.amountMinor,
        signedAmountMinor: req.status === 'approved' ? req.amountMinor : 0,
        direction: req.status === 'approved' ? 'credit' : 'neutral',
        statusLabel: meta.label,
        statusTone: meta.tone,
        topUp: req,
      });
    }

    return rows;
  }, [ledgerEntries, paymentMap, topUpMap, topUpRequests, websiteMap]);

  const kpiSummary = useMemo(() => {
    let totalCreditsMinor = 0;
    let creditCount = 0;
    let totalDebitsMinor = 0;
    let debitCount = 0;
    let pendingMinor = 0;
    let pendingCount = 0;

    for (const entry of ledgerEntries) {
      if (entry.entryType === 'credit' || entry.creditMinor > 0) {
        totalCreditsMinor += entry.creditMinor;
        creditCount += 1;
      } else {
        totalDebitsMinor += entry.debitMinor;
        debitCount += 1;
      }
    }

    for (const req of topUpRequests) {
      if (req.status === 'pending' || req.status === 'under_review') {
        pendingMinor += req.amountMinor;
        pendingCount += 1;
      }
    }

    return {
      totalCreditsMinor,
      creditCount,
      totalDebitsMinor,
      debitCount,
      pendingMinor,
      pendingCount,
    };
  }, [ledgerEntries, topUpRequests]);

  const filteredRows = useMemo(() => {
    const now = Date.now();
    const cutoffMs =
      dateRange === '7d'
        ? now - 7 * 86_400_000
        : dateRange === '30d'
          ? now - 30 * 86_400_000
          : dateRange === '90d'
            ? now - 90 * 86_400_000
            : 0;
    const queryText = txSearch.trim().toLowerCase();

    const list = unifiedRows.filter((row) => {
      if (txFilter === 'credit' && row.filterBucket !== 'credit') return false;
      if (txFilter === 'debit' && row.filterBucket !== 'debit') return false;
      if (txFilter === 'pending' && row.filterBucket !== 'pending') return false;
      if (
        txFilter === 'approved' &&
        !row.isApprovedTopUp &&
        row.filterBucket !== 'approved'
      ) {
        return false;
      }
      if (txFilter === 'rejected' && row.filterBucket !== 'rejected') {
        return false;
      }

      if (cutoffMs > 0 && row.timestampMs > 0 && row.timestampMs < cutoffMs) {
        return false;
      }

      if (queryText) {
        const haystack = [
          row.title,
          row.subtitle,
          row.description,
          row.primaryReference,
          row.statusLabel,
          row.payment?.orderId,
          row.payment?.receiptNumber,
          row.payment?.serviceName,
          row.website?.name,
          row.topUp?.requestId,
          row.topUp?.externalTransactionId,
          row.topUp?.senderReference,
          row.topUp?.paymentMethodCode,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(queryText)) {
          return false;
        }
      }

      return true;
    });

    list.sort((a, b) => {
      if (sortOrder === 'oldest') return a.timestampMs - b.timestampMs;
      if (sortOrder === 'amount_desc') {
        return b.displayAmountMinor - a.displayAmountMinor;
      }
      if (sortOrder === 'amount_asc') {
        return a.displayAmountMinor - b.displayAmountMinor;
      }
      return b.timestampMs - a.timestampMs;
    });

    return list;
  }, [dateRange, sortOrder, txFilter, txSearch, unifiedRows]);

  const filteredNetMinor = useMemo(
    () =>
      filteredRows.reduce((sum, row) => sum + row.signedAmountMinor, 0),
    [filteredRows]
  );

  const visibleRows = useMemo(
    () => filteredRows.slice(0, visibleLimit),
    [filteredRows, visibleLimit]
  );

  const selectedRow = useMemo(
    () =>
      selectedRowId
        ? unifiedRows.find((r) => r.id === selectedRowId) ?? null
        : null,
    [selectedRowId, unifiedRows]
  );

  const hasActiveFilters =
    txFilter !== 'all' ||
    dateRange !== 'all' ||
    sortOrder !== 'newest' ||
    txSearch.trim().length > 0;

  const handleCopyText = (key: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedField(key);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleExportCsv = () => {
    const header = [
      'Date (Local)',
      'Reference ID',
      'Type',
      'Title',
      'Description',
      'Amount (USD)',
      'Balance After (USD)',
      'Status',
      'Local Payable',
    ];

    const csvRows = [header.map(escapeCsvCell).join(',')];
    for (const row of filteredRows) {
      const amountStr =
        row.direction === 'credit'
          ? `+${(row.displayAmountMinor / 100).toFixed(2)}`
          : row.direction === 'debit'
            ? `-${(row.displayAmountMinor / 100).toFixed(2)}`
            : (row.displayAmountMinor / 100).toFixed(2);
      const balStr =
        typeof row.balanceAfterMinor === 'number'
          ? (row.balanceAfterMinor / 100).toFixed(2)
          : '';
      const payableStr =
        row.topUp?.payableAmountMinor && row.topUp.payableCurrency
          ? formatPayableAmount(
              row.topUp.payableAmountMinor,
              row.topUp.payableCurrency
            )
          : '';

      csvRows.push(
        [
          formatUtcTimestamp(row.createdAtRaw, timezone),
          row.primaryReference,
          row.kind === 'ledger'
            ? row.ledgerEntry?.entryType ?? 'ledger'
            : 'add_money_request',
          row.title,
          row.description,
          amountStr,
          balStr,
          row.statusLabel,
          payableStr,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const blob = new Blob([csvRows.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `payoza-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderStatusText = (
    tone: UnifiedTransactionRow['statusTone'],
    label: string
  ) => {
    if (tone === 'success') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
          {label}
        </span>
      );
    }
    if (tone === 'danger') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-[#DC2626]">
          {label}
        </span>
      );
    }
    if (tone === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-[#D97706]">
          {label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-medium text-[#64748B] dark:text-slate-400">
        {label}
      </span>
    );
  };

  const filterButtons: { key: TxFilterType; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: unifiedRows.length },
    {
      key: 'credit',
      label: 'Credits',
      count: unifiedRows.filter((r) => r.filterBucket === 'credit').length,
    },
    {
      key: 'debit',
      label: 'Payments',
      count: unifiedRows.filter((r) => r.filterBucket === 'debit').length,
    },
    {
      key: 'pending',
      label: 'Pending',
      count: unifiedRows.filter((r) => r.filterBucket === 'pending').length,
    },
    {
      key: 'approved',
      label: 'Approved',
      count: unifiedRows.filter(
        (r) => r.isApprovedTopUp || r.filterBucket === 'approved'
      ).length,
    },
    {
      key: 'rejected',
      label: 'Rejected',
      count: unifiedRows.filter((r) => r.filterBucket === 'rejected').length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
            Transactions & Ledger
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400 mt-1">
            Append-only USD financial ledger, service receipts, and Add Money verification history.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0">
          <div className="sm:text-right">
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Current Balance
            </p>
            <p className="font-mono text-lg font-semibold tabular-nums text-[#0F172A] dark:text-white">
              {formatCentsToUSD(availableBalanceMinor)}
            </p>
          </div>
          {filteredRows.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-white bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Total Credits
          </p>
          <p className="font-mono text-base sm:text-lg font-bold tabular-nums text-[#16A34A]">
            +{formatCentsToUSD(kpiSummary.totalCreditsMinor)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
            {kpiSummary.creditCount}{' '}
            {kpiSummary.creditCount === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Total Payments
          </p>
          <p className="font-mono text-base sm:text-lg font-bold tabular-nums text-[#DC2626]">
            -{formatCentsToUSD(kpiSummary.totalDebitsMinor)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
            {kpiSummary.debitCount}{' '}
            {kpiSummary.debitCount === 1 ? 'payment' : 'payments'}
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Filtered Net
          </p>
          <p
            className={`font-mono text-base sm:text-lg font-bold tabular-nums ${
              filteredNetMinor > 0
                ? 'text-[#16A34A]'
                : filteredNetMinor < 0
                  ? 'text-[#DC2626]'
                  : 'text-[#0F172A] dark:text-white'
            }`}
          >
            {filteredNetMinor > 0 ? '+' : ''}
            {formatCentsToUSD(filteredNetMinor)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
            {filteredRows.length}{' '}
            {filteredRows.length === 1 ? 'record' : 'records'} shown
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Pending Deposits
          </p>
          <p className="font-mono text-base sm:text-lg font-bold tabular-nums text-[#D97706]">
            {formatCentsToUSD(kpiSummary.pendingMinor)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
            {kpiSummary.pendingCount} awaiting review
          </p>
        </div>
      </div>

      {/* Main Ledger Workspace */}
      <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {/* Filter & Search Toolbar */}
        <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Box */}
            <div className="relative flex-1 lg:max-w-md">
              <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={txSearch}
                onChange={(e) => {
                  setTxSearch(e.target.value);
                  setVisibleLimit(25);
                }}
                placeholder="Search TXN ID, receipt, order, TrxID, website..."
                className="w-full min-h-[44px] sm:min-h-0 pl-10 pr-9 py-2 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              {txSearch && (
                <button
                  type="button"
                  onClick={() => setTxSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Date & Sort Controls */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
              <select
                aria-label="Filter by date range"
                value={dateRange}
                onChange={(e) => {
                  setDateRange(e.target.value as DateRangeFilter);
                  setVisibleLimit(25);
                }}
                className="min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs font-medium bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Time</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="90d">Last 90 Days</option>
              </select>

              <select
                aria-label="Sort transactions"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs font-medium bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="amount_desc">Highest Amount</option>
                <option value="amount_asc">Lowest Amount</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setTxFilter('all');
                    setDateRange('all');
                    setSortOrder('newest');
                    setTxSearch('');
                    setVisibleLimit(25);
                  }}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB]/10 rounded-lg whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Segmented Category Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg overflow-x-auto max-w-full w-full lg:w-fit">
            {filterButtons.map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => {
                  setTxFilter(btn.key);
                  setVisibleLimit(25);
                }}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  txFilter === btn.key
                    ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm font-semibold'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <span>{btn.label}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-75">
                  {btn.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Empty / Filtered Empty States */}
        {unifiedRows.length === 0 ? (
          <div className="p-10 sm:p-14 text-center space-y-4">
            <History className="w-8 h-8 text-[#64748B] dark:text-slate-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-base font-semibold text-[#0F172A] dark:text-white">
                No transactions recorded yet
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                Fund your central USD wallet via Add Money or complete a checkout payment on a connected platform to start your ledger history.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onGoToAddMoney}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add Money</span>
              </button>
            </div>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 sm:p-12 text-center space-y-3">
            <Search className="w-7 h-7 text-[#64748B] dark:text-slate-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                No matching transactions found
              </p>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Try clearing your search query or switching to All Time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTxFilter('all');
                setDateRange('all');
                setSortOrder('newest');
                setTxSearch('');
              }}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-lg"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Filters</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Interactive Tap List */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {visibleRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedRowId(row.id)}
                  className="w-full text-left p-4 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 active:bg-slate-100 dark:active:bg-slate-800/60 transition-colors min-h-[68px]"
                >
                  {row.website ? (
                    <WebsiteLogo
                      name={row.website.name}
                      logoUrl={row.website.logoUrl}
                      size="sm"
                    />
                  ) : (
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        row.statusTone === 'warning'
                          ? 'bg-amber-50 dark:bg-amber-950/40 text-[#D97706]'
                          : row.statusTone === 'danger' || row.direction === 'debit'
                            ? 'bg-red-50 dark:bg-red-950/40 text-[#DC2626]'
                            : row.direction === 'credit'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#16A34A]'
                              : 'bg-slate-100 dark:bg-slate-800 text-[#64748B]'
                      }`}
                    >
                      {row.statusTone === 'warning' ? (
                        <Clock className="w-4 h-4" />
                      ) : row.statusTone === 'danger' ? (
                        <XCircle className="w-4 h-4" />
                      ) : row.direction === 'credit' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">
                      {row.title}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                      {row.subtitle}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400 truncate">
                      {formatUtcTimestamp(row.createdAtRaw, timezone)}
                    </p>
                  </div>

                  <div className="text-right shrink-0 space-y-0.5">
                    <p
                      className={`font-mono text-sm tabular-nums font-bold ${
                        row.direction === 'credit'
                          ? 'text-[#16A34A]'
                          : row.direction === 'debit'
                            ? 'text-[#DC2626]'
                            : 'text-[#0F172A] dark:text-white'
                      }`}
                    >
                      {row.direction === 'credit'
                        ? `+${formatCentsToUSD(row.displayAmountMinor)}`
                        : row.direction === 'debit'
                          ? `-${formatCentsToUSD(row.displayAmountMinor)}`
                          : formatCentsToUSD(row.displayAmountMinor)}
                    </p>
                    <div className="flex items-center justify-end gap-1 text-[11px]">
                      {renderStatusText(row.statusTone, row.statusLabel)}
                      <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop High-Density Ledger Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[#64748B] dark:text-slate-400 bg-[#F8FAFC] dark:bg-[#0B1120]">
                    <th className="py-3 pl-6 pr-4 font-semibold">Date & Reference</th>
                    <th className="py-3 pr-4 font-semibold">Activity</th>
                    <th className="py-3 pr-4 font-semibold">Details</th>
                    <th className="py-3 pr-4 font-semibold text-right">Amount</th>
                    <th className="py-3 pr-4 font-semibold text-right">Balance After</th>
                    <th className="py-3 pr-4 font-semibold">Status</th>
                    <th className="py-3 pl-2 pr-6 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {visibleRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedRowId(row.id)}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/35 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 pl-6 pr-4 whitespace-nowrap">
                        <p className="font-mono tabular-nums text-[#0F172A] dark:text-white font-medium">
                          {formatUtcTimestamp(row.createdAtRaw, timezone)}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                          {row.primaryReference}
                        </p>
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          {row.website ? (
                            <WebsiteLogo
                              name={row.website.name}
                              logoUrl={row.website.logoUrl}
                              size="sm"
                            />
                          ) : row.direction === 'credit' ? (
                            <ArrowDownLeft className="w-4 h-4 text-[#16A34A] shrink-0" />
                          ) : row.direction === 'debit' ? (
                            <ArrowUpRight className="w-4 h-4 text-[#DC2626] shrink-0" />
                          ) : (
                            <Clock className="w-4 h-4 text-[#D97706] shrink-0" />
                          )}
                          <span className="font-semibold text-[#0F172A] dark:text-white">
                            {row.title}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 pr-4 max-w-xs">
                        <p className="text-[#0F172A] dark:text-slate-200 truncate">
                          {row.description}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                          {row.subtitle}
                        </p>
                      </td>

                      <td className="py-3.5 pr-4 text-right whitespace-nowrap">
                        <span
                          className={`font-mono tabular-nums font-bold ${
                            row.direction === 'credit'
                              ? 'text-[#16A34A]'
                              : row.direction === 'debit'
                                ? 'text-[#DC2626]'
                                : 'text-[#0F172A] dark:text-white'
                          }`}
                        >
                          {row.direction === 'credit'
                            ? `+${formatCentsToUSD(row.displayAmountMinor)}`
                            : row.direction === 'debit'
                              ? `-${formatCentsToUSD(row.displayAmountMinor)}`
                              : formatCentsToUSD(row.displayAmountMinor)}
                        </span>
                        {row.topUp?.payableAmountMinor &&
                          row.topUp.payableCurrency && (
                            <p className="font-mono text-[11px] tabular-nums text-[#2563EB] mt-0.5">
                              {formatPayableAmount(
                                row.topUp.payableAmountMinor,
                                row.topUp.payableCurrency
                              )}
                            </p>
                          )}
                      </td>

                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-[#0F172A] dark:text-slate-200 whitespace-nowrap">
                        {typeof row.balanceAfterMinor === 'number'
                          ? formatCentsToUSD(row.balanceAfterMinor)
                          : '—'}
                      </td>

                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        {renderStatusText(row.statusTone, row.statusLabel)}
                      </td>

                      <td
                        className="py-3.5 pl-2 pr-6 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-2">
                          {row.payment && (
                            <button
                              type="button"
                              onClick={() => onViewReceipt(row.payment!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-md"
                            >
                              <Printer className="w-3 h-3" />
                              <span>Receipt</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedRowId(row.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {filteredRows.length > visibleRows.length && (
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <span className="text-[#64748B] dark:text-slate-400 font-mono tabular-nums">
                  Showing {visibleRows.length} of {filteredRows.length} transactions
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 25)}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-4 py-2 font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-lg"
                >
                  Load 25 More
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Transaction Details Sheet (Mobile Bottom Sheet / Desktop Centered Modal) */}
      {selectedRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Transaction details"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setSelectedRowId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto bg-white dark:bg-[#0F172A] border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-6 pb-safe space-y-5 shadow-2xl"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" />

            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  {renderStatusText(selectedRow.statusTone, selectedRow.statusLabel)}
                  <span aria-hidden="true" className="text-[#64748B]">·</span>
                  <span className="font-mono text-[#64748B] dark:text-slate-400">
                    {formatUtcTimestamp(selectedRow.createdAtRaw, timezone)}
                  </span>
                </div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white break-words">
                  {selectedRow.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRowId(null)}
                aria-label="Close transaction details"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Amount Highlight */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  {selectedRow.direction === 'credit'
                    ? 'Credited to Wallet'
                    : selectedRow.direction === 'debit'
                      ? 'Paid from Wallet'
                      : 'Requested USD Credit'}
                </p>
                <p
                  className={`font-mono text-2xl font-bold tabular-nums mt-0.5 ${
                    selectedRow.direction === 'credit'
                      ? 'text-[#16A34A]'
                      : selectedRow.direction === 'debit'
                        ? 'text-[#DC2626]'
                        : 'text-[#0F172A] dark:text-white'
                  }`}
                >
                  {selectedRow.direction === 'credit'
                    ? `+${formatCentsToUSD(selectedRow.displayAmountMinor)}`
                    : selectedRow.direction === 'debit'
                      ? `-${formatCentsToUSD(selectedRow.displayAmountMinor)}`
                      : formatCentsToUSD(selectedRow.displayAmountMinor)}
                </p>
              </div>
              {typeof selectedRow.balanceAfterMinor === 'number' && (
                <div className="text-right">
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Balance After
                  </p>
                  <p className="font-mono text-sm font-bold tabular-nums text-[#0F172A] dark:text-white mt-0.5">
                    {formatCentsToUSD(selectedRow.balanceAfterMinor)}
                  </p>
                </div>
              )}
            </div>

            {/* Structured Reference Metadata */}
            <div className="space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                  Description
                </span>
                <span className="text-right text-[#0F172A] dark:text-white break-words">
                  {selectedRow.description}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                  Reference ID
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText('primaryRef', selectedRow.primaryReference)
                  }
                  className="inline-flex items-center gap-1.5 font-mono text-[#0F172A] dark:text-white hover:text-[#2563EB] text-right break-all"
                >
                  <span>{selectedRow.primaryReference}</span>
                  {copiedField === 'primaryRef' ? (
                    <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  )}
                </button>
              </div>

              {selectedRow.payment && (
                <>
                  <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                    <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                      Receipt Number
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          'receiptNum',
                          selectedRow.payment!.receiptNumber
                        )
                      }
                      className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0F172A] dark:text-white hover:text-[#2563EB]"
                    >
                      <span>{selectedRow.payment.receiptNumber}</span>
                      {copiedField === 'receiptNum' ? (
                        <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                    <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                      Order ID
                    </span>
                    <span className="font-mono text-[#0F172A] dark:text-white break-all text-right">
                      {selectedRow.payment.orderId}
                    </span>
                  </div>
                </>
              )}

              {selectedRow.topUp && (
                <>
                  <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                    <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                      Payment Method
                    </span>
                    <span className="font-mono font-semibold text-[#0F172A] dark:text-white">
                      {selectedRow.topUp.paymentMethodCode}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                    <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                      Sender Reference
                    </span>
                    <span className="font-mono text-[#0F172A] dark:text-white break-all text-right">
                      {selectedRow.topUp.senderReference}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                    <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                      External TrxID
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          'extTxn',
                          selectedRow.topUp!.externalTransactionId
                        )
                      }
                      className="inline-flex items-center gap-1.5 font-mono text-[#0F172A] dark:text-white hover:text-[#2563EB] break-all text-right"
                    >
                      <span>{selectedRow.topUp.externalTransactionId}</span>
                      {copiedField === 'extTxn' ? (
                        <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                      )}
                    </button>
                  </div>
                  {typeof selectedRow.topUp.payableAmountMinor === 'number' &&
                    selectedRow.topUp.payableCurrency && (
                      <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800/70">
                        <span className="text-[#64748B] dark:text-slate-400 shrink-0">
                          Local Payable Total
                        </span>
                        <span className="font-mono font-semibold text-[#2563EB] text-right">
                          {formatPayableAmount(
                            selectedRow.topUp.payableAmountMinor,
                            selectedRow.topUp.payableCurrency
                          )}
                          {typeof selectedRow.topUp.ratePerUsd === 'number'
                            ? ` (${formatRatePerUsd(
                                selectedRow.topUp.ratePerUsd,
                                selectedRow.topUp.payableCurrency
                              )})`
                            : ''}
                        </span>
                      </div>
                    )}
                  {selectedRow.topUp.rejectionReason && (
                    <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-[#DC2626] dark:text-red-300">
                      Rejection Reason: {selectedRow.topUp.rejectionReason}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
              {selectedRow.payment && (
                <button
                  type="button"
                  onClick={() => {
                    const p = selectedRow.payment!;
                    setSelectedRowId(null);
                    onViewReceipt(p);
                  }}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>View Printable Receipt</span>
                </button>
              )}

              {selectedRow.topUp?.proofUrl && (
                <button
                  type="button"
                  onClick={() => void onOpenProofPreview(selectedRow.topUp!.proofUrl!)}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB]/10 rounded-lg"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Inspect Proof</span>
                </button>
              )}

              {selectedRow.topUp?.status === 'pending' && (
                <button
                  type="button"
                  disabled={cancellingId === selectedRow.topUp.requestId}
                  onClick={async () => {
                    const reqId = selectedRow.topUp!.requestId;
                    setCancellingId(reqId);
                    try {
                      await onCancelTopUp(reqId);
                      setSelectedRowId(null);
                    } finally {
                      setCancellingId(null);
                    }
                  }}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#DC2626] border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 rounded-lg"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>
                    {cancellingId === selectedRow.topUp.requestId
                      ? 'Cancelling...'
                      : 'Cancel Request'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedRowId(null)}
                className="min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
