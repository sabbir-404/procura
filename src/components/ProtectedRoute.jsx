import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, currentRole, currentUser, authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-7 h-7 text-teal-600 animate-spin" />
        <p className="text-xs font-medium">Verifying Procura session...</p>
      </div>
    );
  }

  if (!isAuthenticated || currentUser?.accountStatus === 'Disabled') {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(currentRole)) {
    const homePath = currentRole === 'vendor' ? '/vendor/dashboard' : '/dashboard';
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200/90 shadow-card p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Access Restricted</h2>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Your account role (<strong className="text-slate-700">{currentUser?.roleLabel}</strong>) does not have permission to access this module. This restriction is enforced on both the frontend and database RLS policies.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(homePath, { replace: true })}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Authorized Workspace</span>
          </button>
        </div>
      </div>
    );
  }

  return children;
}
