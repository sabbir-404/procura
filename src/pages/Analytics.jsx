import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  DollarSign,
  Clock,
  Award,
  Filter,
  Calendar,
  Download,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import StatCard from '../components/StatCard';
import { StatCardSkeleton } from '../components/MotionPrimitives';
import { useApp } from '../context/AppContext';
import { formatBDT, exportToCsv } from '../utils/formatters';

const PALETTE = ['#0d9488', '#3b82f6', '#6366f1', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6'];

export default function Analytics() {
  const { metrics, purchaseOrders, requisitions, suppliers, tenders, bids, dataLoading, addToast } = useApp();
  const isInitialLoad =
    dataLoading && purchaseOrders.length === 0 && requisitions.length === 0 && tenders.length === 0;

  const [dateRange, setDateRange] = useState('All Time');
  const [selectedDepartment, setSelectedDepartment] = useState('All');

  const departments = useMemo(() => {
    const set = new Set(['All']);
    purchaseOrders.forEach((po) => po.department && set.add(po.department));
    requisitions.forEach((r) => r.department && set.add(r.department));
    return Array.from(set);
  }, [purchaseOrders, requisitions]);

  const filteredPOs = useMemo(() => {
    const now = Date.now();
    const cutoffDays =
      dateRange === 'Last 30 Days' ? 30 : dateRange === 'Last 90 Days' ? 90 : dateRange === 'Last 180 Days' ? 180 : null;

    return purchaseOrders.filter((po) => {
      if (selectedDepartment !== 'All' && po.department !== selectedDepartment) return false;
      if (cutoffDays && po.orderDate) {
        const diffDays = (now - new Date(po.orderDate).getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > cutoffDays) return false;
      }
      return true;
    });
  }, [purchaseOrders, dateRange, selectedDepartment]);

  const monthlySpendData = useMemo(() => {
    const map = {};
    filteredPOs.forEach((po) => {
      const d = po.orderDate ? new Date(po.orderDate) : new Date();
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      if (!map[key]) map[key] = { key, month: label, spend: 0, budget: 0 };
      map[key].spend += po.totalAmount || 0;
    });
    return Object.values(map)
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((m) => ({ ...m, budget: Math.round(m.spend * 1.15) }));
  }, [filteredPOs]);

  const spendByDepartment = useMemo(() => {
    const map = {};
    let total = 0;
    filteredPOs.forEach((po) => {
      const dept = po.department || 'Unassigned';
      map[dept] = (map[dept] || 0) + (po.totalAmount || 0);
      total += po.totalAmount || 0;
    });
    return Object.entries(map)
      .map(([name, value], idx) => ({
        name,
        value,
        percentage: total > 0 ? Math.round((value / total) * 100) : 0,
        color: PALETTE[idx % PALETTE.length],
      }))
      .sort((a, b) => b.value - a.value);
  }, [filteredPOs]);

  const topSuppliersData = useMemo(() => {
    const map = {};
    filteredPOs.forEach((po) => {
      map[po.supplier] = (map[po.supplier] || 0) + (po.totalAmount || 0);
    });
    return Object.entries(map)
      .map(([name, spend]) => ({ name, spend }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 6);
  }, [filteredPOs]);

  const requisitionStatusData = useMemo(() => {
    const counts = {};
    requisitions.forEach((r) => {
      if (selectedDepartment !== 'All' && r.department !== selectedDepartment) return;
      counts[r.status] = (counts[r.status] || 0) + 1;
    });
    return Object.entries(counts).map(([status, count], idx) => ({
      status,
      count,
      color: PALETTE[idx % PALETTE.length],
    }));
  }, [requisitions, selectedDepartment]);

  const tenderSavingsData = useMemo(() => {
    return tenders
      .filter((t) => bids.some((b) => b.tenderId === t.id))
      .map((t) => {
        const tBids = bids.filter((b) => b.tenderId === t.id);
        const bestBid = Math.min(...tBids.map((b) => b.totalAmount));
        return {
          code: t.code,
          budget: t.estimatedBudget,
          bestBid,
          savings: Math.max(0, t.estimatedBudget - bestBid),
        };
      });
  }, [tenders, bids]);

  const filteredTotalSpend = filteredPOs.reduce((s, po) => s + (po.totalAmount || 0), 0);

  const handleExportReport = () => {
    exportToCsv(
      `procura-analytics-report-${new Date().toISOString().split('T')[0]}.csv`,
      ['PO Code', 'Supplier', 'Department', 'Order Date', 'Amount (BDT)', 'Order Status', 'Payment Status'],
      filteredPOs.map((po) => [
        po.code,
        po.supplier,
        po.department,
        po.orderDate,
        po.totalAmount,
        po.orderStatus,
        po.paymentStatus,
      ])
    );
    addToast('Analytics report exported as CSV.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Procurement Analytics & Reporting
            </h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              Live Supabase Queries
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time spend aggregation, vendor concentration, requisition pipeline, and tender bid savings.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center gap-1.5 px-2 text-xs text-slate-500">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="All Time">All Time</option>
                <option value="Last 30 Days">Last 30 Days</option>
                <option value="Last 90 Days">Last 90 Days</option>
                <option value="Last 180 Days">Last 180 Days</option>
              </select>
            </div>
            <div className="h-4 w-[1px] bg-slate-200" />
            <div className="flex items-center gap-1.5 px-2 text-xs text-slate-500">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Departments' : d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleExportReport}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Report</span>
          </button>
        </div>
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
              title="Filtered PO Spend"
              value={formatBDT(filteredTotalSpend, true)}
              comparison={`${filteredPOs.length} order(s)`}
              trendPositive={true}
              icon={DollarSign}
              accentColor="teal"
              subtext={dateRange}
            />
            <StatCard
              title="Identified Bid Savings"
              value={metrics.costSavings}
              comparison={`${tenders.length} tenders`}
              trendPositive={true}
              icon={TrendingUp}
              accentColor="emerald"
              subtext="Best bid vs budget"
            />
            <StatCard
              title="Pending Approvals"
              value={metrics.pendingApprovals}
              comparison={`${requisitions.length} requisitions`}
              trendPositive={metrics.pendingApprovals === 0}
              icon={Clock}
              accentColor="blue"
              subtext="Live workflow"
            />
            <StatCard
              title="Avg Vendor On-Time"
              value={metrics.supplierPerformanceScore}
              comparison={`${suppliers.length} suppliers`}
              trendPositive={true}
              icon={Award}
              accentColor="indigo"
              subtext="Directory SLA"
            />
          </>
        )}
      </div>

      {/* Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-1">1. Monthly Purchase Order Spend</h3>
          <p className="text-xs text-slate-500 mb-4">Live spend distribution across order dates</p>
          <div className="h-64 w-full">
            {monthlySpendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No purchase orders in selected filter range.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySpendData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="analyticsGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => formatBDT(v, true)} />
                  <Tooltip formatter={(val) => [formatBDT(val), '']} />
                  <Area type="monotone" dataKey="spend" name="PO Spend" stroke="#0d9488" strokeWidth={2.5} fill="url(#analyticsGradient)" />
                  <Area type="monotone" dataKey="budget" name="Target Envelope" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="4 4" fill="none" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">2. Spend by Department</h3>
            <p className="text-xs text-slate-500 mt-0.5">Live PO allocation by division</p>
          </div>

          <div className="h-52 w-full relative">
            {spendByDepartment.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                No department spend recorded yet.
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={spendByDepartment} cx="50%" cy="50%" innerRadius={52} outerRadius={76} paddingAngle={3} dataKey="value">
                      {spendByDepartment.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => [formatBDT(val), 'Department Spend']} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Total</span>
                  <span className="text-xs font-bold font-mono text-slate-800">{formatBDT(filteredTotalSpend, true)}</span>
                </div>
              </>
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
            {spendByDepartment.map((dept, i) => (
              <div key={i} className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2 truncate">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: dept.color }} />
                  <span className="text-slate-700 font-medium truncate">{dept.name}</span>
                </div>
                <span className="font-bold text-slate-800 font-mono">{dept.percentage}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">3. Top Suppliers by PO Spend</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Cumulative order value</p>
          <div className="h-60 w-full">
            {topSuppliersData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                No supplier spend recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={topSuppliersData} margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                  <XAxis type="number" stroke="#94a3b8" fontSize={10} tickFormatter={(v) => formatBDT(v, true)} />
                  <YAxis type="category" dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} width={110} />
                  <Tooltip formatter={(val) => [formatBDT(val), 'Spend']} />
                  <Bar dataKey="spend" fill="#0d9488" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">4. Requisition Status Distribution</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Live count by workflow stage</p>
          <div className="h-60 w-full">
            {requisitionStatusData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                No requisitions submitted yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={requisitionStatusData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="status" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {requisitionStatusData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900">5. Tender Budget vs Best Bid</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Competitive bidding savings per tender</p>
          <div className="h-60 w-full">
            {tenderSavingsData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                No sealed bids received on tenders yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tenderSavingsData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="code" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} tickFormatter={(v) => formatBDT(v, true)} />
                  <Tooltip formatter={(val) => [formatBDT(val), '']} />
                  <Bar dataKey="budget" name="Budget Ceiling" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="bestBid" name="Best Sealed Bid" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
