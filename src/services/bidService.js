import { supabase } from '../utils/supabase';

function mapVendorBid(row) {
  return {
    id: row.id,
    code: row.code,
    tenderId: row.tender_id,
    tenderCode: row.tender_code,
    tenderTitle: row.tender_title,
    tenderStatus: row.tender_status,
    tenderDeadline: row.tender_deadline,
    bidderId: row.bidder_token,
    supplierId: row.supplier_id,
    vendorCompany: row.vendor_company,
    submissionDate: row.submission_date,
    unitPrice: Number(row.unit_price || 0),
    totalAmount: Number(row.total_amount || 0),
    deliveryDays: Number(row.delivery_days || 0),
    deliveryFormatted: `${row.delivery_days} Business Days`,
    warranty: row.warranty || '',
    paymentTerms: row.payment_terms || '',
    technicalProposalText: row.technical_proposal_text || '',
    itemsProposed: Array.isArray(row.items_proposed) ? row.items_proposed : [],
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    status: row.status,
    financialCompliance: row.financial_compliance || '',
  };
}

export const bidService = {
  async getMyVendorBids() {
    const { data, error } = await supabase.rpc('get_vendor_own_bids');
    if (error) throw error;
    return (data || []).map(mapVendorBid);
  },

  async saveBidDraft(payload) {
    const { data, error } = await supabase.rpc('save_vendor_bid_draft', {
      p_tender_id: payload.tenderId,
      p_unit_price: Number(payload.unitPrice),
      p_delivery_days: Number(payload.deliveryDays),
      p_warranty: payload.warranty || '',
      p_payment_terms: payload.paymentTerms || 'Net 30 Days',
      p_technical_proposal: payload.technicalProposalText || '',
      p_attachments: payload.attachments || [],
    });
    if (error) throw error;
    return data;
  },

  async submitBid(payload) {
    const { data, error } = await supabase.rpc('submit_vendor_bid', {
      p_tender_id: payload.tenderId,
      p_unit_price: Number(payload.unitPrice),
      p_delivery_days: Number(payload.deliveryDays),
      p_warranty: payload.warranty,
      p_payment_terms: payload.paymentTerms,
      p_technical_proposal: payload.technicalProposalText,
      p_attachments: payload.attachments || [],
    });
    if (error) throw error;
    return data;
  },

  async withdrawBid(bidId) {
    const { data, error } = await supabase.rpc('withdraw_vendor_bid', {
      p_bid_id: bidId,
    });
    if (error) throw error;
    return data;
  },

  async getMyClarifications() {
    const { data, error } = await supabase
      .from('bid_clarifications')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async respondToClarification(clarificationId, responseText) {
    const { data, error } = await supabase.rpc('respond_bid_clarification', {
      p_clarification_id: clarificationId,
      p_response: responseText,
    });
    if (error) throw error;
    return data;
  },
};
