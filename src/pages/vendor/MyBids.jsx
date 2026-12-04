import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, Eye, Trash2, Paperclip, MessageSquare, Loader2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { documentService } from '../../services/documentService';
import { formatDateTime } from '../../utils/formatters';

export default function MyBids() {
  const navigate = useNavigate();
  const { bids, clarifications, withdrawBid, respondClarification, addToast } = useApp();
  const { currentUser } = useAuth();

  const [selectedBid, setSelectedBid] = useState(null);
  const [replyText, setReplyText] = useState({});
  const [busyId, setBusyId] = useState(null);

  const handleWithdraw = async (bid, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Withdraw sealed bid ${bid.code} for ${bid.tenderCode}?`)) return;
    setBusyId(bid.id);
    try {
      await withdrawBid(bid.id);
      if (selectedBid?.id === bid.id) setSelectedBid(null);
    } catch (err) {
      addToast(err.message || 'Unable to withdraw bid.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReplyClarification = async (clarId) => {
    const text = (replyText[clarId] || '').trim();
    if (!text) return;
    setBusyId(clarId);
    try {
      await respondClarification(clarId, text);
      setReplyText((prev) => ({ ...prev, [clarId]: '' }));
    } catch (err) {
      addToast(err.message || 'Could not submit response.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenDoc = async (doc) => {
    try {
      await documentService.openDocument(doc);
    } catch (err) {
      addToast(err.message || 'Unable to open file.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">My Submitted Bids</h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              Vendor Confidential Registry (RLS Scoped)
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Bids submitted by <strong className="text-slate-800">{currentUser?.organization}</strong>. Competitor bids are strictly inaccessible.
          </p>
        </div>

        <button
          onClick={() => navigate('/vendor/tenders')}
          className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span>Submit New Bid</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Total Bids</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block">{bids.length}</span>
        </div>
        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Active / Evaluating</span>
          <span className="text-2xl font-bold text-amber-600 mt-1 block">
            {bids.filter((b) => b.status === 'Under Evaluation' || b.status === 'Submitted').length}
          </span>
        </div>
        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Awarded</span>
          <span className="text-2xl font-bold text-teal-600 mt-1 block">
            {bids.filter((b) => b.status === 'Awarded').length}
          </span>
        </div>
        <div className="bg-white p-4.5 rounded-xl border border-slate-200/90 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Open Clarifications</span>
          <span className="text-2xl font-bold text-indigo-600 mt-1 block">
            {clarifications.filter((c) => !c.response).length}
          </span>
        </div>
      </div>

      {/* Bids Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Bid Code</th>
                <th className="py-3 px-4">Anonymous Token</th>
                <th className="py-3 px-4">Tender</th>
                <th className="py-3 px-4">Submitted</th>
                <th className="py-3 px-4 text-right">Quoted Amount</th>
                <th className="py-3 px-4 text-center">SLA</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bids.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">
                    No bids submitted by your company yet.
                  </td>
                </tr>
              ) : (
                bids.map((bid) => {
                  const canWithdraw = ['Draft', 'Submitted'].includes(bid.status) && bid.tenderStatus === 'Published';
                  const isDraft = bid.status === 'Draft';
                  const openClars = clarifications.filter((c) => c.bid_id === bid.id && !c.response).length;
                  return (
                    <tr
                      key={bid.id}
                      onClick={() => setSelectedBid(bid)}
                      className="hover:bg-teal-50/30 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">
                        {bid.code}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600 font-semibold whitespace-nowrap">
                        <span className="bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          {bid.bidderId}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <span className="font-semibold text-slate-900 group-hover:text-teal-700 block truncate">
                          {bid.tenderTitle}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">{bid.tenderCode}</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {formatDateTime(bid.submissionDate)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        BDT {bid.totalAmount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-700 whitespace-nowrap">
                        {bid.deliveryFormatted}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <StatusBadge status={bid.status} />
                          {openClars > 0 && (
                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                              {openClars} Inquiry
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setSelectedBid(bid)}
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
                            title="Inspect Submission"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isDraft && bid.tenderStatus === 'Published' && (
                            <button
                              onClick={() => navigate(`/vendor/tenders/${bid.tenderId}/submit-bid`)}
                              className="px-2 py-1 rounded bg-teal-50 text-teal-700 hover:bg-teal-600 hover:text-white border border-teal-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Resume
                            </button>
                          )}
                          {canWithdraw && (
                            <button
                              disabled={busyId === bid.id}
                              onClick={(e) => handleWithdraw(bid, e)}
                              className="p-1.5 rounded hover:bg-rose-50 text-rose-500 hover:text-rose-700 cursor-pointer disabled:opacity-40"
                              title="Withdraw Bid"
                            >
                              <Trash2 className="w-4 h-4" />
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
      </div>

      {/* Bid Details & Clarifications Modal */}
      {selectedBid && (
        <Modal
          isOpen={!!selectedBid}
          onClose={() => setSelectedBid(null)}
          title={`My Sealed Bid — ${selectedBid.code}`}
          subtitle={`${selectedBid.tenderCode} • ${selectedBid.tenderTitle}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] text-slate-500 block uppercase font-bold">Total Bid Amount</span>
                <span className="font-mono font-bold text-slate-900 text-base">
                  BDT {selectedBid.totalAmount.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-400 block mt-0.5">
                  Unit: BDT {selectedBid.unitPrice.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block uppercase font-bold">Anonymous Token</span>
                <span className="font-mono font-bold text-teal-700 text-base">{selectedBid.bidderId}</span>
                <span className="text-[11px] text-slate-400 block mt-0.5">Double-Blind Protected</span>
              </div>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
              <span className="font-bold text-slate-900 block">Technical Overview</span>
              <p className="text-slate-700 leading-relaxed text-[11px]">
                {selectedBid.technicalProposalText || '—'}
              </p>
            </div>

            {selectedBid.attachments?.length > 0 && (
              <div>
                <span className="font-bold text-slate-900 block mb-1.5">Attached Files</span>
                <div className="flex flex-wrap gap-2">
                  {selectedBid.attachments.map((doc, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleOpenDoc(doc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 text-xs text-slate-700 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-teal-600" />
                      <span>{doc.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Committee Clarifications */}
            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                <span>Committee Clarifications</span>
              </h4>
              {clarifications.filter((c) => c.bid_id === selectedBid.id).length === 0 ? (
                <p className="text-slate-400 italic">No clarification inquiries from the evaluation committee.</p>
              ) : (
                <div className="space-y-2.5">
                  {clarifications
                    .filter((c) => c.bid_id === selectedBid.id)
                    .map((c) => (
                      <div key={c.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-800">Evaluation Committee Inquiry</span>
                          <span>{formatDateTime(c.created_at)}</span>
                        </div>
                        <p className="text-slate-800">{c.message}</p>
                        {c.response ? (
                          <div className="p-2 rounded bg-teal-50 border border-teal-200 text-teal-900">
                            <span className="text-[10px] font-bold uppercase block">Your Response:</span>
                            <p>{c.response}</p>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={replyText[c.id] || ''}
                              onChange={(e) => setReplyText((prev) => ({ ...prev, [c.id]: e.target.value }))}
                              placeholder="Enter official clarification response..."
                              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                            />
                            <button
                              disabled={busyId === c.id}
                              onClick={() => handleReplyClarification(c.id)}
                              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              {busyId === c.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>Reply</span>
                            </button>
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
    </div>
  );
}
