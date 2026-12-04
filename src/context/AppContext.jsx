import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './AuthContext';
import { organizationService } from '../services/organizationService';
import { requisitionService } from '../services/requisitionService';
import { tenderService } from '../services/tenderService';
import { bidService } from '../services/bidService';
import { supplierService } from '../services/supplierService';
import { purchaseOrderService } from '../services/purchaseOrderService';
import { approvalService } from '../services/approvalService';
import { notificationService } from '../services/notificationService';
import { activityService } from '../services/activityService';
import { formatBDT } from '../utils/formatters';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { currentUser, currentRole, isAuthenticated, authLoading } = useAuth();

  const [organization, setOrganization] = useState(null);
  const [requisitions, setRequisitions] = useState([]);
  const [tenders, setTenders] = useState([]);
  const [bids, setBids] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [clarifications, setClarifications] = useState([]);
  const [activities, setActivities] = useState([]);

  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState(null);
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = 'success') => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => removeToast(id), 4500);
    },
    [removeToast]
  );

  const clearState = useCallback(() => {
    setOrganization(null);
    setRequisitions([]);
    setTenders([]);
    setBids([]);
    setSuppliers([]);
    setPurchaseOrders([]);
    setApprovals([]);
    setNotifications([]);
    setAuditLogs([]);
    setClarifications([]);
    setActivities([]);
  }, []);

  const refreshAll = useCallback(async () => {
    if (!isAuthenticated || !currentUser || !currentRole) {
      clearState();
      return;
    }

    setDataLoading(true);
    setDataError(null);

    try {
      const isVendor = currentRole === 'vendor';

      if (isVendor) {
        const [org, tnds, ownBids, ownPos, ownSups, notifs, clars, acts] = await Promise.all([
          organizationService.getOrganization(),
          tenderService.getTenders(),
          bidService.getMyVendorBids(),
          purchaseOrderService.getPurchaseOrders(),
          supplierService.getSuppliers(),
          notificationService.getNotifications(currentUser.id),
          bidService.getMyClarifications(),
          activityService.getRecentActivities(15),
        ]);

        setOrganization(org);
        setTenders(tnds);
        setBids(ownBids);
        setPurchaseOrders(ownPos);
        setSuppliers(ownSups);
        setNotifications(notifs);
        setClarifications(clars);
        setActivities(acts);
        setRequisitions([]);
        setApprovals([]);
        setAuditLogs([]);
      } else {
        const [org, reqs, tnds, evalBids, sups, pos, apps, notifs, logs, clars, acts] =
          await Promise.all([
            organizationService.getOrganization(),
            requisitionService.getRequisitions(),
            tenderService.getTenders(),
            tenderService.getEvaluationBids(),
            supplierService.getSuppliers(),
            purchaseOrderService.getPurchaseOrders(),
            approvalService.getApprovals(),
            notificationService.getNotifications(currentUser.id),
            tenderService.getAuditLogs(),
            tenderService.getClarifications(),
            activityService.getRecentActivities(25),
          ]);

        setOrganization(org);
        setRequisitions(reqs);
        setTenders(tnds);
        setBids(evalBids);
        setSuppliers(sups);
        setPurchaseOrders(pos);
        setApprovals(apps);
        setNotifications(notifs);
        setAuditLogs(logs);
        setClarifications(clars);
        setActivities(acts);
      }
    } catch (err) {
      console.error('Failed to synchronize Procura data:', err);
      setDataError(err.message || 'Unable to load procurement data from Supabase.');
    } finally {
      setDataLoading(false);
    }
  }, [isAuthenticated, currentUser, currentRole, clearState]);

  useEffect(() => {
    if (!authLoading) {
      refreshAll();
    }
  }, [authLoading, refreshAll]);

  // Live computed metrics derived from actual Supabase records
  const metrics = useMemo(() => {
    const totalPoSpend = purchaseOrders.reduce((acc, po) => acc + (po.totalAmount || 0), 0);
    const pendingApprovals = approvals.filter((a) => a.status === 'Pending').length;
    const highPriorityApprovals = approvals.filter(
      (a) => a.status === 'Pending' && (a.priority === 'High' || a.priority === 'Critical')
    ).length;
    const activePOs = purchaseOrders.filter((po) =>
      ['Issued', 'Processing', 'Shipped', 'Awaiting Approval'].includes(po.orderStatus)
    ).length;
    const activeSuppliers = suppliers.filter(
      (s) => s.status === 'Active' || s.status === 'Preferred'
    ).length;
    const activeTenders = tenders.filter(
      (t) => t.status === 'Published' || t.status === 'Under Evaluation'
    ).length;

    // Estimate savings across tenders where bids are below estimated budget
    const savingsEstimate = tenders.reduce((sum, t) => {
      const tBids = bids.filter((b) => b.tenderId === t.id && b.totalAmount > 0);
      if (!tBids.length) return sum;
      const winningOrBest =
        tBids.find((b) => b.status === 'Awarded') ||
        tBids.slice().sort((a, b) => a.totalAmount - b.totalAmount)[0];
      const delta = Math.max(0, (t.estimatedBudget || 0) - (winningOrBest?.totalAmount || 0));
      return sum + delta;
    }, 0);

    const ratedSuppliers = suppliers.filter((s) => s.onTimeDeliveryNum != null);
    const avgOnTime =
      ratedSuppliers.length > 0
        ? `${(
            ratedSuppliers.reduce((sum, s) => sum + s.onTimeDeliveryNum, 0) / ratedSuppliers.length
          ).toFixed(1)}%`
        : '—';

    return {
      totalSpend: formatBDT(totalPoSpend, true),
      totalSpendNum: totalPoSpend,
      pendingApprovals,
      highPriorityApprovals,
      activePOs,
      activeSuppliers,
      activeTenders,
      costSavings: formatBDT(savingsEstimate, true),
      costSavingsNum: savingsEstimate,
      supplierPerformanceScore: avgOnTime,
    };
  }, [purchaseOrders, approvals, suppliers, tenders, bids]);

  // --- MUTATION HANDLERS (ALL PERSISTED IN SUPABASE) ---

  const saveRequisition = async (payload) => {
    const result = await requisitionService.saveRequisition(payload);
    await refreshAll();
    addToast(
      payload.status === 'Draft'
        ? `Requisition ${result.code} saved as draft.`
        : `Requisition ${result.code} submitted for approval!`,
      'success'
    );
    return result;
  };

  const cancelRequisition = async (id, code) => {
    await requisitionService.cancelRequisition(id);
    await refreshAll();
    addToast(`Requisition ${code || id} cancelled.`, 'info');
  };

  const deleteRequisition = async (id, code) => {
    await requisitionService.deleteRequisition(id);
    await refreshAll();
    addToast(`Requisition ${code || ''} deleted permanently.`, 'info');
  };

  const addTender = async (payload) => {
    const created = await tenderService.createTender(payload, currentUser);
    await refreshAll();
    addToast(
      created.status === 'Draft'
        ? `Tender ${created.code} saved as draft.`
        : `Tender ${created.code} published for anonymous bidding!`,
      'success'
    );
    return created;
  };

  const updateTenderStatus = async (tenderId, status) => {
    const updated = await tenderService.updateTenderStatus(tenderId, status);
    await refreshAll();
    addToast(`Tender ${updated.code} moved to ${status}.`, 'success');
    return updated;
  };

  const deleteTender = async (tenderId, code) => {
    await tenderService.deleteTender(tenderId);
    await refreshAll();
    addToast(`Tender ${code || ''} deleted permanently.`, 'info');
  };

  const saveBidDraft = async (payload) => {
    const saved = await bidService.saveBidDraft(payload);
    await refreshAll();
    addToast(`Bid draft ${saved.code} saved securely (hidden from evaluators until submitted).`, 'info');
    return saved;
  };

  const submitBid = async (payload) => {
    const created = await bidService.submitBid(payload);
    await refreshAll();
    addToast(`Sealed bid registered! Anonymous Token: ${created.bidder_token}`, 'success');
    return created;
  };

  const withdrawBid = async (bidId) => {
    await bidService.withdrawBid(bidId);
    await refreshAll();
    addToast('Bid withdrawn successfully.', 'info');
  };

  const saveBidEvaluation = async (bidId, evaluationUpdates) => {
    await tenderService.saveBidEvaluation(bidId, evaluationUpdates);
    await refreshAll();
    addToast('Evaluation score and compliance notes saved.', 'success');
  };

  const revealBidderIdentity = async (tenderId, bidderToken, reason) => {
    const result = await tenderService.revealBidderIdentity(tenderId, bidderToken, reason);
    await refreshAll();
    addToast(
      `Identity disclosed for ${bidderToken} (${result.vendor_company}). Audit ${result.audit_code || ''} recorded.`,
      'info'
    );
    return result;
  };

  const awardTenderBid = async (bidId, justification) => {
    const result = await tenderService.awardTenderBid(bidId, justification);
    await refreshAll();
    addToast(
      `Contract awarded to ${result.supplier_name}! Purchase Order ${result.po_code} generated.`,
      'success'
    );
    return result;
  };

  const sendClarification = async (bidId, message) => {
    const id = await tenderService.sendClarification(bidId, message);
    await refreshAll();
    addToast('Clarification request sent to bidder.', 'success');
    return id;
  };

  const respondClarification = async (clarificationId, response) => {
    await bidService.respondToClarification(clarificationId, response);
    await refreshAll();
    addToast('Clarification response submitted.', 'success');
  };

  const addSupplier = async (payload) => {
    const created = await supplierService.createSupplier(payload, currentUser);
    await refreshAll();
    addToast(`Supplier ${created.name} (${created.code}) onboarded!`, 'success');
    return created;
  };

  const updateSupplier = async (id, updates) => {
    const updated = await supplierService.updateSupplier(id, updates);
    await refreshAll();
    addToast(`Supplier ${updated.name} updated.`, 'success');
    return updated;
  };

  const deleteSupplier = async (id, name) => {
    await supplierService.deleteSupplier(id);
    await refreshAll();
    addToast(`Supplier ${name || ''} deleted.`, 'info');
  };

  const addPurchaseOrder = async (payload) => {
    const created = await purchaseOrderService.createPO(payload);
    await refreshAll();
    addToast(`Purchase Order ${created.code} issued!`, 'success');
    return created;
  };

  const updatePurchaseOrderStatus = async (poId, orderStatus, paymentStatus, note) => {
    await purchaseOrderService.updatePOStatus(poId, orderStatus, paymentStatus, note);
    await refreshAll();
    addToast(`Purchase Order updated to ${orderStatus}.`, 'success');
  };

  const deletePurchaseOrder = async (poId, code) => {
    await purchaseOrderService.deletePO(poId);
    await refreshAll();
    addToast(`Purchase Order ${code || ''} deleted.`, 'info');
  };

  const processApproval = async (approvalId, decision, comment) => {
    const res = await approvalService.processDecision(approvalId, decision, comment);
    await refreshAll();
    addToast(`Approval decision saved: ${res.approval_status}`, decision === 'Rejected' ? 'info' : 'success');
    return res;
  };

  const markNotificationRead = async (notificationId) => {
    if (!currentUser?.id) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
    try {
      await notificationService.markAsRead(notificationId, currentUser.id);
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!currentUser?.id) return;
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (!unreadIds.length) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await notificationService.markAllAsRead(unreadIds, currentUser.id);
      addToast('All notifications marked as read.', 'info');
    } catch (err) {
      addToast(err.message || 'Could not update notifications.', 'error');
    }
  };

  const updateOrganizationSettings = async (updates) => {
    if (!organization?.id) throw new Error('Organization record not loaded.');
    const updated = await organizationService.updateOrganization(organization.id, updates);
    setOrganization(updated);
    addToast('Organization & governance settings persisted to database.', 'success');
    return updated;
  };

  return (
    <AppContext.Provider
      value={{
        organization,
        metrics,
        activities,
        requisitions,
        tenders,
        bids,
        suppliers,
        purchaseOrders,
        approvals,
        notifications,
        auditLogs,
        clarifications,
        toasts,
        dataLoading,
        dataError,
        refreshAll,
        addToast,
        removeToast,
        saveRequisition,
        cancelRequisition,
        deleteRequisition,
        addTender,
        updateTenderStatus,
        deleteTender,
        saveBidDraft,
        submitBid,
        withdrawBid,
        saveBidEvaluation,
        revealBidderIdentity,
        awardTenderBid,
        sendClarification,
        respondClarification,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        addPurchaseOrder,
        updatePurchaseOrderStatus,
        deletePurchaseOrder,
        processApproval,
        markNotificationRead,
        markAllNotificationsRead,
        updateOrganizationSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
