import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Shield,
  Eye,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowLeft,
  Award,
  MessageSquare,
  Paperclip,
  Loader2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { documentService } from '../../services/documentService';
import { formatDateTime } from '../../utils/formatters';

export default function AnonymousEvaluation() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    tenders,
    bids,
    auditLogs,
    clarifications,
    revealBidderIdentity,
    saveBidEvaluation,
    awardTenderBid,
    sendClarification,
    addToast,
  } = useApp();
  const { currentUser, currentRole } = useAuth();

  const canEvaluateAndReveal = currentRole === 'admin' || currentRole === 'approver';

  const tender = id ? tenders.find((t) => t.id === id || t.code === id) || null : tenders[0] || null;
  const tenderBids = tender ? bids.filter((b) => b.tenderId === tender.id) : [];
  const tenderAuditLogs = tender ? auditLogs.filter((a) => a.tenderId === tender.id) : [];

  const [selectedBid, setSelectedBid] = useState(null);
  const [evaluatingBid, setEvaluatingBid] = useState(null);
  const [evalNotes, setEvalNotes] = useState('');
  const [evalScore, setEvalScore] = useState(90);
  const [techCompliance, setTechCompliance] = useState('Compliant (100% Meets Specs)');

  const [revealTargetBid, setRevealTargetBid] = useState(null);
  const [revealReason, setRevealReason] = useState(
    'Final evaluation stage quorum met. Requesting corporate identity disclosure for due diligence.'
  );
  const [awardTargetBid, setAwardTargetBid] = useState(null);
  const [awardJustification, setAwardJustification] = useState(
    'Recommended based on highest synthesized technical, SLA, and commercial evaluation score.'
  );
  const [clarifyBid, setClarifyBid] = useState(null);
  const [clarifyMessage, setClarifyMessage] = useState('');
  const [showAuditLogsModal, setShowAuditLogsModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!tender) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-xs text-slate-500">
        No tender loaded. Return to Tenders list.
      </div>
    );
  }

  const handleOpenEvaluationModal = (bid) => {
    setEvaluatingBid(bid);
    setEvalNotes(bid.evaluatorNotes || '');
    setEvalScore(bid.evaluationScore || 85);
    setTechCompliance(bid.technicalCompliance || 'Compliant (100% Meets Specs)');
  };

  const handleSaveEvaluation = async (e) => {
    e.preventDefault();
    if (!evaluatingBid) return;

    setSubmitting(true);
    try {
      await saveBidEvaluation(evaluatingBid.id, {
        evaluatorNotes: evalNotes,
        evaluationScore: Number(evalScore),
        technicalCompliance: techCompliance,
      });
      setEvaluatingBid(null);
    } catch (err) {
      addToast(err.message || 'Failed to save evaluation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReveal = async () => {
    if (!revealTargetBid || revealReason.trim().length < 10) {
      addToast('A documented business justification (minimum 10 characters) is mandatory.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await revealBidderIdentity(tender.id, revealTargetBid.bidderId, revealReason);
      setRevealTargetBid(null);
    } catch (err) {
      addToast(err.message || 'Identity disclosure failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAward = async () => {
    if (!awardTargetBid || awardJustification.trim().length < 5) {
      addToast('Please provide award justification.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await awardTenderBid(awardTargetBid.id, awardJustification);
      setAwardTargetBid(null);
    } catch (err) {
      addToast(err.message || 'Contract award failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendClarification = async (e) => {
    e.preventDefault();
    if (!clarifyBid || !clarifyMessage.trim()) return;
    setSubmitting(true);
    try {
      await sendClarification(clarifyBid.id, clarifyMessage);
      setClarifyBid(null);
      setClarifyMessage('');
    } catch (err) {
      addToast(err.message || 'Failed to send clarification.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAttachment = async (att) => {
    try {
      await documentService.openDocument(att);
    } catch (err) {
      addToast(err.message || 'Unable to open document.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/tenders')}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            title="Back to Tenders"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Anonymous Bid Evaluation Dossier
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1">
                <Lock className="w-3 h-3 text-teal-600" />
                Server-Masked Double-Blind
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tender: <strong className="text-slate-800">{tender.code}</strong> — {tender.title}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowAuditLogsModal(true)}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Shield className="w-3.5 h-3.5 text-indigo-600" />
            <span>Audit Trail ({tenderAuditLogs.length})</span>
          </button>

          <button
            onClick={() => navigate(`/quotations?tender=${tender.id}`)}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Compare & Rank Bids</span>
          </button>
        </div>
      </div>

      {/* Anonymity Security Banner */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-teal-50/80 via-white to-white border border-teal-200/90 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-teal-600 text-white shrink-0 mt-0.5 shadow-sm">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-sm">
              PostgreSQL-Enforced Double-Blind Anonymity Active
            </h4>
            <p className="text-slate-600 mt-0.5 leading-relaxed">
              Unrevealed vendor identities are redacted at the database RPC layer (<code>get_evaluation_bids</code>). Only authorized Committee Approvers and Administrators can score, disclose with justification, or award contracts.
            </p>
          </div>
        </div>

        <span className="text-[11px] font-semibold text-slate-500 shrink-0">
          Reviewer: <strong className="text-slate-900">{currentUser?.name}</strong>
        </span>
      </div>

      {/* Summary Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-[11px] text-slate-500 uppercase font-semibold block">Tender Code</span>
          <span className="font-mono font-bold text-slate-900 text-sm">{tender.code}</span>
          <p className="text-[11px] text-slate-500">{tender.category}</p>
        </div>
        <div>
          <span className="text-[11px] text-slate-500 uppercase font-semibold block">Budget Ceiling</span>
          <span className="font-mono font-bold text-slate-900 text-sm">{tender.budgetFormatted}</span>
          <p className="text-[11px] text-emerald-600 font-medium">
            {tender.quantity} {tender.unit}
          </p>
        </div>
        <div>
          <span className="text-[11px] text-slate-500 uppercase font-semibold block">Sealed Bids</span>
          <span className="font-mono font-bold text-teal-700 text-sm">{tenderBids.length} Active</span>
          <p className="text-[11px] text-slate-500">Deadline: {tender.submissionDeadline}</p>
        </div>
        <div>
          <span className="text-[11px] text-slate-500 uppercase font-semibold block">Tender Status</span>
          <div className="mt-1">
            <StatusBadge status={tender.status} />
          </div>
        </div>
      </div>

      {/* Sealed Bids Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Submitted Sealed Bids</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare anonymous proposals objectively before initiating auditable identity disclosure
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
            {tenderBids.length} Bidder(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Anonymous Bidder ID</th>
                <th className="py-3 px-4">Technical Compliance</th>
                <th className="py-3 px-4 text-right">Financial Proposal</th>
                <th className="py-3 px-4 text-center">Delivery SLA</th>
                <th className="py-3 px-4">Warranty Terms</th>
                <th className="py-3 px-4 text-center">Score</th>
                <th className="py-3 px-4 text-center">Identity</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tenderBids.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">
                    No sealed bids have been submitted for this tender yet.
                  </td>
                </tr>
              ) : (
                tenderBids.map((bid) => (
                  <tr
                    key={bid.id}
                    onClick={() => setSelectedBid(bid)}
                    className="hover:bg-teal-50/30 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                          {bid.bidderId.slice(-4)}
                        </div>
                        <div>
                          <span className="font-mono font-bold text-teal-700 text-xs block">{bid.bidderId}</span>
                          {bid.identityRevealed ? (
                            <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                              <Unlock className="w-3 h-3 text-emerald-600" />
                              {bid.vendorCompany}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium">[Identity Sealed]</span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-medium text-slate-700">
                      <span className="inline-flex items-center gap-1 text-slate-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>{bid.technicalCompliance}</span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-900 text-sm">
                        BDT {bid.totalAmount.toLocaleString()}
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        BDT {bid.unitPrice.toLocaleString()} / unit
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center font-medium text-slate-700 whitespace-nowrap">
                      {bid.deliveryFormatted}
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate" title={bid.warranty}>
                      {bid.warranty}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <span className="font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                        {bid.evaluationScore > 0 ? `${bid.evaluationScore}/100` : 'Pending'}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="flex flex-col items-center gap-1">
                        {bid.identityRevealed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Unlock className="w-3 h-3 text-amber-600" />
                            Disclosed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                            <Lock className="w-3 h-3 text-teal-600" />
                            Masked
                          </span>
                        )}
                        {bid.status === 'Awarded' && <StatusBadge status="Awarded" />}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-center gap-1 flex-wrap">
                        <button
                          onClick={() => setSelectedBid(bid)}
                          className="p-1.5 rounded-md bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer"
                          title="Inspect Dossier"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => setClarifyBid(bid)}
                          className="p-1.5 rounded-md bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 cursor-pointer"
                          title="Send Anonymous Clarification"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>

                        {canEvaluateAndReveal && (
                          <>
                            <button
                              onClick={() => handleOpenEvaluationModal(bid)}
                              className="px-2 py-1 rounded-md text-xs font-semibold bg-teal-50 text-teal-700 hover:bg-teal-600 hover:text-white border border-teal-200 transition-colors cursor-pointer"
                            >
                              Grade
                            </button>

                            {!bid.identityRevealed && (
                              <button
                                onClick={() => setRevealTargetBid(bid)}
                                className="px-2 py-1 rounded-md text-xs font-semibold bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 border border-slate-200 flex items-center gap-1 cursor-pointer"
                              >
                                <Unlock className="w-3 h-3 text-amber-600" />
                                <span>Reveal</span>
                              </button>
                            )}

                            {tender.status !== 'Awarded' && (
                              <button
                                onClick={() => setAwardTargetBid(bid)}
                                className="px-2 py-1 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 cursor-pointer"
                              >
                                <Award className="w-3 h-3" />
                                <span>Award</span>
                              </button>
                            )}
                          </>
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

      {/* Bid Detail Modal */}
      {selectedBid && (
        <Modal
          isOpen={!!selectedBid}
          onClose={() => setSelectedBid(null)}
          title={`Anonymous Bid Dossier — ${selectedBid.bidderId}`}
          subtitle={`Sealed Submission for ${tender.code}`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-slate-500 uppercase font-bold block">Financial Proposal Total</span>
                <span className="text-xl font-bold font-mono text-slate-900">
                  BDT {selectedBid.totalAmount.toLocaleString()}
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Unit: BDT {selectedBid.unitPrice.toLocaleString()} • Lead Time: {selectedBid.deliveryFormatted}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1.5 rounded-lg bg-teal-100 text-teal-800 font-bold font-mono text-xs">
                  Score: {selectedBid.evaluationScore}/100
                </span>
                {canEvaluateAndReveal && !selectedBid.identityRevealed && (
                  <button
                    onClick={() => {
                      setRevealTargetBid(selectedBid);
                      setSelectedBid(null);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5 text-amber-700" />
                    <span>Disclose Identity</span>
                  </button>
                )}
              </div>
            </div>

            {selectedBid.identityRevealed && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Unlock className="w-4 h-4 text-amber-700" />
                  <span>Disclosed Company: {selectedBid.vendorCompany}</span>
                </div>
                <p className="text-[11px] text-amber-800">
                  Authorized by <strong>{selectedBid.revealedBy}</strong> on {formatDateTime(selectedBid.revealTimestamp)} —{' '}
                  <em>"{selectedBid.revealJustification}"</em>
                </p>
              </div>
            )}

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-1">Technical Proposal</h4>
              <p className="p-3 bg-white rounded-lg border border-slate-200 text-slate-800 leading-relaxed">
                {selectedBid.technicalProposalText || '—'}
              </p>
            </div>

            {selectedBid.attachments?.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-2">Attached Bid Documents</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedBid.attachments.map((att, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleOpenAttachment(att)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 text-xs text-slate-700 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-teal-600" />
                      <span>{att.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-900 block">Warranty & SLA</span>
                <p className="text-[11px] text-slate-700 mt-0.5">{selectedBid.warranty}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-900 block">Payment Terms</span>
                <p className="text-[11px] text-slate-700 mt-0.5">{selectedBid.paymentTerms}</p>
              </div>
            </div>

            {/* Clarifications thread */}
            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-2">Clarification Thread</h4>
              {clarifications.filter((c) => c.bid_id === selectedBid.id).length === 0 ? (
                <p className="text-slate-400 italic">No clarifications sent for this bid.</p>
              ) : (
                <div className="space-y-2">
                  {clarifications
                    .filter((c) => c.bid_id === selectedBid.id)
                    .map((c) => (
                      <div key={c.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-800">{c.sender_name}</span>
                          <span>{formatDateTime(c.created_at)}</span>
                        </div>
                        <p className="text-slate-700">{c.message}</p>
                        {c.response && (
                          <div className="mt-2 p-2 rounded bg-teal-50 border border-teal-200 text-teal-900">
                            <span className="font-semibold block text-[10px] uppercase">
                              Response from {selectedBid.bidderId}:
                            </span>
                            <p>{c.response}</p>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Evaluation Modal */}
      {evaluatingBid && (
        <Modal
          isOpen={!!evaluatingBid}
          onClose={() => setEvaluatingBid(null)}
          title={`Grade Anonymous Bid — ${evaluatingBid.bidderId}`}
          subtitle={`Technical & Commercial Allocation for ${tender.code}`}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSaveEvaluation} className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Technical Compliance Grade</label>
              <select
                value={techCompliance}
                onChange={(e) => setTechCompliance(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                <option value="Compliant (100% Meets Specs)">Compliant (100% Meets Specs)</option>
                <option value="Compliant with Minor Deviation">Compliant with Minor Deviation</option>
                <option value="Non-Compliant (Missing Requirements)">Non-Compliant (Missing Requirements)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Synthesized Score (0 – 100)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                required
                value={evalScore}
                onChange={(e) => setEvalScore(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-center"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Committee Notes & Rationale *</label>
              <textarea
                rows={4}
                required
                value={evalNotes}
                onChange={(e) => setEvalNotes(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEvaluatingBid(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Evaluation</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reveal Identity Modal */}
      {revealTargetBid && (
        <Modal
          isOpen={!!revealTargetBid}
          onClose={() => setRevealTargetBid(null)}
          title={`Restricted Identity Disclosure: ${revealTargetBid.bidderId}`}
          subtitle="Permanent Append-Only Audit Log Entry Required"
          maxWidth="max-w-lg"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block text-sm">Governance Compliance Warning</span>
                <p className="text-[11px] mt-0.5 leading-relaxed">
                  Unmasking this sealed bid permanently logs your identity (<strong>{currentUser?.name}</strong>), timestamp, and justification in PostgreSQL <code>identity_audit_logs</code> (immutable).
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Reason for Disclosure (min 10 chars) *</label>
              <textarea
                rows={3}
                required
                value={revealReason}
                onChange={(e) => setRevealReason(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                onClick={() => setRevealTargetBid(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={submitting}
                onClick={handleConfirmReveal}
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Acknowledge & Disclose Identity</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Award Contract Modal */}
      {awardTargetBid && (
        <Modal
          isOpen={!!awardTargetBid}
          onClose={() => setAwardTargetBid(null)}
          title={`Award Contract — ${awardTargetBid.bidderId}`}
          subtitle={`${tender.code} • BDT ${awardTargetBid.totalAmount.toLocaleString()}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900">
              Awarding this bid atomically marks <strong>{tender.code}</strong> as <strong>Awarded</strong>, discloses vendor identity to the audit log if still sealed, and generates an official Purchase Order in Supabase.
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Contract Award Minutes / Justification *</label>
              <textarea
                rows={3}
                required
                value={awardJustification}
                onChange={(e) => setAwardJustification(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                onClick={() => setAwardTargetBid(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={submitting}
                onClick={handleConfirmAward}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Award & Generate PO</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Clarification Modal */}
      {clarifyBid && (
        <Modal
          isOpen={!!clarifyBid}
          onClose={() => setClarifyBid(null)}
          title={`Send Clarification to ${clarifyBid.bidderId}`}
          subtitle="Vendor receives inquiry inside their private Vendor Portal without exposing identity"
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSendClarification} className="space-y-4 text-xs">
            <textarea
              rows={4}
              required
              value={clarifyMessage}
              onChange={(e) => setClarifyMessage(e.target.value)}
              placeholder="Ask for warranty clarification, delivery confirmation, or OEM authorization details..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
            <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClarifyBid(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Send Inquiry</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Audit Trail Modal */}
      <Modal
        isOpen={showAuditLogsModal}
        onClose={() => setShowAuditLogsModal(false)}
        title={`Identity Disclosure Audit Log — ${tender.code}`}
        subtitle="Immutable chronological record from PostgreSQL"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3 text-xs">
          {tenderAuditLogs.length === 0 ? (
            <div className="py-8 text-center text-slate-400">
              Zero identity disclosures logged for this tender. Anonymity intact.
            </div>
          ) : (
            tenderAuditLogs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-indigo-700">
                    {log.code} • {log.action}
                  </span>
                  <span className="text-[11px] text-slate-400">{formatDateTime(log.timestamp)}</span>
                </div>
                <div className="text-slate-800">
                  Bidder <strong>{log.bidderId}</strong> unmasked to disclose <strong>{log.revealedCompany}</strong>
                </div>
                <div className="text-[11px] text-slate-600">
                  Authorized by: <strong className="text-slate-900">{log.performedBy}</strong>
                </div>
                <div className="p-2 rounded bg-white border border-slate-200/80 text-[11px] text-slate-700 italic">
                  Reason: "{log.reason}"
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
