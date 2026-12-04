import { supabase } from '../utils/supabase';

function mapSupplier(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    contactPerson: row.contact_person,
    email: row.email,
    phone: row.phone || '',
    location: row.location || '',
    division: row.division || 'Dhaka',
    status: row.status,
    rating: Number(row.rating ?? 4.5),
    onTimeDeliveryNum: Number(row.on_time_delivery ?? 95),
    onTimeDelivery: `${Number(row.on_time_delivery ?? 95).toFixed(1)}%`,
    qualityScoreNum: Number(row.quality_score ?? 96),
    qualityScore: `${Number(row.quality_score ?? 96).toFixed(1)}%`,
    totalOrders: Number(row.total_orders || 0),
    totalSpendBDT: Number(row.total_spend || 0),
    contractExpires: row.contract_expires || '2027-12-31',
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
      location: payload.location?.trim() || 'Dhaka',
      division: payload.division || (payload.location?.includes('Dhaka') ? 'Dhaka' : 'Regional'),
      status: payload.status || 'Active',
      contract_expires: payload.contractExpires || '2027-12-31',
      tags: payload.tags || ['Verified Vendor', 'Tax Compliant'],
      ai_summary:
        payload.aiSummary ||
        'Registered corporate vendor. Verified documentation and active compliance standing.',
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
