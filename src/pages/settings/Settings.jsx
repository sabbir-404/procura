import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Building2,
  User,
  Shield,
  Save,
  Users,
  Loader2,
  UserPlus,
  Trash2,
  KeyRound,
  Search,
  Eye,
  Edit3,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Ban,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Briefcase,
  UserCheck,
  Store,
  Copy,
  RotateCcw,
  Mail,
  History,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { organizationService } from '../../services/organizationService';
import Modal from '../../components/Modal';
import SummaryCard from '../../components/SummaryCard';
import EmptyState from '../../components/EmptyState';
import { formatDateTime } from '../../utils/formatters';

const SUPPLIER_CATEGORIES = [
  'IT Hardware & Cloud',
  'Enterprise Networking',
  'Industrial & MRO Equipment',
  'Workstations & Peripherals',
  'Ergonomic Furniture',
  'Software & Cyber Security',
  'Logistics & Transport',
  'Office Supplies',
  'Security & Facility Systems',
];

const ROLE_META = {
  admin: {
    label: 'Administrator',
    fullLabel: 'Organization Administrator',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  procurement_officer: {
    label: 'Procurement Officer',
    fullLabel: 'Senior Procurement Officer',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  approver: {
    label: 'Approver',
    fullLabel: 'Evaluation Committee Lead',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  vendor: {
    label: 'Vendor',
    fullLabel: 'Verified Vendor (Supplier)',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
};

const STATUS_BADGE_MAP = {
  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Pending Verification': 'bg-amber-50 text-amber-800 border-amber-200',
  Disabled: 'bg-rose-50 text-rose-800 border-rose-200',
};

const INITIAL_CREATE_FORM = {
  role: 'procurement_officer',
  fullName: '',
  email: '',
  password: '',
  accountStatus: 'Active',
  department: '',
  title: '',
  phone: '',
  location: '',
  spendAuthority: 1000000,
  companyName: '',
  supplierCategory: 'IT Hardware & Cloud',
  tradeLicense: '',
  tinBin: '',
};

export default function Settings() {
  const { currentUser, currentRole, updateProfile, updatePassword } = useAuth();
  const { organization, suppliers, updateOrganizationSettings, refreshAll, addToast } = useApp();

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

  // Admin User Management State
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [userSummary, setUserSummary] = useState({
    total: 0,
    admins: 0,
    procurement_officers: 0,
    approvers: 0,
    vendors: 0,
    active: 0,
    pending_verification: 0,
    disabled: 0,
  });
  const [requireEmailVerification, setRequireEmailVerification] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [hasLoadedUsers, setHasLoadedUsers] = useState(false);
  const [usersError, setUsersError] = useState(null);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [orgFilter, setOrgFilter] = useState('All');
  const [sortDir, setSortDir] = useState('desc');
  const [userPage, setUserPage] = useState(1);
  const usersPerPage = 10;

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [creatingUser, setCreatingUser] = useState(false);

  const [viewingUser, setViewingUser] = useState(null);
  const [viewingHistory, setViewingHistory] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sendingResetId, setSendingResetId] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    email: '',
    role: 'procurement_officer',
    accountStatus: 'Active',
    department: '',
    title: '',
    phone: '',
    location: '',
    spendAuthority: 0,
    supplierId: '',
    companyName: '',
    supplierCategory: 'IT Hardware & Cloud',
  });
  const [updatingUser, setUpdatingUser] = useState(false);

  const [deleteTargetUser, setDeleteTargetUser] = useState(null);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [togglingStatusId, setTogglingStatusId] = useState(null);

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

  const loadDirectoryUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const res = await organizationService.listUsers({ sortDir });
      setDirectoryUsers(res.users);
      setUserSummary(res.summary);
      setRequireEmailVerification(res.requireEmailVerification);
      setHasLoadedUsers(true);
    } catch (err) {
      const msg = err.message || 'Could not load organization users.';
      setUsersError(msg);
      addToast(msg, 'error');
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin, sortDir, addToast]);

  useEffect(() => {
    if (isAdmin && activeTab === 'users') {
      loadDirectoryUsers();
    }
  }, [isAdmin, activeTab, loadDirectoryUsers]);

  const organizationOptions = useMemo(() => {
    const set = new Set(['All']);
    directoryUsers.forEach((u) => {
      if (u.organization_name) set.add(u.organization_name);
    });
    return Array.from(set);
  }, [directoryUsers]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = directoryUsers.filter((u) => {
      if (roleFilter !== 'All' && u.role !== roleFilter) return false;
      if (statusFilter !== 'All' && u.account_status !== statusFilter) return false;
      if (orgFilter !== 'All' && u.organization_name !== orgFilter) return false;
      if (q) {
        const haystack = [
          u.full_name,
          u.email,
          u.supplier_name,
          u.supplier_code,
          u.organization_name,
          u.id,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return list.slice().sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime();
      const tB = new Date(b.created_at || 0).getTime();
      return sortDir === 'asc' ? tA - tB : tB - tA;
    });
  }, [directoryUsers, userSearch, roleFilter, statusFilter, orgFilter, sortDir]);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / usersPerPage));
  const paginatedUsers = filteredUsers.slice(
    (userPage - 1) * usersPerPage,
    userPage * usersPerPage
  );

  useEffect(() => {
    if (userPage > totalUserPages) setUserPage(1);
  }, [userPage, totalUserPages]);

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

  const handleOpenCreateModal = () => {
    setCreateForm(INITIAL_CREATE_FORM);
    setShowCreateModal(true);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!createForm.fullName.trim() || !createForm.email.trim() || createForm.password.length < 8) {
      addToast('Full name, valid email, and password (min 8 characters) are required.', 'error');
      return;
    }
    if (createForm.role === 'vendor' && !createForm.companyName.trim()) {
      addToast('Legal Company Name is required for Vendor accounts.', 'error');
      return;
    }

    setCreatingUser(true);
    try {
      const res = await organizationService.createUser(createForm);
      await loadDirectoryUsers();
      if (createForm.role === 'vendor') {
        await refreshAll();
      }
      const statusMsg = res.requiresEmailVerification
        ? 'Verification email dispatched (Pending Verification).'
        : `Account status: ${res.user?.account_status || createForm.accountStatus}.`;
      addToast(
        `User "${createForm.fullName}" created as ${ROLE_META[createForm.role]?.label}. ${statusMsg}`,
        'success'
      );
      setShowCreateModal(false);
      setCreateForm(INITIAL_CREATE_FORM);
    } catch (err) {
      addToast(err.message || 'Failed to create user account.', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleOpenViewUser = async (u) => {
    setViewingUser(u);
    setViewingHistory(null);
    setLoadingHistory(true);
    try {
      const res = await organizationService.getUserHistory(u.id);
      setViewingHistory(res);
    } catch {
      setViewingHistory(null);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSendPasswordReset = async (u) => {
    setSendingResetId(u.id);
    try {
      const res = await organizationService.sendPasswordReset(u.id);
      addToast(res?.message || `Password reset email sent to ${u.email}.`, 'success');
    } catch (err) {
      addToast(err.message || 'Could not send password reset email.', 'error');
    } finally {
      setSendingResetId(null);
    }
  };

  const handleOpenEditModal = (u) => {
    setEditingUser(u);
    setEditForm({
      fullName: u.full_name || '',
      email: u.email || '',
      role: u.role || 'procurement_officer',
      accountStatus: u.account_status === 'Disabled' ? 'Disabled' : 'Active',
      department: u.department || '',
      title: u.title || '',
      phone: u.phone || '',
      location: u.location || '',
      spendAuthority: Number(u.spend_authority || 0),
      supplierId: u.supplier_id || '',
      companyName: '',
      supplierCategory: 'IT Hardware & Cloud',
    });
  };

  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editForm.fullName.trim()) {
      addToast('Full name is required.', 'error');
      return;
    }
    const normalizedEmail = editForm.email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      addToast('A valid email address is required.', 'error');
      return;
    }
    setUpdatingUser(true);
    try {
      await organizationService.updateUser(editingUser.id, {
        fullName: editForm.fullName.trim(),
        email: normalizedEmail,
        role: editForm.role,
        accountStatus: editForm.accountStatus,
        department: editForm.department.trim(),
        title: editForm.title.trim(),
        phone: editForm.phone.trim(),
        location: editForm.location.trim(),
        spendAuthority: Number(editForm.spendAuthority || 0),
        ...(editForm.role === 'vendor' && editForm.supplierId
          ? { supplierId: editForm.supplierId }
          : {}),
        ...(editForm.role === 'vendor' && !editForm.supplierId && editForm.companyName.trim()
          ? {
              companyName: editForm.companyName.trim(),
              supplierCategory: editForm.supplierCategory,
            }
          : {}),
      });
      await loadDirectoryUsers();
      await refreshAll();
      addToast(`User "${editForm.fullName}" updated successfully.`, 'success');
      setEditingUser(null);
    } catch (err) {
      addToast(err.message || 'Failed to update user account.', 'error');
    } finally {
      setUpdatingUser(false);
    }
  };

  const handleToggleUserStatus = async (u) => {
    const nextStatus = u.account_status === 'Disabled' ? 'Active' : 'Disabled';
    setTogglingStatusId(u.id);
    try {
      await organizationService.updateUserStatus(u.id, nextStatus);
      await loadDirectoryUsers();
      addToast(
        `${u.full_name} (${u.email}) is now ${nextStatus}.`,
        nextStatus === 'Disabled' ? 'info' : 'success'
      );
    } catch (err) {
      addToast(err.message || 'Unable to change user status.', 'error');
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTargetUser) return;
    setDeletingUserId(deleteTargetUser.id);
    try {
      const res = await organizationService.deleteUserAccount(deleteTargetUser.id);
      await loadDirectoryUsers();
      await refreshAll();
      addToast(
        res?.mode === 'deactivated'
          ? res.message ||
              `${deleteTargetUser.email} was disabled to preserve historical procurement records.`
          : `User "${deleteTargetUser.full_name}" (${deleteTargetUser.email}) deleted permanently.`,
        res?.mode === 'deactivated' ? 'info' : 'success'
      );
      setDeleteTargetUser(null);
    } catch (err) {
      addToast(err.message || 'Failed to delete user.', 'error');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleCopyId = (id) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(id).then(() => addToast('User ID copied to clipboard.', 'info'));
    }
  };

  const formatCreatedDate = (iso) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">System & Organization Settings</h2>
        <p className="text-xs text-slate-500 mt-1">
          Manage your profile, institutional governance rules, and full role-based user directory in Supabase.
        </p>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex items-center gap-1.5 border-b border-slate-200 pb-3 overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'profile'}
          onClick={() => setActiveTab('profile')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
            activeTab === 'profile' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>My Profile</span>
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'organization'}
              onClick={() => setActiveTab('organization')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'organization'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Organization Profile</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'procurement'}
              onClick={() => setActiveTab('procurement')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'procurement'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Governance & DOFP</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'users'}
              onClick={() => setActiveTab('users')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'users' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>User Management</span>
            </button>
          </>
        )}
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-card max-w-3xl space-y-4">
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
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-card max-w-3xl space-y-4">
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
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-card max-w-3xl space-y-4">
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

      {/* Tab 4: Complete Admin User Management */}
      {isAdmin && activeTab === 'users' && (
        <div className="space-y-5">
          {/* Live Summary Cards */}
          <div
            data-testid="user-summary-cards"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5"
          >
            <SummaryCard
              cardKey="total"
              loading={loadingUsers && !hasLoadedUsers}
              label="Total Users"
              value={userSummary.total}
              subtitle={`${userSummary.active} active · ${userSummary.disabled} disabled`}
              icon={Users}
              tone="slate"
            />
            <SummaryCard
              cardKey="admins"
              loading={loadingUsers && !hasLoadedUsers}
              label="Administrators"
              value={userSummary.admins}
              subtitle="Full org control"
              icon={ShieldCheck}
              tone="indigo"
            />
            <SummaryCard
              cardKey="procurement_officers"
              loading={loadingUsers && !hasLoadedUsers}
              label="Procurement Officers"
              value={userSummary.procurement_officers}
              subtitle="Requisitions & tenders"
              icon={Briefcase}
              tone="teal"
            />
            <SummaryCard
              cardKey="approvers"
              loading={loadingUsers && !hasLoadedUsers}
              label="Approvers"
              value={userSummary.approvers}
              subtitle="Committee & sign-off"
              icon={UserCheck}
              tone="amber"
            />
            <SummaryCard
              cardKey="vendors"
              loading={loadingUsers && !hasLoadedUsers}
              label="Vendors"
              value={userSummary.vendors}
              subtitle="External suppliers"
              icon={Store}
              tone="sky"
            />
          </div>

          {/* Directory Panel */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">Organization User Management</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  View, create, update, enable/disable, or delete Administrators, Procurement Officers, Approvers, and Vendors.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={loadDirectoryUsers}
                  disabled={loadingUsers}
                  className="procura-btn-secondary h-9"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="procura-btn-primary h-9"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create New User</span>
                </button>
              </div>
            </div>

            {/* Role Category Filter Pills */}
            <div className="px-4 pt-3 pb-2.5 bg-white border-b border-slate-100 flex items-center gap-1.5 flex-wrap">
              {[
                { key: 'All', label: 'All Users', count: userSummary.total },
                { key: 'admin', label: 'Administrators', count: userSummary.admins },
                { key: 'procurement_officer', label: 'Procurement Officers', count: userSummary.procurement_officers },
                { key: 'approver', label: 'Approvers', count: userSummary.approvers },
                { key: 'vendor', label: 'Vendors', count: userSummary.vendors },
              ].map((cat) => {
                const active = roleFilter === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setRoleFilter(cat.key);
                      setUserPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                        active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search & Filters */}
            <div className="p-3.5 sm:p-4 bg-slate-50/70 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative flex-1 min-w-0 lg:max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search users"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                  placeholder="Search name, email, supplier..."
                  className="procura-input h-9 pl-8 pr-3 bg-white"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap lg:ml-auto">
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setUserPage(1);
                  }}
                  className="procura-select h-9 min-w-[140px]"
                >
                  <option value="All">Role: All Users</option>
                  <option value="admin">Role: Administrators</option>
                  <option value="procurement_officer">Role: Procurement Officers</option>
                  <option value="approver">Role: Approvers</option>
                  <option value="vendor">Role: Vendors</option>
                </select>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setUserPage(1);
                  }}
                  className="procura-select h-9 min-w-[125px]"
                >
                  <option value="All">Status: All</option>
                  <option value="Active">Status: Active</option>
                  <option value="Pending Verification">Status: Pending Verification</option>
                  <option value="Disabled">Status: Disabled</option>
                </select>

                {organizationOptions.length > 2 && (
                  <select
                    aria-label="Filter by organization"
                    value={orgFilter}
                    onChange={(e) => {
                      setOrgFilter(e.target.value);
                      setUserPage(1);
                    }}
                    className="procura-select h-9 max-w-[180px]"
                  >
                    {organizationOptions.map((o) => (
                      <option key={o} value={o}>
                        {o === 'All' ? 'Org: All' : o}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  className="procura-btn-secondary h-9 whitespace-nowrap"
                  title="Sort by creation date"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                  <span>{sortDir === 'desc' ? 'Newest First' : 'Oldest First'}</span>
                </button>

                {(userSearch || roleFilter !== 'All' || statusFilter !== 'All' || orgFilter !== 'All') && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserSearch('');
                      setRoleFilter('All');
                      setStatusFilter('All');
                      setOrgFilter('All');
                      setUserPage(1);
                    }}
                    className="h-9 px-2.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Error State */}
            {usersError && (
              <div className="m-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
                <span>{usersError}</span>
                <button
                  type="button"
                  onClick={loadDirectoryUsers}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold cursor-pointer hover:bg-rose-50"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Table / Cards */}
            {loadingUsers && directoryUsers.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 text-teal-600 animate-spin" />
                <span>Loading organization users from Supabase...</span>
              </div>
            ) : (
              <>
                {/* Desktop & Tablet Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="py-3 px-3 hidden 2xl:table-cell w-[84px]">User ID</th>
                        <th className="py-3 px-3">Full Name</th>
                        <th className="py-3 px-3">Email</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3 hidden 2xl:table-cell">Organization</th>
                        <th className="py-3 px-3">Supplier</th>
                        <th className="py-3 px-3 text-center">Status</th>
                        <th className="py-3 px-3 hidden xl:table-cell">Created</th>
                        <th className="py-3 px-3 text-right w-[136px]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedUsers.length === 0 ? (
                        <tr>
                          <td colSpan="9" className="p-0">
                            <EmptyState
                              icon={Users}
                              title={
                                directoryUsers.length === 0
                                  ? 'No user accounts found'
                                  : 'No matching user accounts'
                              }
                              description={
                                directoryUsers.length === 0
                                  ? 'Create an Administrator, Procurement Officer, Approver, or Vendor account to get started.'
                                  : 'Try clearing your search query or adjusting the role and status filters.'
                              }
                            />
                          </td>
                        </tr>
                      ) : (
                        paginatedUsers.map((u) => {
                          const isSelf = u.id === currentUser?.id;
                          const roleInfo = ROLE_META[u.role] || {
                            label: u.role,
                            badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                          };
                          const statusClass =
                            STATUS_BADGE_MAP[u.account_status] ||
                            'bg-slate-100 text-slate-700 border-slate-200';
                          const isDisabled = u.account_status === 'Disabled';

                          return (
                            <tr key={u.id} className="hover:bg-teal-50/25 transition-colors">
                              <td className="py-3 px-3 whitespace-nowrap hidden 2xl:table-cell">
                                <button
                                  type="button"
                                  onClick={() => handleCopyId(u.id)}
                                  title={`Click to copy full ID: ${u.id}`}
                                  aria-label={`Copy user ID for ${u.full_name}`}
                                  className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 hover:text-teal-700 cursor-pointer"
                                >
                                  <span>{u.id.slice(0, 8)}</span>
                                  <Copy className="w-3 h-3 opacity-60 shrink-0" />
                                </button>
                              </td>

                              <td className="py-3 px-3 max-w-[175px]">
                                <div className="font-semibold text-slate-900 flex items-center gap-1.5 min-w-0">
                                  <span className="truncate" title={u.full_name}>
                                    {u.full_name}
                                  </span>
                                  {isSelf && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 shrink-0">
                                      You
                                    </span>
                                  )}
                                </div>
                                {u.title && (
                                  <span
                                    className="text-[11px] text-slate-500 block truncate"
                                    title={u.title}
                                  >
                                    {u.title}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopyId(u.id)}
                                  title={`Click to copy User ID: ${u.id}`}
                                  aria-label={`Copy user ID for ${u.full_name}`}
                                  className="2xl:hidden mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 hover:text-teal-700 cursor-pointer"
                                >
                                  <span>ID: {u.id.slice(0, 8)}</span>
                                  <Copy className="w-2.5 h-2.5 opacity-60 shrink-0" />
                                </button>
                              </td>

                              <td className="py-3 px-3 max-w-[165px]">
                                <span
                                  className="text-slate-600 font-mono text-[11px] block truncate"
                                  title={u.email}
                                >
                                  {u.email}
                                </span>
                              </td>

                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${roleInfo.badgeClass}`}
                                  title={roleInfo.fullLabel || roleInfo.label}
                                >
                                  {roleInfo.label}
                                </span>
                                {u.organization_name && (
                                  <span
                                    className="2xl:hidden block text-[10px] text-slate-400 truncate max-w-[130px] mt-0.5"
                                    title={u.organization_name}
                                  >
                                    {u.organization_name}
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3 hidden 2xl:table-cell max-w-[160px]">
                                <span
                                  className="text-slate-700 block truncate"
                                  title={u.organization_name || '—'}
                                >
                                  {u.organization_name || '—'}
                                </span>
                              </td>

                              <td className="py-3 px-3 max-w-[140px]">
                                {u.role === 'vendor' && u.supplier_name ? (
                                  <div className="min-w-0">
                                    <span
                                      className="font-semibold text-slate-800 block truncate"
                                      title={u.supplier_name}
                                    >
                                      {u.supplier_name}
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 block">
                                      {u.supplier_code || 'Linked'}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusClass}`}
                                >
                                  {u.account_status}
                                </span>
                              </td>

                              <td className="py-3 px-3 text-slate-500 whitespace-nowrap hidden xl:table-cell">
                                {formatCreatedDate(u.created_at)}
                              </td>

                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenViewUser(u)}
                                    title="View User Details"
                                    aria-label={`View details for ${u.full_name}`}
                                    className="procura-icon-btn h-7 w-7"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(u)}
                                    title="Edit User, Role & Status"
                                    aria-label={`Edit ${u.full_name}`}
                                    className="procura-icon-btn h-7 w-7 hover:text-teal-700 hover:bg-teal-50 hover:border-teal-200"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isSelf || togglingStatusId === u.id}
                                    onClick={() => handleToggleUserStatus(u)}
                                    title={
                                      isSelf
                                        ? 'Cannot disable your own account'
                                        : isDisabled
                                        ? 'Re-enable Account'
                                        : 'Disable Account'
                                    }
                                    aria-label={
                                      isDisabled
                                        ? `Re-enable ${u.full_name}`
                                        : `Disable ${u.full_name}`
                                    }
                                    className={`procura-icon-btn h-7 w-7 disabled:opacity-30 disabled:cursor-not-allowed ${
                                      isDisabled
                                        ? 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200'
                                        : 'text-amber-600 hover:text-amber-700 hover:bg-amber-50 hover:border-amber-200'
                                    }`}
                                  >
                                    {togglingStatusId === u.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : isDisabled ? (
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <Ban className="w-3.5 h-3.5" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isSelf || deletingUserId === u.id}
                                    onClick={() => setDeleteTargetUser(u)}
                                    title={
                                      isSelf ? 'Cannot delete your own account' : 'Delete User Account'
                                    }
                                    aria-label={`Delete ${u.full_name}`}
                                    className="procura-icon-btn h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-30 disabled:cursor-not-allowed"
                                  >
                                    {deletingUserId === u.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-100">
                  {paginatedUsers.length === 0 ? (
                    <EmptyState
                      icon={Users}
                      title={
                        directoryUsers.length === 0
                          ? 'No user accounts found'
                          : 'No matching user accounts'
                      }
                      description={
                        directoryUsers.length === 0
                          ? 'Create a user account to get started.'
                          : 'Adjust your search or filters to find users.'
                      }
                    />
                  ) : (
                    paginatedUsers.map((u) => {
                      const isSelf = u.id === currentUser?.id;
                      const roleInfo = ROLE_META[u.role] || {
                        label: u.role,
                        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                      };
                      const statusClass =
                        STATUS_BADGE_MAP[u.account_status] ||
                        'bg-slate-100 text-slate-700 border-slate-200';
                      const isDisabled = u.account_status === 'Disabled';

                      return (
                        <div key={u.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-slate-900 text-sm truncate">
                                  {u.full_name}
                                </span>
                                {isSelf && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
                                    You
                                  </span>
                                )}
                              </div>
                              <span className="text-xs font-mono text-slate-500 block truncate mt-0.5">
                                {u.email}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusClass}`}
                            >
                              {u.account_status}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap text-xs">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${roleInfo.badgeClass}`}
                            >
                              {roleInfo.label}
                            </span>
                            {u.role === 'vendor' && u.supplier_name && (
                              <span className="text-[11px] text-slate-600 truncate max-w-full">
                                Supplier: <strong className="text-slate-800">{u.supplier_name}</strong>{' '}
                                ({u.supplier_code || 'Linked'})
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                            <button
                              type="button"
                              onClick={() => handleCopyId(u.id)}
                              className="inline-flex items-center gap-1 font-mono hover:text-teal-700 cursor-pointer"
                            >
                              <span>ID: {u.id.slice(0, 8)}</span>
                              <Copy className="w-3 h-3 opacity-60" />
                            </button>
                            <span>Joined {formatCreatedDate(u.created_at)}</span>
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenViewUser(u)}
                              className="procura-btn-secondary h-8 px-2.5 text-[11px]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(u)}
                              className="procura-btn-secondary h-8 px-2.5 text-[11px]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSelf || togglingStatusId === u.id}
                              onClick={() => handleToggleUserStatus(u)}
                              aria-label={isDisabled ? `Re-enable ${u.full_name}` : `Disable ${u.full_name}`}
                              className="procura-icon-btn h-8 w-8 disabled:opacity-30"
                            >
                              {isDisabled ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Ban className="w-3.5 h-3.5 text-amber-600" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isSelf || deletingUserId === u.id}
                              onClick={() => setDeleteTargetUser(u)}
                              aria-label={`Delete ${u.full_name}`}
                              className="procura-icon-btn h-8 w-8 text-rose-500 disabled:opacity-30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Pagination */}
                <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Showing{' '}
                    <strong className="text-slate-700">
                      {filteredUsers.length === 0 ? 0 : (userPage - 1) * usersPerPage + 1}
                    </strong>{' '}
                    to{' '}
                    <strong className="text-slate-700">
                      {Math.min(filteredUsers.length, userPage * usersPerPage)}
                    </strong>{' '}
                    of <strong className="text-slate-700">{filteredUsers.length}</strong> user(s)
                  </span>

                  <div className="flex items-center gap-1 self-end sm:self-auto">
                    <button
                      type="button"
                      aria-label="Previous page"
                      onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                      disabled={userPage === 1}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="px-2.5 font-medium text-slate-700">
                      Page {userPage} of {totalUserPages}
                    </span>
                    <button
                      type="button"
                      aria-label="Next page"
                      onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                      disabled={userPage === totalUserPages}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Create New User Modal (ALL 4 Roles) */}
      {isAdmin && (
        <Modal
          isOpen={showCreateModal}
          onClose={() => !creatingUser && setShowCreateModal(false)}
          title="Create New User Account"
          subtitle="Provision Admin, Procurement Officer, Approver, or Vendor account securely"
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Account Role *</label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-semibold"
                >
                  <option value="admin">Organization Administrator (Admin)</option>
                  <option value="procurement_officer">Senior Procurement Officer</option>
                  <option value="approver">Evaluation Committee Lead (Approver)</option>
                  <option value="vendor">Vendor / Supplier</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Account Status *</label>
                <select
                  value={createForm.accountStatus}
                  onChange={(e) => setCreateForm({ ...createForm, accountStatus: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium"
                >
                  <option value="Active">Active</option>
                  <option value="Disabled">Disabled (Suspended)</option>
                </select>
              </div>
            </div>

            {createForm.role === 'vendor' && requireEmailVerification && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                Email verification is enforced for vendors on this deployment. New active vendor accounts will begin in{' '}
                <strong>Pending Verification</strong> until confirmed via email.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                  placeholder="Enter full name"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Email Address *</label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="user@organization.com"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Initial Password *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Organization</label>
                <input
                  type="text"
                  disabled
                  value={organization?.name || currentUser?.organization || ''}
                  className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600"
                />
              </div>
            </div>

            {createForm.role === 'vendor' ? (
              <div className="p-4 rounded-xl bg-sky-50/50 border border-sky-200 space-y-3">
                <div className="font-bold text-sky-900 text-xs flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-sky-700" />
                  <span>Vendor Business & Supplier Record Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Legal Company Name *</label>
                    <input
                      type="text"
                      required
                      value={createForm.companyName}
                      onChange={(e) => setCreateForm({ ...createForm, companyName: e.target.value })}
                      placeholder="Registered company name"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Supplier Category</label>
                    <select
                      value={createForm.supplierCategory}
                      onChange={(e) => setCreateForm({ ...createForm, supplierCategory: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                    >
                      {SUPPLIER_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Company Location</label>
                    <input
                      type="text"
                      value={createForm.location}
                      onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })}
                      placeholder="City, Country"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Contact Number</label>
                    <input
                      type="text"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                      placeholder="Phone number"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Trade License (Optional)</label>
                    <input
                      type="text"
                      value={createForm.tradeLicense}
                      onChange={(e) => setCreateForm({ ...createForm, tradeLicense: e.target.value })}
                      placeholder="Trade license number"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">TIN / BIN (Optional)</label>
                    <input
                      type="text"
                      value={createForm.tinBin}
                      onChange={(e) => setCreateForm({ ...createForm, tinBin: e.target.value })}
                      placeholder="Tax / VAT identifier"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Department</label>
                    <input
                      type="text"
                      value={createForm.department}
                      onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                      placeholder="e.g. Procurement & Supply Chain"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Professional Title</label>
                    <input
                      type="text"
                      value={createForm.title}
                      onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                      placeholder={ROLE_META[createForm.role]?.fullLabel || 'Job Title'}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Contact Number</label>
                    <input
                      type="text"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                      placeholder="Phone number"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">Approval Spend Authority (BDT)</label>
                    <input
                      type="number"
                      min="0"
                      value={createForm.spendAuthority}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, spendAuthority: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-right"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={creatingUser}
                onClick={() => setShowCreateModal(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingUser}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {creatingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Create User</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* View User Details Modal */}
      {isAdmin && viewingUser && (
        <Modal
          isOpen={!!viewingUser}
          onClose={() => setViewingUser(null)}
          title={`User Account Details — ${viewingUser.full_name}`}
          subtitle={`${viewingUser.email} • ${ROLE_META[viewingUser.role]?.fullLabel || viewingUser.role}`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">User ID</span>
                <span className="font-mono text-[11px] text-slate-800 break-all">{viewingUser.id}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Account Status</span>
                <span
                  className={`mt-0.5 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    STATUS_BADGE_MAP[viewingUser.account_status] || 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {viewingUser.account_status}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Role</span>
                <span className="font-semibold text-slate-900">
                  {ROLE_META[viewingUser.role]?.fullLabel || viewingUser.role}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Organization</span>
                <span className="font-semibold text-slate-900">{viewingUser.organization_name || '—'}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Department / Title</span>
                <span className="text-slate-800">
                  {viewingUser.department || '—'} {viewingUser.title ? `• ${viewingUser.title}` : ''}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Contact / Location</span>
                <span className="text-slate-800">
                  {viewingUser.phone || '—'} {viewingUser.location ? `• ${viewingUser.location}` : ''}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Created At</span>
                <span className="text-slate-800">{formatDateTime(viewingUser.created_at)}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Last Sign-In</span>
                <span className="text-slate-800">
                  {viewingUser.last_sign_in_at ? formatDateTime(viewingUser.last_sign_in_at) : 'Never'}
                </span>
              </div>
            </div>

            {viewingUser.role === 'vendor' && (
              <div className="p-4 rounded-xl bg-sky-50/50 border border-sky-200 space-y-2">
                <span className="text-[11px] font-bold text-sky-900 uppercase tracking-wider block">
                  Linked Supplier Record
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Company Name</span>
                    <span className="font-semibold text-slate-900">
                      {viewingUser.supplier_name || '—'} ({viewingUser.supplier_code || 'Unlinked'})
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Category</span>
                    <span className="text-slate-800">{viewingUser.supplier_category || '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Trade License</span>
                    <span className="font-mono text-slate-800">
                      {viewingUser.supplier_trade_license || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">TIN / BIN</span>
                    <span className="font-mono text-slate-800">{viewingUser.supplier_tin_bin || '—'}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Account & Procurement History */}
            <div className="p-4 rounded-xl bg-slate-50/90 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-teal-600" />
                  <span>Account & Procurement History</span>
                </span>
                {viewingHistory?.hasHistory && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    Protected History ({viewingHistory.totalHistory})
                  </span>
                )}
              </div>

              {loadingHistory ? (
                <div className="py-2 flex items-center gap-2 text-slate-500 text-[11px]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                  <span>Loading account history from Supabase...</span>
                </div>
              ) : viewingHistory ? (
                <>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                    {[
                      ['Reqs', viewingHistory.historyCounts?.requisitions ?? 0],
                      ['Tenders', viewingHistory.historyCounts?.tenders ?? 0],
                      ['Bids', viewingHistory.historyCounts?.bids ?? 0],
                      ['POs', viewingHistory.historyCounts?.purchaseOrders ?? 0],
                      ['Approvals', viewingHistory.historyCounts?.approvals ?? 0],
                      ['Audits', viewingHistory.historyCounts?.auditLogs ?? 0],
                    ].map(([lbl, val]) => (
                      <div key={lbl} className="p-2 rounded-lg bg-white border border-slate-200/80">
                        <span className="font-mono font-bold text-slate-900 text-sm block">{val}</span>
                        <span className="text-[10px] text-slate-500">{lbl}</span>
                      </div>
                    ))}
                  </div>

                  {viewingHistory.recentActivities?.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
                      <span className="text-[10px] font-semibold uppercase text-slate-500 block">
                        Recent Activity Log
                      </span>
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {viewingHistory.recentActivities.map((act) => (
                          <div
                            key={act.id}
                            className="flex items-center justify-between gap-2 text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-slate-100"
                          >
                            <span className="text-slate-700 truncate" title={act.title}>
                              {act.title}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {formatCreatedDate(act.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[11px] text-slate-500">No historical procurement activity recorded yet.</p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
              <button
                type="button"
                disabled={viewingUser.account_status === 'Disabled' || sendingResetId === viewingUser.id}
                onClick={() => handleSendPasswordReset(viewingUser)}
                className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title={
                  viewingUser.account_status === 'Disabled'
                    ? 'Re-enable account before sending password reset'
                    : 'Send secure password reset email via Supabase Auth'
                }
              >
                {sendingResetId === viewingUser.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mail className="w-3.5 h-3.5 text-teal-600" />
                )}
                <span>Send Password Reset</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingUser;
                    setViewingUser(null);
                    handleOpenEditModal(target);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg cursor-pointer"
                >
                  Edit User
                </button>
                <button
                  type="button"
                  onClick={() => setViewingUser(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit User Modal */}
      {isAdmin && editingUser && (
        <Modal
          isOpen={!!editingUser}
          onClose={() => !updatingUser && setEditingUser(null)}
          title={`Edit User — ${editingUser.full_name}`}
          subtitle={`${editingUser.email} • Server-validated Admin update`}
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleSaveEditUser} className="space-y-4 text-xs">
            {editingUser.id === currentUser?.id && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                Self-protection active: You cannot demote or disable your own active Administrator account.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Email Address (Auth Identity) *</label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Assigned Role *</label>
                <select
                  disabled={editingUser.id === currentUser?.id}
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-semibold disabled:opacity-60"
                >
                  <option value="admin">Organization Administrator</option>
                  <option value="procurement_officer">Senior Procurement Officer</option>
                  <option value="approver">Evaluation Committee Lead (Approver)</option>
                  <option value="vendor">Verified Vendor (Supplier)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Account Status *</label>
                <select
                  disabled={editingUser.id === currentUser?.id}
                  value={editForm.accountStatus}
                  onChange={(e) => setEditForm({ ...editForm, accountStatus: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium disabled:opacity-60"
                >
                  <option value="Active">Active</option>
                  <option value="Disabled">Disabled (Suspend Login)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Phone</label>
                <input
                  type="text"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Password Management</label>
                <button
                  type="button"
                  disabled={editingUser.account_status === 'Disabled' || sendingResetId === editingUser.id}
                  onClick={() => handleSendPasswordReset(editingUser)}
                  className="w-full px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {sendingResetId === editingUser.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5 text-teal-600" />
                  )}
                  <span>Send Password Reset Email</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Department</label>
                <input
                  type="text"
                  value={editForm.department}
                  onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Professional Title</label>
                <input
                  type="text"
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Location</label>
                <input
                  type="text"
                  value={editForm.location}
                  onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              {editForm.role !== 'vendor' && (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Spend Authority (BDT)</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.spendAuthority}
                    onChange={(e) =>
                      setEditForm({ ...editForm, spendAuthority: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-right"
                  />
                </div>
              )}
            </div>

            {editForm.role === 'vendor' && (
              <div className="p-3 rounded-xl bg-sky-50/50 border border-sky-200 space-y-2">
                <label className="font-semibold text-sky-900 block">Linked Supplier Entity</label>
                <select
                  value={editForm.supplierId}
                  onChange={(e) => setEditForm({ ...editForm, supplierId: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                >
                  <option value="">-- Create new supplier or keep unlinked --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
                {!editForm.supplierId && (
                  <input
                    type="text"
                    value={editForm.companyName}
                    onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })}
                    placeholder="Or enter new Legal Company Name to create & link"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={updatingUser}
                onClick={() => setEditingUser(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingUser}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {updatingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete User Confirmation Modal */}
      {isAdmin && deleteTargetUser && (
        <Modal
          isOpen={!!deleteTargetUser}
          onClose={() => !deletingUserId && setDeleteTargetUser(null)}
          title="Confirm User Account Deletion"
          subtitle="Permanent removal or history-preserving deactivation"
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-sm">Are you sure you want to delete this user?</p>
                <p className="text-[11px] leading-relaxed">
                  If this user has historical bids, purchase orders, requisitions, tenders, or audit logs, login access will be permanently disabled while preserving procurement history.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Full Name:</span>
                <span className="font-bold text-slate-900">{deleteTargetUser.full_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Email:</span>
                <span className="font-mono text-slate-800">{deleteTargetUser.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Role:</span>
                <span className="font-semibold text-slate-900">
                  {ROLE_META[deleteTargetUser.role]?.fullLabel || deleteTargetUser.role}
                </span>
              </div>
              {deleteTargetUser.supplier_name && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Linked Supplier:</span>
                  <span className="font-semibold text-slate-900">
                    {deleteTargetUser.supplier_name} ({deleteTargetUser.supplier_code})
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(deletingUserId)}
                onClick={() => setDeleteTargetUser(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingUserId)}
                onClick={handleConfirmDeleteUser}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deletingUserId ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Confirm Delete User</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
