import { supabase } from '../utils/supabase';

function mapApproval(row) {
  const reqItems = (row.requisitions?.requisition_items || [])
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

  const steps = (row.approval_steps || [])
    .slice()
    .sort((a, b) => (a.step_order || 0) - (b.step_order || 0))
    .map((s) => ({
      id: s.id,
      stepOrder: s.step_order,
      role: s.role_title,
      name: s.assignee_name,
      status: s.status,
      comment: s.comment || '',
      date: s.acted_at || 'Awaiting Action',
    }));

  return {
    id: row.id,
    code: row.code,
    requisitionId: row.requisition_id,
    requisitionCode: row.requisitions?.code || '—',
    description: row.description,
    requestedBy: row.requested_by_name,
    department: row.department,
    amount: Number(row.amount || 0),
    submittedDate: row.submitted_date,
    priority: row.priority,
    status: row.status,
    justification: row.justification || '',
    attachments: Array.isArray(row.attachments)
      ? row.attachments
      : Array.isArray(row.requisitions?.attachments)
      ? row.requisitions.attachments
      : [],
    items: reqItems,
    approvalChain: steps,
    createdAt: row.created_at,
  };
}

export const approvalService = {
  async getApprovals() {
    const { data, error } = await supabase
      .from('approvals')
      .select(`
        *,
        approval_steps (*),
        requisitions (
          id,
          code,
          attachments,
          requisition_items (*)
        )
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(mapApproval);
  },

  async processDecision(approvalId, decision, comment = '') {
    const { data, error } = await supabase.rpc('process_approval_decision', {
      p_approval_id: approvalId,
      p_decision: decision,
      p_comment: comment,
    });
    if (error) throw error;
    return data;
  },
};
