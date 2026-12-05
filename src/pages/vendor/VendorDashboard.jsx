import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Gavel, Send, Award, Clock, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import { StatCardSkeleton } from '../../components/MotionPrimitives';
import { formatBDT, formatDateTime } from '../../utils/formatters';

export default function VendorDashboard() {
  const navigate = useNavigate();
  const { tenders, bids, purchaseOrders, suppliers, dataLoading } = useApp();
  const { currentUser } = useAuth();
  const isInitialLoad = dataLoading && tenders.length === 0 && bids.length === 0 && purchaseOrders.length === 0;

  const mySupplier = suppliers[0] || null;
  const availableTenders = tenders.filter((t) => t.status === 'Published');
  const activeBidTenderIds = new Set(
    bids.filter((b) => b.status !== 'Withdrawn').map((b) => b.tenderId)
  );
  const underEvalBids = bids.filter(
    (b) => b.status === 'Under Evaluation' || b.status === 'Submitted'
  );
  const awardedPosValue = purchaseOrders.reduce((sum, po) => sum + (po.totalAmount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Welcome back, {currentUser?.name}
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
              Verified Vendor Portal
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Authorized Representative for{' '}
            <strong className="text-slate-800">{mySupplier?.name || currentUser?.organization}</strong> •
            Browse published tenders, submit sealed bids, and track awarded purchase orders.
          </p>
        </div>

        <button
          onClick={() => navigate('/vendor/tenders')}
          className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm shadow-teal-600/20 flex items-center gap-2 cursor-pointer self-start md:self-auto"
        >
          <Gavel className="w-4 h-4" />
          <span>Explore Open Tenders</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {isInitialLoad ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          <>
            <StatCard
              title="Open Tenders"
              value={availableTenders.length}
              comparison="Accepting sealed bids"
              trendPositive={true}
              icon={Gavel}
              accentColor="teal"
              subtext="Published in Supabase"
            />
            <StatCard
              title="My Submitted Bids"
              value={bids.length}
              comparison={`${underEvalBids.length} active/evaluating`}
              trendPositive={true}
              icon={Send}
              accentColor="blue"
              subtext="Double-blind sealed"
            />
            <StatCard
              title="Awarded Orders"
              value={purchaseOrders.length}
              comparison={formatBDT(awardedPosValue, true)}
              trendPositive={true}
              icon={Award}
              accentColor="emerald"
              subtext="Your company POs"
            />
            <StatCard
              title="Vendor Standing"
              value={mySupplier?.qualityScore || '—'}
              comparison={mySupplier?.status || 'Active'}
              trendPositive={true}
              icon={ShieldCheck}
              accentColor="indigo"
              subtext={
                mySupplier?.onTimeDelivery && mySupplier.onTimeDelivery !== '—'
                  ? `${mySupplier.onTimeDelivery} on-time`
                  : 'No completed orders yet'
              }
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Open Tenders */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Available Tenders for Bidding</h3>
                <p className="text-xs text-slate-500 mt-0.5">Published tenders open for sealed proposals</p>
              </div>
              <button
                onClick={() => navigate('/vendor/tenders')}
                className="text-xs font-semibold text-teal-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View all ({availableTenders.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {availableTenders.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No open tenders currently accepting bids.
                </div>
              ) : (
                availableTenders.slice(0, 3).map((t) => {
                  const alreadyBid = activeBidTenderIds.has(t.id);
                  return (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-teal-300 transition-all space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          {t.code}
                        </span>
                        <span className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Deadline: {t.submissionDeadline}
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-slate-900">{t.title}</h4>
                      <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">{t.description}</p>

                      <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-slate-800">Ceiling: {t.budgetFormatted}</span>
                        {alreadyBid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Bid Submitted
                          </span>
                        ) : (
                          <button
                            onClick={() => navigate(`/vendor/tenders/${t.id}/submit-bid`)}
                            className="px-3 py-1 rounded-md text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
                          >
                            Submit Bid →
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Own Bids */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">My Registered Sealed Bids</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Strictly scoped to {mySupplier?.name || currentUser?.organization}
                </p>
              </div>
              <button
                onClick={() => navigate('/vendor/my-bids')}
                className="text-xs font-semibold text-teal-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View My Bids</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {bids.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No bids submitted yet. Explore available tenders to participate.
                </div>
              ) : (
                bids.slice(0, 3).map((bid) => (
                  <div
                    key={bid.id}
                    className="p-4 rounded-xl border border-slate-200 bg-white space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-teal-700 text-xs">{bid.code}</span>
                        <span className="text-[10px] bg-slate-100 text-slate-600 font-mono px-2 py-0.5 rounded border border-slate-200">
                          Token: {bid.bidderId}
                        </span>
                      </div>
                      <StatusBadge status={bid.status} />
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 truncate">{bid.tenderTitle}</h4>

                    <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-100">
                      <span>{formatDateTime(bid.submissionDate)}</span>
                      <span className="font-mono font-bold text-slate-900">
                        BDT {bid.totalAmount.toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-center">
            <span className="text-[11px] text-slate-400">
              RLS-Enforced Isolation: Competitor bids and internal evaluation notes are strictly inaccessible.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
