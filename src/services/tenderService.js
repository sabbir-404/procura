import { supabase } from '../utils/supabase';

function mapTender(row, bidCountMap = {}) {
  const budget = Number(row.estimated_budget || 0);
  return {
    id: row.id,
    code: row.code,
    requisitionId: row.requisition_id,
    title: row.title,
    category: row.category,
    department: row.department,
    officerId: row.officer_id,
    officer: row.officer_name,
    publicationDate: row.publication_date,
    submissionDeadline: row.submission_deadline,
    estimatedBudget: budget,
    budgetFormatted: `BDT ${budget.toLocaleString()}`,
    quantity: Number(row.quantity || 1),
    unit: row.unit || 'Units',
    deliveryTimeline: row.delivery_timeline || '',
    deliveryLocation: row.delivery_location || '',
    description: row.description || '',
    technicalSpecs: row.technical_specs || '',
    eligibilityCriteria: row.eligibility_criteria || '',
    evaluationCriteria: row.evaluation_criteria || '',
    requiredDocuments: Array.isArray(row.required_documents) ? row.required_documents : [],
    invitedVendorsCount: Number(row.invited_vendors_count || 0),
    receivedBidsCount: Number(bidCountMap[row.id] || 0),
    status: row.status,
    isAnonymous: Boolean(row.is_anonymous),
    awardedBidId: row.awarded_bid_id || null,
    timeline: Array.isArray(row.timeline) ? row.timeline : [],
    createdAt: row.created_at,
  };
}

function mapEvaluationBid(row) {
  return {
    id: row.id,
    code: row.code,
    tenderId: row.tender_id,
    tenderCode: row.tender_code,
    tenderTitle: row.tender_title,
    bidderId: row.bidder_token,
    supplierId: row.supplier_id,
    vendorCompany: row.vendor_company,
    submittedBy: row.submitted_by,
    supplierRating: row.supplier_rating != null ? Number(row.supplier_rating) : null,
    supplierOnTimeDelivery:
      row.supplier_on_time_delivery != null ? Number(row.supplier_on_time_delivery) : null,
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
    technicalCompliance: row.technical_compliance || 'Pending Evaluation',
    financialCompliance: row.financial_compliance || '',
    evaluationScore: Number(row.evaluation_score || 0),
    scoreBreakdown: row.score_breakdown || {},
    evaluatorNotes: row.evaluator_notes || '',
    identityRevealed: Boolean(row.identity_revealed),
    revealJustification: row.reveal_justification || null,
    revealedBy: row.revealed_by_name || null,
    revealTimestamp: row.reveal_timestamp || null,
  };
}

export const tenderService = {
  async getTenders() {
    const [{ data: tenderRows, error: tenderErr }, { data: countRows, error: countErr }] =
      await Promise.all([
        supabase.from('tenders').select('*').order('created_at', { ascending: false }),
        supabase.rpc('get_tender_bid_counts'),
      ]);

    if (tenderErr) throw tenderErr;
    const countMap = {};
    if (!countErr && Array.isArray(countRows)) {
      countRows.forEach((c) => {
        countMap[c.tender_id] = Number(c.bid_count || 0);
      });
    }
    return (tenderRows || []).map((row) => mapTender(row, countMap));
  },

  async createTender(payload, currentUser) {
    const nowDate = new Date().toISOString().split('T')[0];
    const insertRow = {
      title: payload.title.trim(),
      category: payload.category,
      department: payload.department,
      officer_id: currentUser?.id || null,
      officer_name: currentUser?.name || 'Procurement Officer',
      publication_date: nowDate,
      submission_deadline: payload.submissionDeadline,
      estimated_budget: Number(payload.estimatedBudget),
      quantity: Number(payload.quantity || 1),
      unit: payload.unit || 'Units',
      delivery_timeline: payload.deliveryTimeline || '',
      delivery_location: payload.deliveryLocation || '',
      description: payload.description.trim(),
      technical_specs: payload.technicalSpecs.trim(),
      eligibility_criteria: payload.eligibilityCriteria || '',
      evaluation_criteria: payload.evaluationCriteria || '',
      required_documents: payload.requiredDocuments || [],
      invited_vendors_count: Number(payload.invitedVendorsCount || 0),
      status: payload.status || 'Published',
      is_anonymous: true,
      timeline: [
        { step: 'Tender Drafted', date: nowDate, done: true },
        {
          step: payload.status === 'Draft' ? 'Saved as Draft' : 'Tender Published',
          date: nowDate,
          done: payload.status !== 'Draft',
          active: true,
        },
        { step: 'Bid Submissions', date: `Until ${payload.submissionDeadline}`, done: false },
        { step: 'Anonymous Evaluation', date: 'Pending', done: false },
      ],
    };

    const { data, error } = await supabase
      .from('tenders')
      .insert(insertRow)
      .select('*')
      .single();

    if (error) throw error;
    return mapTender(data, {});
  },

  async updateTenderStatus(tenderId, status) {
    const { data, error } = await supabase
      .from('tenders')
      .update({ status })
      .eq('id', tenderId)
      .select('*')
      .single();

    if (error) throw error;
    return mapTender(data, {});
  },

  async deleteTender(tenderId) {
    const { error } = await supabase.from('tenders').delete().eq('id', tenderId);
    if (error) throw error;
    return true;
  },

  async getEvaluationBids(tenderId = null) {
    const { data, error } = await supabase.rpc('get_evaluation_bids', {
      p_tender_id: tenderId,
    });
    if (error) throw error;
    return (data || []).map(mapEvaluationBid);
  },

  async saveBidEvaluation(bidId, { evaluationScore, technicalCompliance, evaluatorNotes, scoreBreakdown }) {
    const { data, error } = await supabase.rpc('evaluate_bid', {
      p_bid_id: bidId,
      p_score: Number(evaluationScore),
      p_technical_compliance: technicalCompliance,
      p_notes: evaluatorNotes,
      p_score_breakdown: scoreBreakdown || null,
    });
    if (error) throw error;
    return data;
  },

  async revealBidderIdentity(tenderId, bidderToken, reason) {
    const { data, error } = await supabase.rpc('reveal_bidder_identity', {
      p_tender_id: tenderId,
      p_bidder_token: bidderToken,
      p_reason: reason,
    });
    if (error) throw error;
    return data;
  },

  async awardTenderBid(bidId, justification) {
    const { data, error } = await supabase.rpc('award_tender_bid', {
      p_bid_id: bidId,
      p_justification: justification,
    });
    if (error) throw error;
    return data;
  },

  async getAuditLogs(tenderId = null) {
    let query = supabase
      .from('identity_audit_logs')
      .select('*')
      .order('created_at', { ascending: false });

    if (tenderId) {
      query = query.eq('tender_id', tenderId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map((row) => ({
      id: row.id,
      code: row.code,
      tenderId: row.tender_id,
      bidId: row.bid_id,
      action: row.action,
      bidderId: row.bidder_token,
      revealedCompany: row.revealed_company,
      performedBy: row.performed_by_name,
      reason: row.reason,
      timestamp: row.created_at,
    }));
  },

  async getClarifications(tenderId = null) {
    let query = supabase
      .from('bid_clarifications')
      .select('*')
      .order('created_at', { ascending: false });
    if (tenderId) query = query.eq('tender_id', tenderId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async sendClarification(bidId, message) {
    const { data, error } = await supabase.rpc('send_bid_clarification', {
      p_bid_id: bidId,
      p_message: message,
    });
    if (error) throw error;
    return data;
  },
};
