import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  Lock,
  Mail,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Store,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReduced = useReducedMotion();
  const { isAuthenticated, currentRole, signIn, resetPassword, resendVendorVerification } = useAuth();
  const { addToast } = useApp();

  const [mode, setMode] = useState('signin'); // 'signin' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState(() =>
    new URLSearchParams(location.search).get('verified') === '1'
      ? 'Email address verified! You may now sign in to your Procura account.'
      : ''
  );

  useEffect(() => {
    if (isAuthenticated && currentRole) {
      const target =
        location.state?.from &&
        location.state.from !== '/login' &&
        location.state.from !== '/register'
          ? location.state.from
          : currentRole === 'vendor'
          ? '/vendor/dashboard'
          : '/dashboard';
      navigate(target, { replace: true });
    }
  }, [isAuthenticated, currentRole, navigate, location.state]);

  const handleSignIn = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const { profile } = await signIn(email, password);
      const role = profile?.role || 'vendor';
      addToast(`Signed in as ${profile?.name || email}`, 'success');
      navigate(role === 'vendor' ? '/vendor/dashboard' : '/dashboard', { replace: true });
    } catch (err) {
      setErrorMsg(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    if (!email.trim()) {
      setErrorMsg('Enter your registered email address to receive a password recovery link.');
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(email);
      setInfoMsg(`Password recovery instructions sent to ${email.trim()}.`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex flex-col justify-center py-10 sm:px-6 lg:px-8 text-slate-800 relative overflow-hidden font-sans">
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md z-10 px-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Procura Home</span>
        </Link>

        <div className="text-center">
          <div className="inline-flex items-center gap-3 mb-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-teal-500 to-teal-400 flex items-center justify-center text-white shadow-lg shadow-teal-500/20">
              <Sparkles className="w-6 h-6 text-slate-950" />
            </div>
            <span className="text-2xl font-bold text-white tracking-tight">Procura</span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            {mode === 'signin' ? 'Sign in to your account' : 'Reset your password'}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Access your procurement workspace or vendor bidding portal
          </p>
        </div>
      </div>

      <motion.div
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReduced ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="mt-6 sm:mx-auto sm:w-full sm:max-w-md z-10 px-4"
      >
        <div className="bg-white py-8 px-6 sm:px-8 shadow-2xl rounded-2xl border border-slate-200 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <span>{errorMsg}</span>
                {errorMsg.toLowerCase().includes('not confirmed') && email.trim() && (
                  <div>
                    <button
                      type="button"
                      disabled={resending}
                      onClick={async () => {
                        setResending(true);
                        try {
                          const r = await resendVendorVerification(email);
                          setInfoMsg(r?.message || 'Verification email sent.');
                          setErrorMsg('');
                        } catch (err) {
                          setErrorMsg(err.message || 'Could not resend verification email.');
                        } finally {
                          setResending(false);
                        }
                      }}
                      className="font-semibold text-rose-800 underline cursor-pointer disabled:opacity-50"
                    >
                      {resending ? 'Sending link...' : 'Resend verification email'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'signin' ? (
            <form className="space-y-4 text-xs" onSubmit={handleSignIn}>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg shadow-sm shadow-teal-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Sign In</span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form className="space-y-4 text-xs" onSubmit={handleResetPassword}>
              <p className="text-slate-600 leading-relaxed">
                Enter your registered corporate email address and we will send a password recovery link.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg cursor-pointer flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Send Recovery Link</span>
                </button>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900">New Supplier or Vendor?</p>
                <p className="text-[11px] text-slate-500">Register to participate in open tenders</p>
              </div>
              <Link
                to="/register"
                className="px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Register</span>
              </Link>
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              <span>Internal staff accounts are provisioned by Organization Administrators</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
