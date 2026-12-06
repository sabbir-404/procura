import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../utils/supabase';

const AuthContext = createContext(null);

export const ROLE_LABELS = {
  admin: 'Organization Administrator',
  procurement_officer: 'Senior Procurement Officer',
  approver: 'Evaluation Committee Lead',
  vendor: 'Verified Vendor (Supplier)',
};

function mapProfile(row, authUser) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email || authUser?.email || '',
    name: row.full_name || authUser?.email?.split('@')[0] || 'User',
    role: row.role || 'vendor',
    roleLabel: row.role_label || ROLE_LABELS[row.role] || 'User',
    department: row.department || '',
    title: row.title || '',
    organizationId: row.organization_id || null,
    organization: row.organization_name || '',
    supplierId: row.supplier_id || null,
    accountStatus: row.account_status || 'Active',
    location: row.location || '',
    phone: row.phone || '',
    avatar: row.avatar_url || null,
    spendAuthority: Number(row.spend_authority || 0),
  };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadUserProfile = useCallback(async (authSession) => {
    if (!authSession?.user) {
      setSession(null);
      setCurrentUser(null);
      setAuthLoading(false);
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authSession.user.id)
        .maybeSingle();

      if (error) throw error;

      const mapped = mapProfile(data, authSession.user);
      if (mapped?.accountStatus === 'Disabled') {
        await supabase.auth.signOut();
        setSession(null);
        setCurrentUser(null);
        setAuthError('Your account has been disabled by an Organization Administrator.');
        return null;
      }
      setSession(authSession);
      setCurrentUser(mapped);
      setAuthError(null);
      return mapped;
    } catch (err) {
      console.error('Failed to load user profile:', err);
      setAuthError(err.message);
      setSession(authSession);
      setCurrentUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!mounted) return;
      loadUserProfile(initialSession);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      loadUserProfile(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserProfile]);

  const signIn = async (email, password) => {
    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setAuthError(error.message);
      throw error;
    }
    const profile = await loadUserProfile(data.session);
    if (!profile) {
      const err = new Error('Your account has been disabled by an Organization Administrator.');
      setAuthError(err.message);
      throw err;
    }
    return { session: data.session, profile };
  };

  const signUpVendor = async ({
    email,
    password,
    fullName,
    organizationName,
    supplierCategory,
    phone,
    location,
    tradeLicense,
    tinBin,
  }) => {
    setAuthError(null);
    const { data: fnData, error: fnError } = await supabase.functions.invoke('register-vendor', {
      body: {
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        organizationName: organizationName.trim(),
        supplierCategory: supplierCategory || 'IT Hardware & Cloud',
        phone: phone?.trim() || '',
        location: location?.trim() || '',
        tradeLicense: tradeLicense?.trim() || '',
        tinBin: tinBin?.trim() || '',
      },
    });

    if (fnError) {
      let msg = fnError.message || 'Could not complete vendor registration.';
      if (fnError.context) {
        try {
          const parsed = await fnError.context.json();
          if (parsed?.error) msg = parsed.error;
        } catch {
          // ignore JSON parse failure
        }
      }
      setAuthError(msg);
      throw new Error(msg);
    }

    if (fnData?.error) {
      setAuthError(fnData.error);
      throw new Error(fnData.error);
    }

    // When REQUIRE_VENDOR_EMAIL_VERIFICATION=true on the Edge Function, do not attempt login until confirmed
    if (fnData?.requiresEmailVerification) {
      return {
        session: null,
        user: fnData.user || null,
        requiresEmailVerification: true,
        message:
          fnData.message ||
          'Registration submitted! Please confirm your email address via the link sent to your inbox before signing in.',
      };
    }

    // Sign in the newly provisioned vendor account immediately (interim mode while custom SMTP is pending)
    const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (signInErr) {
      setAuthError(signInErr.message);
      throw signInErr;
    }

    const profile = await loadUserProfile(signInData.session);
    return { ...signInData, profile, requiresEmailVerification: false };
  };

  const resendVendorVerification = async (email) => {
    const { data, error } = await supabase.functions.invoke('register-vendor', {
      body: { action: 'resend_verification', email: email.trim().toLowerCase() },
    });
    if (error) {
      let msg = error.message || 'Could not resend verification email.';
      if (error.context) {
        try {
          const parsed = await error.context.json();
          if (parsed?.error) msg = parsed.error;
        } catch {
          // ignore
        }
      }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  };

  const updatePassword = async (newPassword) => {
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return true;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    setCurrentUser(null);
  };

  const resetPassword = async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) throw error;
    return true;
  };

  const updateProfile = async (updates) => {
    if (!currentUser?.id) throw new Error('Not authenticated');
    const payload = {
      full_name: updates.name,
      department: updates.department,
      title: updates.title,
      phone: updates.phone,
      location: updates.location,
    };
    const { data, error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', currentUser.id)
      .select('*')
      .single();

    if (error) throw error;
    const mapped = mapProfile(data, session?.user);
    setCurrentUser(mapped);
    return mapped;
  };

  const refreshProfile = async () => {
    if (!session) return null;
    return loadUserProfile(session);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        currentUser,
        currentRole: currentUser?.role || null,
        isAuthenticated: !!session && !!currentUser,
        authLoading,
        authError,
        signIn,
        signUpVendor,
        resendVendorVerification,
        signOut,
        resetPassword,
        updatePassword,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
