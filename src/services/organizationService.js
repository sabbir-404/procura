import { supabase } from '../utils/supabase';

async function parseFunctionError(error, fallback) {
  let msg = error?.message || fallback;
  if (error?.context) {
    try {
      const parsed = await error.context.json();
      if (parsed?.error) msg = parsed.error;
    } catch {
      // ignore non-JSON body
    }
  }
  return new Error(msg);
}

export const organizationService = {
  async getOrganization() {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async updateOrganization(id, updates) {
    const { data, error } = await supabase
      .from('organizations')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;
    return data;
  },

  async listUsers() {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, role_label, department, title, organization_name, supplier_id, phone, spend_authority, created_at')
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async updateUserRole(userId, role, supplierId = null) {
    const { data, error } = await supabase.rpc('admin_update_user_role', {
      p_user_id: userId,
      p_role: role,
      p_supplier_id: supplierId,
    });
    if (error) throw error;
    return data;
  },

  async createStaffAccount(payload) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'create_staff',
        email: payload.email,
        password: payload.password,
        fullName: payload.fullName,
        role: payload.role,
        department: payload.department,
        title: payload.title,
        phone: payload.phone,
        spendAuthority: Number(payload.spendAuthority || 0),
      },
    });

    if (error) {
      throw await parseFunctionError(error, 'Unable to provision internal staff account.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data?.user;
  },

  async deleteUserAccount(userId) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'delete_user',
        userId,
      },
    });
    if (error) {
      throw await parseFunctionError(error, 'Unable to delete user account.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return true;
  },
};
