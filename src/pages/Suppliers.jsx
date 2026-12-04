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
  Loader2,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/MotionPrimitives';
import { exportToCsv, formatBDT } from '../utils/formatters';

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

  const categories = [
    'All',
    'IT Hardware & Cloud',
    'Enterprise Networking',
    'Industrial & MRO Equipment',
    'Workstations & Peripherals',
    'Ergonomic Furniture',
    'Logistics & Transport',
    'Office Supplies',
    'Security & Facility Systems',
  ];

  const statuses = ['All', 'Preferred', 'Active', 'Under Evaluation', 'Inactive'];

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((sup) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        sup.name.toLowerCase().includes(q) ||
        sup.code.toLowerCase().includes(q) ||
        sup.contactPerson.toLowerCase().includes(q) ||
        sup.location.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === 'All' ? true : sup.category.toLowerCase().includes(categoryFilter.toLowerCase());
      const matchesStat =
        statusFilter === 'All' ? true : sup.status.toLowerCase() === statusFilter.toLowerCase();
      return matchesSearch && matchesCat && matchesStat;
    });
  }, [suppliers, searchTerm, categoryFilter, statusFilter]);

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
      name: sup.name,
      category: sup.category,
      contactPerson: sup.contactPerson,
      email: sup.email,
      phone: sup.phone,
      location: sup.location,
      status: sup.status,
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

  const handleDeleteSupplier = async (sup, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Permanently delete supplier "${sup.name}" (${sup.code})?`)) return;
    setSubmitting(true);
    try {
      await deleteSupplier(sup.id, sup.name);
      if (selectedSupplier?.id === sup.id) setSelectedSupplier(null);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Supplier Management</h2>
          <p className="text-xs text-slate-500 mt-1">
            Verified corporate vendor directory backed by Supabase with live PO spend tracking.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {canManage && (
            <button
              onClick={openCreateModal}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm shadow-teal-600/20 flex items-center gap-2 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Add New Supplier</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Suppliers</span>
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
              <Users2 className="w-4 h-4" />
            </div>
          </div>
          <span className="text-2xl font-bold text-slate-900 mt-2 block">{totalCount}</span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Approved vendor registry</span>
        </div>

        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Suppliers</span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <span className="text-2xl font-bold text-emerald-600 mt-2 block">{activeCount}</span>
          <span className="text-[11px] text-emerald-700/80 mt-0.5 block">Currently fulfilling orders</span>
        </div>

        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Preferred Suppliers</span>
            <div className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <span className="text-2xl font-bold text-teal-600 mt-2 block">{preferredCount}</span>
          <span className="text-[11px] text-teal-700/80 mt-0.5 block">Master discount agreements</span>
        </div>

        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Under Evaluation</span>
            <div className="p-1.5 rounded-lg bg-purple-50 text-purple-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <span className="text-2xl font-bold text-purple-600 mt-2 block">{underEvalCount}</span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Onboarding review</span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search suppliers by name, code, contact..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Filter:</span>
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {dataLoading && suppliers.length === 0 ? (
        <TableSkeleton rows={5} cols={7} />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Contact Person</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-center">Rating</th>
                  <th className="py-3 px-4 text-center">Orders</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="py-12 px-4 text-center">
                      <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                          <Users2 className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          {suppliers.length === 0 ? 'No suppliers have been added yet.' : 'No suppliers match your filters'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {suppliers.length === 0
                            ? 'Add your first vendor manually or invite vendors to register via the public vendor portal.'
                            : 'Try adjusting your search query, category, or status filter.'}
                        </p>
                        {suppliers.length === 0 && canManage && (
                          <button
                            onClick={openCreateModal}
                            className="mt-2 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Add First Supplier</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((sup) => (
                    <tr
                      key={sup.id}
                      onClick={() => setSelectedSupplier(sup)}
                      className="hover:bg-teal-50/30 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-slate-100 to-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center border border-slate-300/80 shrink-0">
                            {(sup.name || 'SP').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 group-hover:text-teal-700 transition-colors block">
                              {sup.name}
                            </span>
                            <span className="text-[11px] text-slate-600 font-mono">{sup.code}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-slate-700">{sup.category}</td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800">{sup.contactPerson}</div>
                        <div className="text-[11px] text-slate-600">{sup.email}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1 text-slate-700">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{sup.location}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        {sup.rating != null ? (
                          <div className="inline-flex items-center gap-1 font-semibold text-slate-900 bg-amber-50/80 px-2 py-0.5 rounded-md border border-amber-200/70">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            <span>{sup.rating.toFixed(1)}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono font-medium text-slate-800">
                        {sup.totalOrders}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <StatusBadge status={sup.status} />
                      </td>

                      <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setSelectedSupplier(sup)}
                            className="px-2.5 py-1 rounded bg-slate-50 hover:bg-teal-50 text-slate-600 hover:text-teal-700 border border-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            Profile
                          </button>
                          {canManage && (
                            <button
                              onClick={(e) => openEditModal(sup, e)}
                              className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-teal-700 cursor-pointer"
                              title="Edit Supplier"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              disabled={submitting}
                              onClick={(e) => handleDeleteSupplier(sup, e)}
                              className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer disabled:opacity-40"
                              title="Delete Supplier (Admin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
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
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-teal-600 text-white font-bold text-base flex items-center justify-center shadow-xs">
                  {(selectedSupplier.name || 'SP').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{selectedSupplier.name}</h3>
                    <StatusBadge status={selectedSupplier.status} />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Cumulative Spend: {formatBDT(selectedSupplier.totalSpendBDT)} • {selectedSupplier.totalOrders} orders
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-right">
                <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-600 block uppercase font-bold">On-Time</span>
                  <span className="text-xs font-bold text-teal-700">{selectedSupplier.onTimeDelivery}</span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-600 block uppercase font-bold">Quality</span>
                  <span className="text-xs font-bold text-indigo-700">{selectedSupplier.qualityScore}</span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-center">
                  <span className="text-[10px] text-slate-600 block uppercase font-bold">Rating</span>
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
              <div className="p-3.5 rounded-xl bg-gradient-to-r from-teal-50/60 via-white to-white border border-teal-200/90">
                <div className="flex items-center gap-2 text-teal-800 font-semibold mb-1">
                  <Sparkles className="w-4 h-4 text-teal-600" />
                  <span>Vendor Performance Profile</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{selectedSupplier.aiSummary}</p>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-600 block">Primary Contact</span>
                <span className="font-semibold text-slate-900 block mt-0.5">{selectedSupplier.contactPerson}</span>
                <span className="text-[11px] text-slate-600">{selectedSupplier.phone}</span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-600 block">Email</span>
                <span className="font-semibold text-slate-900 block mt-0.5 truncate">{selectedSupplier.email}</span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-600 block">Location</span>
                <span className="font-semibold text-slate-900 block mt-0.5">{selectedSupplier.location}</span>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <span className="text-[11px] text-slate-600 block">Contract Expires</span>
                <span className="font-semibold text-slate-900 block mt-0.5">{selectedSupplier.contractExpires}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Purchase Orders in Database ({supplierOrders.length})
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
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
                        <td colSpan="4" className="py-4 text-center text-slate-400">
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
        onClose={() => setShowFormModal(false)}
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
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Category *</label>
              <select
                value={formState.category}
                onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                {categories.filter((c) => c !== 'All').map((c) => (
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
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                <option value="Active">Active</option>
                <option value="Preferred">Preferred</option>
                <option value="Under Evaluation">Under Evaluation</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Contact Person *</label>
              <input
                type="text"
                required
                value={formState.contactPerson}
                onChange={(e) => setFormState({ ...formState, contactPerson: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Phone</label>
              <input
                type="text"
                value={formState.phone}
                onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Email Address *</label>
              <input
                type="email"
                required
                value={formState.email}
                onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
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
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowFormModal(false)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingSupplier ? 'Save Changes' : 'Register Supplier'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
