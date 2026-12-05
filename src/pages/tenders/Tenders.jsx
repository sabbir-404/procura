import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gavel,
  PlusCircle,
  Search,
  Eye,
  Layers,
  CheckCircle2,
  FileText,
  Shield,
  Send,
  Loader2,
  Download,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../../components/StatusBadge';
import SummaryCard from '../../components/SummaryCard';
import Modal from '../../components/Modal';
import { TableSkeleton } from '../../components/MotionPrimitives';
import { exportToCsv } from '../../utils/formatters';

export default function Tenders() {
  const navigate = useNavigate();
  const { tenders, addTender, updateTenderStatus, deleteTender, dataLoading, addToast } = useApp();
  const { currentRole } = useAuth();
  const isAdmin = currentRole === 'admin';
  const canManage = isAdmin || currentRole === 'procurement_officer';

  const [activeTab, setActiveTab] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedTender, setSelectedTender] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [newTender, setNewTender] = useState({
    title: '',
    category: 'IT Hardware & Infrastructure',
    department: 'Engineering & IT Directorate',
    estimatedBudget: '',
    submissionDeadline: '',
    quantity: 1,
    unit: 'Units',
    deliveryTimeline: '',
    deliveryLocation: '',
    description: '',
    technicalSpecs: '',
    eligibilityCriteria: '',
    evaluationCriteria: 'Technical compliance (40%), Total price (35%), Delivery SLA (25%)',
    requiredDocumentsText: '',
    status: 'Published',
  });

  const categories = [
    'All',
    'IT Hardware & Infrastructure',
    'Enterprise Networking',
    'Ergonomic Furniture',
    'Software & Cyber Security',
    'Industrial Equipment',
  ];

  const tabs = ['All', 'Published', 'Under Evaluation', 'Awarded', 'Draft', 'Closed'];

  const totalCount = tenders.length;
  const publishedCount = tenders.filter((t) => t.status === 'Published').length;
  const underEvalCount = tenders.filter((t) => t.status === 'Under Evaluation').length;
  const awardedCount = tenders.filter((t) => t.status === 'Awarded').length;

  const filteredTenders = useMemo(() => {
    return tenders.filter((t) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        t.code.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      const matchesTab = activeTab === 'All' ? true : t.status.toLowerCase() === activeTab.toLowerCase();
      const matchesCat =
        categoryFilter === 'All' ? true : t.category.toLowerCase().includes(categoryFilter.toLowerCase());
      return matchesSearch && matchesTab && matchesCat;
    });
  }, [tenders, searchTerm, activeTab, categoryFilter]);

  const handleCreateTenderSubmit = async (e) => {
    e.preventDefault();
    if (!newTender.title.trim() || !newTender.submissionDeadline) {
      addToast('Please provide tender title and submission deadline.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await addTender({
        ...newTender,
        requiredDocuments: newTender.requiredDocumentsText.split('\n').map((s) => s.trim()).filter(Boolean),
      });
      setShowCreateModal(false);
      setNewTender({
        title: '',
        category: 'IT Hardware & Infrastructure',
        department: 'Engineering & IT Directorate',
        estimatedBudget: '',
        submissionDeadline: '',
        quantity: 1,
        unit: 'Units',
        deliveryTimeline: '',
        deliveryLocation: '',
        description: '',
        technicalSpecs: '',
        eligibilityCriteria: '',
        evaluationCriteria: 'Technical compliance (40%), Total price (35%), Delivery SLA (25%)',
        requiredDocumentsText: '',
        status: 'Published',
      });
    } catch (err) {
      addToast(err.message || 'Failed to publish tender.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (tender, nextStatus) => {
    setSubmitting(true);
    try {
      await updateTenderStatus(tender.id, nextStatus);
      setSelectedTender(null);
    } catch (err) {
      addToast(err.message || 'Unable to update tender status.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTender = async (tender, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Permanently delete tender ${tender.code} and its sealed bids?`)) return;
    setSubmitting(true);
    try {
      await deleteTender(tender.id, tender.code);
      if (selectedTender?.id === tender.id) setSelectedTender(null);
    } catch (err) {
      addToast(err.message || 'Unable to delete tender.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `procura-tenders-${new Date().toISOString().split('T')[0]}.csv`,
      ['Code', 'Title', 'Category', 'Department', 'Published', 'Deadline', 'Budget (BDT)', 'Bids', 'Status'],
      filteredTenders.map((t) => [
        t.code,
        t.title,
        t.category,
        t.department,
        t.publicationDate,
        t.submissionDeadline,
        t.estimatedBudget,
        t.receivedBidsCount,
        t.status,
      ])
    );
    addToast(`Exported ${filteredTenders.length} tender(s) to CSV.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Tender Management & Anonymous Bidding
            </h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              Double-Blind RLS Enforced
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Publish procurement tenders, manage bidding lifecycle, and evaluate sealed anonymous bids.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          <button type="button" onClick={handleExportCsv} className="procura-btn-secondary">
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {canManage && (
            <button type="button" onClick={() => setShowCreateModal(true)} className="procura-btn-primary">
              <PlusCircle className="w-4 h-4" />
              <span>Create Tender</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          label="Total Tenders"
          value={totalCount}
          subtitle="Full lifecycle registry"
          icon={Layers}
          tone="slate"
        />
        <SummaryCard
          label="Published / Active"
          value={publishedCount}
          subtitle="Open for vendor bidding"
          icon={Gavel}
          tone="teal"
        />
        <SummaryCard
          label="Under Evaluation"
          value={underEvalCount}
          subtitle="Anonymous bids sealed"
          icon={Shield}
          tone="amber"
        />
        <SummaryCard
          label="Awarded"
          value={awardedCount}
          subtitle="Contract PO generated"
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {/* Tabs & Filters */}
      <div className="procura-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
          {tabs.map((tab) => (
            <button
              type="button"
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search tenders"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search tender code, title..."
              className="procura-input pl-8"
            />
          </div>

          <select
            aria-label="Filter tenders by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="procura-select sm:w-44"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'Category: All' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {dataLoading && tenders.length === 0 ? (
        <TableSkeleton rows={5} cols={7} />
      ) : (
        <div className="procura-card overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-3 whitespace-nowrap">Tender Code</th>
                  <th className="py-3 px-2.5">Tender Title & Scope</th>
                  <th className="py-3 px-2.5">Category</th>
                  <th className="py-3 px-2.5 hidden 2xl:table-cell whitespace-nowrap">Published</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Deadline</th>
                  <th className="py-3 px-2 text-center whitespace-nowrap">Bids</th>
                  <th className="py-3 px-2 text-center whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTenders.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="py-12 px-4 text-center">
                      <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                          <Gavel className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          {tenders.length === 0 ? 'No tenders are currently available.' : 'No tenders match your filters'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {tenders.length === 0
                            ? 'Publish a competitive tender to start collecting sealed anonymous bids from verified vendors.'
                            : 'Try switching status tabs or clearing the search filter.'}
                        </p>
                        {tenders.length === 0 && canManage && (
                          <button
                            onClick={() => setShowCreateModal(true)}
                            className="mt-2 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Create First Tender</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredTenders.map((tender) => (
                    <tr
                      key={tender.id}
                      onClick={() => setSelectedTender(tender)}
                      className="hover:bg-teal-50/30 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-3 font-mono font-bold text-teal-700 whitespace-nowrap">
                        {tender.code}
                      </td>

                      <td className="py-3.5 px-2.5 max-w-[180px]">
                        <span
                          className="font-semibold text-slate-900 group-hover:text-teal-700 transition-colors block truncate"
                          title={tender.title}
                        >
                          {tender.title}
                        </span>
                        <span className="text-[11px] text-slate-500 block truncate mt-0.5">
                          Budget: {tender.budgetFormatted} • {tender.quantity} {tender.unit}
                        </span>
                      </td>

                      <td className="py-3.5 px-2.5 max-w-[115px]">
                        <span className="text-slate-700 block truncate" title={tender.category}>
                          {tender.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-2.5 text-slate-500 whitespace-nowrap hidden 2xl:table-cell">
                        {tender.publicationDate}
                      </td>
                      <td className="py-3.5 px-2.5 font-medium text-slate-700 whitespace-nowrap">
                        {tender.submissionDeadline}
                      </td>

                      <td className="py-3.5 px-2 text-center whitespace-nowrap">
                        <span className="inline-flex items-center font-mono font-semibold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 whitespace-nowrap">
                          {tender.receivedBidsCount} {tender.receivedBidsCount === 1 ? 'bid' : 'bids'}
                        </span>
                      </td>

                      <td className="py-3.5 px-2 text-center whitespace-nowrap">
                        <StatusBadge status={tender.status} />
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedTender(tender)}
                            aria-label={`View dossier for ${tender.code}`}
                            className="procura-icon-btn h-7 w-7 hover:text-teal-700 hover:bg-teal-50"
                            title="View Tender Dossier"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {tender.status === 'Draft' && canManage ? (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleStatusChange(tender, 'Published')}
                              className="h-7 px-2 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="w-3 h-3" />
                              <span>Publish</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigate(`/tenders/${tender.id}/evaluation`)}
                              className="h-7 px-2 rounded-lg text-xs font-semibold bg-teal-50 text-teal-700 hover:bg-teal-600 hover:text-white border border-teal-200 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Shield className="w-3 h-3" />
                              <span>Evaluate</span>
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={(e) => handleDeleteTender(tender, e)}
                              aria-label={`Delete ${tender.code}`}
                              className="procura-icon-btn h-7 w-7 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete Tender (Admin)"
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

          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredTenders.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  {tenders.length === 0 ? 'No tenders created yet.' : 'No tenders match your filters'}
                </p>
                <p className="text-xs text-slate-500">
                  {tenders.length === 0
                    ? 'Publish your first tender to collect sealed anonymous bids.'
                    : 'Adjust your search query or status filter.'}
                </p>
              </div>
            ) : (
              filteredTenders.map((tender) => (
                <div
                  key={tender.id}
                  onClick={() => setSelectedTender(tender)}
                  className="p-4 space-y-2.5 active:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold text-teal-700 block">
                        {tender.code}
                      </span>
                      <h4 className="font-semibold text-slate-900 text-sm truncate mt-0.5">
                        {tender.title}
                      </h4>
                    </div>
                    <StatusBadge status={tender.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="truncate">{tender.category}</span>
                    <span className="font-mono font-bold text-slate-900 shrink-0 ml-2">
                      {tender.budgetFormatted}
                    </span>
                  </div>
                  <div
                    className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-slate-500">
                      Due {tender.submissionDeadline} ·{' '}
                      <strong className="text-slate-700">
                        {tender.receivedBidsCount} {tender.receivedBidsCount === 1 ? 'bid' : 'bids'}
                      </strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {tender.status === 'Draft' && canManage ? (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleStatusChange(tender, 'Published')}
                          className="h-8 px-2.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>Publish</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(`/tenders/${tender.id}/evaluation`)}
                          className="h-8 px-2.5 rounded-lg text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Shield className="w-3 h-3" />
                          <span>Evaluate</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tender Detail Modal */}
      {selectedTender && (
        <Modal
          isOpen={!!selectedTender}
          onClose={() => setSelectedTender(null)}
          title={`Tender Dossier — ${selectedTender.code}`}
          subtitle={`${selectedTender.title} • Sealed Bidding Active`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-slate-500 uppercase font-bold block">Estimated Budget Ceiling</span>
                <span className="text-xl font-bold font-mono text-slate-900">{selectedTender.budgetFormatted}</span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Deadline: {selectedTender.submissionDeadline} • Department: {selectedTender.department}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <StatusBadge status={selectedTender.status} />
                {canManage && selectedTender.status === 'Draft' && (
                  <button
                    disabled={submitting}
                    onClick={() => handleStatusChange(selectedTender, 'Published')}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                  >
                    Publish Tender
                  </button>
                )}
                {canManage && selectedTender.status === 'Published' && (
                  <button
                    disabled={submitting}
                    onClick={() => handleStatusChange(selectedTender, 'Under Evaluation')}
                    className="px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                  >
                    Close Bidding & Evaluate
                  </button>
                )}
                <button
                  onClick={() => {
                    navigate(`/tenders/${selectedTender.id}/evaluation`);
                    setSelectedTender(null);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Open Evaluation</span>
                </button>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-1 text-xs">Scope of Procurement</h4>
              <p className="p-3 bg-white rounded-lg border border-slate-200 text-slate-800 leading-relaxed">
                {selectedTender.description}
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-1 text-xs">
                Technical Specifications
              </h4>
              <p className="p-3 bg-white rounded-lg border border-slate-200 font-mono text-[11px] text-slate-700 leading-relaxed">
                {selectedTender.technicalSpecs}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 block text-xs">Eligibility Criteria</span>
                <p className="text-[11px] text-slate-600">{selectedTender.eligibilityCriteria}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                <span className="font-bold text-slate-900 block text-xs">Evaluation Weighting</span>
                <p className="text-[11px] text-slate-600">{selectedTender.evaluationCriteria}</p>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-2 text-xs">
                Required Bidding Documents
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(selectedTender.requiredDocuments || []).map((doc, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-white">
                    <FileText className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="text-slate-800 font-medium text-[11px]">{doc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Create Tender Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Procurement Tender"
        subtitle="Initiate competitive double-blind sealed bidding persisted in Supabase"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateTenderSubmit} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Tender Title *</label>
            <input
              type="text"
              required
              value={newTender.title}
              onChange={(e) => setNewTender({ ...newTender, title: e.target.value })}
              placeholder="e.g. Enterprise Cloud-Ready Laptops & Developer Workstations"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Procurement Category</label>
              <select
                value={newTender.category}
                onChange={(e) => setNewTender({ ...newTender, category: e.target.value })}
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
              <label className="font-semibold text-slate-700">Estimated Budget Ceiling (BDT)</label>
              <input
                type="number"
                min="1"
                required
                placeholder="Enter estimated budget"
                value={newTender.estimatedBudget}
                onChange={(e) => setNewTender({ ...newTender, estimatedBudget: e.target.value === '' ? '' : Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-right"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Submission Deadline *</label>
              <input
                type="date"
                required
                value={newTender.submissionDeadline}
                onChange={(e) => setNewTender({ ...newTender, submissionDeadline: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Quantity & Unit</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="1"
                  value={newTender.quantity}
                  onChange={(e) => setNewTender({ ...newTender, quantity: Number(e.target.value) })}
                  className="w-1/2 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-center"
                />
                <input
                  type="text"
                  value={newTender.unit}
                  onChange={(e) => setNewTender({ ...newTender, unit: e.target.value })}
                  className="w-1/2 px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Initial Status</label>
              <select
                value={newTender.status}
                onChange={(e) => setNewTender({ ...newTender, status: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                <option value="Published">Published (Open to Vendors)</option>
                <option value="Draft">Draft (Internal Only)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Scope Description *</label>
            <textarea
              rows={2}
              required
              value={newTender.description}
              onChange={(e) => setNewTender({ ...newTender, description: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Technical Specifications *</label>
            <textarea
              rows={2}
              required
              value={newTender.technicalSpecs}
              onChange={(e) => setNewTender({ ...newTender, technicalSpecs: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-[11px]"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Required Documents (One per line)</label>
            <textarea
              rows={3}
              value={newTender.requiredDocumentsText}
              onChange={(e) => setNewTender({ ...newTender, requiredDocumentsText: e.target.value })}
              placeholder="e.g. Trade License&#10;TIN/BIN Certificate&#10;Technical Compliance Matrix"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-[11px]"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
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
              <span>{newTender.status === 'Draft' ? 'Save Draft' : 'Publish Tender'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
