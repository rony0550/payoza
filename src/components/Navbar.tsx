import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { PayNovaLogo } from './PayNovaLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { t } from '../lib/i18n.ts';

export function Navbar() {
  const { authUser } = useAuth();
  const { language } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const dict = t(language);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isLanding = pathname === '/';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md shadow-xs transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center shrink-0 focus:outline-none"
          >
            <PayNovaLogo size="md" />
          </Link>

          {/* Live system status chip */}
          <div className="hidden xl:inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Instant USD Wallet & Multi-Service Checkout</span>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1.5 lg:gap-2 text-xs font-semibold text-[#64748B] dark:text-slate-400">
          {isLanding ? (
            <>
              <a
                href="#overview"
                className="px-3 py-1.5 rounded-lg hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-all"
              >
                {dict.navOverview}
              </a>
              <a
                href="#architecture"
                className="px-3 py-1.5 rounded-lg hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-all"
              >
                {dict.navEcosystem}
              </a>
              <a
                href="#security"
                className="px-3 py-1.5 rounded-lg hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-all"
              >
                {dict.navSecurity}
              </a>
            </>
          ) : (
            <Link
              to="/"
              className="px-3 py-1.5 rounded-lg hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-all"
            >
              Home
            </Link>
          )}
          <Link
            to="/support"
            className="px-3 py-1.5 rounded-lg hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 transition-all"
          >
            {dict.navSupport}
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="hidden sm:inline-flex items-center justify-center p-2 rounded-lg text-[#64748B] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4 text-amber-400" />
            )}
          </button>

          {authUser ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center gap-2 min-h-[38px] px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-all whitespace-nowrap"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 text-white flex items-center justify-center text-[10px] font-bold uppercase">
                {authUser.email ? authUser.email[0] : 'U'}
              </span>
              <span>{dict.openDashboard}</span>
              <span className="text-white/70">→</span>
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex items-center justify-center min-h-[38px] px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:text-[#2563EB] rounded-lg transition-colors whitespace-nowrap"
              >
                {dict.signIn}
              </Link>
              <Link
                to="/register"
                className="hidden sm:inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shadow-xs transition-colors whitespace-nowrap"
              >
                {dict.getStarted}
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center min-h-[40px] min-w-[40px] -mr-1 rounded-lg text-[#0F172A] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-colors"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md px-4 py-4 space-y-3">
          <nav className="flex flex-col space-y-1 text-sm font-medium text-[#0F172A] dark:text-slate-200">
            {isLanding ? (
              <>
                <a
                  href="#overview"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[42px] flex items-center px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs"
                >
                  {dict.navOverview}
                </a>
                <a
                  href="#architecture"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[42px] flex items-center px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs"
                >
                  {dict.navEcosystem}
                </a>
                <a
                  href="#security"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[42px] flex items-center px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs"
                >
                  {dict.navSecurity}
                </a>
              </>
            ) : (
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[42px] flex items-center px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs"
              >
                Home
              </Link>
            )}
            <Link
              to="/support"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[42px] flex items-center px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs"
            >
              {dict.navSupport}
            </Link>
          </nav>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 text-xs font-semibold text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-4 h-4" />
                  <span>Dark Mode</span>
                </>
              ) : (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Light Mode</span>
                </>
              )}
            </button>

            {authUser ? (
              <Link
                to="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex-1 inline-flex items-center justify-center min-h-[42px] px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shadow-xs"
              >
                {dict.openDashboard}
              </Link>
            ) : (
              <div className="flex-1 flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 inline-flex items-center justify-center min-h-[42px] px-3 text-xs font-semibold text-[#0F172A] dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {dict.signIn}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 inline-flex items-center justify-center min-h-[42px] px-3 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shadow-xs"
                >
                  {dict.getStarted}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
