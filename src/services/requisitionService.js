import { supabase } from '../utils/supabase';

function mapRequisition(row) {
  const activeItems = (row.requisition_items || [])
    .filter((i) => i.is_active !== false)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((i) => ({
      id: i.id,
      name: i.name,
      description: i.description || '',
      quantity: Number(i.quantity),
      unit: i.unit || 'Units',
      unitPrice: Number(i.unit_price),
      totalPrice: Number(i.total_price ?? Number(i.quantity) * Number(i.unit_price)),
    }));

  const history = (row.requisition_history || [])
    .slice()
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .map((h) => ({
      id: h.id,
      step: h.step,
      by: h.actor_name,
      date: h.created_at,
      status: h.status,
      note: h.note,
    }));

  return {
    id: row.id,
    code: row.code,
    title: row.title,
    department: row.department,
    requestedById: row.requested_by_id,
    requestedBy: row.requested_by_name,
    requestDate: row.request_date,
    requiredDate: row.required_date,
    priority: row.priority,
    status: row.status,
    justification: row.justification || '',
    preferredSupplierId: row.preferred_supplier_id,
    preferredSupplier: row.preferred_supplier_name || '',
    deliveryLocation: row.delivery_location || '',
    taxRate: Number(row.tax_rate ?? 7.5),
    subtotalAmount: Number(row.subtotal_amount || 0),
    taxAmount: Number(row.tax_amount || 0),
    estimatedAmount: Number(row.estimated_amount || 0),
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    items: activeItems,
    history,
    createdAt: row.created_at,
  };
}

export const requisitionService = {
  async getRequisitions() {
    const { data, error } = await supabase
      .from('requisitions')
      .select(`
        *,
        requisition_items (*),
        requisition_history (*)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(mapRequisition);
  },

  async getRequisitionById(id) {
    const { data, error } = await supabase
      .from('requisitions')
      .select(`
        *,
        requisition_items (*),
        requisition_history (*)
      `)
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data ? mapRequisition(data) : null;
  },

  async saveRequisition(payload) {
    const normalizedItems = (payload.items || []).map((itm) => ({
      name: itm.name,
      description: itm.description || '',
      quantity: Number(itm.quantity),
      unit: itm.unit || 'Units',
      unit_price: Number(itm.unitPrice ?? itm.unit_price ?? 0),
    }));

    const { data, error } = await supabase.rpc('submit_requisition_with_approval', {
      p_requisition_id: payload.id || null,
      p_title: payload.title,
      p_department: payload.department,
      p_required_date: payload.requiredDate || null,
      p_priority: payload.priority || 'Medium',
      p_justification: payload.justification || '',
      p_preferred_supplier_id: payload.preferredSupplierId || null,
      p_preferred_supplier_name: payload.preferredSupplier || null,
      p_delivery_location: payload.deliveryLocation || '',
      p_tax_rate: Number(payload.taxRate ?? 7.5),
      p_status: payload.status || 'Pending',
      p_items: normalizedItems,
      p_attachments: payload.attachments || [],
    });

    if (error) throw error;
    return data;
  },

  async cancelRequisition(id) {
    const { error } = await supabase.rpc('cancel_requisition', {
      p_requisition_id: id,
    });

    if (error) throw error;
    return true;
  },

  async deleteRequisition(id) {
    const { error } = await supabase.from('requisitions').delete().eq('id', id);
    if (error) throw error;
    return true;
  },
};
