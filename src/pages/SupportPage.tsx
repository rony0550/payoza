import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  HelpCircle,
  KeyRound,
  LifeBuoy,
  LockKeyhole,
  Mail,
  MessageSquare,
  MessageSquarePlus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { Footer } from '../components/Footer.tsx';
import { Navbar } from '../components/Navbar.tsx';
import { SupportCenter } from '../components/SupportCenter.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { t } from '../lib/i18n.ts';
import type { SupportTicketCategory } from '../types/paynova.ts';

interface FaqItem {
  id: string;
  category: 'all' | 'topup' | 'payment' | 'refund' | 'security';
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'topup',
    question: 'How long does Add Money approval take?',
    answer:
      'Our administrative team monitors deposits continuously. Once you submit your bKash, Rizon, Skrill, or Neteller transaction ID (TrxID) and payment proof, verification typically completes within 5 to 15 minutes. Your central USD balance is credited instantly with zero hidden fees.',
  },
  {
    id: 'faq-2',
    category: 'payment',
    question: 'How does the One-Time 6-Digit OTP checkout work?',
    answer:
      'When paying on any connected website, simply provide your registered Payoza account email. A secure 6-digit OTP will be generated in your dashboard under OTP Requests. Enter this 6-digit code on the checkout page to authorize the exact transaction amount in integer cents directly from your wallet balance.',
  },
  {
    id: 'faq-3',
    category: 'payment',
    question: 'What happens if an OTP expires before I confirm it?',
    answer:
      'Payoza OTPs are valid for 60 seconds for security. If the countdown expires before use, no funds are deducted from your wallet. You can immediately click "Resend OTP" in your dashboard to generate a fresh 6-digit code.',
  },
  {
    id: 'faq-4',
    category: 'refund',
    question: 'Can I request a refund if a connected service is not delivered?',
    answer:
      'Yes. If a connected service experiences downtime or order non-delivery, open a support ticket under the "Refund Inquiry" category quoting your Receipt Number (e.g. REC-...) or Order ID. Administrators can reverse the exact transaction amount directly back into your available USD balance.',
  },
  {
    id: 'faq-5',
    category: 'topup',
    question: 'What exchange rates are applied for bKash or local payment methods?',
    answer:
      'Payoza displays direct, transparent exchange rates configured by the platform administrator in the Admin Console (e.g. BDT per $1 USD, Skrill USD). What you see on the Add Money screen is exactly what is credited to your wallet—there are zero hidden conversion markups.',
  },
  {
    id: 'faq-6',
    category: 'security',
    question: 'Where can I find and download official payment receipts?',
    answer:
      'Every completed payment and approved Add Money request appears in your Transactions tab and Make Payment tab with an interactive "Receipt" button. You can open and print official receipts with timestamp, receipt numbers, and transaction references.',
  },
];

export function SupportPage() {
  const { authReady, authUser, account } = useAuth();
  const { language } = useLanguage();
  const dict = t(language);
  const [requestedNewCategory, setRequestedNewCategory] = useState<{
    category: SupportTicketCategory;
    nonce: number;
  } | null>(null);

  const [faqCategory, setFaqCategory] = useState<'all' | 'topup' | 'payment' | 'refund' | 'security'>('all');
  const [faqSearch, setFaqSearch] = useState('');
  const [expandedFaqId, setExpandedFaqId] = useState<string | null>('faq-1');

  const isVerifiedSignedIn = Boolean(authReady && authUser);

  const quickGuides: {
    category: SupportTicketCategory;
    icon: typeof Wallet;
    title: string;
    body: string;
    ctaLabel: string;
    tag: string;
  }[] = [
    {
      category: 'topup',
      icon: Wallet,
      title: 'Add Money Verification',
      body: 'Submit your bKash, Rizon, or Skrill TrxID inside Add Money. Administrative review verifies your deposit and credits your wallet in 5-15 minutes.',
      ctaLabel: 'Ask About Top-Up',
      tag: 'Deposits',
    },
    {
      category: 'payment',
      icon: KeyRound,
      title: 'One-Time 6-Digit OTP Checkout',
      body: 'Authorize payments on connected websites using a 60-second security OTP code with zero card fees and tamper-evident receipts.',
      ctaLabel: 'Ask About Payment / OTP',
      tag: 'Checkouts',
    },
    {
      category: 'refund',
      icon: RotateCcw,
      title: 'Refund & Transaction Reversals',
      body: 'Inquire about orders, non-delivery, or request administrative reversal for any transaction record with your receipt number.',
      ctaLabel: 'Request Refund Help',
      tag: 'Reversals',
    },
    {
      category: 'account_security',
      icon: LockKeyhole,
      title: 'Account & Security Integrity',
      body: 'All USD ledger records settle with double-entry idempotency, session tokens, and strict verified email ownership.',
      ctaLabel: 'Ask About Security',
      tag: 'Security',
    },
  ];

  const filteredFaqs = useMemo(() => {
    return FAQ_ITEMS.filter((item) => {
      if (faqCategory !== 'all' && item.category !== faqCategory) return false;
      if (faqSearch.trim()) {
        const q = faqSearch.toLowerCase();
        return (
          item.question.toLowerCase().includes(q) ||
          item.answer.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [faqCategory, faqSearch]);

  const handleOpenCategoryTicket = (category: SupportTicketCategory) => {
    setRequestedNewCategory({ category, nonce: Date.now() });
    window.scrollTo({ top: 350, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-12">
        {/* Page Header Hero */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-200/80 dark:border-slate-800/80 pb-6 sm:pb-8">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-400 border border-blue-200/80 dark:border-blue-900/60 shadow-2xs">
              <LifeBuoy className="w-3.5 h-3.5 shrink-0" />
              <span>Payoza Support Desk · 24/7 Monitored</span>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-[#0F172A] dark:text-white text-balance">
              How can our team help you today?
            </h1>
            <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed max-w-xl">
              Get assistance with Add Money approvals, 6-digit OTP payment checkouts, transaction receipts, or account security directly from our administrators.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {authUser ? (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenCategoryTicket('general')}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs whitespace-nowrap transition-all"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Open New Ticket</span>
                </button>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-white bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg shadow-2xs whitespace-nowrap transition-colors"
                >
                  <span>{dict.openDashboard}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shadow-xs whitespace-nowrap transition-colors"
              >
                <span>{dict.signIn}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </section>

        {/* SLA & Live Operational Metrics Banner */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Avg Response Time
              </p>
              <p className="text-lg font-bold text-[#0F172A] dark:text-white font-mono tabular-nums">
                &lt; 15 Minutes
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Resolution Rate
              </p>
              <p className="text-lg font-bold text-[#0F172A] dark:text-white font-mono tabular-nums">
                99.4% First Contact
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                System Status
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  All Systems Operational
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Authenticated Customer Ticket Desk */}
        {isVerifiedSignedIn && authUser ? (
          <SupportCenter
            uid={authUser.uid}
            language={language}
            timezone={account?.timezone}
            requestedNewCategory={requestedNewCategory}
          />
        ) : authReady ? (
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6 shadow-xs">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
                Sign In to Open & Track Support Tickets
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-400 leading-relaxed">
                Sign in with your Payoza account to submit support tickets, track administrator replies, and link Request or Receipt IDs.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Link
                to="/login"
                className="inline-flex items-center justify-center min-h-[42px] px-5 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap shadow-xs"
              >
                {dict.signIn}
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center min-h-[42px] px-5 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-white border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                {dict.getStarted}
              </Link>
            </div>
          </section>
        ) : (
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 animate-pulse space-y-4">
            <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-32 bg-slate-100 dark:bg-slate-800/70 rounded-xl" />
          </section>
        )}

        {/* Quick Help Topic Launchers */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#2563EB]" />
                <span>Common Support Topics</span>
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                Choose a topic below to jump directly into that category or pre-fill a ticket.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {quickGuides.map((guide) => {
              const Icon = guide.icon;
              return (
                <div
                  key={guide.title}
                  className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 shadow-2xs hover:border-[#2563EB]/50 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {guide.tag}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                      {guide.title}
                    </h3>
                    <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                      {guide.body}
                    </p>
                  </div>

                  {isVerifiedSignedIn ? (
                    <button
                      type="button"
                      onClick={() => handleOpenCategoryTicket(guide.category)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline w-fit pt-2"
                    >
                      <span>{guide.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline w-fit pt-2"
                    >
                      <span>Sign in to open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Interactive Searchable FAQ Section */}
        <section className="bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 sm:p-8 space-y-6 shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-[#2563EB]" />
                <span>Frequently Asked Questions</span>
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Instant answers to the most common questions regarding Add Money, OTP checkout, and refunds.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder="Search FAQs..."
                className="w-full min-h-[38px] pl-9 pr-3.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {(
              [
                ['all', 'All FAQs'],
                ['topup', 'Add Money & Rates'],
                ['payment', 'Payment & OTP'],
                ['refund', 'Refunds & Reversals'],
                ['security', 'Security & Ledger'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFaqCategory(key)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                  faqCategory === key
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Accordion List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredFaqs.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-slate-400 py-6 text-center">
                No matching answers found for "{faqSearch}". Try adjusting your search query.
              </p>
            ) : (
              filteredFaqs.map((faq) => {
                const isOpen = expandedFaqId === faq.id;
                return (
                  <div key={faq.id} className="py-3.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setExpandedFaqId(isOpen ? null : faq.id)}
                      className="w-full flex items-center justify-between gap-4 text-left font-bold text-sm text-[#0F172A] dark:text-white hover:text-[#2563EB] transition-colors py-1"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-[#64748B] transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#2563EB]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="text-xs sm:text-[13px] text-[#64748B] dark:text-slate-300 leading-relaxed mt-2 pr-6">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Direct Channels & Escalation Card */}
        <section className="bg-gradient-to-br from-slate-900 to-blue-950 text-white rounded-xl p-6 sm:p-8 border border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/10 text-blue-200">
              Direct Contact
            </span>
            <h2 className="text-xl sm:text-2xl font-bold">
              Need urgent escalation or custom integration help?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Our core infrastructure and financial team is available through official channels for business accounts, merchant integrations, or urgent dispute reviews.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <a
              href="https://t.me/PayozaSupport"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-lg shadow-xs transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Telegram: @PayozaSupport</span>
            </a>
            <a
              href="mailto:support@payoza.com"
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>support@payoza.com</span>
            </a>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
