import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DollarSign,
  Clock,
  ShoppingBag,
  PlusCircle,
  TrendingUp,
  Sparkles,
  ArrowRight,
  FileText,
  Gavel,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import AiInsightCard from '../components/AiInsightCard';
import { StatCardSkeleton } from '../components/MotionPrimitives';
import { formatBDT, timeAgo } from '../utils/formatters';

export default function Dashboard() {
  const navigate = useNavigate();
  const { metrics, activities, tenders, approvals, purchaseOrders, suppliers, bids, dataLoading } = useApp();
  const { currentUser, currentRole } = useAuth();
  const isInitialLoad =
    dataLoading && purchaseOrders.length === 0 && tenders.length === 0 && suppliers.length === 0;

  // Compute live monthly spend from persisted purchase orders
  const monthlySpendSeries = useMemo(() => {
    const byMonth = {};
    purchaseOrders.forEach((po) => {
      const date = po.orderDate ? new Date(po.orderDate) : new Date();
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      if (!byMonth[key]) {
        byMonth[key] = { key, month: label, spend: 0, budget: 0 };
      }
      byMonth[key].spend += po.totalAmount || 0;
    });

    const sorted = Object.values(byMonth)
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((item) => ({
        ...item,
        budget: Math.round(item.spend * 1.15),
      }));

    return sorted;
  }, [purchaseOrders]);

  // Dynamic data-driven insights from live Supabase records
  const liveInsights = useMemo(() => {
    const items = [];
    const evalTenders = tenders.filter((t) => t.status === 'Under Evaluation');
    if (evalTenders.length > 0) {
      const t = evalTenders[0];
      const tBids = bids.filter((b) => b.tenderId === t.id);
      const lowest = tBids.length ? Math.min(...tBids.map((b) => b.totalAmount)) : null;
      const savings = lowest && t.estimatedBudget > lowest ? t.estimatedBudget - lowest : 0;
      items.push({
        id: 'ins-tender',
        badge: 'Evaluation Ready',
        title: `${t.code} has ${tBids.length} sealed bid(s) ready for decision`,
        description: `${t.title}. Double-blind evaluation scores are active for committee review.`,
        actionText: 'Open Anonymous Evaluation',
        impact: savings > 0 ? `Up to ${formatBDT(savings, true)} under budget` : `${tBids.length} sealed bids`,
        severity: 'success',
        to: `/tenders/${t.id}/evaluation`,
      });
    }

    const pendingApps = approvals.filter((a) => a.status === 'Pending');
    if (pendingApps.length > 0) {
      const totalPendingValue = pendingApps.reduce((s, a) => s + a.amount, 0);
      items.push({
        id: 'ins-approval',
        badge: 'Approval Queue',
        title: `${pendingApps.length} procurement request(s) awaiting sign-off`,
        description: `Total value ${formatBDT(totalPendingValue)} pending authorization across departments.`,
        actionText: currentRole === 'procurement_officer' ? 'Track Requisitions' : 'Review Approvals',
        impact: `${metrics.highPriorityApprovals} high/critical`,
        severity: 'warning',
        to: currentRole === 'procurement_officer' ? '/requisitions' : '/approvals',
      });
    }

    const topSupplier = suppliers.slice().sort((a, b) => b.totalSpendBDT - a.totalSpendBDT)[0];
    if (topSupplier) {
      items.push({
        id: 'ins-supplier',
        badge: 'Supplier Intelligence',
        title: `${topSupplier.name} leads contracted fulfillment (${topSupplier.onTimeDelivery})`,
        description: `${topSupplier.totalOrders} orders totaling ${formatBDT(topSupplier.totalSpendBDT, true)}. Rating ${topSupplier.rating.toFixed(1)}/5.0.`,
        actionText: 'Inspect Supplier Directory',
        impact: `${topSupplier.status} partner`,
        severity: 'info',
        to: '/suppliers',
      });
    }

    return items.slice(0, 3);
  }, [tenders, bids, approvals, suppliers, metrics.highPriorityApprovals, currentRole]);

  // Live pending actions built from real DB records
  const pendingActions = useMemo(() => {
    const list = [];
    approvals
      .filter((a) => a.status === 'Pending')
      .slice(0, 2)
      .forEach((a) => {
        list.push({
          id: a.id,
          type: 'Approval',
          title: `${a.code}: ${a.description}`,
          due: a.priority,
          amount: formatBDT(a.amount),
          link: currentRole === 'procurement_officer' ? '/requisitions' : '/approvals',
        });
      });

    tenders
      .filter((t) => t.status === 'Under Evaluation' || t.status === 'Published')
      .slice(0, 2)
      .forEach((t) => {
        list.push({
          id: t.id,
          type: 'Tender',
          title: `${t.code}: ${t.title}`,
          due: `Due ${t.submissionDeadline}`,
          amount: t.budgetFormatted,
          link: `/tenders/${t.id}/evaluation`,
        });
      });

    return list.slice(0, 4);
  }, [approvals, tenders, currentRole]);

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Welcome back, {currentUser?.name?.split(' ')[0] || 'User'}
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
              {currentUser?.roleLabel}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            {currentRole === 'approver'
              ? 'Live authorization queue, multi-tier sign-offs, and double-blind anonymous tender evaluations synced with Supabase.'
              : 'Live enterprise procurement overview, active tenders, purchase orders, and supplier intelligence synced with Supabase.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => navigate('/tenders')}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Gavel className="w-3.5 h-3.5 text-teal-600" />
            <span>Tenders & Bids ({metrics.activeTenders})</span>
          </button>

          {currentRole !== 'approver' && (
            <button
              onClick={() => navigate('/requisitions/create')}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm shadow-teal-600/20 transition-all flex items-center gap-2 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create Requisition</span>
            </button>
          )}
        </div>
      </div>

      {/* Live KPI Cards */}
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
              title="Total PO Spend"
              value={metrics.totalSpend}
              comparison={`${purchaseOrders.length} total POs`}
              trendPositive={true}
              icon={DollarSign}
              accentColor="teal"
              subtext="Live database sum"
            />
            <StatCard
              title="Pending Approvals"
              value={metrics.pendingApprovals}
              comparison={`${metrics.highPriorityApprovals} high/critical`}
              trendPositive={metrics.pendingApprovals === 0}
              icon={Clock}
              accentColor="amber"
              subtext="Awaiting sign-off"
            />
            <StatCard
              title="Active Tenders & POs"
              value={`${metrics.activeTenders} TND / ${metrics.activePOs} PO`}
              comparison={`${metrics.activeSuppliers} active vendors`}
              trendPositive={true}
              icon={ShoppingBag}
              accentColor="blue"
              subtext="Live pipeline"
            />
            <StatCard
              title="Identified Bid Savings"
              value={metrics.costSavings}
              comparison={`${metrics.supplierPerformanceScore} avg SLA`}
              trendPositive={true}
              icon={TrendingUp}
              accentColor="emerald"
              subtext="Vs tender budgets"
            />
          </>
        )}
      </div>

      {/* Spending Trend & Live Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Purchase Order Spend Trajectory</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Aggregated monthly PO commitments vs 115% budget envelope from live Supabase records
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-600" />
                PO Spend
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" />
                Target Ceiling
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            {monthlySpendSeries.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4">
                <TrendingUp className="w-6 h-6 text-slate-300" />
                <p className="text-xs font-semibold text-slate-700">No purchase order spend recorded yet</p>
                <p className="text-[11px] text-slate-500 max-w-xs">
                  Monthly spend trajectories will populate automatically as purchase orders are issued in Supabase.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySpendSeries} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatBDT(v, true)}
                  />
                  <Tooltip formatter={(val) => [formatBDT(val), '']} />
                  <Area
                    type="monotone"
                    dataKey="spend"
                    name="Actual PO Spend"
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#spendGradient)"
                  />
                  <Area
                    type="monotone"
                    dataKey="budget"
                    name="Budget Envelope"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-200/70">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Procurement Intelligence</h3>
                <span className="text-[10px] text-slate-500">Derived from live records</span>
              </div>
            </div>
            <span className="text-[10px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
              {liveInsights.length} active
            </span>
          </div>

          <div className="space-y-3 flex-1">
            {liveInsights.length === 0 ? (
              <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-5">
                <Sparkles className="w-5 h-5 text-teal-500/70" />
                <p className="text-xs font-semibold text-slate-700">Ready for live intelligence</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Register suppliers, publish tenders, or submit requisitions to generate automated spend and SLA insights.
                </p>
              </div>
            ) : (
              liveInsights.map((insight) => (
                <AiInsightCard
                  key={insight.id}
                  badge={insight.badge}
                  title={insight.title}
                  description={insight.description}
                  actionText={insight.actionText}
                  impact={insight.impact}
                  severity={insight.severity}
                  onAction={() => navigate(insight.to)}
                />
              ))
            )}
          </div>
        </div>
      </div>

      {/* Live Recent Activities & Pending Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent Procurement Activity</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time audit feed of requisitions, approvals, sealed bids, and purchase orders
              </p>
            </div>
            <button
              onClick={() => navigate('/requisitions')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 flex items-center gap-1 cursor-pointer"
            >
              <span>View requisitions</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {activities.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No recent activities yet.</div>
            ) : (
              activities.slice(0, 6).map((act) => (
                <div
                  key={act.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                      <FileText className="w-4 h-4 text-slate-600" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 block leading-tight truncate">
                        {act.title}
                      </span>
                      <span className="text-[11px] text-slate-500 block truncate">
                        by <strong className="text-slate-700 font-medium">{act.user}</strong> • {act.department} •{' '}
                        {timeAgo(act.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-semibold text-slate-800 font-mono text-[11px] hidden sm:inline">
                      {act.amount}
                    </span>
                    <StatusBadge status={act.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Action Queue</h3>
                <p className="text-xs text-slate-500 mt-0.5">Live items requiring attention</p>
              </div>
              <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                {pendingActions.length} Open
              </span>
            </div>

            <div className="space-y-2.5">
              {pendingActions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  All approvals and tenders are up to date.
                </div>
              ) : (
                pendingActions.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => navigate(task.link)}
                    className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-teal-300 hover:shadow-xs transition-all cursor-pointer group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200/60">
                        {task.type}
                      </span>
                      <span className="text-[10px] font-semibold text-rose-600">{task.due}</span>
                    </div>
                    <h4 className="mt-1.5 text-xs font-semibold text-slate-900 group-hover:text-teal-700 transition-colors line-clamp-2">
                      {task.title}
                    </h4>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-mono text-slate-700 font-medium">{task.amount}</span>
                      <span className="inline-flex items-center gap-1 text-teal-600 font-medium">
                        Review <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {currentRole !== 'procurement_officer' && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">Synced with Supabase</span>
              <button
                onClick={() => navigate('/approvals')}
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                Open Approval Center
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
