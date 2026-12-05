import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  Search,
  Filter,
  Eye,
  CheckCircle2,
  Clock,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Layers,
  Edit3,
  Download,
  Paperclip,
  Ban,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import SummaryCard from '../components/SummaryCard';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/MotionPrimitives';
import { documentService } from '../services/documentService';
import { exportToCsv, formatDateTime } from '../utils/formatters';

export default function Requisitions() {
  const navigate = useNavigate();
  const { requisitions, cancelRequisition, deleteRequisition, dataLoading, addToast } = useApp();
  const { currentRole } = useAuth();

  const isAdmin = currentRole === 'admin';
  const canManage = isAdmin || currentRole === 'procurement_officer';

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [selectedReq, setSelectedReq] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const itemsPerPage = 6;

  const departments = [
    'All',
    'Engineering',
    'Information Technology',
    'Facilities & Admin',
    'Operations',
    'Marketing & Comms',
    'Human Resources',
  ];

  const statuses = [
    'All',
    'Draft',
    'Pending',
    'Under Review',
    'Changes Requested',
    'Approved',
    'Rejected',
    'Completed',
    'Cancelled',
  ];

  const totalCount = requisitions.length;
  const pendingCount = requisitions.filter(
    (r) => r.status === 'Pending' || r.status === 'Under Review' || r.status === 'Changes Requested'
  ).length;
  const approvedCount = requisitions.filter(
    (r) => r.status === 'Approved' || r.status === 'Completed'
  ).length;
  const rejectedCount = requisitions.filter(
    (r) => r.status === 'Rejected' || r.status === 'Cancelled'
  ).length;

  const filteredRequisitions = useMemo(() => {
    return requisitions.filter((item) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.requestedBy.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'All' ? true : item.status.toLowerCase() === statusFilter.toLowerCase();

      const matchesDept =
        deptFilter === 'All' ? true : item.department.toLowerCase() === deptFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesDept;
    });
  }, [requisitions, searchTerm, statusFilter, deptFilter]);

  const totalPages = Math.ceil(filteredRequisitions.length / itemsPerPage) || 1;
  const paginatedData = filteredRequisitions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleExportCsv = () => {
    exportToCsv(
      `procura-requisitions-${new Date().toISOString().split('T')[0]}.csv`,
      ['Code', 'Title', 'Requested By', 'Department', 'Date', 'Estimated Amount (BDT)', 'Priority', 'Status'],
      filteredRequisitions.map((r) => [
        r.code,
        r.title,
        r.requestedBy,
        r.department,
        r.requestDate,
        r.estimatedAmount,
        r.priority,
        r.status,
      ])
    );
    addToast(`Exported ${filteredRequisitions.length} requisition(s) to CSV.`, 'success');
  };

  const handleCancel = async (req, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Cancel requisition ${req.code}?`)) return;
    setBusyId(req.id);
    try {
      await cancelRequisition(req.id, req.code);
      if (selectedReq?.id === req.id) setSelectedReq(null);
    } catch (err) {
      addToast(err.message || 'Unable to cancel requisition.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (req, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Permanently delete requisition ${req.code}? This cannot be undone.`)) return;
    setBusyId(req.id);
    try {
      await deleteRequisition(req.id, req.code);
      if (selectedReq?.id === req.id) setSelectedReq(null);
    } catch (err) {
      addToast(err.message || 'Unable to delete requisition.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenAttachment = async (att) => {
    try {
      await documentService.openDocument(att);
    } catch (err) {
      addToast(err.message || 'Could not open attachment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Requisitions Management</h2>
          <p className="text-xs text-slate-500 mt-1">
            Track, edit, export, and audit internal procurement requests synced with Supabase.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          <button type="button" onClick={handleExportCsv} className="procura-btn-secondary">
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => navigate('/requisitions/create')}
              className="procura-btn-primary"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create Requisition</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          label="Total Requests"
          value={totalCount}
          subtitle="Persisted registry"
          icon={Layers}
          tone="slate"
        />
        <SummaryCard
          label="In Review / Pending"
          value={pendingCount}
          subtitle="Awaiting authorization"
          icon={Clock}
          tone="amber"
        />
        <SummaryCard
          label="Approved / Done"
          value={approvedCount}
          subtitle="Cleared for PO issuance"
          icon={CheckCircle2}
          tone="teal"
        />
        <SummaryCard
          label="Rejected / Cancelled"
          value={rejectedCount}
          subtitle="Closed without order"
          icon={XCircle}
          tone="rose"
        />
      </div>

      {/* Filters */}
      <div className="procura-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative w-full lg:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search requisitions"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search by code, title, requester..."
            className="procura-input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          <select
            aria-label="Filter requisitions by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="procura-select flex-1 sm:flex-none min-w-[140px]"
          >
            {statuses.map((st) => (
              <option key={st} value={st}>
                Status: {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter requisitions by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="procura-select flex-1 sm:flex-none min-w-[155px]"
          >
            {departments.map((dp) => (
              <option key={dp} value={dp}>
                Dept: {dp}
              </option>
            ))}
          </select>

          {(searchTerm || statusFilter !== 'All' || deptFilter !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('All');
                setDeptFilter('All');
                setCurrentPage(1);
              }}
              className="h-9 px-2.5 rounded-lg text-xs text-teal-700 hover:bg-teal-50 font-semibold cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      {dataLoading && requisitions.length === 0 ? (
        <TableSkeleton rows={5} cols={8} />
      ) : (
        <div className="procura-card overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-3.5">Code</th>
                  <th className="py-3 px-3.5">Item / Description</th>
                  <th className="py-3 px-3.5 hidden xl:table-cell">Requested By</th>
                  <th className="py-3 px-3.5">Department</th>
                  <th className="py-3 px-3.5 hidden 2xl:table-cell">Date</th>
                  <th className="py-3 px-3.5 text-right">Est. Amount</th>
                  <th className="py-3 px-3.5 text-center">Priority</th>
                  <th className="py-3 px-3.5 text-center">Status</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedData.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-12 px-4 text-center">
                      <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                          <Layers className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          {requisitions.length === 0
                            ? 'No requisitions found.'
                            : 'No requisitions match your filters'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {requisitions.length === 0
                            ? 'Submit your first purchase requisition to kick off structured approval workflows.'
                            : 'Adjust your search keywords, status, or department filter.'}
                        </p>
                        {requisitions.length === 0 && canManage && (
                          <button
                            type="button"
                            onClick={() => navigate('/requisitions/create')}
                            className="procura-btn-primary mt-2"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Create Requisition</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedData.map((req) => {
                    const canEdit =
                      canManage &&
                      ['Draft', 'Pending', 'Changes Requested'].includes(req.status);
                    return (
                      <tr
                        key={req.id}
                        onClick={() => setSelectedReq(req)}
                        className="hover:bg-teal-50/30 transition-colors cursor-pointer group"
                      >
                        <td className="py-3 px-3.5 font-mono font-semibold text-teal-700 whitespace-nowrap">
                          {req.code}
                        </td>
                        <td className="py-3 px-3.5 max-w-[220px]">
                          <div
                            className="font-semibold text-slate-900 group-hover:text-teal-700 transition-colors truncate"
                            title={req.title}
                          >
                            {req.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {req.items?.length || 0} item(s) · {req.items?.[0]?.name || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 font-medium text-slate-700 hidden xl:table-cell max-w-[140px]">
                          <span className="block truncate" title={req.requestedBy}>
                            {req.requestedBy}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-slate-600 max-w-[130px]">
                          <span className="block truncate" title={req.department}>
                            {req.department}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-slate-500 whitespace-nowrap hidden 2xl:table-cell">
                          {req.requestDate}
                        </td>
                        <td className="py-3 px-3.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          BDT {req.estimatedAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-3.5 text-center whitespace-nowrap">
                          <StatusBadge status={req.priority} />
                        </td>
                        <td className="py-3 px-3.5 text-center whitespace-nowrap">
                          <StatusBadge status={req.status} />
                        </td>
                        <td className="py-3 px-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedReq(req)}
                              className="procura-icon-btn h-7 w-7"
                              title="View Details"
                              aria-label={`View requisition ${req.code}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => navigate(`/requisitions/${req.id}/edit`)}
                                className="procura-icon-btn h-7 w-7 text-teal-600 hover:text-teal-800 hover:bg-teal-50 hover:border-teal-200"
                                title="Edit Requisition"
                                aria-label={`Edit requisition ${req.code}`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={(e) => handleCancel(req, e)}
                                className="procura-icon-btn h-7 w-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50 hover:border-amber-200 disabled:opacity-40"
                                title="Cancel Requisition"
                                aria-label={`Cancel requisition ${req.code}`}
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={(e) => handleDelete(req, e)}
                                className="procura-icon-btn h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-40"
                                title="Delete Requisition (Admin)"
                                aria-label={`Delete requisition ${req.code}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-slate-100">
            {paginatedData.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  {requisitions.length === 0
                    ? 'No requisitions found.'
                    : 'No requisitions match your filters'}
                </p>
                <p className="text-xs text-slate-500">
                  {requisitions.length === 0
                    ? 'Submit your first purchase requisition to get started.'
                    : 'Adjust your search or filters.'}
                </p>
              </div>
            ) : (
              paginatedData.map((req) => {
                const canEdit =
                  canManage &&
                  ['Draft', 'Pending', 'Changes Requested'].includes(req.status);
                return (
                  <div
                    key={req.id}
                    onClick={() => setSelectedReq(req)}
                    className="p-4 space-y-2.5 active:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-[11px] font-bold text-teal-700 block">
                          {req.code}
                        </span>
                        <h4 className="font-semibold text-slate-900 text-sm truncate mt-0.5">
                          {req.title}
                        </h4>
                      </div>
                      <StatusBadge status={req.status} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="truncate">{req.department} · {req.requestedBy}</span>
                      <span className="font-mono font-bold text-slate-900 shrink-0 ml-2">
                        BDT {req.estimatedAmount.toLocaleString()}
                      </span>
                    </div>
                    <div
                      className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <StatusBadge status={req.priority} />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedReq(req)}
                          className="procura-btn-secondary h-8 px-2.5 text-[11px]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => navigate(`/requisitions/${req.id}/edit`)}
                            className="procura-icon-btn h-8 w-8 text-teal-600"
                            aria-label={`Edit ${req.code}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
                {filteredRequisitions.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
              </strong>{' '}
              to{' '}
              <strong className="text-slate-700">
                {Math.min(filteredRequisitions.length, currentPage * itemsPerPage)}
              </strong>{' '}
              of <strong className="text-slate-700">{filteredRequisitions.length}</strong> requisitions
            </span>

            <div className="flex items-center gap-1 self-end sm:self-auto">
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 font-medium text-slate-700">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                aria-label="Next page"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedReq && (
        <Modal
          isOpen={!!selectedReq}
          onClose={() => setSelectedReq(null)}
          title={`Requisition Details — ${selectedReq.code}`}
          subtitle={`${selectedReq.title} • Submitted by ${selectedReq.requestedBy}`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-5 text-xs text-slate-600">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <div>
                <span className="text-[11px] text-slate-600 block">Department</span>
                <span className="font-semibold text-slate-900">{selectedReq.department}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-600 block">Requested Date</span>
                <span className="font-semibold text-slate-900">{selectedReq.requestDate}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-600 block">Required By</span>
                <span className="font-semibold text-slate-900">{selectedReq.requiredDate || 'Flexible'}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-600 block">Current Status</span>
                <div className="mt-0.5">
                  <StatusBadge status={selectedReq.status} />
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-1">
                Business Justification
              </h4>
              <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                {selectedReq.justification || '—'}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Requested Line Items
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Item Description</th>
                      <th className="py-2 px-3 text-center">Qty</th>
                      <th className="py-2 px-3 text-right">Unit Price</th>
                      <th className="py-2 px-3 text-right">Total (BDT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedReq.items || []).map((itm, idx) => (
                      <tr key={itm.id || idx}>
                        <td className="py-2 px-3">
                          <span className="font-semibold text-slate-900 block">{itm.name}</span>
                          <span className="text-[11px] text-slate-600">{itm.description}</span>
                        </td>
                        <td className="py-2 px-3 text-center font-mono">
                          {itm.quantity} {itm.unit || 'Units'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700">
                          BDT {itm.unitPrice?.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          BDT {itm.totalPrice?.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-bold">
                    <tr>
                      <td colSpan="3" className="py-2 px-3 text-right text-slate-700">
                        Estimated Grand Total (incl. {selectedReq.taxRate}% VAT):
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-teal-700 text-sm">
                        BDT {selectedReq.estimatedAmount.toLocaleString()}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {selectedReq.attachments?.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                  Supporting Attachments
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedReq.attachments.map((att, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleOpenAttachment(att)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 text-xs text-slate-700 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-teal-600" />
                      <span className="font-medium">{att.name}</span>
                      <span className="text-[11px] text-slate-400">({att.size})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Approval Routing History
              </h4>
              <div className="space-y-2 border-l-2 border-slate-200 pl-4 ml-2">
                {(selectedReq.history || []).map((hist, i) => (
                  <div key={hist.id || i} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full ring-4 ring-white ${
                        hist.status === 'completed'
                          ? 'bg-teal-500'
                          : hist.status === 'rejected'
                          ? 'bg-rose-500'
                          : 'bg-amber-400'
                      }`}
                    />
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{hist.step}</span>
                      <span className="text-[11px] text-slate-500">{formatDateTime(hist.date)}</span>
                    </div>
                    <p className="text-[11px] text-slate-600">Actor: {hist.by}</p>
                    {hist.note && (
                      <p className="text-[11px] text-rose-600 mt-0.5 italic">Note: {hist.note}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {canManage && ['Draft', 'Pending', 'Changes Requested'].includes(selectedReq.status) && (
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  onClick={() => {
                    setSelectedReq(null);
                    navigate(`/requisitions/${selectedReq.id}/edit`);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit / Resubmit Requisition</span>
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
