import { supabase } from '../utils/supabase';

export const activityService = {
  async getRecentActivities(limit = 20) {
    const { data, error } = await supabase
      .from('activities')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data || []).map((row) => ({
      id: row.id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      entityCode: row.entity_code,
      title: row.title,
      user: row.actor_name,
      department: row.department,
      amountNum: row.amount != null ? Number(row.amount) : null,
      amount: row.amount != null ? `BDT ${Number(row.amount).toLocaleString()}` : '—',
      status: row.status,
      createdAt: row.created_at,
    }));
  },
};
