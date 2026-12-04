import { supabase } from '../utils/supabase';

function mapPO(row) {
  const items = (row.purchase_order_items || [])
    .slice()
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((itm) => ({
      id: itm.id,
      name: itm.name,
      description: itm.description || '',
      quantity: Number(itm.quantity),
      unit: itm.unit || 'Units',
      unitPrice: Number(itm.unit_price),
      totalPrice: Number(itm.total_price ?? Number(itm.quantity) * Number(itm.unit_price)),
    }));

  return {
    id: row.id,
    code: row.code,
    requisitionId: row.requisition_id,
    tenderId: row.tender_id,
    bidId: row.bid_id,
    supplierId: row.supplier_id,
    supplier: row.supplier_name,
    department: row.department,
    orderDate: row.order_date,
    deliveryDate: row.delivery_date,
    deliveryLocation: row.delivery_location || '',
    totalAmount: Number(row.total_amount || 0),
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    trackingNumber: row.tracking_number || '',
    notes: row.notes || '',
    timeline: Array.isArray(row.timeline) ? row.timeline : [],
    items,
    createdAt: row.created_at,
  };
}

export const purchaseOrderService = {
  async getPurchaseOrders() {
    const { data, error } = await supabase
      .from('purchase_orders')
      .select(`
        *,
        purchase_order_items (*)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(mapPO);
  },

  async createPO(payload) {
    const normalizedItems = (payload.items || []).map((itm) => ({
      name: itm.name,
      description: itm.description || '',
      quantity: Number(itm.quantity ?? itm.qty ?? 1),
      unit: itm.unit || 'Units',
      unit_price: Number(itm.unitPrice ?? itm.unit_price ?? 0),
    }));

    const { data, error } = await supabase.rpc('create_purchase_order', {
      p_supplier_id: payload.supplierId,
      p_department: payload.department,
      p_delivery_date: payload.deliveryDate || null,
      p_delivery_location: payload.deliveryLocation || '',
      p_requisition_id: payload.requisitionId || null,
      p_notes: payload.notes || '',
      p_items: normalizedItems,
    });

    if (error) throw error;
    return data;
  },

  async updatePOStatus(poId, orderStatus, paymentStatus = null, note = '') {
    const { data, error } = await supabase.rpc('update_purchase_order_status', {
      p_po_id: poId,
      p_order_status: orderStatus,
      p_payment_status: paymentStatus,
      p_note: note,
    });
    if (error) throw error;
    return data;
  },

  async deletePO(poId) {
    const { error } = await supabase.from('purchase_orders').delete().eq('id', poId);
    if (error) throw error;
    return true;
  },
};
