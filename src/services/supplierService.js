import { supabase } from '../utils/supabase';

function mapSupplier(row) {
  const totalOrders = Number(row.total_orders || 0);
  const hasPerformance = totalOrders > 0;
  const ratingVal =
    hasPerformance && row.rating != null && Number(row.rating) > 0
      ? Number(row.rating)
      : null;
  const onTimeVal =
    hasPerformance && row.on_time_delivery != null
      ? Number(row.on_time_delivery)
      : null;
  const qualityVal =
    hasPerformance && row.quality_score != null
      ? Number(row.quality_score)
      : null;

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    contactPerson: row.contact_person,
    email: row.email,
    phone: row.phone || '',
    location: row.location || '',
    division: row.division || '',
    status: row.status,
    rating: ratingVal,
    onTimeDeliveryNum: onTimeVal,
    onTimeDelivery: onTimeVal != null ? `${onTimeVal.toFixed(1)}%` : '—',
    qualityScoreNum: qualityVal,
    qualityScore: qualityVal != null ? `${qualityVal.toFixed(1)}%` : '—',
    totalOrders,
    totalSpendBDT: Number(row.total_spend || 0),
    contractExpires: row.contract_expires || '—',
    tags: Array.isArray(row.tags) ? row.tags : [],
    aiSummary: row.ai_summary || '',
    createdAt: row.created_at,
  };
}

export const supplierService = {
  async getSuppliers() {
    const { data, error } = await supabase
      .from('suppliers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(mapSupplier);
  },

  async createSupplier(payload, currentUser) {
    const insertRow = {
      name: payload.name.trim(),
      category: payload.category,
      contact_person: payload.contactPerson.trim(),
      email: payload.email.trim(),
      phone: payload.phone?.trim() || '',
      location: payload.location?.trim() || '',
      division: payload.division?.trim() || '',
      status: payload.status || 'Active',
      contract_expires: payload.contractExpires || null,
      tags: Array.isArray(payload.tags) ? payload.tags : [],
      ai_summary: payload.aiSummary?.trim() || '',
      created_by: currentUser?.id || null,
    };

    const { data, error } = await supabase
      .from('suppliers')
      .insert(insertRow)
      .select('*')
      .single();

    if (error) throw error;
    return mapSupplier(data);
  },

  async updateSupplier(id, updates) {
    const row = {};
    if (updates.name !== undefined) row.name = updates.name.trim();
    if (updates.category !== undefined) row.category = updates.category;
    if (updates.contactPerson !== undefined) row.contact_person = updates.contactPerson.trim();
    if (updates.email !== undefined) row.email = updates.email.trim();
    if (updates.phone !== undefined) row.phone = updates.phone.trim();
    if (updates.location !== undefined) row.location = updates.location.trim();
    if (updates.status !== undefined) row.status = updates.status;
    if (updates.rating !== undefined) row.rating = Number(updates.rating);
    if (updates.contractExpires !== undefined) row.contract_expires = updates.contractExpires;

    const { data, error } = await supabase
      .from('suppliers')
      .update(row)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;
    return mapSupplier(data);
  },

  async deleteSupplier(id) {
    const { error } = await supabase.from('suppliers').delete().eq('id', id);
    if (error) throw error;
    return true;
  },
};
