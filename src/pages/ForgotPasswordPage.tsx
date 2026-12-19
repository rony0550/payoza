import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { sendPasswordReset } from '../lib/supabase.ts';
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from '../lib/validation.ts';

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await sendPasswordReset(values.email);
      setSentTo(values.email);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to send password reset email.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-16">
        <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-8">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white mb-5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign In
          </Link>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white mb-2">
            Reset your password
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400 mb-6 leading-relaxed">
            Enter your account email address and we will send a secure password reset link.
          </p>

          {sentTo ? (
            <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-[#16A34A] dark:text-emerald-300 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Password reset email sent</span>
              </div>
              <p className="break-words">
                Check the inbox for <span className="font-mono break-all">{sentTo}</span> and follow the link to choose a new password.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {errorMsg && (
                <p className="text-xs text-[#DC2626] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg p-3">
                  {errorMsg}
                </p>
              )}
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="reset-email"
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

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>{submitting ? 'Sending...' : 'Send Reset Link'}</span>
              </button>
            </form>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
