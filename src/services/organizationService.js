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

  async listUsers(params = {}) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'list_users',
        role: params.role || 'All',
        status: params.status || 'All',
        search: params.search || '',
        sortDir: params.sortDir || 'desc',
        paginate: Boolean(params.paginate),
        page: params.page || 1,
        pageSize: params.pageSize || 50,
      },
    });

    if (error) {
      throw await parseFunctionError(error, 'Unable to load organization users.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return {
      users: data?.users || [],
      totalFiltered: data?.totalFiltered ?? (data?.users?.length || 0),
      summary: data?.summary || {
        total: 0,
        admins: 0,
        procurement_officers: 0,
        approvers: 0,
        vendors: 0,
        active: 0,
        pending_verification: 0,
        disabled: 0,
      },
      organization: data?.organization || null,
      requireEmailVerification: Boolean(data?.requireEmailVerification),
    };
  },

  async createUser(payload) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'create_user',
        email: payload.email,
        password: payload.password,
        fullName: payload.fullName,
        role: payload.role,
        department: payload.department || '',
        title: payload.title || '',
        phone: payload.phone || '',
        location: payload.location || '',
        spendAuthority: Number(payload.spendAuthority || 0),
        accountStatus: payload.accountStatus || 'Active',
        companyName: payload.companyName || '',
        supplierCategory: payload.supplierCategory || 'IT Hardware & Cloud',
        tradeLicense: payload.tradeLicense || '',
        tinBin: payload.tinBin || '',
        supplierId: payload.supplierId || null,
      },
    });

    if (error) {
      throw await parseFunctionError(error, 'Unable to create user account.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  },

  async createStaffAccount(payload) {
    const res = await this.createUser(payload);
    return res?.user;
  },

  async updateUser(userId, updates) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'update_user',
        userId,
        ...updates,
      },
    });

    if (error) {
      throw await parseFunctionError(error, 'Unable to update user account.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  },

  async updateUserRole(userId, role, extra = {}) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'update_user_role',
        userId,
        role,
        ...extra,
      },
    });
    if (error) {
      throw await parseFunctionError(error, 'Unable to update user role.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  },

  async updateUserStatus(userId, accountStatus) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'update_user_status',
        userId,
        accountStatus,
      },
    });
    if (error) {
      throw await parseFunctionError(error, 'Unable to update user status.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  },

  async getUserHistory(userId) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'get_user_history',
        userId,
      },
    });
    if (error) {
      throw await parseFunctionError(error, 'Unable to load account history.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
  },

  async sendPasswordReset(userId) {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'send_password_reset',
        userId,
      },
    });
    if (error) {
      throw await parseFunctionError(error, 'Unable to send password reset email.');
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    return data;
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
    return data;
  },
};
