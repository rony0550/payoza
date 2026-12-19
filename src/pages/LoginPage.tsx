import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { PayNovaLogo } from '../components/PayNovaLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { t } from '../lib/i18n.ts';
import { emailLoginSchema, type EmailLoginInput } from '../lib/validation.ts';

export function LoginPage() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const dict = t(language);
  const {
    authUser,
    authReady,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
  } = useAuth();
  const [submittingGoogle, setSubmittingGoogle] = useState(false);
  const [submittingEmail, setSubmittingEmail] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EmailLoginInput>({
    resolver: zodResolver(emailLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (!authReady || !authUser) return;
    navigate('/dashboard', { replace: true });
  }, [authReady, authUser, navigate]);

  const handleEmailLogin = async (values: EmailLoginInput) => {
    clearAuthError();
    setSubmittingEmail(true);
    try {
      await signInWithEmail(values.email, values.password);
    } catch {
      // AuthContext surfaces authError
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleGoogleLogin = async () => {
    clearAuthError();
    setSubmittingGoogle(true);
    try {
      await signInWithGoogle();
    } catch {
      // AuthContext surfaces authError
    } finally {
      setSubmittingGoogle(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-16">
        <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-8">
          <div className="mb-6">
            <div className="mb-4">
              <PayNovaLogo size="lg" />
            </div>
            <div className="mb-2">
              <p className="text-xs font-medium text-[#2563EB]">
                {dict.loginKicker}
              </p>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
              {dict.loginTitle}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-slate-400 mt-2 leading-relaxed">
              {dict.loginSubtitle}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="mb-6 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-[#DC2626] dark:text-red-300 flex items-start gap-2.5 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={submittingGoogle || submittingEmail}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-semibold text-[#0F172A] dark:text-white bg-white dark:bg-[#0B1120] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 rounded-lg shadow-xs transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {submittingGoogle ? dict.signingInBtn : dict.continueGoogleBtn}
            </span>
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <span className="text-xs text-[#64748B] dark:text-slate-400">
              {dict.orDivider}
            </span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          <form
            onSubmit={handleSubmit(handleEmailLogin)}
            className="space-y-4"
            noValidate
          >
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
              >
                {dict.emailLabel}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...register('email')}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              {errors.email && (
                <p className="text-xs text-[#DC2626] mt-1">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200"
                >
                  {dict.passwordLabel}
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#2563EB] hover:underline"
                >
                  {dict.forgotPassword}
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                {...register('password')}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              {errors.password && (
                <p className="text-xs text-[#DC2626] mt-1">
                  {errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submittingEmail || submittingGoogle}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              <span>
                {submittingEmail ? dict.signingInBtn : dict.signInEmailBtn}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs text-[#64748B] dark:text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
              <span>{dict.serverVerified}</span>
            </div>
            <p>
              {dict.newToPayoza}{' '}
              <Link
                to="/register"
                className="font-semibold text-[#2563EB] hover:underline"
              >
                {dict.createUsdAccountLink}
              </Link>
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
