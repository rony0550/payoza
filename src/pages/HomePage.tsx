import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Server,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { WebsiteLogo } from '../components/WebsiteLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { t } from '../lib/i18n.ts';
import { fetchConnectedWebsitesList } from '../services/checkoutService.ts';

export function HomePage() {
  const { authUser } = useAuth();
  const { language } = useLanguage();
  const dict = t(language);

  const { data: connectedWebsites = [] } = useQuery({
    queryKey: ['public-connected-websites'],
    queryFn: fetchConnectedWebsitesList,
    staleTime: 30_000,
  });

  const platformCapabilities = [
    {
      index: '01',
      name: 'Central USD Wallet',
      domain: 'bKash · Rizon · Skrill',
      detail:
        'Fund your single USD balance using verified Add Money methods and spend across your connected sites.',
    },
    {
      index: '02',
      name: '6-Digit One-Time OTP',
      domain: 'Single-use authorization',
      detail:
        'Authorize external website checkouts in seconds using a single-use 6-digit OTP from your dashboard.',
    },
    {
      index: '03',
      name: 'Immutable Ledger & Receipts',
      domain: 'Cent-accurate accounting',
      detail:
        'Every approved top-up and payment writes an immutable ledger entry with a printable digital receipt.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]">
      <Navbar />

      <main className="flex-1 relative overflow-hidden">
        {/* Decorative background glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-blue-500/10 via-indigo-500/5 to-transparent pointer-events-none blur-3xl -z-10" />

        {/* Hero Section */}
        <section id="overview" className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-16 pb-12 sm:pb-20">
          <div className="grid lg:grid-cols-12 gap-8 sm:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="mb-3 sm:mb-4">
                <span className="text-xs font-semibold text-[#2563EB]">
                  {dict.heroKicker}
                </span>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#0F172A] dark:text-white leading-[1.1] mb-4 sm:mb-6 max-w-2xl"
                style={{ fontSize: 'clamp(1.85rem, 4vw, 3.75rem)', textWrap: 'balance' }}
              >
                {dict.heroTitle}
              </h1>

              <p className="text-sm sm:text-base md:text-lg text-[#64748B] dark:text-slate-400 leading-relaxed max-w-[65ch] mb-6 sm:mb-8">
                {dict.heroSubtitle}
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4 mb-8 sm:mb-10">
                <Link
                  to={authUser ? '/dashboard' : '/register'}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-xl shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all whitespace-nowrap shrink-0"
                >
                  <span>{authUser ? dict.openDashboard : dict.getStarted}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!authUser && (
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 text-sm font-semibold text-[#0F172A] dark:text-slate-100 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 rounded-xl transition-all whitespace-nowrap shrink-0 shadow-sm"
                  >
                    {dict.signIn}
                  </Link>
                )}

              </div>

              <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1.5 text-xs text-[#64748B] dark:text-slate-400">
                <span>{dict.heroMeta1}</span>
                <span aria-hidden="true">·</span>
                <span>{dict.heroMeta2}</span>
                <span aria-hidden="true">·</span>
                <span>{dict.heroMeta3}</span>
              </div>
            </div>

            {/* Architectural Central Wallet Diagram Card */}
            <div className="lg:col-span-5 flex flex-col justify-between bg-white/90 dark:bg-[#0F172A]/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 sm:p-8 shadow-xl shadow-slate-900/5">
              <div>
                <div className="flex items-center justify-between gap-3 pb-5 sm:pb-6 border-b border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-[#2563EB] uppercase">
                      {dict.archKicker}
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-[#0F172A] dark:text-white mt-1">
                      {dict.archTitle}
                    </p>
                  </div>
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shadow-inner shrink-0">
                    <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                </div>

                <div className="py-5 sm:py-6 space-y-5 sm:space-y-6">
                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <div className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#16A34A] flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                        {dict.archStep1Title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                        {dict.archStep1Desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <div className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#16A34A] flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                        {dict.archStep2Title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                        {dict.archStep2Desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <div className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-[#16A34A] flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                        {dict.archStep3Title}
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 leading-relaxed">
                        {dict.archStep3Desc}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 sm:pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] dark:text-slate-400">
                <span className="font-medium">{dict.archFooterLeft}</span>
                <span className="font-mono tabular-nums font-bold px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-slate-200">
                  {dict.archFooterRight}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Owned Ecosystem Section */}
        <section
          id="architecture"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]"
        >
          <div id="ecosystem" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
            <div className="max-w-2xl mb-8 sm:mb-12">
              <p className="text-xs font-medium text-[#2563EB] mb-2">
                {dict.ecoKicker}
              </p>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white mb-3">
                {dict.ecoTitle}
              </h2>
              <p className="text-sm md:text-base text-[#64748B] dark:text-slate-400 leading-relaxed">
                {dict.ecoSubtitle}
              </p>
            </div>

            {connectedWebsites.length > 0 ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                {connectedWebsites.map((site, idx) => (
                  <div
                    key={site.websiteId}
                    className="bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400 mb-4">
                        <span className="font-mono tabular-nums">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <WebsiteLogo
                          name={site.name}
                          logoUrl={site.logoUrl}
                          size="sm"
                        />
                      </div>
                      <h3 className="text-base font-bold text-[#0F172A] dark:text-white mb-2">
                        {site.name}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                        {site.description}
                      </p>
                    </div>
                    <div className="mt-5 sm:mt-6 space-y-2">
                      <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-500 truncate">
                        {site.domain}
                      </p>

                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid md:grid-cols-3 gap-4 sm:gap-6">
                {platformCapabilities.map((item) => (
                  <div
                    key={item.index}
                    className="bg-[#F8FAFC] dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400 mb-4">
                        <span className="font-mono tabular-nums">{item.index}.</span>
                        <Server className="w-4 h-4 text-[#2563EB]" />
                      </div>
                      <h3 className="text-base font-bold text-[#0F172A] dark:text-white mb-2">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                    <p className="mt-5 text-[11px] font-medium text-[#64748B] dark:text-slate-500">
                      {item.domain}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Security & Financial Integrity Section */}
        <section id="security" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
          <div className="grid lg:grid-cols-12 gap-8 sm:gap-12 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#2563EB] mb-2">
                {dict.secKicker}
              </p>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-white mb-3 sm:mb-4">
                {dict.secTitle}
              </h2>
              <p className="text-sm md:text-base text-[#64748B] dark:text-slate-400 leading-relaxed">
                {dict.secSubtitle}
              </p>
            </div>

            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4 sm:gap-6">
              <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
                <Lock className="w-5 h-5 text-[#2563EB] mb-3.5 sm:mb-4" />
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white mb-2">
                  {dict.secCard1Title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                  {dict.secCard1Desc}
                </p>
              </div>

              <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
                <ShieldCheck className="w-5 h-5 text-[#16A34A] mb-3.5 sm:mb-4" />
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white mb-2">
                  {dict.secCard2Title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                  {dict.secCard2Desc}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
