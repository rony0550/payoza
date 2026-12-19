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
import {
  emailRegistrationSchema,
  registrationProfileSchema,
  type EmailRegistrationInput,
  type RegistrationProfileInput,
} from '../lib/validation.ts';

export function RegisterPage() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const dict = t(language);
  const {
    authUser,
    authReady,
    authError,
    clearAuthError,
    registerWithGoogle,
    registerWithEmail,
  } = useAuth();
  const [mode, setMode] = useState<'email' | 'google'>('google');
  const [submitting, setSubmitting] = useState(false);

  const emailForm = useForm<EmailRegistrationInput>({
    resolver: zodResolver(emailRegistrationSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  });

  const googleForm = useForm<RegistrationProfileInput>({
    resolver: zodResolver(registrationProfileSchema),
    defaultValues: {
      fullName: '',
      phone: '',
      acceptTerms: false,
    },
  });

  useEffect(() => {
    if (!authReady || !authUser) return;
    navigate('/dashboard', { replace: true });
  }, [authReady, authUser, navigate]);

  const onSubmitEmail = async (values: EmailRegistrationInput) => {
    clearAuthError();
    setSubmitting(true);
    try {
      await registerWithEmail({
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        password: values.password,
        acceptTerms: values.acceptTerms,
      });
    } catch {
      // AuthContext surfaces authError
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmitGoogle = async (values: RegistrationProfileInput) => {
    clearAuthError();
    setSubmitting(true);
    try {
      await registerWithGoogle(values);
    } catch {
      // AuthContext surfaces authError
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-16">
        <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-8">
          <div className="mb-6">
            <div className="mb-4">
              <PayNovaLogo size="lg" />
            </div>
            <div className="mb-2">
              <p className="text-xs font-medium text-[#2563EB]">
                {dict.regKicker}
              </p>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
              {dict.regTitle}
            </h1>
            <p className="text-sm text-[#64748B] dark:text-slate-400 mt-2 leading-relaxed">
              {dict.regSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setMode('google');
              }}
              className={`min-h-[40px] py-2 px-3 text-xs font-semibold rounded-md transition-colors ${
                mode === 'google'
                  ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm'
                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {dict.tabGoogleAcc}
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setMode('email');
              }}
              className={`min-h-[40px] py-2 px-3 text-xs font-semibold rounded-md transition-colors ${
                mode === 'email'
                  ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-sm'
                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {dict.tabEmailPass}
            </button>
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

          {mode === 'email' ? (
            <form
              onSubmit={emailForm.handleSubmit(onSubmitEmail)}
              className="space-y-4"
              noValidate
            >
              <div>
                <label
                  htmlFor="reg-fullName"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                >
                  {dict.fullNameLabel}
                </label>
                <input
                  id="reg-fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Rony Hossain"
                  {...emailForm.register('fullName')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                {emailForm.formState.errors.fullName && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {emailForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                  >
                    {dict.emailLabel}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    {...emailForm.register('email')}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  {emailForm.formState.errors.email && (
                    <p className="text-xs text-[#DC2626] mt-1">
                      {emailForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                  >
                    {dict.phoneLabel}
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="+1 555-010-0000"
                    {...emailForm.register('phone')}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  {emailForm.formState.errors.phone && (
                    <p className="text-xs text-[#DC2626] mt-1">
                      {emailForm.formState.errors.phone.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                  >
                    {dict.passwordLabel}
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Min 8 chars, letter + number"
                    {...emailForm.register('password')}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  {emailForm.formState.errors.password && (
                    <p className="text-xs text-[#DC2626] mt-1">
                      {emailForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm"
                    className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                  >
                    {dict.confirmPasswordLabel}
                  </label>
                  <input
                    id="reg-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repeat password"
                    {...emailForm.register('confirmPassword')}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  {emailForm.formState.errors.confirmPassword && (
                    <p className="text-xs text-[#DC2626] mt-1">
                      {emailForm.formState.errors.confirmPassword.message}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="flex items-start gap-2.5 text-xs text-[#64748B] dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    {...emailForm.register('acceptTerms')}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span>{dict.acceptTermsText}</span>
                </label>
                {emailForm.formState.errors.acceptTerms && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {emailForm.formState.errors.acceptTerms.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                <span>
                  {submitting ? dict.creatingAccountBtn : dict.createAccountEmailBtn}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form
              onSubmit={googleForm.handleSubmit(onSubmitGoogle)}
              className="space-y-4"
              noValidate
            >
              <div>
                <label
                  htmlFor="g-fullName"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                >
                  {dict.fullNameLabel}
                </label>
                <input
                  id="g-fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Rony Hossain"
                  {...googleForm.register('fullName')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                {googleForm.formState.errors.fullName && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {googleForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="g-phone"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                >
                  {dict.phoneLabel}
                </label>
                <input
                  id="g-phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+1 555-010-0000"
                  {...googleForm.register('phone')}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                {googleForm.formState.errors.phone && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {googleForm.formState.errors.phone.message}
                  </p>
                )}
              </div>

              <div>
                <label className="flex items-start gap-2.5 text-xs text-[#64748B] dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    {...googleForm.register('acceptTerms')}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span>{dict.acceptTermsText}</span>
                </label>
                {googleForm.formState.errors.acceptTerms && (
                  <p className="text-xs text-[#DC2626] mt-1">
                    {googleForm.formState.errors.acceptTerms.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                <svg className="w-4 h-4 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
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
                  {submitting
                    ? dict.creatingAccountBtn
                    : dict.createAccountGoogleBtn}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs text-[#64748B] dark:text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
              <span>{dict.heroMeta2} · {dict.heroMeta3}</span>
            </div>
            <p>
              {dict.alreadyHaveAccount}{' '}
              <Link
                to="/login"
                className="font-semibold text-[#2563EB] hover:underline"
              >
                {dict.signIn}
              </Link>
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
