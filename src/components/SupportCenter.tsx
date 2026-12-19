import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  LifeBuoy,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { formatUtcTimestamp } from '../lib/format.ts';
import {
  closeSupportTicketCustomer,
  createSupportTicket,
  fetchTicketMessages,
  fetchUserSupportTickets,
  sendSupportMessage,
} from '../services/supportService.ts';
import type {
  SupportedLanguage,
  SupportTicketCategory,
  SupportTicketStatus,
} from '../types/paynova.ts';

interface SupportCenterProps {
  uid: string;
  language: SupportedLanguage;
  timezone?: string;
  showDedicatedPageLink?: boolean;
  requestedNewCategory?: {
    category: SupportTicketCategory;
    nonce: number;
  } | null;
  onNotify?: (toast: { type: 'success' | 'error'; text: string }) => void;
}

export function getCategoryLabel(
  category: SupportTicketCategory,
  _language?: SupportedLanguage
): string {
  void _language;
  switch (category) {
    case 'topup':
      return 'Add Money / Top-Up';
    case 'payment':
      return 'Payment & OTP';
    case 'refund':
      return 'Refund Inquiry';
    case 'account_security':
      return 'Account Security';
    case 'general':
    default:
      return 'General Support';
  }
}

export function getCategoryBadgeClass(category: SupportTicketCategory): string {
  switch (category) {
    case 'topup':
      return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80';
    case 'payment':
      return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200/80 dark:border-blue-800/80';
    case 'refund':
      return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/80';
    case 'account_security':
      return 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border border-purple-200/80 dark:border-purple-800/80';
    case 'general':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
  }
}

export function getStatusLabel(
  status: SupportTicketStatus,
  _language?: SupportedLanguage
): string {
  void _language;
  switch (status) {
    case 'open':
      return 'Open';
    case 'in_progress':
      return 'In Progress';
    case 'waiting_for_user':
      return 'Reply Ready';
    case 'resolved':
      return 'Resolved';
    case 'closed':
      return 'Closed';
  }
}

export function getStatusTextClass(status: SupportTicketStatus): string {
  switch (status) {
    case 'open':
      return 'text-[#D97706]';
    case 'in_progress':
    case 'waiting_for_user':
      return 'text-[#2563EB]';
    case 'resolved':
      return 'text-[#16A34A]';
    case 'closed':
      return 'text-[#64748B] dark:text-slate-400';
  }
}

export function getStatusBadgeClass(status: SupportTicketStatus): string {
  switch (status) {
    case 'open':
      return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/80';
    case 'in_progress':
      return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200/80 dark:border-blue-800/80';
    case 'waiting_for_user':
      return 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-800/80';
    case 'resolved':
      return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80';
    case 'closed':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700';
  }
}

export const TICKET_TEMPLATES: {
  label: string;
  category: SupportTicketCategory;
  subject: string;
  body: string;
}[] = [
  {
    label: 'bKash TrxID Pending',
    category: 'topup',
    subject: 'bKash Add Money Verification [TrxID]',
    body: 'Hello Payoza Support Team,\n\nI submitted an Add Money deposit via bKash but it is currently pending review.\n- Transaction ID (TrxID): \n- Amount (USD / BDT): \n- Sender Phone Number: \n\nPlease verify and credit my central wallet. Thank you!',
  },
  {
    label: 'OTP Checkout Help',
    category: 'payment',
    subject: 'OTP Checkout Assistance for [Service Name]',
    body: 'Hello Support,\n\nI am trying to pay on a connected website with Payoza OTP checkout.\n- Service Name: \n- Order / Request ID: \n- Issue Encountered: \n\nPlease let me know how to proceed.',
  },
  {
    label: 'Refund Inquiry',
    category: 'refund',
    subject: 'Refund Inquiry for Receipt [REC-...]',
    body: 'Hello Support,\n\nI would like to request a refund for the following service transaction:\n- Receipt Number: \n- Service Name: \n- Reason: \n\nThank you for checking into this.',
  },
  {
    label: 'Account Security',
    category: 'account_security',
    subject: 'Account / Wallet Security Inquiry',
    body: 'Hello Payoza Security Team,\n\nI have an inquiry regarding my account security or ledger balance:\n- Details: \n\nPlease review my session history and advise. Thank you!',
  },
];

export function SupportCenter({
  uid,
  language,
  timezone,
  showDedicatedPageLink = false,
  requestedNewCategory = null,
  onNotify,
}: SupportCenterProps) {
  const queryClient = useQueryClient();
  const composerRef = useRef<HTMLFormElement | null>(null);
  const threadContainerRef = useRef<HTMLDivElement | null>(null);

  const [showNewForm, setShowNewForm] = useState(false);
  const [category, setCategory] = useState<SupportTicketCategory>('topup');
  const [subject, setSubject] = useState('');
  const [initialBody, setInitialBody] = useState('');
  const [creating, setCreating] = useState(false);

  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'closed'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'list' | 'thread'>('list');
  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [closingTicket, setClosingTicket] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!requestedNewCategory) return;
    setCategory(requestedNewCategory.category);
    setShowNewForm(true);
    window.setTimeout(() => {
      composerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 60);
  }, [requestedNewCategory]);

  const pushMessage = (msg: { type: 'success' | 'error'; text: string }) => {
    setLocalFeedback(msg);
    onNotify?.(msg);
  };

  const {
    data: tickets = [],
    isLoading: loadingTickets,
    isFetching: fetchingTickets,
    refetch: refetchTickets,
  } = useQuery({
    queryKey: ['user-support-tickets', uid],
    queryFn: () => fetchUserSupportTickets(uid),
    enabled: Boolean(uid),
  });

  const filteredTickets = useMemo(() => {
    return tickets.filter((tkt) => {
      const isClosedOrResolved =
        tkt.status === 'closed' || tkt.status === 'resolved';
      if (filterStatus === 'active' && isClosedOrResolved) return false;
      if (filterStatus === 'closed' && !isClosedOrResolved) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          tkt.subject.toLowerCase().includes(q) ||
          tkt.ticketId.toLowerCase().includes(q) ||
          tkt.category.toLowerCase().includes(q) ||
          getCategoryLabel(tkt.category, language).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tickets, filterStatus, searchQuery, language]);

  useEffect(() => {
    if (
      filteredTickets.length > 0 &&
      (!selectedTicketId ||
        !filteredTickets.some((tkt) => tkt.ticketId === selectedTicketId))
    ) {
      setSelectedTicketId(filteredTickets[0].ticketId);
    } else if (filteredTickets.length === 0) {
      setSelectedTicketId(null);
      setMobilePane('list');
    }
  }, [filteredTickets, selectedTicketId]);

  const selectedTicket = useMemo(
    () => tickets.find((tkt) => tkt.ticketId === selectedTicketId) ?? null,
    [tickets, selectedTicketId]
  );

  const isSelectedTicketLocked = Boolean(
    selectedTicket &&
      (selectedTicket.status === 'closed' || selectedTicket.status === 'resolved')
  );

  const {
    data: messages = [],
    isLoading: loadingMessages,
    isFetching: fetchingMessages,
    refetch: refetchMessages,
  } = useQuery({
    queryKey: ['ticket-messages', selectedTicketId],
    queryFn: () => fetchTicketMessages(selectedTicketId!),
    enabled: Boolean(selectedTicketId),
  });

  const openTicketCount = useMemo(
    () =>
      tickets.filter(
        (tkt) =>
          tkt.status === 'open' ||
          tkt.status === 'in_progress' ||
          tkt.status === 'waiting_for_user'
      ).length,
    [tickets]
  );

  const closedTicketCount = tickets.length - openTicketCount;

  const handleOpenNewComposer = (presetCategory?: SupportTicketCategory) => {
    if (presetCategory) setCategory(presetCategory);
    setShowNewForm(true);
    window.setTimeout(() => {
      composerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 60);
  };

  const handleSelectTicket = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setMobilePane('thread');
    setReplyBody('');
    window.setTimeout(() => {
      threadContainerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 40);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalFeedback(null);
    setCreating(true);
    try {
      const newId = await createSupportTicket(uid, {
        category,
        subject,
        body: initialBody,
      });
      setSubject('');
      setInitialBody('');
      setShowNewForm(false);
      setFilterStatus('all');
      await queryClient.invalidateQueries({
        queryKey: ['user-support-tickets', uid],
      });
      setSelectedTicketId(newId);
      setMobilePane('thread');
      pushMessage({
        type: 'success',
        text: `Support ticket (${newId}) opened successfully.`,
      });
    } catch (err) {
      pushMessage({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to create support ticket.',
      });
    } finally {
      setCreating(false);
    }
  };

  const submitReply = async () => {
    if (!selectedTicket || !replyBody.trim() || isSelectedTicketLocked) return;
    setLocalFeedback(null);
    setSendingReply(true);
    try {
      await sendSupportMessage({
        ticketId: selectedTicket.ticketId,
        senderUid: uid,
        senderRole: 'customer',
        body: replyBody,
      });
      setReplyBody('');
      await refetchMessages();
      pushMessage({
        type: 'success',
        text: 'Your reply was sent to Payoza Support.',
      });
    } catch (err) {
      pushMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send reply.',
      });
    } finally {
      setSendingReply(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitReply();
  };

  const handleCloseTicket = async () => {
    if (!selectedTicket || isSelectedTicketLocked) return;
    setClosingTicket(true);
    setLocalFeedback(null);
    try {
      await closeSupportTicketCustomer(selectedTicket.ticketId);
      await queryClient.invalidateQueries({
        queryKey: ['user-support-tickets', uid],
      });
      pushMessage({
        type: 'success',
        text: `Ticket ${selectedTicket.ticketId} closed.`,
      });
    } catch (err) {
      pushMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to close ticket.',
      });
    } finally {
      setClosingTicket(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {/* Desk Header */}
        <div className="p-4 sm:p-6 md:p-8 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <LifeBuoy className="w-5 h-5 text-[#2563EB] shrink-0" />
                <span>Support Ticket Desk</span>
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 font-mono tabular-nums">
                Total: {tickets.length} · Active: {openTicketCount} · Closed:{' '}
                {closedTicketCount}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {showDedicatedPageLink && (
                <Link
                  to="/support"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap transition-colors"
                >
                  <span>Full Support Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  void refetchTickets();
                  if (selectedTicketId) void refetchMessages();
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    fetchingTickets || fetchingMessages ? 'animate-spin' : ''
                  }`}
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewForm((prev) => !prev)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap transition-colors flex-1 sm:flex-initial"
              >
                {showNewForm ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    <span>Close Form</span>
                  </>
                ) : (
                  <>
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>New Ticket</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {localFeedback && (
            <div
              role="status"
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                localFeedback.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-[#DC2626] dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-[#16A34A] dark:text-emerald-300'
              }`}
            >
              <span>{localFeedback.text}</span>
              <button
                type="button"
                onClick={() => setLocalFeedback(null)}
                aria-label="Dismiss support status message"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0 hover:opacity-75"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* New Ticket Composer */}
          {showNewForm && (
            <form
              ref={composerRef}
              onSubmit={handleCreateTicket}
              className="p-4 sm:p-6 rounded-xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    Open a New Support Ticket
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                    Include your Request ID, TrxID, or Receipt number for faster review.
                  </p>
                </div>
              </div>

              {/* 1-Click Starter Template Chips */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>1-Click Issue Templates:</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  {TICKET_TEMPLATES.map((tmpl) => (
                    <button
                      key={tmpl.label}
                      type="button"
                      onClick={() => {
                        setCategory(tmpl.category);
                        setSubject(tmpl.subject);
                        setInitialBody(tmpl.body);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] text-[#0F172A] dark:text-slate-200 transition-colors shadow-2xs"
                    >
                      {tmpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="support-category"
                    className="block text-xs font-semibold mb-1.5"
                  >
                    Category
                  </label>
                  <select
                    id="support-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as SupportTicketCategory)
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="topup">
                      {getCategoryLabel('topup', language)}
                    </option>
                    <option value="payment">
                      {getCategoryLabel('payment', language)}
                    </option>
                    <option value="refund">
                      {getCategoryLabel('refund', language)}
                    </option>
                    <option value="account_security">
                      {getCategoryLabel('account_security', language)}
                    </option>
                    <option value="general">
                      {getCategoryLabel('general', language)}
                    </option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="support-subject"
                      className="text-xs font-semibold"
                    >
                      Subject
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                      {subject.length}/180
                    </span>
                  </div>
                  <input
                    id="support-subject"
                    type="text"
                    required
                    minLength={3}
                    maxLength={180}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. bKash Add Money TrxID pending review"
                    className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="support-message"
                    className="text-xs font-semibold"
                  >
                    Message Details
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                    {initialBody.length}/2000
                  </span>
                </div>
                <textarea
                  id="support-message"
                  required
                  rows={4}
                  maxLength={2000}
                  value={initialBody}
                  onChange={(e) => setInitialBody(e.target.value)}
                  placeholder="Describe your issue and include any Request ID, TrxID, or Receipt number..."
                  className="w-full p-3.5 text-base sm:text-xs bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-lg leading-relaxed focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-[#64748B] dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:text-[#0F172A] dark:hover:text-white rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{creating ? 'Submitting...' : 'Submit Ticket'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg overflow-x-auto max-w-full w-full sm:w-fit">
              {(
                [
                  ['all', `All (${tickets.length})`],
                  ['active', `Active (${openTicketCount})`],
                  ['closed', `Closed (${closedTicketCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFilterStatus(key);
                    setMobilePane('list');
                  }}
                  className={`flex-1 sm:flex-initial min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filterStatus === key
                      ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setMobilePane('list');
                }}
                placeholder="Search ticket ID, category, or subject..."
                className="w-full min-h-[44px] sm:min-h-0 pl-9 pr-3.5 py-2 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>
        </div>

        {/* Master-Detail Split View */}
        {loadingTickets ? (
          <div className="px-6 py-12 border-t border-slate-200 dark:border-slate-800 space-y-3 animate-pulse">
            <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
            <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
            <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="p-8 sm:p-12 border-t border-slate-200 dark:border-slate-800 text-center space-y-3 bg-[#F8FAFC]/60 dark:bg-[#0B1120]/50">
            <LifeBuoy className="w-7 h-7 text-[#2563EB] mx-auto" />
            <p className="text-sm font-bold text-[#0F172A] dark:text-white">
              {tickets.length === 0
                ? 'No Support Tickets Yet'
                : 'No Matching Tickets Found'}
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {tickets.length === 0
                ? 'Need help with an Add Money reference, OTP checkout, or account question? Open a ticket to message the Payoza team.'
                : 'Try clearing your search query or switching the ticket status filter above.'}
            </p>
            {!showNewForm && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenNewComposer()}
                  className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>
                    {tickets.length === 0
                      ? 'Create Your First Ticket'
                      : 'Open New Ticket'}
                  </span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="border-t border-slate-200 dark:border-slate-800 grid lg:grid-cols-12">
            {/* Ticket List Pane (hidden on mobile when inspecting a thread) */}
            <div
              className={`lg:col-span-5 lg:border-r border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 lg:max-h-[600px] lg:overflow-y-auto ${
                mobilePane === 'thread' ? 'hidden lg:block' : 'block'
              }`}
            >
              {filteredTickets.map((tkt) => {
                const selected = tkt.ticketId === selectedTicketId;
                return (
                  <button
                    key={tkt.ticketId}
                    type="button"
                    onClick={() => handleSelectTicket(tkt.ticketId)}
                    className={`w-full text-left p-4 sm:p-5 transition-colors flex items-center justify-between gap-3 min-h-[76px] ${
                      selected
                        ? 'bg-blue-50/70 dark:bg-blue-950/25'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold border ${getCategoryBadgeClass(
                            tkt.category
                          )}`}
                        >
                          {getCategoryLabel(tkt.category, language)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold border ${getStatusBadgeClass(
                            tkt.status
                          )}`}
                        >
                          {getStatusLabel(tkt.status, language)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white line-clamp-1">
                        {tkt.subject}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400 truncate">
                        {tkt.ticketId} ·{' '}
                        {formatUtcTimestamp(
                          tkt.updatedAt ?? tkt.createdAt,
                          timezone
                        )}
                      </p>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 ${
                        selected
                          ? 'text-[#2563EB]'
                          : 'text-[#64748B] dark:text-slate-500'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Selected Ticket Thread Pane (hidden on mobile when browsing list) */}
            <div
              ref={threadContainerRef}
              className={`lg:col-span-7 bg-[#F8FAFC]/50 dark:bg-[#0B1120]/50 flex flex-col justify-between min-w-0 ${
                mobilePane === 'list' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {selectedTicket ? (
                <>
                  {/* Mobile Back Bar */}
                  <div className="lg:hidden px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setMobilePane('list')}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-2 -ml-2 text-xs font-semibold text-[#2563EB]"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>All Tickets ({filteredTickets.length})</span>
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold text-[10px] border ${getStatusBadgeClass(
                        selectedTicket.status
                      )}`}
                    >
                      {getStatusLabel(selectedTicket.status, language)}
                    </span>
                  </div>

                  {/* Thread Header */}
                  <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold text-[11px] border ${getCategoryBadgeClass(
                            selectedTicket.category
                          )}`}
                        >
                          {getCategoryLabel(selectedTicket.category, language)}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold text-[11px] border ${getStatusBadgeClass(
                            selectedTicket.status
                          )}`}
                        >
                          {getStatusLabel(selectedTicket.status, language)}
                        </span>
                        <span className="font-mono tabular-nums text-[#64748B] dark:text-slate-400 text-xs">
                          {messages.length} message{messages.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white break-words">
                        {selectedTicket.subject}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                        <span>{selectedTicket.ticketId}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(
                              selectedTicket.ticketId
                            );
                            setCopiedId(true);
                            window.setTimeout(() => setCopiedId(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-sans font-medium"
                        >
                          {copiedId ? (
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
                      </div>
                    </div>

                    {!isSelectedTicketLocked && (
                      <button
                        type="button"
                        disabled={closingTicket}
                        onClick={() => void handleCloseTicket()}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-[#16A34A] border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-[#0F172A] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors shadow-2xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {closingTicket ? 'Closing...' : 'Mark as Closed'}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Conversation Messages */}
                  <div className="p-4 sm:p-6 space-y-3.5 max-h-[380px] sm:max-h-[420px] overflow-y-auto">
                    {loadingMessages ? (
                      <p className="text-xs text-[#64748B] dark:text-slate-400 py-8 text-center">
                        Loading conversation...
                      </p>
                    ) : messages.length === 0 ? (
                      <p className="text-xs text-[#64748B] dark:text-slate-400 py-8 text-center">
                        No messages in this thread yet.
                      </p>
                    ) : (
                      messages.map((msg) => {
                        const isAdminMsg = msg.senderRole === 'admin';
                        return (
                          <div
                            key={msg.messageId}
                            className={`p-4 rounded-xl border text-xs sm:text-[13px] space-y-2 shadow-2xs ${
                              isAdminMsg
                                ? 'mr-2 sm:mr-8 bg-blue-50/80 dark:bg-blue-950/30 border-blue-200/90 dark:border-blue-900/70'
                                : 'ml-2 sm:ml-8 bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pb-1.5 border-b border-slate-100 dark:border-slate-800/60">
                              <div className="flex items-center gap-2">
                                {isAdminMsg ? (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 text-[#2563EB] dark:text-blue-300 font-bold text-[11px]">
                                    <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB]" />
                                    <span>Payoza Support Team</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-white font-bold text-[11px]">
                                    <span>You</span>
                                  </span>
                                )}
                              </div>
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

                  {/* Reply Composer or Locked Banner */}
                  <div className="p-4 sm:p-6 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
                    {isSelectedTicketLocked ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="flex items-start gap-2.5 text-[#64748B] dark:text-slate-400">
                          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#64748B]" />
                          <p className="leading-relaxed">
                            This ticket is{' '}
                            <span className="font-semibold text-[#0F172A] dark:text-white">
                              {selectedTicket.status === 'resolved'
                                ? 'resolved'
                                : 'closed'}
                            </span>
                            . Replies are disabled — open a new ticket if you need further assistance.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenNewComposer(selectedTicket.category)
                          }
                          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span>New Ticket</span>
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleSendReply} className="space-y-3">
                        <textarea
                          rows={3}
                          maxLength={2000}
                          required
                          value={replyBody}
                          onChange={(e) => setReplyBody(e.target.value)}
                          onKeyDown={(e) => {
                            if (
                              (e.metaKey || e.ctrlKey) &&
                              e.key === 'Enter' &&
                              replyBody.trim() &&
                              !sendingReply
                            ) {
                              e.preventDefault();
                              void submitReply();
                            }
                          }}
                          placeholder="Write a follow-up message..."
                          className="w-full p-3 text-base sm:text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg leading-relaxed focus:outline-none focus:border-[#2563EB]"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                            {replyBody.length}/2000
                            <span className="hidden sm:inline font-sans">
                              {' '}
                              · Press Ctrl/Cmd + Enter to send
                            </span>
                          </span>
                          <button
                            type="submit"
                            disabled={sendingReply || !replyBody.trim()}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{sendingReply ? 'Sending...' : 'Send Reply'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
