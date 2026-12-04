import React, { useState, useEffect } from 'react';
import { Building2, User, Shield, Save, Users, Loader2, UserPlus, Trash2, KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { organizationService } from '../../services/organizationService';
import Modal from '../../components/Modal';

export default function Settings() {
  const { currentUser, currentRole, updateProfile, updatePassword } = useAuth();
  const { organization, suppliers, updateOrganizationSettings, addToast } = useApp();

  const isAdmin = currentRole === 'admin';
  const [activeTab, setActiveTab] = useState('profile');
  const [saving, setSaving] = useState(false);

  const [profileData, setProfileData] = useState({
    name: '',
    department: '',
    title: '',
    phone: '',
    location: '',
  });

  const [passwordForm, setPasswordForm] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const [orgData, setOrgData] = useState({
    name: '',
    tin: '',
    bin: '',
    address: '',
    currency: 'BDT (৳)',
    fiscal_year: 'July 1 – June 30',
  });

  const [rulesData, setRulesData] = useState({
    dofp_lead_limit: 500000,
    dofp_director_limit: 5000000,
    enforce_anonymous_bidding: true,
    require_quorum_min_bids: 3,
    auto_audit_identity_disclosure: true,
  });

  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [staffForm, setStaffForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'procurement_officer',
    department: 'Procurement & Supply Chain',
    title: 'Senior Procurement Officer',
    spendAuthority: 1000000,
  });

  useEffect(() => {
    if (currentUser) {
      setProfileData({
        name: currentUser.name || '',
        department: currentUser.department || '',
        title: currentUser.title || '',
        phone: currentUser.phone || '',
        location: currentUser.location || '',
      });
    }
  }, [currentUser]);

  useEffect(() => {
    if (organization) {
      setOrgData({
        name: organization.name || '',
        tin: organization.tin || '',
        bin: organization.bin || '',
        address: organization.address || '',
        currency: organization.currency || 'BDT (৳)',
        fiscal_year: organization.fiscal_year || 'July 1 – June 30',
      });
      setRulesData({
        dofp_lead_limit: Number(organization.dofp_lead_limit || 500000),
        dofp_director_limit: Number(organization.dofp_director_limit || 5000000),
        enforce_anonymous_bidding: Boolean(organization.enforce_anonymous_bidding),
        require_quorum_min_bids: Number(organization.require_quorum_min_bids || 3),
        auto_audit_identity_disclosure: Boolean(organization.auto_audit_identity_disclosure),
      });
    }
  }, [organization]);

  useEffect(() => {
    if (isAdmin && activeTab === 'users') {
      setLoadingUsers(true);
      organizationService
        .listUsers()
        .then(setDirectoryUsers)
        .catch((err) => addToast(err.message || 'Could not load users.', 'error'))
        .finally(() => setLoadingUsers(false));
    }
  }, [isAdmin, activeTab, addToast]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(profileData);
      addToast('Profile updated in Supabase.', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRotatePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword.length < 10) {
      addToast('Replacement password must be at least 10 characters long.', 'error');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      addToast('New password and confirmation do not match.', 'error');
      return;
    }
    setUpdatingPassword(true);
    try {
      await updatePassword(passwordForm.newPassword);
      setPasswordForm({ newPassword: '', confirmPassword: '' });
      addToast('Account password rotated securely via Supabase Auth.', 'success');
    } catch (err) {
      addToast(err.message || 'Could not update password.', 'error');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSaveOrg = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateOrganizationSettings({
        name: orgData.name,
        tin: orgData.tin,
        bin: orgData.bin,
        address: orgData.address,
        fiscal_year: orgData.fiscal_year,
      });
    } catch (err) {
      addToast(err.message || 'Failed to save organization profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRules = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateOrganizationSettings(rulesData);
    } catch (err) {
      addToast(err.message || 'Failed to save governance settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeUserRole = async (userId, nextRole) => {
    try {
      const defaultSupplier = nextRole === 'vendor' ? suppliers[0]?.id || null : null;
      await organizationService.updateUserRole(userId, nextRole, defaultSupplier);
      const refreshed = await organizationService.listUsers();
      setDirectoryUsers(refreshed);
      addToast('User role updated securely via Admin RPC.', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to change user role.', 'error');
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    if (!staffForm.fullName.trim() || !staffForm.email.trim() || staffForm.password.length < 8) {
      addToast('Full name, valid email, and password (min 8 characters) are required.', 'error');
      return;
    }
    setCreatingStaff(true);
    try {
      await organizationService.createStaffAccount(staffForm);
      const refreshed = await organizationService.listUsers();
      setDirectoryUsers(refreshed);
      addToast(`Internal account created for ${staffForm.fullName} (${staffForm.role}).`, 'success');
      setShowStaffModal(false);
      setStaffForm({
        fullName: '',
        email: '',
        password: '',
        role: 'procurement_officer',
        department: 'Procurement & Supply Chain',
        title: 'Senior Procurement Officer',
        spendAuthority: 1000000,
      });
    } catch (err) {
      addToast(err.message || 'Failed to create internal staff account.', 'error');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleDeleteUser = async (user) => {
    if (!window.confirm(`Permanently delete user account "${user.full_name}" (${user.email})?`)) return;
    setDeletingUserId(user.id);
    try {
      await organizationService.deleteUserAccount(user.id);
      const refreshed = await organizationService.listUsers();
      setDirectoryUsers(refreshed);
      addToast(`User ${user.email} removed permanently.`, 'info');
    } catch (err) {
      addToast(err.message || 'Failed to delete user.', 'error');
    } finally {
      setDeletingUserId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">System & Organization Settings</h2>
        <p className="text-xs text-slate-500 mt-1">
          Manage your profile, institutional governance rules, and role-based permissions in Supabase.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-slate-200 pb-3 overflow-x-auto">
        <button
          onClick={() => setActiveTab('profile')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'profile' ? 'bg-teal-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>My Profile</span>
        </button>

        {isAdmin && (
          <>
            <button
              onClick={() => setActiveTab('organization')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'organization'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Organization Profile</span>
            </button>

            <button
              onClick={() => setActiveTab('procurement')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'procurement'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Governance & DOFP</span>
            </button>

            <button
              onClick={() => setActiveTab('users')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'users' ? 'bg-teal-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>User Roles</span>
            </button>
          </>
        )}
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs max-w-3xl space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">User Profile & Verified Role</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {currentUser?.email} • {currentUser?.roleLabel}
              </p>
            </div>
            {currentUser?.spendAuthority > 0 && (
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                Authority: BDT {currentUser.spendAuthority.toLocaleString()}
              </span>
            )}
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileData.name}
                  onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Email (Auth Identity)</label>
                <input
                  type="email"
                  disabled
                  value={currentUser?.email || ''}
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Professional Title</label>
                <input
                  type="text"
                  value={profileData.title}
                  onChange={(e) => setProfileData({ ...profileData, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Department</label>
                <input
                  type="text"
                  value={profileData.department}
                  onChange={(e) => setProfileData({ ...profileData, department: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Phone</label>
                <input
                  type="text"
                  value={profileData.phone}
                  onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Location</label>
                <input
                  type="text"
                  value={profileData.location}
                  onChange={(e) => setProfileData({ ...profileData, location: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Profile</span>
              </button>
            </div>
          </form>

          {/* Account Security & Password Rotation */}
          <div className="pt-6 mt-2 border-t border-slate-200 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-teal-600" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">Account Security & Password Rotation</h4>
                <p className="text-xs text-slate-500">
                  Update your password securely via Supabase Auth (minimum 10 characters recommended).
                </p>
              </div>
            </div>

            <form onSubmit={handleRotatePassword} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">New Password *</label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    placeholder="Minimum 10 characters"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Confirm New Password *</label>
                  <input
                    type="password"
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    placeholder="Repeat new password"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {updatingPassword ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  <span>Update Password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tab 2: Organization (Admin only) */}
      {isAdmin && activeTab === 'organization' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs max-w-3xl space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">Institutional Entity Information</h3>
          </div>

          <form onSubmit={handleSaveOrg} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Organization Name</label>
                <input
                  type="text"
                  value={orgData.name}
                  onChange={(e) => setOrgData({ ...orgData, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Operating Currency</label>
                <input
                  type="text"
                  disabled
                  value={orgData.currency}
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">TIN</label>
                <input
                  type="text"
                  value={orgData.tin}
                  onChange={(e) => setOrgData({ ...orgData, tin: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">BIN</label>
                <input
                  type="text"
                  value={orgData.bin}
                  onChange={(e) => setOrgData({ ...orgData, bin: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="font-semibold text-slate-700">Headquarters Address</label>
                <input
                  type="text"
                  value={orgData.address}
                  onChange={(e) => setOrgData({ ...orgData, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Entity Settings</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 3: DOFP Governance (Admin only) */}
      {isAdmin && activeTab === 'procurement' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs max-w-3xl space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">Procurement Governance & DOFP Limits</h3>
          </div>

          <form onSubmit={handleSaveRules} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Tier 1 Lead Limit (BDT)</label>
                <input
                  type="number"
                  min="0"
                  value={rulesData.dofp_lead_limit}
                  onChange={(e) => setRulesData({ ...rulesData, dofp_lead_limit: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-right"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Tier 2 Director Limit (BDT)</label>
                <input
                  type="number"
                  min="0"
                  value={rulesData.dofp_director_limit}
                  onChange={(e) => setRulesData({ ...rulesData, dofp_director_limit: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-right"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <span className="font-bold text-slate-900 block">Enforce Double-Blind Anonymous Bidding</span>
                  <span className="text-[11px] text-slate-500">Mask vendor identities server-side during evaluation</span>
                </div>
                <input
                  type="checkbox"
                  checked={rulesData.enforce_anonymous_bidding}
                  onChange={(e) => setRulesData({ ...rulesData, enforce_anonymous_bidding: e.target.checked })}
                  className="rounded text-teal-600"
                />
              </label>

              <div className="border-t border-slate-200" />

              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <span className="font-bold text-slate-900 block">Mandatory Identity Disclosure Audit Trail</span>
                  <span className="text-[11px] text-slate-500">Require documented justification logged in PostgreSQL</span>
                </div>
                <input
                  type="checkbox"
                  checked={rulesData.auto_audit_identity_disclosure}
                  onChange={(e) => setRulesData({ ...rulesData, auto_audit_identity_disclosure: e.target.checked })}
                  className="rounded text-teal-600"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Governance Parameters</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 4: Admin Role Management */}
      {isAdmin && activeTab === 'users' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Organization Accounts & Role Assignment</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Public signup is Vendor-only. Only Administrators can provision internal staff or modify roles.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowStaffModal(true)}
              className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-teal-600/20 cursor-pointer self-start sm:self-auto"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Internal Staff</span>
            </button>
          </div>

          {loadingUsers ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-5 h-5 text-teal-600 animate-spin" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px]">
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Organization</th>
                    <th className="py-2.5 px-3">Assigned Role</th>
                    <th className="py-2.5 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {directoryUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {u.full_name}
                        {u.id === currentUser?.id && (
                          <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 font-mono text-[11px]">{u.email}</td>
                      <td className="py-3 px-3 text-slate-600">{u.organization_name}</td>
                      <td className="py-3 px-3">
                        <select
                          disabled={u.id === currentUser?.id}
                          value={u.role}
                          onChange={(e) => handleChangeUserRole(u.id, e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 disabled:opacity-60"
                        >
                          <option value="admin">Organization Administrator</option>
                          <option value="procurement_officer">Senior Procurement Officer</option>
                          <option value="approver">Evaluation Committee Lead</option>
                          <option value="vendor">Verified Vendor (Supplier)</option>
                        </select>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          disabled={u.id === currentUser?.id || deletingUserId === u.id}
                          onClick={() => handleDeleteUser(u)}
                          title={u.id === currentUser?.id ? 'Cannot delete your own account' : 'Delete User Account'}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          {deletingUserId === u.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create Internal Staff Modal */}
      {isAdmin && (
        <Modal
          isOpen={showStaffModal}
          onClose={() => setShowStaffModal(false)}
          title="Provision Internal Staff Account"
          subtitle="Secure server-side creation via Admin Edge Function"
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleCreateStaff} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={staffForm.fullName}
                  onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                  placeholder="e.g. Nadia Rahman"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Work Email *</label>
                <input
                  type="email"
                  required
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Internal Role *</label>
                <select
                  value={staffForm.role}
                  onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium"
                >
                  <option value="procurement_officer">Senior Procurement Officer</option>
                  <option value="approver">Evaluation Committee Lead (Approver)</option>
                  <option value="admin">Organization Administrator</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Initial Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  placeholder="Min 8 characters"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Department</label>
                <input
                  type="text"
                  value={staffForm.department}
                  onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Professional Title</label>
                <input
                  type="text"
                  value={staffForm.title}
                  onChange={(e) => setStaffForm({ ...staffForm, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Approval Spend Authority (BDT)</label>
              <input
                type="number"
                min="0"
                value={staffForm.spendAuthority}
                onChange={(e) => setStaffForm({ ...staffForm, spendAuthority: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-right"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingStaff}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {creatingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Provision Account</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
