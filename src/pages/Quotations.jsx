import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Award,
  CheckCircle2,
  Shield,
  Star,
  Download,
  Eye,
  MessageSquare,
  Check,
  AlertTriangle,
  Info,
  Lock,
  Loader2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { formatBDT, printDocument } from '../utils/formatters';

function computeBidRanking(tenderBids, budgetCeiling) {
  if (!tenderBids.length) return [];
  const minPrice = Math.min(...tenderBids.map((b) => b.totalAmount));
  const minDays = Math.min(...tenderBids.map((b) => b.deliveryDays || 1));

  return tenderBids
    .map((bid) => {
      const priceScore = Math.min(100, Math.round((minPrice / Math.max(bid.totalAmount, 1)) * 100));
      const deliveryScore = Math.min(100, Math.round((minDays / Math.max(bid.deliveryDays || 1, 1)) * 100));
      const warrantyScore = bid.warranty?.toLowerCase().includes('36') ? 96 : bid.warranty?.toLowerCase().includes('24') ? 82 : 85;
      const technicalScore = bid.evaluationScore > 0 ? Math.round(bid.evaluationScore) : 84;
      const synthesizedScore = Number(
        (technicalScore * 0.4 + priceScore * 0.35 + deliveryScore * 0.15 + warrantyScore * 0.1).toFixed(1)
      );

      return {
        ...bid,
        displayName: bid.identityRevealed ? bid.vendorCompany : bid.bidderId,
        initials: bid.identityRevealed
          ? bid.vendorCompany.slice(0, 2).toUpperCase()
          : bid.bidderId.slice(-2),
        isLowestPrice: bid.totalAmount === minPrice,
        isFastestDelivery: bid.deliveryDays === minDays,
        computedScore: bid.evaluationScore > 0 ? bid.evaluationScore : synthesizedScore,
        breakdown: {
          priceScore: bid.scoreBreakdown?.priceScore ?? priceScore,
          deliveryScore: bid.scoreBreakdown?.deliveryScore ?? deliveryScore,
          reliabilityScore: bid.scoreBreakdown?.reliabilityScore ?? technicalScore,
          warrantyScore: bid.scoreBreakdown?.warrantyScore ?? warrantyScore,
        },
        savingsVsBudget: Math.max(0, (budgetCeiling || 0) - bid.totalAmount),
      };
    })
    .sort((a, b) => b.computedScore - a.computedScore);
}

export default function Quotations() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tenders, bids, awardTenderBid, sendClarification, addToast } = useApp();
  const { currentRole } = useAuth();
  const canAward = currentRole === 'admin' || currentRole === 'approver';

  const comparableTenders = useMemo(
    () => tenders.filter((t) => t.status !== 'Draft'),
    [tenders]
  );

  const initialTenderId =
    searchParams.get('tender') ||
    comparableTenders.find((t) => bids.some((b) => b.tenderId === t.id))?.id ||
    comparableTenders[0]?.id ||
    '';

  const [activeTenderId, setActiveTenderId] = useState(initialTenderId);
  const [selectedQuoteForModal, setSelectedQuoteForModal] = useState(null);
  const [confirmingBid, setConfirmingBid] = useState(null);
  const [clarificationBid, setClarificationBid] = useState(null);
  const [clarificationMessage, setClarificationMessage] = useState('');
  const [selectionNote, setSelectionNote] = useState(
    'Authorized based on multi-attribute quotation ranking across price, delivery SLA, and compliance.'
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!activeTenderId && initialTenderId) {
      setActiveTenderId(initialTenderId);
    }
  }, [activeTenderId, initialTenderId]);

  const activeTender = comparableTenders.find((t) => t.id === activeTenderId) || comparableTenders[0];

  const rankedBids = useMemo(() => {
    if (!activeTender) return [];
    const matching = bids.filter((b) => b.tenderId === activeTender.id);
    return computeBidRanking(matching, activeTender.estimatedBudget);
  }, [activeTender, bids]);

  const topPick = rankedBids[0] || null;
  const awardedBid = rankedBids.find((b) => b.status === 'Awarded') || null;

  const handleConfirmAward = async () => {
    if (!confirmingBid) return;
    setSubmitting(true);
    try {
      await awardTenderBid(confirmingBid.id, selectionNote);
      setConfirmingBid(null);
    } catch (err) {
      addToast(err.message || 'Unable to award quotation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendClarification = async (e) => {
    e.preventDefault();
    if (!clarificationBid || !clarificationMessage.trim()) return;
    setSubmitting(true);
    try {
      await sendClarification(clarificationBid.id, clarificationMessage);
      setClarificationBid(null);
      setClarificationMessage('');
    } catch (err) {
      addToast(err.message || 'Failed to send clarification.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportQuoteSummary = (q) => {
    printDocument(
      `Quotation Assessment — ${q.displayName}`,
      `<h1>Quotation Assessment — ${q.displayName}</h1>
      <p>Tender: ${activeTender.code} (${activeTender.title}) • Bid Token: ${q.bidderId}</p>
      <div class="meta">
        <div><span class="meta-label">Total Proposal</span><span class="meta-val">${formatBDT(q.totalAmount)}</span></div>
        <div><span class="meta-label">Unit Price</span><span class="meta-val">${formatBDT(q.unitPrice)}</span></div>
        <div><span class="meta-label">Delivery SLA</span><span class="meta-val">${q.deliveryFormatted}</span></div>
        <div><span class="meta-label">Composite Score</span><span class="meta-val">${q.computedScore} / 100</span></div>
        <div><span class="meta-label">Warranty</span><span class="meta-val">${q.warranty}</span></div>
        <div><span class="meta-label">Payment Terms</span><span class="meta-val">${q.paymentTerms}</span></div>
      </div>
      <h2>Technical Proposal</h2>
      <p>${q.technicalProposalText || 'Standard compliant bid.'}</p>`
    );
  };

  if (!activeTender) {
    return (
      <div className="bg-white rounded-2xl p-12 border border-slate-200/90 shadow-card text-center flex flex-col items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 border border-teal-100 flex items-center justify-center">
          <Sparkles className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900">No Active Tenders to Compare</h3>
        <p className="text-xs text-slate-500 max-w-md leading-relaxed">
          Publish a procurement tender and collect sealed vendor bids to activate side-by-side multi-attribute quotation scoring and award comparison.
        </p>
        <button
          onClick={() => navigate('/tenders')}
          className="mt-1 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
        >
          Go to Tenders & Bidding
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Quotation Comparison & Decision Support
            </h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              Live Multi-Attribute Ranking
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Compare live bids from Supabase across cost, delivery SLA, warranty, and technical scores while preserving anonymity until disclosure.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-card">
          <span className="text-xs font-semibold text-slate-600">Active Tender:</span>
          <select
            value={activeTender.id}
            onChange={(e) => setActiveTenderId(e.target.value)}
            className="text-xs font-bold text-teal-800 bg-transparent focus:outline-none cursor-pointer max-w-xs"
          >
            {comparableTenders.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code}: {t.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tender Overview */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 text-xs">
          <div className="pr-2 space-y-1">
            <span className="text-[11px] text-slate-600 uppercase font-semibold">Tender Reference</span>
            <div className="font-bold text-slate-900 font-mono text-sm">{activeTender.code}</div>
            <p className="text-[11px] text-slate-600 line-clamp-1">{activeTender.title}</p>
          </div>

          <div className="md:px-4 pt-3 md:pt-0 space-y-1">
            <span className="text-[11px] text-slate-600 uppercase font-semibold">Department</span>
            <div className="font-semibold text-slate-900">{activeTender.department}</div>
            <p className="text-[11px] text-slate-600">Officer: {activeTender.officer}</p>
          </div>

          <div className="md:px-4 pt-3 md:pt-0 space-y-1">
            <span className="text-[11px] text-slate-600 uppercase font-semibold">Approved Budget Ceiling</span>
            <div className="font-bold text-slate-900 font-mono text-sm">{activeTender.budgetFormatted}</div>
            <p className="text-[11px] text-emerald-600 font-medium">
              {activeTender.quantity} {activeTender.unit}
            </p>
          </div>

          <div className="md:pl-4 pt-3 md:pt-0 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-slate-600 uppercase font-semibold block">Received Bids</span>
              <span className="text-sm font-bold text-slate-900">{rankedBids.length} Bid(s)</span>
            </div>
            <StatusBadge status={activeTender.status} />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-xl">
          <Info className="w-4 h-4 text-teal-600 shrink-0" />
          <span>
            <strong className="text-slate-800">Specs:</strong> {activeTender.technicalSpecs}
          </span>
        </div>
      </div>

      {/* Dynamic Recommendation Panel */}
      {topPick && (
        <div className="rounded-2xl p-6 bg-gradient-to-br from-teal-900 via-slate-900 to-slate-950 text-white shadow-elevated border border-teal-700/40 relative overflow-hidden">
          <div className="relative z-10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-500/20 text-teal-300 border border-teal-400/30">
                  <Sparkles className="w-5 h-5 text-teal-300" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Top-Ranked Quotation Recommendation
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Weighted multi-attribute ranking (40% Technical, 35% Price, 15% Delivery SLA, 10% Warranty)
                  </p>
                </div>
              </div>

              <div className="px-3.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-right">
                <span className="text-[10px] text-teal-200 block uppercase font-semibold">Composite Score</span>
                <span className="text-sm font-bold text-white font-mono">{topPick.computedScore} / 100</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white/5 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Award className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-teal-200 flex items-center gap-2">
                    <span>Top Ranked: {topPick.displayName}</span>
                    {!topPick.identityRevealed && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-teal-500/20 text-teal-200 border border-teal-400/30 inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Identity Sealed
                      </span>
                    )}
                  </h4>
                  <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                    Quoted <strong>{formatBDT(topPick.totalAmount)}</strong> ({topPick.deliveryFormatted}, {topPick.paymentTerms}).{' '}
                    {topPick.savingsVsBudget > 0
                      ? `Saves ${formatBDT(topPick.savingsVsBudget)} under the approved budget ceiling.`
                      : 'Meets technical specification matrix.'}
                  </p>
                </div>
              </div>

              {canAward && activeTender.status !== 'Awarded' && (
                <button
                  onClick={() => setConfirmingBid(topPick)}
                  className="px-4 py-2 text-xs font-bold text-slate-900 bg-teal-300 hover:bg-teal-200 rounded-lg shadow-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Check className="w-4 h-4" />
                  <span>Award {topPick.displayName} & Generate PO</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-300">
              <Shield className="w-4 h-4 text-teal-400 shrink-0" />
              <span>
                Human oversight preserved: Final award requires explicit Committee Approver or Admin authorization and logs an immutable audit entry.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Comparison Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Side-by-Side Quotation Matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {rankedBids.length} sealed quotation(s) ranked for {activeTender.code}
            </p>
          </div>
          {awardedBid && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Awarded: {awardedBid.displayName}</span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Bidder / Supplier</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 px-4 text-right">Total Bid (BDT)</th>
                <th className="py-3 px-4 text-center">Delivery SLA</th>
                <th className="py-3 px-4">Warranty</th>
                <th className="py-3 px-4">Terms</th>
                <th className="py-3 px-4 text-center">Score</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankedBids.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-8 text-center text-slate-400">
                    No sealed bids submitted for {activeTender.code} yet.
                  </td>
                </tr>
              ) : (
                rankedBids.map((q, idx) => {
                  const isTop = idx === 0;
                  const isAwarded = q.status === 'Awarded';
                  return (
                    <tr
                      key={q.id}
                      className={`transition-colors ${
                        isAwarded ? 'bg-emerald-50/40' : isTop ? 'bg-teal-50/20' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-4 px-4 max-w-xs">
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 border ${
                              isTop
                                ? 'bg-teal-600 text-white border-teal-600'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {q.initials}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 font-mono text-xs">{q.displayName}</span>
                              {isTop && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 border border-teal-300">
                                  #1 Ranked
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-500">
                              {q.identityRevealed ? `Token: ${q.bidderId}` : 'Identity sealed under Double-Blind RLS'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 text-right font-mono font-medium text-slate-800 whitespace-nowrap">
                        BDT {q.unitPrice.toLocaleString()}
                      </td>

                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 text-sm">
                          BDT {q.totalAmount.toLocaleString()}
                        </div>
                        {q.isLowestPrice && (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            Lowest Price
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-center whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{q.deliveryFormatted}</div>
                        {q.isFastestDelivery && (
                          <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                            Fastest
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-slate-700 max-w-[180px] truncate" title={q.warranty}>
                        {q.warranty}
                      </td>
                      <td className="py-4 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {q.paymentTerms}
                      </td>

                      <td className="py-4 px-4 text-center">
                        <div className="inline-flex items-center gap-1 font-mono font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          <Star className="w-3 h-3 text-teal-600 fill-teal-600" />
                          <span>{q.computedScore}</span>
                        </div>
                      </td>

                      <td className="py-4 px-4 text-center">
                        <StatusBadge status={q.status} />
                      </td>

                      <td className="py-4 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => setSelectedQuoteForModal(q)}
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="View Score Breakdown"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleExportQuoteSummary(q)}
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="Print / Export Quote Summary"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setClarificationBid(q)}
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="Send Clarification Request"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                          {canAward && activeTender.status !== 'Awarded' && (
                            <button
                              onClick={() => setConfirmingBid(q)}
                              className="px-2.5 py-1 rounded text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
                            >
                              Award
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

      {/* Award Confirmation Modal */}
      {confirmingBid && (
        <Modal
          isOpen={!!confirmingBid}
          onClose={() => setConfirmingBid(null)}
          title={`Confirm Contract Award — ${confirmingBid.displayName}`}
          subtitle={`${activeTender.code} • BDT ${confirmingBid.totalAmount.toLocaleString()}`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Atomic Award & PO Creation</span>
                <span>
                  Confirming this award executes a single PostgreSQL transaction: records identity disclosure if still sealed, marks winning/unsuccessful bids, updates {activeTender.code} to Awarded, and generates a live Purchase Order.
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Award Justification / Committee Minutes *</label>
              <textarea
                rows={3}
                value={selectionNote}
                onChange={(e) => setSelectionNote(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                onClick={() => setConfirmingBid(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={submitting}
                onClick={handleConfirmAward}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Award & Generate PO</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Score Detail Modal */}
      {selectedQuoteForModal && (
        <Modal
          isOpen={!!selectedQuoteForModal}
          onClose={() => setSelectedQuoteForModal(null)}
          title={`Quotation Assessment — ${selectedQuoteForModal.displayName}`}
          subtitle={`${selectedQuoteForModal.code} • Token: ${selectedQuoteForModal.bidderId}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-500 block">Total Bid Value</span>
                <span className="text-base font-bold text-slate-900 font-mono">
                  {formatBDT(selectedQuoteForModal.totalAmount)}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-[11px] text-slate-500 block">Composite Score</span>
                <span className="text-base font-bold text-teal-700 font-mono">
                  {selectedQuoteForModal.computedScore} / 100
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
              <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">Multi-Factor Score Breakdown</h4>
              {[
                { label: 'Price Competitiveness', val: selectedQuoteForModal.breakdown.priceScore, color: 'bg-teal-500' },
                { label: 'Delivery SLA & Lead Time', val: selectedQuoteForModal.breakdown.deliveryScore, color: 'bg-blue-500' },
                { label: 'Technical & Reliability', val: selectedQuoteForModal.breakdown.reliabilityScore, color: 'bg-emerald-500' },
                { label: 'Warranty & Enterprise Support', val: selectedQuoteForModal.breakdown.warrantyScore, color: 'bg-indigo-500' },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-0.5">
                    <span>{bar.label}</span>
                    <span>{bar.val}/100</span>
                  </div>
                  <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                    <div className={`${bar.color} h-2 rounded-full`} style={{ width: `${Math.min(100, bar.val)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div>
              <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">Technical Proposal</h4>
              <p className="p-3 bg-white rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                {selectedQuoteForModal.technicalProposalText || '—'}
              </p>
            </div>
          </div>
        </Modal>
      )}

      {/* Clarification Modal */}
      {clarificationBid && (
        <Modal
          isOpen={!!clarificationBid}
          onClose={() => setClarificationBid(null)}
          title={`Request Clarification — ${clarificationBid.displayName}`}
          subtitle={`${activeTender.code} • Persisted to Vendor Portal`}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSendClarification} className="space-y-4 text-xs">
            <textarea
              rows={4}
              required
              value={clarificationMessage}
              onChange={(e) => setClarificationMessage(e.target.value)}
              placeholder="Specify technical or commercial clarification required..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClarificationBid(null)}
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
                <span>Send Clarification</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
