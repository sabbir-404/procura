import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Sparkles,
  Store,
  User,
  Building2,
  Mail,
  Lock,
  Phone,
  MapPin,
  FileBadge2,
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';

export default function RegisterVendor() {
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const { isAuthenticated, currentRole, signUpVendor, resendVendorVerification } = useAuth();
  const { addToast } = useApp();

  const [formData, setFormData] = useState({
    fullName: '',
    organizationName: '',
    supplierCategory: 'IT Hardware & Cloud',
    tradeLicense: '',
    tinBin: '',
    email: '',
    phone: '',
    location: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (isAuthenticated && currentRole) {
      navigate(currentRole === 'vendor' ? '/vendor/dashboard' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, currentRole, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!formData.fullName.trim() || !formData.organizationName.trim() || !formData.email.trim()) {
      setErrorMsg('Please complete all required business and contact fields.');
      return;
    }

    if (formData.password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await signUpVendor({
        email: formData.email,
        password: formData.password,
        fullName: formData.fullName,
        organizationName: formData.organizationName,
        supplierCategory: formData.supplierCategory,
        phone: formData.phone,
        location: formData.location,
        tradeLicense: formData.tradeLicense,
        tinBin: formData.tinBin,
      });

      if (res.session) {
        addToast(`Vendor portal account created for ${formData.organizationName}!`, 'success');
        navigate('/vendor/dashboard', { replace: true });
      } else {
        setPendingEmail(formData.email.trim().toLowerCase());
        setSuccessMsg(
          res.message ||
            'Registration submitted! Please check your email inbox to confirm your address before signing in.'
        );
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not complete vendor registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex flex-col justify-center py-10 sm:px-6 lg:px-8 text-slate-800 relative overflow-hidden font-sans">
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-xl z-10 px-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors mb-5"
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
          <h1 className="text-xl font-bold text-white tracking-tight">Vendor Portal Registration</h1>
          <p className="mt-1 text-xs text-slate-400">
            Register your supplier company to browse published tenders and submit sealed bids
          </p>
        </div>
      </div>

      <motion.div
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReduced ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="mt-6 sm:mx-auto sm:w-full sm:max-w-xl z-10 px-4"
      >
        <div className="bg-white py-7 px-6 sm:px-9 shadow-2xl rounded-2xl border border-slate-200 space-y-5">
          <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200 flex items-start gap-2.5 text-xs text-teal-900">
            <Store className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Public registration is exclusively for external <strong>Vendors & Suppliers</strong>. A linked supplier profile is provisioned automatically upon signup with standard vendor permissions.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p>{successMsg}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <Link to="/login" className="font-bold text-teal-700 hover:underline">
                    Proceed to Sign In →
                  </Link>
                  {pendingEmail && (
                    <button
                      type="button"
                      disabled={resending}
                      onClick={async () => {
                        setResending(true);
                        try {
                          const r = await resendVendorVerification(pendingEmail);
                          addToast(r?.message || 'Verification email resent.', 'info');
                        } catch (err) {
                          addToast(err.message || 'Could not resend verification email.', 'error');
                        } finally {
                          setResending(false);
                        }
                      }}
                      className="font-semibold text-slate-700 hover:text-teal-800 underline cursor-pointer disabled:opacity-50"
                    >
                      {resending ? 'Resending...' : 'Resend Verification Email'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <form className="space-y-4 text-xs" onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Authorized Representative Name *
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    placeholder="Full name"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Legal Company Name *
                </label>
                <div className="relative">
                  <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={formData.organizationName}
                    onChange={(e) => setFormData({ ...formData, organizationName: e.target.value })}
                    placeholder="Registered business name"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supply Category *</label>
                <select
                  value={formData.supplierCategory}
                  onChange={(e) => setFormData({ ...formData, supplierCategory: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="IT Hardware & Cloud">IT Hardware & Cloud</option>
                  <option value="Enterprise Networking">Enterprise Networking</option>
                  <option value="Industrial & MRO Equipment">Industrial & MRO Equipment</option>
                  <option value="Workstations & Peripherals">Workstations & Peripherals</option>
                  <option value="Ergonomic Furniture">Ergonomic Furniture</option>
                  <option value="Software & Cyber Security">Software & Cyber Security</option>
                  <option value="Logistics & Transport">Logistics & Transport</option>
                  <option value="Office Supplies">Office Supplies</option>
                  <option value="Security & Facility Systems">Security & Facility Systems</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Business Location *</label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    placeholder="City, Country"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Trade License / Reg. No.
                </label>
                <div className="relative">
                  <FileBadge2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={formData.tradeLicense}
                    onChange={(e) => setFormData({ ...formData, tradeLicense: e.target.value })}
                    placeholder="Optional license number"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-[11px] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">TIN / BIN / Tax ID</label>
                <input
                  type="text"
                  value={formData.tinBin}
                  onChange={(e) => setFormData({ ...formData, tinBin: e.target.value })}
                  placeholder="Optional tax identifier"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-[11px] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Corporate Email *</label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="bids@company.com"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Business Phone *</label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+880 1XXX-XXXXXX"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Password (8+ chars) *</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Create strong password"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Confirm Password *</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={formData.confirmPassword}
                    onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                    placeholder="Repeat password"
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg shadow-sm shadow-teal-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Complete Vendor Registration</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              Role enforced server-side as Vendor
            </span>
            <span>
              Already registered?{' '}
              <Link to="/login" className="font-semibold text-teal-700 hover:underline">
                Sign In
              </Link>
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
