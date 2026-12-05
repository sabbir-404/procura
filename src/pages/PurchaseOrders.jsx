import React, { useState, useMemo } from 'react';
import {
  PlusCircle,
  Search,
  Filter,
  Eye,
  Printer,
  Download,
  CheckCircle2,
  Clock,
  Truck,
  Layers,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import SummaryCard from '../components/SummaryCard';
import Modal from '../components/Modal';
import { TableSkeleton } from '../components/MotionPrimitives';
import { exportToCsv, printDocument, formatBDT } from '../utils/formatters';

export default function PurchaseOrders() {
  const {
    purchaseOrders,
    suppliers,
    requisitions,
    addPurchaseOrder,
    updatePurchaseOrderStatus,
    deletePurchaseOrder,
    dataLoading,
    addToast,
  } = useApp();
  const { currentRole } = useAuth();
  const isAdmin = currentRole === 'admin';
  const canManage = isAdmin || currentRole === 'procurement_officer';

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [selectedPO, setSelectedPO] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Fulfillment update state inside detail modal
  const [nextOrderStatus, setNextOrderStatus] = useState('Processing');
  const [nextPaymentStatus, setNextPaymentStatus] = useState('Unpaid');
  const [statusNote, setStatusNote] = useState('');

  const [newPOData, setNewPOData] = useState({
    supplierId: '',
    requisitionId: '',
    department: 'Engineering',
    deliveryDate: '',
    deliveryLocation: '',
    itemName: '',
    quantity: 1,
    unitPrice: 0,
  });

  const itemsPerPage = 6;
  const statuses = ['All', 'Draft', 'Awaiting Approval', 'Issued', 'Processing', 'Shipped', 'Delivered', 'Completed'];
  const departments = [
    'All',
    'Engineering',
    'Information Technology',
    'Facilities & Admin',
    'Operations',
    'Marketing & Comms',
    'Human Resources',
  ];

  const approvedRequisitions = requisitions.filter((r) => r.status === 'Approved');

  const totalCount = purchaseOrders.length;
  const pendingCount = purchaseOrders.filter(
    (p) => p.orderStatus === 'Awaiting Approval' || p.orderStatus === 'Draft'
  ).length;
  const inProgressCount = purchaseOrders.filter((p) =>
    ['Issued', 'Processing', 'Shipped'].includes(p.orderStatus)
  ).length;
  const completedCount = purchaseOrders.filter(
    (p) => p.orderStatus === 'Delivered' || p.orderStatus === 'Completed'
  ).length;

  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter((po) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        po.code.toLowerCase().includes(q) ||
        po.supplier.toLowerCase().includes(q) ||
        (po.trackingNumber && po.trackingNumber.toLowerCase().includes(q));
      const matchesStatus =
        statusFilter === 'All' ? true : po.orderStatus.toLowerCase() === statusFilter.toLowerCase();
      const matchesDept =
        deptFilter === 'All' ? true : po.department.toLowerCase() === deptFilter.toLowerCase();
      return matchesSearch && matchesStatus && matchesDept;
    });
  }, [purchaseOrders, searchTerm, statusFilter, deptFilter]);

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const openDetailModal = (po) => {
    setSelectedPO(po);
    setNextOrderStatus(po.orderStatus);
    setNextPaymentStatus(po.paymentStatus);
    setStatusNote('');
  };

  const handleLinkRequisition = (reqId) => {
    const req = approvedRequisitions.find((r) => r.id === reqId);
    if (!req) {
      setNewPOData((prev) => ({ ...prev, requisitionId: '' }));
      return;
    }
    const firstItem = req.items?.[0];
    setNewPOData((prev) => ({
      ...prev,
      requisitionId: req.id,
      supplierId: req.preferredSupplierId || prev.supplierId || suppliers[0]?.id || '',
      department: req.department,
      deliveryDate: req.requiredDate || prev.deliveryDate,
      deliveryLocation: req.deliveryLocation || prev.deliveryLocation,
      itemName: firstItem?.name || req.title,
      quantity: firstItem?.quantity || 1,
      unitPrice: firstItem?.unitPrice || req.estimatedAmount,
    }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const targetSupplierId = newPOData.supplierId || suppliers[0]?.id;
    if (!targetSupplierId || !newPOData.deliveryDate || !newPOData.itemName.trim()) {
      addToast('Please select a supplier, delivery deadline, and item description.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await addPurchaseOrder({
        supplierId: targetSupplierId,
        requisitionId: newPOData.requisitionId || null,
        department: newPOData.department,
        deliveryDate: newPOData.deliveryDate,
        deliveryLocation: newPOData.deliveryLocation,
        items: [
          {
            name: newPOData.itemName,
            quantity: Number(newPOData.quantity),
            unitPrice: Number(newPOData.unitPrice),
          },
        ],
      });
      setShowCreateModal(false);
    } catch (err) {
      addToast(err.message || 'Failed to create Purchase Order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateFulfillment = async (e) => {
    e.preventDefault();
    if (!selectedPO) return;
    setSubmitting(true);
    try {
      await updatePurchaseOrderStatus(selectedPO.id, nextOrderStatus, nextPaymentStatus, statusNote);
      setSelectedPO(null);
    } catch (err) {
      addToast(err.message || 'Failed to update PO status.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePO = async (po, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Permanently delete Purchase Order ${po.code}?`)) return;
    setSubmitting(true);
    try {
      await deletePurchaseOrder(po.id, po.code);
      if (selectedPO?.id === po.id) setSelectedPO(null);
    } catch (err) {
      addToast(err.message || 'Unable to delete Purchase Order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintPO = (po) => {
    const itemsRows = (po.items || [])
      .map(
        (i) =>
          `<tr><td>${i.name}</td><td class="num">${i.quantity} ${i.unit || ''}</td><td class="num">${formatBDT(
            i.unitPrice
          )}</td><td class="num"><strong>${formatBDT(i.totalPrice)}</strong></td></tr>`
      )
      .join('');

    printDocument(
      `Purchase Order ${po.code}`,
      `<h1>Purchase Order — ${po.code}</h1>
      <p>Official Procurement Commitment • Tracking: ${po.trackingNumber || 'Pending'}</p>
      <div class="meta">
        <div><span class="meta-label">Supplier</span><span class="meta-val">${po.supplier}</span></div>
        <div><span class="meta-label">Department</span><span class="meta-val">${po.department}</span></div>
        <div><span class="meta-label">Order / Delivery Date</span><span class="meta-val">${po.orderDate} → ${po.deliveryDate || 'TBD'}</span></div>
        <div><span class="meta-label">Delivery Location</span><span class="meta-val">${po.deliveryLocation}</span></div>
        <div><span class="meta-label">Order Status</span><span class="meta-val">${po.orderStatus}</span></div>
        <div><span class="meta-label">Payment Status</span><span class="meta-val">${po.paymentStatus}</span></div>
      </div>
      <h2>Contracted Line Items</h2>
      <table>
        <thead><tr><th>Item Description</th><th class="num">Qty</th><th class="num">Unit Price</th><th class="num">Total</th></tr></thead>
        <tbody>${itemsRows}</tbody>
        <tfoot><tr><td colspan="3" class="num"><strong>Grand Total</strong></td><td class="num"><strong>${formatBDT(
          po.totalAmount
        )}</strong></td></tr></tfoot>
      </table>`
    );
  };

  const handleExportCsv = () => {
    exportToCsv(
      `procura-purchase-orders-${new Date().toISOString().split('T')[0]}.csv`,
      ['PO Code', 'Supplier', 'Order Date', 'Delivery Date', 'Department', 'Total (BDT)', 'Payment', 'Status', 'Tracking'],
      filteredOrders.map((po) => [
        po.code,
        po.supplier,
        po.orderDate,
        po.deliveryDate,
        po.department,
        po.totalAmount,
        po.paymentStatus,
        po.orderStatus,
        po.trackingNumber,
      ])
    );
    addToast(`Exported ${filteredOrders.length} purchase order(s) to CSV.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {currentRole === 'vendor' ? 'My Awarded Purchase Orders' : 'Purchase Orders'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {currentRole === 'vendor'
              ? 'Official binding orders awarded to your company (RLS-scoped to your vendor entity).'
              : 'Authoritative corporate purchase commitments, fulfillment tracking, and printable POs.'}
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
              onClick={() => {
                setNewPOData({
                  supplierId: suppliers[0]?.id || '',
                  requisitionId: '',
                  department: 'Engineering',
                  deliveryDate: '',
                  deliveryLocation: '',
                  itemName: '',
                  quantity: 1,
                  unitPrice: 0,
                });
                setShowCreateModal(true);
              }}
              className="procura-btn-primary"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create Purchase Order</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          label="Total POs"
          value={totalCount}
          subtitle="Binding order registry"
          icon={Layers}
          tone="slate"
        />
        <SummaryCard
          label="Pending"
          value={pendingCount}
          subtitle="Draft or awaiting sign-off"
          icon={Clock}
          tone="amber"
        />
        <SummaryCard
          label="In Fulfillment"
          value={inProgressCount}
          subtitle="Issued, processing, shipped"
          icon={Truck}
          tone="blue"
        />
        <SummaryCard
          label="Delivered / Done"
          value={completedCount}
          subtitle="Verified receipts"
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {/* Filters */}
      <div className="procura-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative w-full lg:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search purchase orders"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search by PO code, vendor, tracking..."
            className="procura-input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Filter className="w-3.5 h-3.5" />
            <span>Filter:</span>
          </div>

          <select
            aria-label="Filter purchase orders by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="procura-select flex-1 sm:flex-none min-w-[140px]"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                Status: {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter purchase orders by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="procura-select flex-1 sm:flex-none min-w-[155px]"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                Dept: {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {dataLoading && purchaseOrders.length === 0 ? (
        <TableSkeleton rows={5} cols={8} />
      ) : (
        <div className="procura-card overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-3.5">PO Code</th>
                  <th className="py-3 px-3.5">Supplier</th>
                  <th className="py-3 px-3.5 hidden 2xl:table-cell">Order Date</th>
                  <th className="py-3 px-3.5 hidden xl:table-cell">Est. Delivery</th>
                  <th className="py-3 px-3.5">Department</th>
                  <th className="py-3 px-3.5 text-right">Total Amount</th>
                  <th className="py-3 px-3.5 text-center">Payment</th>
                  <th className="py-3 px-3.5 text-center">Order Status</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedOrders.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-12 px-4 text-center">
                      <div className="flex flex-col items-center gap-2 max-w-sm mx-auto">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                          <Layers className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          {purchaseOrders.length === 0
                            ? 'No purchase orders have been created yet.'
                            : 'No purchase orders match your filters'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {purchaseOrders.length === 0
                            ? currentRole === 'vendor'
                              ? 'Awarded contracts and purchase orders assigned to your organization will appear here.'
                              : 'Issue your first purchase order directly or award a winning bid from Tender Evaluation.'
                            : 'Adjust your search query, status, or department filter.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((po) => (
                    <tr
                      key={po.id}
                      onClick={() => openDetailModal(po)}
                      className="hover:bg-teal-50/30 transition-colors cursor-pointer group"
                    >
                      <td className="py-3 px-3.5 font-mono font-bold text-teal-700 whitespace-nowrap">
                        {po.code}
                      </td>
                      <td className="py-3 px-3.5 font-semibold text-slate-900 group-hover:text-teal-700 max-w-[190px]">
                        <span className="block truncate" title={po.supplier}>
                          {po.supplier}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-slate-500 whitespace-nowrap hidden 2xl:table-cell">
                        {po.orderDate}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600 font-medium whitespace-nowrap hidden xl:table-cell">
                        {po.deliveryDate || '—'}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600 max-w-[130px]">
                        <span className="block truncate" title={po.department}>
                          {po.department}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                        BDT {po.totalAmount.toLocaleString()}
                      </td>
                      <td className="py-3 px-3.5 text-center whitespace-nowrap">
                        <StatusBadge status={po.paymentStatus} />
                      </td>
                      <td className="py-3 px-3.5 text-center whitespace-nowrap">
                        <StatusBadge status={po.orderStatus} />
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(po)}
                            className="procura-icon-btn h-7 w-7"
                            title="Inspect & Update PO"
                            aria-label={`Inspect purchase order ${po.code}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintPO(po)}
                            className="procura-icon-btn h-7 w-7"
                            title="Print Official PO"
                            aria-label={`Print purchase order ${po.code}`}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={(e) => handleDeletePO(po, e)}
                              className="procura-icon-btn h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-40"
                              title="Delete Purchase Order (Admin)"
                              aria-label={`Delete purchase order ${po.code}`}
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
            {paginatedOrders.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  {purchaseOrders.length === 0
                    ? 'No purchase orders have been created yet.'
                    : 'No purchase orders match your filters'}
                </p>
                <p className="text-xs text-slate-500">
                  {purchaseOrders.length === 0
                    ? 'Awarded contracts and purchase orders will appear here.'
                    : 'Adjust your search query or filters.'}
                </p>
              </div>
            ) : (
              paginatedOrders.map((po) => (
                <div
                  key={po.id}
                  onClick={() => openDetailModal(po)}
                  className="p-4 space-y-2.5 active:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold text-teal-700 block">
                        {po.code}
                      </span>
                      <h4 className="font-semibold text-slate-900 text-sm truncate mt-0.5">
                        {po.supplier}
                      </h4>
                    </div>
                    <StatusBadge status={po.orderStatus} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="truncate">{po.department} · Delivery {po.deliveryDate || '—'}</span>
                    <span className="font-mono font-bold text-slate-900 shrink-0 ml-2">
                      BDT {po.totalAmount.toLocaleString()}
                    </span>
                  </div>
                  <div
                    className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <StatusBadge status={po.paymentStatus} />
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openDetailModal(po)}
                        className="procura-btn-secondary h-8 px-2.5 text-[11px]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintPO(po)}
                        className="procura-icon-btn h-8 w-8"
                        aria-label={`Print ${po.code}`}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing{' '}
              <strong className="text-slate-700">
                {filteredOrders.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
              </strong>{' '}
              to{' '}
              <strong className="text-slate-700">
                {Math.min(filteredOrders.length, currentPage * itemsPerPage)}
              </strong>{' '}
              of <strong className="text-slate-700">{filteredOrders.length}</strong> orders
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-medium text-slate-700">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PO Detail + Fulfillment Update Modal */}
      {selectedPO && (
        <Modal
          isOpen={!!selectedPO}
          onClose={() => setSelectedPO(null)}
          title={`Purchase Order — ${selectedPO.code}`}
          subtitle={`Issued to ${selectedPO.supplier} • Tracking: ${selectedPO.trackingNumber || 'Pending'}`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-5 text-xs text-slate-600">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200 gap-3">
              <div>
                <span className="text-[11px] text-slate-500 uppercase font-bold block">Purchase Order Total</span>
                <span className="text-lg font-bold font-mono text-slate-900">
                  BDT {selectedPO.totalAmount.toLocaleString()}
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Order Date: {selectedPO.orderDate} • Est. Delivery: {selectedPO.deliveryDate || 'TBD'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedPO.orderStatus} />
                <StatusBadge status={selectedPO.paymentStatus} />
                <button
                  onClick={() => handlePrintPO(selectedPO)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Contracted Items
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Item Description</th>
                      <th className="py-2 px-3 text-center">Quantity</th>
                      <th className="py-2 px-3 text-right">Unit Price</th>
                      <th className="py-2 px-3 text-right">Total (BDT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedPO.items || []).map((itm, i) => (
                      <tr key={itm.id || i}>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{itm.name}</td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          {itm.quantity} {itm.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                          BDT {itm.unitPrice?.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          BDT {itm.totalPrice?.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {canManage && (
              <form
                onSubmit={handleUpdateFulfillment}
                className="p-4 rounded-xl bg-teal-50/50 border border-teal-200 space-y-3"
              >
                <div className="font-bold text-teal-900 flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-teal-600" />
                  <span>Update Fulfillment & Payment Milestone</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Order Status</label>
                    <select
                      value={nextOrderStatus}
                      onChange={(e) => setNextOrderStatus(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
                    >
                      {statuses.filter((s) => s !== 'All').map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Payment Status</label>
                    <select
                      value={nextPaymentStatus}
                      onChange={(e) => setNextPaymentStatus(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
                    >
                      <option value="Unpaid">Unpaid</option>
                      <option value="Partial">Partial</option>
                      <option value="Net 30 Pending">Net 30 Pending</option>
                      <option value="Paid">Paid</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Tracking / Receipt Note</label>
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="e.g. Received at warehouse dock"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Status Update</span>
                  </button>
                </div>
              </form>
            )}

            <div>
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
                Order Fulfillment Timeline
              </h4>
              <div className="space-y-2 border-l-2 border-slate-200 pl-4 ml-2">
                {(selectedPO.timeline || []).map((step, idx) => (
                  <div key={idx} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full ring-4 ring-white ${
                        step.completed ? 'bg-teal-500' : 'bg-slate-300'
                      }`}
                    />
                    <div className="flex items-center justify-between">
                      <span className={`font-semibold ${step.completed ? 'text-slate-800' : 'text-slate-400'}`}>
                        {step.status}
                      </span>
                      <span className="text-[11px] text-slate-500">{step.date}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Create PO Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Generate New Purchase Order"
        subtitle="Create a binding order persisted in Supabase (updates supplier totals atomically)"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
          {approvedRequisitions.length > 0 && (
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Convert from Approved Requisition (Optional)</label>
              <select
                value={newPOData.requisitionId}
                onChange={(e) => handleLinkRequisition(e.target.value)}
                className="w-full px-3 py-2 bg-teal-50/40 border border-teal-200 rounded-lg text-slate-900"
              >
                <option value="">-- Direct PO (Not linked to a requisition) --</option>
                {approvedRequisitions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.title} ({formatBDT(r.estimatedAmount)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Vendor / Supplier *</label>
              {suppliers.length === 0 ? (
                <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px]">
                  No suppliers registered yet. Register a supplier first in the Suppliers Directory.
                </div>
              ) : (
                <select
                  required
                  value={newPOData.supplierId}
                  onChange={(e) => setNewPOData({ ...newPOData, supplierId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Department *</label>
              <select
                value={newPOData.department}
                onChange={(e) => setNewPOData({ ...newPOData, department: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                {departments.filter((d) => d !== 'All').map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Delivery Deadline *</label>
              <input
                type="date"
                required
                value={newPOData.deliveryDate}
                onChange={(e) => setNewPOData({ ...newPOData, deliveryDate: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Destination Location</label>
              <input
                type="text"
                value={newPOData.deliveryLocation}
                onChange={(e) => setNewPOData({ ...newPOData, deliveryLocation: e.target.value })}
                placeholder="Enter destination address"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Item Description *</label>
            <input
              type="text"
              required
              value={newPOData.itemName}
              onChange={(e) => setNewPOData({ ...newPOData, itemName: e.target.value })}
              placeholder="e.g. Dell Precision Workstations"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Quantity</label>
              <input
                type="number"
                min="1"
                value={newPOData.quantity}
                onChange={(e) => setNewPOData({ ...newPOData, quantity: parseInt(e.target.value, 10) || 1 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-center"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Unit Price (BDT)</label>
              <input
                type="number"
                min="1"
                value={newPOData.unitPrice}
                onChange={(e) => setNewPOData({ ...newPOData, unitPrice: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-right"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between font-bold">
            <span className="text-slate-700">Total Purchase Commitment:</span>
            <span className="text-teal-700 font-mono text-sm">
              BDT {(newPOData.quantity * newPOData.unitPrice).toLocaleString()}
            </span>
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
              <span>Issue Purchase Order</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
