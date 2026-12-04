import { supabase } from '../utils/supabase';

export const notificationService = {
  async getNotifications(userId) {
    const [{ data: notifs, error: nErr }, { data: reads, error: rErr }] = await Promise.all([
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
      userId
        ? supabase.from('notification_reads').select('notification_id').eq('user_id', userId)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (nErr) throw nErr;
    const readSet = new Set((!rErr && reads ? reads : []).map((r) => r.notification_id));

    return (notifs || []).map((n) => ({
      id: n.id,
      category: n.category,
      title: n.title,
      message: n.message,
      link: n.link || '/dashboard',
      priority: n.priority || 'normal',
      read: readSet.has(n.id),
      createdAt: n.created_at,
    }));
  },

  async markAsRead(notificationId, userId) {
    if (!userId) return;
    const { error } = await supabase
      .from('notification_reads')
      .upsert(
        { notification_id: notificationId, user_id: userId },
        { onConflict: 'notification_id,user_id' }
      );
    if (error) throw error;
  },

  async markAllAsRead(notificationIds, userId) {
    if (!userId || !notificationIds?.length) return;
    const rows = notificationIds.map((nid) => ({
      notification_id: nid,
      user_id: userId,
    }));
    const { error } = await supabase
      .from('notification_reads')
      .upsert(rows, { onConflict: 'notification_id,user_id' });
    if (error) throw error;
  },
};
