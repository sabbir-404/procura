import React, { useState, useMemo } from 'react';
import {
  Users2,
  PlusCircle,
  Search,
  Filter,
  Star,
  MapPin,
  CheckCircle2,
  Sparkles,
  Award,
  Clock,
  Download,
  Edit3,
  Eye,
  Loader2,
  Trash2,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import SummaryCard from '../components/SummaryCard';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/MotionPrimitives';
import { exportToCsv, formatBDT } from '../utils/formatters';

const CATEGORIES = [
  'All',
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

const STATUSES = ['All', 'Preferred', 'Active', 'Under Evaluation', 'Inactive'];

export default function Suppliers() {
  const { suppliers, purchaseOrders, addSupplier, updateSupplier, deleteSupplier, dataLoading, addToast } = useApp();
  const { currentRole } = useAuth();
  const isAdmin = currentRole === 'admin';
  const canManage = isAdmin || currentRole === 'procurement_officer';

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [formState, setFormState] = useState({
    name: '',
    category: 'IT Hardware & Cloud',
    contactPerson: '',
    email: '',
    phone: '',
    location: '',
    status: 'Active',
  });

  const totalCount = suppliers.length;
  const activeCount = suppliers.filter((s) => s.status === 'Active' || s.status === 'Preferred').length;
  const preferredCount = suppliers.filter((s) => s.status === 'Preferred').length;
  const underEvalCount = suppliers.filter((s) => s.status === 'Under Evaluation').length;

  const hasActiveFilters = Boolean(searchTerm.trim() || categoryFilter !== 'All' || statusFilter !== 'All');

  const filteredSuppliers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return suppliers.filter((sup) => {
      const matchesSearch =
        !q ||
        (sup.name || '').toLowerCase().includes(q) ||
        (sup.code || '').toLowerCase().includes(q) ||
        (sup.contactPerson || '').toLowerCase().includes(q) ||
        (sup.email || '').toLowerCase().includes(q) ||
        (sup.location || '').toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === 'All'
          ? true
          : (sup.category || '').toLowerCase().includes(categoryFilter.toLowerCase());
      const matchesStat =
        statusFilter === 'All'
          ? true
          : (sup.status || '').toLowerCase() === statusFilter.toLowerCase();
      return matchesSearch && matchesCat && matchesStat;
    });
  }, [suppliers, searchTerm, categoryFilter, statusFilter]);

  const resetFilters = () => {
    setSearchTerm('');
    setCategoryFilter('All');
    setStatusFilter('All');
  };

  const openCreateModal = () => {
    setEditingSupplier(null);
    setFormState({
      name: '',
      category: 'IT Hardware & Cloud',
      contactPerson: '',
      email: '',
      phone: '',
      location: '',
      status: 'Active',
    });
    setShowFormModal(true);
  };

  const openEditModal = (sup, e) => {
    if (e) e.stopPropagation();
    setEditingSupplier(sup);
    setFormState({
      name: sup.name || '',
      category: sup.category || 'IT Hardware & Cloud',
      contactPerson: sup.contactPerson || '',
      email: sup.email || '',
      phone: sup.phone || '',
      location: sup.location || '',
      status: sup.status || 'Active',
    });
    setShowFormModal(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.contactPerson.trim() || !formState.email.trim()) {
      addToast('Please fill in required supplier information.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingSupplier) {
        await updateSupplier(editingSupplier.id, formState);
      } else {
        await addSupplier(formState);
      }
      setShowFormModal(false);
    } catch (err) {
      addToast(err.message || 'Failed to save supplier.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await deleteSupplier(deleteTarget.id, deleteTarget.name);
      if (selectedSupplier?.id === deleteTarget.id) setSelectedSupplier(null);
      setDeleteTarget(null);
    } catch (err) {
      addToast(
        err.message?.includes('foreign key')
          ? 'Cannot delete supplier because it is referenced by active purchase orders or bids.'
          : err.message || 'Failed to delete supplier.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `procura-suppliers-${new Date().toISOString().split('T')[0]}.csv`,
      ['Code', 'Name', 'Category', 'Contact', 'Email', 'Location', 'Rating', 'Orders', 'Total Spend (BDT)', 'Status'],
      filteredSuppliers.map((s) => [
        s.code,
        s.name,
        s.category,
        s.contactPerson,
        s.email,
        s.location,
        s.rating != null ? s.rating.toFixed(1) : 'Unrated',
        s.totalOrders,
        s.totalSpendBDT,
        s.status,
      ])
    );
    addToast(`Exported ${filteredSuppliers.length} supplier(s) to CSV.`, 'success');
  };

  const supplierOrders = selectedSupplier
    ? purchaseOrders.filter((po) => po.supplierId === selectedSupplier.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Supplier Management</h2>
          <p className="text-xs text-slate-500 mt-1">
            Verified corporate vendor directory backed by Supabase with live PO spend tracking.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button type="button" onClick={handleExportCsv} className="procura-btn-secondary">
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {canManage && (
            <button type="button" onClick={openCreateModal} className="procura-btn-primary">
              <PlusCircle className="w-4 h-4" />
              <span>Add New Supplier</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          label="Total Suppliers"
          value={totalCount}
          subtitle="Approved vendor registry"
          icon={Users2}
          tone="slate"
        />
        <SummaryCard
          label="Active Suppliers"
          value={activeCount}
          subtitle="Currently fulfilling orders"
          icon={CheckCircle2}
          tone="emerald"
        />
        <SummaryCard
          label="Preferred Suppliers"
          value={preferredCount}
          subtitle="Master discount agreements"
          icon={Award}
          tone="teal"
        />
        <SummaryCard
          label="Under Evaluation"
          value={underEvalCount}
          subtitle="Onboarding review"
          icon={Clock}
          tone="purple"
        />
      </div>

      {/* Search & Filter Toolbar */}
      <div className="procura-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative w-full lg:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search suppliers"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, code, contact, or email..."
            className="procura-input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="procura-select flex-1 sm:flex-none min-w-[165px]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'Category: All' : c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="procura-select flex-1 sm:flex-none min-w-[140px]"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-9 px-2.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Suppliers Directory */}
      {dataLoading && suppliers.length === 0 ? (
        <TableSkeleton rows={5} cols={7} />
      ) : filteredSuppliers.length === 0 ? (
        <div className="procura-card">
          <EmptyState
            icon={Users2}
            title={
              suppliers.length === 0
                ? 'No suppliers have been added yet.'
                : 'No suppliers match your filters'
            }
            description={
              suppliers.length === 0
                ? 'Add your first vendor manually or invite vendors to register via the public vendor portal.'
                : 'Try adjusting your search query, category, or status filter.'
            }
            action={
              suppliers.length === 0 && canManage ? (
                <button type="button" onClick={openCreateModal} className="procura-btn-primary">
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Add First Supplier</span>
                </button>
              ) : hasActiveFilters ? (
                <button type="button" onClick={resetFilters} className="procura-btn-secondary">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear Filters</span>
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Data Table */}
          <div className="hidden md:block procura-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 pl-4 pr-2 w-[19%]">Supplier</th>
                    <th className="py-3 px-2 w-[13%]">Category</th>
                    <th className="py-3 px-2 w-[17%]">Contact</th>
                    <th className="py-3 px-2 w-[12%]">Location</th>
                    <th className="py-3 px-2 w-[7%] text-center">Rating</th>
                    <th className="py-3 px-1.5 w-[5%] text-center">Orders</th>
                    <th className="py-3 px-2 w-[15%] text-center">Status</th>
                    <th className="py-3 pl-1 pr-3 w-[12%] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSuppliers.map((sup) => (
                    <tr
                      key={sup.id}
                      onClick={() => setSelectedSupplier(sup)}
                      className="hover:bg-teal-50/30 transition-colors cursor-pointer group align-middle"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center border border-slate-200 shrink-0">
                            {(sup.name || 'SP').slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className="font-semibold text-slate-900 group-hover:text-teal-700 transition-colors truncate"
                              title={sup.name}
                            >
                              {sup.name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                              {sup.code}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <span
                          className="block font-medium text-slate-700 truncate"
                          title={sup.category}
                        >
                          {sup.category}
                        </span>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="min-w-0">
                          <div
                            className="font-semibold text-slate-800 truncate"
                            title={sup.contactPerson}
                          >
                            {sup.contactPerson}
                          </div>
                          <div
                            className="text-[11px] text-slate-500 truncate mt-0.5"
                            title={sup.email}
                          >
                            {sup.email}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        {sup.location ? (
                          <div
                            className="flex items-center gap-1.5 text-slate-600 min-w-0"
                            title={sup.location}
                          >
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{sup.location}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-2 text-center whitespace-nowrap">
                        {sup.rating != null ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/80">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                            <span>{sup.rating.toFixed(1)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-2 text-center font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {sup.totalOrders}
                      </td>

                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <StatusBadge status={sup.status} />
                      </td>

                      <td
                        className="py-3.5 pl-1 pr-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedSupplier(sup)}
                            aria-label={`View profile for ${sup.name}`}
                            title="View Profile"
                            className="procura-icon-btn h-7 w-7 hover:text-teal-700 hover:bg-teal-50"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={(e) => openEditModal(sup, e)}
                              aria-label={`Edit ${sup.name}`}
                              title="Edit Supplier"
                              className="procura-icon-btn h-7 w-7 hover:text-teal-700 hover:bg-teal-50"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(sup);
                              }}
                              aria-label={`Delete ${sup.name}`}
                              title="Delete Supplier"
                              className="procura-icon-btn h-7 w-7 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card Layout (< md) */}
          <div className="md:hidden space-y-3">
            {filteredSuppliers.map((sup) => (
              <div
                key={sup.id}
                onClick={() => setSelectedSupplier(sup)}
                className="procura-card p-4 space-y-3 cursor-pointer active:bg-slate-50/70"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center border border-slate-200 shrink-0">
                      {(sup.name || 'SP').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 leading-snug break-words">
                        {sup.name}
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500">{sup.code}</span>
                    </div>
                  </div>
                  <StatusBadge status={sup.status} />
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-100">
                  <div className="min-w-0">
                    <span className="text-slate-400 block">Category</span>
                    <span className="font-medium text-slate-700 block truncate">{sup.category}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-slate-400 block">Location</span>
                    <span className="font-medium text-slate-700 block truncate">
                      {sup.location || '—'}
                    </span>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <span className="text-slate-400 block">Contact</span>
                    <span className="font-medium text-slate-800 block">{sup.contactPerson}</span>
                    <span className="text-slate-500 block break-all">{sup.email}</span>
                  </div>
                </div>

                <div
                  className="flex items-center justify-between pt-2.5 border-t border-slate-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3 text-[11px] text-slate-600">
                    <span>
                      Rating:{' '}
                      <strong className="text-slate-900">
                        {sup.rating != null ? sup.rating.toFixed(1) : '—'}
                      </strong>
                    </span>
                    <span>
                      Orders: <strong className="font-mono text-slate-900">{sup.totalOrders}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedSupplier(sup)}
                      aria-label={`View profile for ${sup.name}`}
                      className="procura-icon-btn hover:text-teal-700 hover:bg-teal-50"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={(e) => openEditModal(sup, e)}
                        aria-label={`Edit ${sup.name}`}
                        className="procura-icon-btn hover:text-teal-700 hover:bg-teal-50"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setDeleteTarget(sup)}
                        aria-label={`Delete ${sup.name}`}
                        className="procura-icon-btn hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Supplier Profile Modal */}
      {selectedSupplier && (
        <Modal
          isOpen={!!selectedSupplier}
          onClose={() => setSelectedSupplier(null)}
          title={`Supplier Profile — ${selectedSupplier.name}`}
          subtitle={`${selectedSupplier.code} • ${selectedSupplier.category}`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-5 text-xs text-slate-600">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-teal-600 text-white font-bold text-sm flex items-center justify-center shadow-sm shrink-0">
                  {(selectedSupplier.name || 'SP').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900 break-words">
                      {selectedSupplier.name}
                    </h3>
                    <StatusBadge status={selectedSupplier.status} />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Cumulative Spend: {formatBDT(selectedSupplier.totalSpendBDT)} • {selectedSupplier.totalOrders} orders
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">On-Time</span>
                  <span className="text-xs font-bold text-teal-700">{selectedSupplier.onTimeDelivery}</span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Quality</span>
                  <span className="text-xs font-bold text-indigo-700">{selectedSupplier.qualityScore}</span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Rating</span>
                  <span className="text-xs font-bold text-amber-600 flex items-center justify-center gap-0.5">
                    {selectedSupplier.rating != null ? (
                      <>
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {selectedSupplier.rating.toFixed(1)}
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {selectedSupplier.aiSummary && (
              <div className="p-3.5 rounded-xl bg-teal-50/50 border border-teal-200/80">
                <div className="flex items-center gap-2 text-teal-800 font-semibold mb-1">
                  <Sparkles className="w-4 h-4 text-teal-600" />
                  <span>Vendor Performance Profile</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{selectedSupplier.aiSummary}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-500 block">Primary Contact</span>
                <span className="font-semibold text-slate-900 block mt-0.5 break-words">
                  {selectedSupplier.contactPerson}
                </span>
                {selectedSupplier.phone && (
                  <span className="text-[11px] text-slate-600 block mt-0.5">{selectedSupplier.phone}</span>
                )}
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-500 block">Email</span>
                <span className="font-semibold text-slate-900 block mt-0.5 break-all">
                  {selectedSupplier.email}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-500 block">Location</span>
                <span className="font-semibold text-slate-900 block mt-0.5">
                  {selectedSupplier.location || '—'}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-500 block">Contract Expires</span>
                <span className="font-semibold text-slate-900 block mt-0.5">
                  {selectedSupplier.contractExpires}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Purchase Orders in Database ({supplierOrders.length})
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">PO Code</th>
                      <th className="py-2 px-3">Amount</th>
                      <th className="py-2 px-3">Order Date</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {supplierOrders.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="py-5 text-center text-slate-400">
                          No purchase orders linked yet.
                        </td>
                      </tr>
                    ) : (
                      supplierOrders.map((po) => (
                        <tr key={po.id}>
                          <td className="py-2 px-3 font-mono font-semibold text-teal-700">{po.code}</td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-800">
                            {formatBDT(po.totalAmount)}
                          </td>
                          <td className="py-2 px-3 text-slate-500">{po.orderDate}</td>
                          <td className="py-2 px-3 text-center">
                            <StatusBadge status={po.orderStatus} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Add / Edit Supplier Modal */}
      <Modal
        isOpen={showFormModal}
        onClose={() => !submitting && setShowFormModal(false)}
        title={editingSupplier ? `Edit Supplier — ${editingSupplier.code}` : 'Onboard New Supplier'}
        subtitle="Persisted directly in Supabase suppliers registry"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Company Name *</label>
            <input
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              placeholder="Registered company name"
              className="procura-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Category *</label>
              <select
                value={formState.category}
                onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                className="procura-select w-full"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Status</label>
              <select
                value={formState.status}
                onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                className="procura-select w-full"
              >
                <option value="Active">Active</option>
                <option value="Preferred">Preferred</option>
                <option value="Under Evaluation">Under Evaluation</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Contact Person *</label>
              <input
                type="text"
                required
                value={formState.contactPerson}
                onChange={(e) => setFormState({ ...formState, contactPerson: e.target.value })}
                placeholder="Primary representative"
                className="procura-input"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Phone</label>
              <input
                type="text"
                value={formState.phone}
                onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                placeholder="Contact phone number"
                className="procura-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Email Address *</label>
              <input
                type="email"
                required
                value={formState.email}
                onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                placeholder="contact@supplier.com"
                className="procura-input"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Location / City *</label>
              <input
                type="text"
                required
                placeholder="City, Country"
                value={formState.location}
                onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                className="procura-input"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowFormModal(false)}
              className="procura-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="procura-btn-primary">
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingSupplier ? 'Save Changes' : 'Register Supplier'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      {isAdmin && deleteTarget && (
        <Modal
          isOpen={!!deleteTarget}
          onClose={() => !submitting && setDeleteTarget(null)}
          title="Confirm Supplier Removal"
          subtitle="Suppliers with active bids or purchase orders are protected by database constraints"
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-sm">Delete supplier "{deleteTarget.name}"?</p>
                <p className="text-[11px] leading-relaxed">
                  Code <strong className="font-mono">{deleteTarget.code}</strong> ({deleteTarget.email}) will be permanently removed if no procurement history references it.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteTarget(null)}
                className="procura-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDeleteSupplier}
                className="h-9 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Delete Supplier</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
