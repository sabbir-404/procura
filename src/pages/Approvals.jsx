import React, { useState, useMemo } from 'react';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Paperclip,
  Check,
  X,
  MessageSquare,
  TrendingDown,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import SummaryCard from '../components/SummaryCard';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/MotionPrimitives';
import { documentService } from '../services/documentService';
import { formatDateTime } from '../utils/formatters';

export default function Approvals() {
  const { approvals, processApproval, dataLoading, addToast } = useApp();
  const { currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState('Pending');
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [decisionModal, setDecisionModal] = useState({ open: false, type: '', item: null });
  const [decisionComment, setDecisionComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pendingCount = approvals.filter((a) => a.status === 'Pending').length;
  const changesCount = approvals.filter((a) => a.status === 'Changes Requested').length;
  const approvedCount = approvals.filter((a) => a.status === 'Approved').length;
  const rejectedCount = approvals.filter((a) => a.status === 'Rejected').length;
  const approvedValue = approvals
    .filter((a) => a.status === 'Approved')
    .reduce((sum, a) => sum + (a.amount || 0), 0);

  const filteredApprovals = useMemo(() => {
    if (activeTab === 'All') return approvals;
    return approvals.filter((a) => a.status.toLowerCase() === activeTab.toLowerCase());
  }, [approvals, activeTab]);

  const handleOpenDecision = (type, item, e) => {
    if (e) e.stopPropagation();
    setDecisionModal({ open: true, type, item });
    setDecisionComment(
      type === 'Approved'
        ? 'Verified departmental budget and technical specifications. Approved.'
        : type === 'Rejected'
        ? 'Declined due to current quarterly budget ceiling constraints.'
        : 'Please provide updated specification breakdown or secondary quote before re-submission.'
    );
  };

  const handleConfirmDecision = async () => {
    const { type, item } = decisionModal;
    if (!item) return;

    setSubmitting(true);
    try {
      await processApproval(item.id, type, decisionComment);
      setDecisionModal({ open: false, type: '', item: null });
      if (selectedApproval && selectedApproval.id === item.id) {
        setSelectedApproval(null);
      }
    } catch (err) {
      addToast(err.message || 'Failed to record decision.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAttachment = async (att) => {
    try {
      await documentService.openDocument(att);
    } catch (err) {
      addToast(err.message || 'Unable to open attachment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Approval Center</h2>
          <p className="text-xs text-slate-500 mt-1">
            Multi-tier authorization workflow backed by transactional Supabase RPCs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm">
            Signing Authority:{' '}
            <strong className="text-teal-700">
              {currentUser?.roleLabel} ({currentUser?.name})
            </strong>
          </span>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          label="Awaiting Action"
          value={pendingCount}
          subtitle="Requires formal sign-off"
          icon={Clock}
          tone="amber"
        />
        <SummaryCard
          label="Approved Requests"
          value={approvedCount}
          subtitle={`BDT ${(approvedValue / 1_000_000).toFixed(2)}M authorized`}
          icon={CheckCircle2}
          tone="teal"
        />
        <SummaryCard
          label="Rejected Requests"
          value={rejectedCount}
          subtitle="Declined under policy"
          icon={XCircle}
          tone="rose"
        />
        <SummaryCard
          label="Changes Requested"
          value={changesCount}
          subtitle="Returned to requester"
          icon={TrendingDown}
          tone="indigo"
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {['Pending', 'Changes Requested', 'Approved', 'Rejected', 'All'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === tab
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span>{tab}</span>
            {tab === 'Pending' && pendingCount > 0 && (
              <span
                className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] ${
                  activeTab === tab ? 'bg-teal-700 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      {dataLoading && approvals.length === 0 ? (
        <TableSkeleton rows={5} cols={8} />
      ) : (
        <div className="procura-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Request Code</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Requested By</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Amount (BDT)</th>
                  <th className="py-3 px-4 text-center">Submitted</th>
                  <th className="py-3 px-4 text-center">Priority</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApprovals.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-12 px-4 text-center">
                      <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          No approval requests under "{activeTab}"
                        </p>
                        <p className="text-xs text-slate-500">
                          Submitted procurement requisitions requiring sign-off will appear here automatically.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredApprovals.map((req) => (
                    <tr
                      key={req.id}
                      onClick={() => setSelectedApproval(req)}
                      className="hover:bg-teal-50/30 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">
                        {req.code}
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <span className="font-semibold text-slate-900 group-hover:text-teal-700 transition-colors block line-clamp-1">
                          {req.description}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          Ref: {req.requisitionCode}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-slate-800">{req.requestedBy}</td>
                      <td className="py-3.5 px-4 text-slate-600">{req.department}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        BDT {req.amount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-500 whitespace-nowrap">
                        {req.submittedDate}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <StatusBadge status={req.priority} />
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <StatusBadge status={req.status} />
                      </td>

                      <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        {req.status === 'Pending' ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={(e) => handleOpenDecision('Approved', req, e)}
                              className="p-1.5 rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-600 hover:text-white transition-colors cursor-pointer"
                              title="Approve Request"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => handleOpenDecision('Rejected', req, e)}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                              title="Reject Request"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={(e) => handleOpenDecision('Changes Requested', req, e)}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
                              title="Request Changes"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setSelectedApproval(req)}
                            className="px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Review
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {selectedApproval && (
        <Modal
          isOpen={!!selectedApproval}
          onClose={() => setSelectedApproval(null)}
          title={`Procurement Sign-off Dossier — ${selectedApproval.code}`}
          subtitle={`Requested by ${selectedApproval.requestedBy} (${selectedApproval.department})`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-5 text-xs text-slate-600">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200 gap-3">
              <div>
                <span className="text-[11px] text-slate-500 uppercase font-bold block">Authorization Value</span>
                <span className="text-xl font-bold font-mono text-slate-900">
                  BDT {selectedApproval.amount.toLocaleString()}
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Submitted: {selectedApproval.submittedDate} • Requisition: {selectedApproval.requisitionCode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedApproval.priority} />
                <StatusBadge status={selectedApproval.status} />
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-1">
                Executive Business Justification
              </h4>
              <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-800 leading-relaxed">
                {selectedApproval.justification || '—'}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Itemized Line Breakdown
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Item Name</th>
                      <th className="py-2 px-3 text-center">Qty</th>
                      <th className="py-2 px-3 text-right">Unit Price</th>
                      <th className="py-2 px-3 text-right">Total Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedApproval.items || []).map((itm, i) => (
                      <tr key={itm.id || i}>
                        <td className="py-2 px-3 font-semibold text-slate-800">{itm.name}</td>
                        <td className="py-2 px-3 text-center font-mono">
                          {itm.quantity} {itm.unit}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-600">
                          BDT {itm.unitPrice?.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          BDT {itm.totalPrice?.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedApproval.attachments?.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                  Submitted Documentation
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedApproval.attachments.map((att, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleOpenAttachment(att)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 cursor-pointer transition-colors"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-teal-600" />
                      <span className="font-medium text-slate-800">{att.name}</span>
                      <span className="text-[11px] text-slate-400">({att.size})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Multi-Tier Approval Routing Chain
              </h4>
              <div className="space-y-3 border-l-2 border-slate-200 pl-4 ml-2">
                {(selectedApproval.approvalChain || []).map((tier, idx) => (
                  <div key={tier.id || idx} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full ring-4 ring-white ${
                        tier.status === 'Approved'
                          ? 'bg-teal-500'
                          : tier.status === 'Rejected'
                          ? 'bg-rose-500'
                          : 'bg-amber-400'
                      }`}
                    />
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {tier.role}: {tier.name}
                      </span>
                      <StatusBadge status={tier.status} />
                    </div>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      {tier.date === 'Awaiting Action' ? tier.date : formatDateTime(tier.date)}
                    </span>
                    {tier.comment && (
                      <p className="text-[11px] text-slate-600 mt-1 bg-slate-50 p-2 rounded border border-slate-200/60 italic">
                        "{tier.comment}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {selectedApproval.status === 'Pending' && (
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  onClick={() => handleOpenDecision('Changes Requested', selectedApproval)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Request Changes
                </button>
                <button
                  onClick={() => handleOpenDecision('Rejected', selectedApproval)}
                  className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                >
                  Reject Request
                </button>
                <button
                  onClick={() => handleOpenDecision('Approved', selectedApproval)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm cursor-pointer"
                >
                  Approve Requisition
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Decision Confirmation Modal */}
      {decisionModal.open && decisionModal.item && (
        <Modal
          isOpen={decisionModal.open}
          onClose={() => !submitting && setDecisionModal({ open: false, type: '', item: null })}
          title={`Confirm Decision: ${decisionModal.type}`}
          subtitle={`${decisionModal.item.code} • ${decisionModal.item.description}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <p className="leading-relaxed">
              {decisionModal.type === 'Approved'
                ? `You (${currentUser?.name}) are authorizing BDT ${decisionModal.item.amount.toLocaleString()} for ${decisionModal.item.department}.`
                : decisionModal.type === 'Rejected'
                ? `You are rejecting this request. The requisition status will update to Rejected across the platform.`
                : `Request revisions from ${decisionModal.item.requestedBy}. They will be able to edit and resubmit the requisition.`}
            </p>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Official Decision Minutes / Comment</label>
              <textarea
                rows={3}
                value={decisionComment}
                onChange={(e) => setDecisionComment(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                disabled={submitting}
                onClick={() => setDecisionModal({ open: false, type: '', item: null })}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={submitting}
                onClick={handleConfirmDecision}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  decisionModal.type === 'Approved'
                    ? 'bg-teal-600 hover:bg-teal-700'
                    : decisionModal.type === 'Rejected'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm {decisionModal.type}</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
