import { Link } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { PayNovaLogo } from './PayNovaLogo.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { t } from '../lib/i18n.ts';

export function Footer() {
  const { language } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const dict = t(language);

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <PayNovaLogo />
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {dict.tagline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#64748B] dark:text-slate-400">
          <Link
            to="/login"
            className="min-h-[36px] inline-flex items-center hover:text-[#0F172A] dark:hover:text-white"
          >
            {dict.signIn}
          </Link>
          <Link
            to="/register"
            className="min-h-[36px] inline-flex items-center hover:text-[#0F172A] dark:hover:text-white"
          >
            {dict.getStarted}
          </Link>
          <Link
            to="/support"
            className="min-h-[36px] inline-flex items-center hover:text-[#0F172A] dark:hover:text-white"
          >
            {dict.navSupport}
          </Link>


          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F172A] dark:text-slate-200"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}
