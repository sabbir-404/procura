import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Organization Administrator",
  procurement_officer: "Senior Procurement Officer",
  approver: "Evaluation Committee Lead",
  vendor: "Verified Vendor (Supplier)",
};

const ALLOWED_ROLES = new Set(["admin", "procurement_officer", "approver", "vendor"]);
const ALLOWED_STATUSES = new Set(["Active", "Pending Verification", "Disabled"]);
const ALLOWED_CATEGORIES = new Set([
  "IT Hardware & Cloud",
  "Enterprise Networking",
  "Industrial & MRO Equipment",
  "Workstations & Peripherals",
  "Ergonomic Furniture",
  "Software & Cyber Security",
  "Logistics & Transport",
  "Office Supplies",
  "Security & Facility Systems",
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function computeAccountStatus(
  profileStatus: string | null | undefined,
  authMeta?: { email_confirmed_at?: string | null; banned_until?: string | null }
): "Active" | "Pending Verification" | "Disabled" {
  const isBanned =
    Boolean(authMeta?.banned_until) &&
    new Date(authMeta!.banned_until!).getTime() > Date.now();
  if (profileStatus === "Disabled" || isBanned) {
    return "Disabled";
  }
  if (authMeta && !authMeta.email_confirmed_at) {
    return "Pending Verification";
  }
  if (profileStatus === "Pending Verification") {
    return "Pending Verification";
  }
  return "Active";
}

async function listAllAuthUsersMeta(
  supabaseAdmin: ReturnType<typeof createClient>
): Promise<Map<string, { email_confirmed_at: string | null; banned_until: string | null; last_sign_in_at: string | null }>> {
  const map = new Map<
    string,
    { email_confirmed_at: string | null; banned_until: string | null; last_sign_in_at: string | null }
  >();
  let page = 1;
  const perPage = 1000;
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;
    for (const u of data.users) {
      map.set(u.id, {
        email_confirmed_at: u.email_confirmed_at ?? null,
        banned_until: (u as { banned_until?: string | null }).banned_until ?? null,
        last_sign_in_at: u.last_sign_in_at ?? null,
      });
    }
    if (data.users.length < perPage) break;
    page += 1;
  }
  return map;
}

async function countActiveAdmins(
  supabaseAdmin: ReturnType<typeof createClient>,
  organizationId: string
): Promise<number> {
  const { count } = await supabaseAdmin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("role", "admin")
    .eq("account_status", "Active");
  return count ?? 0;
}

async function logAdminActivity(
  supabaseAdmin: ReturnType<typeof createClient>,
  caller: { id: string; full_name: string | null; organization_id: string },
  title: string,
  status: string,
  entityId: string | null
) {
  try {
    await supabaseAdmin.from("activities").insert({
      organization_id: caller.organization_id,
      actor_id: caller.id,
      actor_name: caller.full_name || "Organization Administrator",
      department: "Administration",
      title,
      entity_code: "USER-MGMT",
      amount: 0,
      status,
      entity_type: "user",
      entity_id: entityId,
    });
  } catch {
    // Non-blocking audit trail fallback
  }
}

async function checkUserProcurementHistory(
  supabaseAdmin: ReturnType<typeof createClient>,
  userId: string,
  supplierId: string | null
) {
  const [
    bidsByUser,
    bidsBySupplier,
    posByUser,
    posBySupplier,
    reqsByUser,
    tendersByUser,
    auditsByUser,
    approvalsByUser,
  ] = await Promise.all([
    supabaseAdmin.from("bids").select("id", { count: "exact", head: true }).eq("submitted_by", userId),
    supplierId
      ? supabaseAdmin.from("bids").select("id", { count: "exact", head: true }).eq("supplier_id", supplierId)
      : Promise.resolve({ count: 0 }),
    supabaseAdmin.from("purchase_orders").select("id", { count: "exact", head: true }).eq("created_by", userId),
    supplierId
      ? supabaseAdmin
          .from("purchase_orders")
          .select("id", { count: "exact", head: true })
          .eq("supplier_id", supplierId)
      : Promise.resolve({ count: 0 }),
    supabaseAdmin
      .from("requisitions")
      .select("id", { count: "exact", head: true })
      .eq("requested_by_id", userId),
    supabaseAdmin.from("tenders").select("id", { count: "exact", head: true }).eq("officer_id", userId),
    supabaseAdmin
      .from("identity_audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("performed_by_id", userId),
    supabaseAdmin
      .from("approvals")
      .select("id", { count: "exact", head: true })
      .eq("requested_by_id", userId),
  ]);

  const historyCounts = {
    bids: (bidsByUser.count ?? 0) + (bidsBySupplier.count ?? 0),
    purchaseOrders: (posByUser.count ?? 0) + (posBySupplier.count ?? 0),
    requisitions: reqsByUser.count ?? 0,
    tenders: tendersByUser.count ?? 0,
    auditLogs: auditsByUser.count ?? 0,
    approvals: approvalsByUser.count ?? 0,
  };

  const totalHistory =
    historyCounts.bids +
    historyCounts.purchaseOrders +
    historyCounts.requisitions +
    historyCounts.tenders +
    historyCounts.auditLogs +
    historyCounts.approvals;

  return { hasHistory: totalHistory > 0, totalHistory, historyCounts };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Missing authorization token." }, 401);
    }

    const token = authHeader.replace("Bearer ", "").trim();
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const requireVendorEmailVerification =
      Deno.env.get("REQUIRE_VENDOR_EMAIL_VERIFICATION")?.toLowerCase() === "true";
    const configuredSiteUrl = Deno.env.get("PUBLIC_SITE_URL")?.replace(/\/+$/, "") || "";

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user: caller },
      error: callerErr,
    } = await supabaseAdmin.auth.getUser(token);

    if (callerErr || !caller) {
      return jsonResponse({ error: "Invalid or expired session token." }, 401);
    }

    const { data: callerProfile, error: profErr } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, role, account_status, organization_id, organization_name")
      .eq("id", caller.id)
      .single();

    if (
      profErr ||
      !callerProfile ||
      callerProfile.role !== "admin" ||
      callerProfile.account_status !== "Active" ||
      !callerProfile.organization_id
    ) {
      return jsonResponse(
        { error: "Forbidden: Only an active Organization Administrator can manage user accounts." },
        403
      );
    }

    const body = await req.json();
    const { action } = body || {};

    // =========================================================================
    // 1. LIST USERS (ALL ROLES, ORG-SCOPED, SAFE AUTH METADATA MERGED)
    // =========================================================================
    if (action === "list_users") {
      const sortAsc = String(body.sortDir || "desc").toLowerCase() === "asc";
      const roleFilter = String(body.role || "All").trim();
      const statusFilter = String(body.status || "All").trim();
      const searchFilter = String(body.search || "").trim().toLowerCase();
      const page = Math.max(1, Number(body.page || 1));
      const pageSize = Math.min(100, Math.max(1, Number(body.pageSize || 50)));

      const [profilesRes, suppliersRes, orgRes, authMetaMap] = await Promise.all([
        supabaseAdmin
          .from("profiles")
          .select(
            "id, email, full_name, role, role_label, department, title, organization_id, organization_name, supplier_id, phone, location, spend_authority, account_status, created_at, updated_at"
          )
          .eq("organization_id", callerProfile.organization_id)
          .order("created_at", { ascending: sortAsc }),
        supabaseAdmin
          .from("suppliers")
          .select("id, code, name, category, location, phone, trade_license, tin_bin, status")
          .eq("organization_id", callerProfile.organization_id),
        supabaseAdmin
          .from("organizations")
          .select("id, name")
          .eq("id", callerProfile.organization_id)
          .maybeSingle(),
        listAllAuthUsersMeta(supabaseAdmin),
      ]);

      if (profilesRes.error) {
        return jsonResponse({ error: profilesRes.error.message }, 500);
      }

      const supplierMap = new Map<string, Record<string, unknown>>();
      for (const s of suppliersRes.data || []) {
        supplierMap.set(s.id, s);
      }

      const orgName = orgRes.data?.name || callerProfile.organization_name || "";

      const enriched = (profilesRes.data || []).map((p) => {
        const authMeta = authMetaMap.get(p.id);
        const supplier = p.supplier_id ? supplierMap.get(p.supplier_id) || null : null;
        const computedStatus = computeAccountStatus(p.account_status, authMeta);

        return {
          id: p.id,
          email: p.email,
          full_name: p.full_name,
          role: p.role,
          role_label: p.role_label || ROLE_LABELS[p.role] || p.role,
          department: p.department || "",
          title: p.title || "",
          organization_id: p.organization_id,
          organization_name: p.organization_name || orgName,
          supplier_id: p.supplier_id || null,
          supplier_code: (supplier?.code as string) || null,
          supplier_name: (supplier?.name as string) || null,
          supplier_category: (supplier?.category as string) || null,
          supplier_location: (supplier?.location as string) || null,
          supplier_trade_license: (supplier?.trade_license as string) || null,
          supplier_tin_bin: (supplier?.tin_bin as string) || null,
          supplier_status: (supplier?.status as string) || null,
          phone: p.phone || "",
          location: p.location || "",
          spend_authority: Number(p.spend_authority || 0),
          account_status: computedStatus,
          email_confirmed: Boolean(authMeta?.email_confirmed_at),
          last_sign_in_at: authMeta?.last_sign_in_at || null,
          created_at: p.created_at,
        };
      });

      const summary = {
        total: enriched.length,
        admins: enriched.filter((u) => u.role === "admin").length,
        procurement_officers: enriched.filter((u) => u.role === "procurement_officer").length,
        approvers: enriched.filter((u) => u.role === "approver").length,
        vendors: enriched.filter((u) => u.role === "vendor").length,
        active: enriched.filter((u) => u.account_status === "Active").length,
        pending_verification: enriched.filter((u) => u.account_status === "Pending Verification").length,
        disabled: enriched.filter((u) => u.account_status === "Disabled").length,
      };

      const filtered = enriched.filter((u) => {
        if (roleFilter !== "All" && u.role !== roleFilter) return false;
        if (statusFilter !== "All" && u.account_status !== statusFilter) return false;
        if (searchFilter) {
          const haystack = [
            u.full_name,
            u.email,
            u.organization_name,
            u.supplier_name,
            u.supplier_code,
            u.id,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(searchFilter)) return false;
        }
        return true;
      });

      const start = (page - 1) * pageSize;
      const pagedUsers = body.paginate ? filtered.slice(start, start + pageSize) : filtered;

      return jsonResponse({
        users: pagedUsers,
        totalFiltered: filtered.length,
        summary,
        organization: { id: callerProfile.organization_id, name: orgName },
        requireEmailVerification: requireVendorEmailVerification,
      });
    }

    // =========================================================================
    // 2. CREATE USER (ALL 4 ROLES: admin, procurement_officer, approver, vendor)
    // =========================================================================
    if (action === "create_user" || action === "create_staff") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const fullName = String(body.fullName || "").trim();
      const role = String(body.role || "").trim();
      const department = String(body.department || "").trim();
      const title = String(body.title || "").trim();
      const phone = String(body.phone || "").trim().slice(0, 40);
      const location = String(body.location || "").trim().slice(0, 120);
      const spendAuthority = Number(body.spendAuthority ?? 0);
      const requestedStatus = String(body.accountStatus || "Active").trim();

      // Vendor-specific fields
      const companyName = String(body.companyName || body.supplierName || "").trim().slice(0, 160);
      const rawCategory = String(body.supplierCategory || "IT Hardware & Cloud").trim();
      const supplierCategory = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "IT Hardware & Cloud";
      const tradeLicense = String(body.tradeLicense || "").trim().slice(0, 80);
      const tinBin = String(body.tinBin || "").trim().slice(0, 80);
      const existingSupplierId = body.supplierId ? String(body.supplierId).trim() : null;

      if (!email || !EMAIL_REGEX.test(email) || email.length > 254) {
        return jsonResponse({ error: "Please provide a valid email address." }, 400);
      }
      if (!fullName || fullName.length > 120) {
        return jsonResponse({ error: "Full name is required (max 120 characters)." }, 400);
      }
      if (!ALLOWED_ROLES.has(role)) {
        return jsonResponse({ error: "Invalid user role specified." }, 400);
      }
      if (password.length < 8 || password.length > 128) {
        return jsonResponse({ error: "Password must be between 8 and 128 characters." }, 400);
      }
      if (!Number.isFinite(spendAuthority) || spendAuthority < 0) {
        return jsonResponse({ error: "Spend authority must be a non-negative number." }, 400);
      }
      if (!ALLOWED_STATUSES.has(requestedStatus)) {
        return jsonResponse({ error: "Invalid account status specified." }, 400);
      }

      if (role === "vendor" && !companyName && !existingSupplierId) {
        return jsonResponse(
          { error: "Legal Company Name is required when creating a Vendor account." },
          400
        );
      }

      // If linking an existing supplier, verify it belongs to caller's org
      let linkedSupplierId: string | null = null;
      if (role === "vendor" && existingSupplierId) {
        const { data: supRow, error: supErr } = await supabaseAdmin
          .from("suppliers")
          .select("id, organization_id")
          .eq("id", existingSupplierId)
          .maybeSingle();
        if (supErr || !supRow || supRow.organization_id !== callerProfile.organization_id) {
          return jsonResponse({ error: "Selected supplier was not found in your organization." }, 400);
        }
        linkedSupplierId = supRow.id;
      }

      const enforceVendorEmailVerify =
        role === "vendor" && requireVendorEmailVerification && requestedStatus !== "Disabled";
      const shouldConfirmEmail =
        requestedStatus !== "Pending Verification" && !enforceVendorEmailVerify;
      const effectiveAccountStatus: "Active" | "Pending Verification" | "Disabled" =
        requestedStatus === "Disabled"
          ? "Disabled"
          : !shouldConfirmEmail
          ? "Pending Verification"
          : "Active";

      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: shouldConfirmEmail,
        user_metadata: {
          full_name: fullName,
          organization_id: callerProfile.organization_id,
          organization_name: callerProfile.organization_name || "",
          skip_auto_supplier: "true",
        },
      });

      if (createErr || !created.user) {
        const msg = createErr?.message || "Failed to create auth user.";
        const isDup = msg.toLowerCase().includes("already") || msg.toLowerCase().includes("registered");
        return jsonResponse(
          { error: isDup ? "An account with this email address already exists." : msg },
          isDup ? 409 : 400
        );
      }

      let createdSupplierRow: Record<string, unknown> | null = null;
      if (role === "vendor" && !linkedSupplierId) {
        const { data: newSup, error: newSupErr } = await supabaseAdmin
          .from("suppliers")
          .insert({
            organization_id: callerProfile.organization_id,
            name: companyName,
            category: supplierCategory,
            contact_person: fullName,
            email,
            phone,
            location,
            division: "",
            status: "Active",
            trade_license: tradeLicense,
            tin_bin: tinBin,
            tags: [],
            ai_summary: "",
            created_by: caller.id,
          })
          .select("id, code, name, category, location, trade_license, tin_bin, status")
          .single();

        if (newSupErr || !newSup) {
          await supabaseAdmin.auth.admin.deleteUser(created.user.id);
          return jsonResponse(
            { error: newSupErr?.message || "Failed to create linked supplier record; user creation rolled back." },
            500
          );
        }
        linkedSupplierId = newSup.id;
        createdSupplierRow = newSup;
      }

      if (effectiveAccountStatus === "Disabled") {
        await supabaseAdmin.auth.admin.updateUserById(created.user.id, {
          ban_duration: "876000h",
        });
      }

      const defaultSpend =
        role === "admin"
          ? 50000000
          : role === "approver"
          ? 20000000
          : role === "procurement_officer"
          ? 5000000
          : 0;

      const { data: updatedProfile, error: updateErr } = await supabaseAdmin
        .from("profiles")
        .update({
          full_name: fullName,
          role,
          role_label: ROLE_LABELS[role],
          department:
            department || (role === "vendor" ? "External Vendor" : "Procurement Directorate"),
          title:
            title || (role === "vendor" ? "Authorized Vendor Representative" : ROLE_LABELS[role]),
          phone,
          location,
          organization_id: callerProfile.organization_id,
          organization_name: callerProfile.organization_name || "",
          supplier_id: role === "vendor" ? linkedSupplierId : null,
          spend_authority: role === "vendor" ? 0 : spendAuthority || defaultSpend,
          account_status: effectiveAccountStatus,
        })
        .eq("id", created.user.id)
        .select("*")
        .single();

      if (updateErr || !updatedProfile) {
        await supabaseAdmin.auth.admin.deleteUser(created.user.id);
        if (createdSupplierRow?.id) {
          await supabaseAdmin.from("suppliers").delete().eq("id", createdSupplierRow.id as string);
        }
        return jsonResponse(
          { error: "Failed to configure user profile; account creation rolled back." },
          500
        );
      }

      if (enforceVendorEmailVerify && anonKey) {
        const redirectOrigin = configuredSiteUrl || req.headers.get("origin") || "";
        const publicClient = createClient(supabaseUrl, anonKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        await publicClient.auth.resend({
          type: "signup",
          email,
          options: redirectOrigin ? { emailRedirectTo: `${redirectOrigin}/login?verified=1` } : undefined,
        });
      }

      await logAdminActivity(
        supabaseAdmin,
        callerProfile,
        `User Created: ${fullName} (${ROLE_LABELS[role]})`,
        effectiveAccountStatus,
        created.user.id
      );

      return jsonResponse(
        {
          success: true,
          user: {
            ...updatedProfile,
            supplier_name: (createdSupplierRow?.name as string) || null,
            supplier_code: (createdSupplierRow?.code as string) || null,
          },
          supplier: createdSupplierRow,
          requiresEmailVerification: !shouldConfirmEmail,
        },
        201
      );
    }

    // =========================================================================
    // 3. UPDATE USER (PROFILE, ROLE, ACCOUNT STATUS)
    // =========================================================================
    if (
      action === "update_user" ||
      action === "update_user_role" ||
      action === "update_user_status"
    ) {
      const userId = String(body.userId || "").trim();
      if (!userId) return jsonResponse({ error: "userId is required." }, 400);

      const { data: target, error: targetErr } = await supabaseAdmin
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (targetErr || !target) {
        return jsonResponse({ error: "Target user account not found." }, 404);
      }

      if (target.organization_id !== callerProfile.organization_id) {
        return jsonResponse(
          { error: "Forbidden: You cannot modify users belonging to another organization." },
          403
        );
      }

      const nextRole = body.role !== undefined ? String(body.role).trim() : target.role;
      const nextStatus =
        body.accountStatus !== undefined ? String(body.accountStatus).trim() : target.account_status;

      if (!ALLOWED_ROLES.has(nextRole)) {
        return jsonResponse({ error: "Invalid role specified." }, 400);
      }
      if (!ALLOWED_STATUSES.has(nextStatus)) {
        return jsonResponse({ error: "Invalid account status specified." }, 400);
      }

      // Safeguard 1: Cannot demote or disable own active Admin account
      if (userId === caller.id) {
        if (nextRole !== "admin") {
          return jsonResponse(
            { error: "You cannot demote your own active Administrator account." },
            400
          );
        }
        if (nextStatus === "Disabled") {
          return jsonResponse(
            { error: "You cannot disable your own active Administrator account." },
            400
          );
        }
      }

      // Safeguard 2: Cannot demote or disable the last active Admin
      const wasActiveAdmin = target.role === "admin" && target.account_status === "Active";
      const willRemainActiveAdmin = nextRole === "admin" && nextStatus === "Active";
      if (wasActiveAdmin && !willRemainActiveAdmin) {
        const activeAdminCount = await countActiveAdmins(supabaseAdmin, callerProfile.organization_id);
        if (activeAdminCount <= 1) {
          return jsonResponse(
            {
              error:
                "Cannot demote or disable the last remaining active Administrator in this organization.",
            },
            400
          );
        }
      }

      // Handle supplier link when changing role to/from vendor (never destroy existing supplier history)
      let nextSupplierId: string | null = target.supplier_id;
      if (nextRole === "vendor") {
        if (body.supplierId) {
          const { data: supRow } = await supabaseAdmin
            .from("suppliers")
            .select("id, organization_id")
            .eq("id", String(body.supplierId))
            .maybeSingle();
          if (!supRow || supRow.organization_id !== callerProfile.organization_id) {
            return jsonResponse({ error: "Selected supplier was not found in your organization." }, 400);
          }
          nextSupplierId = supRow.id;
        } else if (!nextSupplierId && body.companyName) {
          const companyName = String(body.companyName).trim().slice(0, 160);
          const { data: newSup, error: newSupErr } = await supabaseAdmin
            .from("suppliers")
            .insert({
              organization_id: callerProfile.organization_id,
              name: companyName,
              category: ALLOWED_CATEGORIES.has(String(body.supplierCategory || ""))
                ? String(body.supplierCategory)
                : "IT Hardware & Cloud",
              contact_person: String(body.fullName || target.full_name || "").trim(),
              email: target.email,
              phone: String(body.phone ?? target.phone ?? "").trim().slice(0, 40),
              location: String(body.location ?? target.location ?? "").trim().slice(0, 120),
              division: "",
              status: "Active",
              tags: [],
              ai_summary: "",
              created_by: caller.id,
            })
            .select("id")
            .single();
          if (newSupErr || !newSup) {
            return jsonResponse({ error: newSupErr?.message || "Failed to create supplier profile." }, 500);
          }
          nextSupplierId = newSup.id;
        }
      } else {
        // Switching from vendor to internal role clears link on profile without deleting supplier history
        nextSupplierId = null;
      }

      // Handle secure email update through Supabase Auth Admin API when email changes
      let nextEmail = target.email;
      if (body.email !== undefined) {
        const candidateEmail = String(body.email || "").trim().toLowerCase();
        if (!candidateEmail || !EMAIL_REGEX.test(candidateEmail) || candidateEmail.length > 254) {
          return jsonResponse({ error: "Please provide a valid email address." }, 400);
        }
        if (candidateEmail !== String(target.email || "").toLowerCase()) {
          const { error: emailAuthErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
            email: candidateEmail,
            email_confirm: true,
          });
          if (emailAuthErr) {
            const msg = emailAuthErr.message || "Failed to update email in Supabase Auth.";
            const isDup =
              msg.toLowerCase().includes("already") ||
              msg.toLowerCase().includes("registered") ||
              msg.toLowerCase().includes("exists");
            return jsonResponse(
              { error: isDup ? "Another user account is already using this email address." : msg },
              isDup ? 409 : 400
            );
          }
          nextEmail = candidateEmail;
        }
      }

      // Enforce auth-level ban / unban when accountStatus changes
      if (body.accountStatus !== undefined && nextStatus !== target.account_status) {
        const banDuration = nextStatus === "Disabled" ? "876000h" : "none";
        const { error: authUpdErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
          ban_duration: banDuration,
        });
        if (authUpdErr) {
          return jsonResponse({ error: authUpdErr.message || "Failed to update account status in Auth." }, 400);
        }
      }

      const profileUpdates: Record<string, unknown> = {
        email: nextEmail,
        role: nextRole,
        role_label: ROLE_LABELS[nextRole],
        supplier_id: nextSupplierId,
        account_status: nextStatus,
      };

      if (body.fullName !== undefined) {
        const trimmedName = String(body.fullName).trim();
        if (!trimmedName || trimmedName.length > 120) {
          return jsonResponse({ error: "Full name must be between 1 and 120 characters." }, 400);
        }
        profileUpdates.full_name = trimmedName;
      }
      if (body.department !== undefined) {
        profileUpdates.department = String(body.department).trim().slice(0, 120);
      }
      if (body.title !== undefined) {
        profileUpdates.title = String(body.title).trim().slice(0, 120);
      }
      if (body.phone !== undefined) {
        profileUpdates.phone = String(body.phone).trim().slice(0, 40);
      }
      if (body.location !== undefined) {
        profileUpdates.location = String(body.location).trim().slice(0, 120);
      }
      if (body.spendAuthority !== undefined) {
        const sa = Number(body.spendAuthority);
        if (!Number.isFinite(sa) || sa < 0) {
          return jsonResponse({ error: "Spend authority must be a non-negative number." }, 400);
        }
        profileUpdates.spend_authority = nextRole === "vendor" ? 0 : sa;
      }

      const { data: updated, error: updErr } = await supabaseAdmin
        .from("profiles")
        .update(profileUpdates)
        .eq("id", userId)
        .eq("organization_id", callerProfile.organization_id)
        .select("*")
        .single();

      if (updErr || !updated) {
        return jsonResponse({ error: updErr?.message || "Failed to update user account." }, 500);
      }

      await logAdminActivity(
        supabaseAdmin,
        callerProfile,
        `User Updated: ${updated.full_name} (${ROLE_LABELS[nextRole]} • ${nextStatus})`,
        nextStatus,
        userId
      );

      return jsonResponse({ success: true, user: updated });
    }

    // =========================================================================
    // 4. DELETE USER (SAFE DEACTIVATION IF PROCUREMENT HISTORY EXISTS)
    // =========================================================================
    if (action === "delete_user") {
      const userId = String(body.userId || "").trim();
      if (!userId) return jsonResponse({ error: "userId is required." }, 400);
      if (userId === caller.id) {
        return jsonResponse({ error: "You cannot delete your own active Administrator account." }, 400);
      }

      const { data: targetProfile, error: targetErr } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, email, role, account_status, organization_id, supplier_id")
        .eq("id", userId)
        .maybeSingle();

      if (targetErr || !targetProfile) {
        return jsonResponse({ error: "Target user account not found." }, 404);
      }

      if (targetProfile.organization_id !== callerProfile.organization_id) {
        return jsonResponse(
          { error: "Forbidden: You cannot delete users belonging to another organization." },
          403
        );
      }

      if (targetProfile.role === "admin" && targetProfile.account_status === "Active") {
        const activeAdminCount = await countActiveAdmins(supabaseAdmin, callerProfile.organization_id);
        if (activeAdminCount <= 1) {
          return jsonResponse(
            { error: "Cannot delete the last remaining active Administrator for this organization." },
            400
          );
        }
      }

      // Protect historical procurement records: deactivate instead of hard-delete if linked records exist
      const history = await checkUserProcurementHistory(
        supabaseAdmin,
        userId,
        targetProfile.supplier_id
      );

      if (history.hasHistory) {
        const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
          ban_duration: "876000h",
        });
        if (banErr) {
          return jsonResponse(
            { error: banErr.message || "Unable to deactivate user account." },
            400
          );
        }

        await supabaseAdmin
          .from("profiles")
          .update({ account_status: "Disabled" })
          .eq("id", userId)
          .eq("organization_id", callerProfile.organization_id);

        await logAdminActivity(
          supabaseAdmin,
          callerProfile,
          `User Deactivated (History Preserved): ${targetProfile.full_name} (${targetProfile.email})`,
          "Disabled",
          userId
        );

        return jsonResponse({
          success: true,
          mode: "deactivated",
          historyCounts: history.historyCounts,
          message:
            "This user has historical procurement records. Login access has been disabled while preserving all supplier, tender, bid, purchase order, and audit history.",
        });
      }

      // No historical procurement records -> safe permanent deletion
      const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (delErr) {
        return jsonResponse({ error: delErr.message }, 400);
      }

      // Clean up orphaned empty supplier row only if no other profiles/bids/POs/requisitions reference it
      if (targetProfile.supplier_id) {
        const [otherProfiles, supBids, supPos, supReqs] = await Promise.all([
          supabaseAdmin
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("supplier_id", targetProfile.supplier_id),
          supabaseAdmin
            .from("bids")
            .select("id", { count: "exact", head: true })
            .eq("supplier_id", targetProfile.supplier_id),
          supabaseAdmin
            .from("purchase_orders")
            .select("id", { count: "exact", head: true })
            .eq("supplier_id", targetProfile.supplier_id),
          supabaseAdmin
            .from("requisitions")
            .select("id", { count: "exact", head: true })
            .eq("preferred_supplier_id", targetProfile.supplier_id),
        ]);

        const refCount =
          (otherProfiles.count ?? 0) +
          (supBids.count ?? 0) +
          (supPos.count ?? 0) +
          (supReqs.count ?? 0);

        if (refCount === 0) {
          await supabaseAdmin
            .from("suppliers")
            .delete()
            .eq("id", targetProfile.supplier_id)
            .eq("organization_id", callerProfile.organization_id);
        }
      }

      await logAdminActivity(
        supabaseAdmin,
        callerProfile,
        `User Deleted: ${targetProfile.full_name} (${targetProfile.email})`,
        "Deleted",
        null
      );

      return jsonResponse({
        success: true,
        mode: "deleted",
        message: "User account permanently deleted.",
      });
    }

    // =========================================================================
    // 5. GET USER HISTORY (PROCUREMENT COUNTS + RECENT ACCOUNT ACTIVITIES)
    // =========================================================================
    if (action === "get_user_history") {
      const userId = String(body.userId || "").trim();
      if (!userId) return jsonResponse({ error: "userId is required." }, 400);

      const { data: targetProfile, error: targetErr } = await supabaseAdmin
        .from("profiles")
        .select("id, organization_id, supplier_id")
        .eq("id", userId)
        .maybeSingle();

      if (targetErr || !targetProfile) {
        return jsonResponse({ error: "Target user account not found." }, 404);
      }
      if (targetProfile.organization_id !== callerProfile.organization_id) {
        return jsonResponse(
          { error: "Forbidden: You cannot inspect users belonging to another organization." },
          403
        );
      }

      const [history, activitiesRes] = await Promise.all([
        checkUserProcurementHistory(supabaseAdmin, userId, targetProfile.supplier_id),
        supabaseAdmin
          .from("activities")
          .select("id, actor_name, title, status, entity_type, created_at")
          .eq("organization_id", callerProfile.organization_id)
          .or(`actor_id.eq.${userId},entity_id.eq.${userId}`)
          .order("created_at", { ascending: false })
          .limit(8),
      ]);

      return jsonResponse({
        success: true,
        hasHistory: history.hasHistory,
        totalHistory: history.totalHistory,
        historyCounts: history.historyCounts,
        recentActivities: activitiesRes.data || [],
      });
    }

    // =========================================================================
    // 6. INITIATE PASSWORD RESET WORKFLOW (NEVER VIEWS OR EXPOSES PASSWORDS)
    // =========================================================================
    if (action === "send_password_reset") {
      const userId = String(body.userId || "").trim();
      if (!userId) return jsonResponse({ error: "userId is required." }, 400);

      const { data: targetProfile, error: targetErr } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, email, account_status, organization_id")
        .eq("id", userId)
        .maybeSingle();

      if (targetErr || !targetProfile) {
        return jsonResponse({ error: "Target user account not found." }, 404);
      }
      if (targetProfile.organization_id !== callerProfile.organization_id) {
        return jsonResponse(
          { error: "Forbidden: You cannot initiate password resets for another organization." },
          403
        );
      }
      if (targetProfile.account_status === "Disabled") {
        return jsonResponse(
          { error: "Cannot send a password reset email to a disabled account. Re-enable the account first." },
          400
        );
      }
      if (!anonKey) {
        return jsonResponse({ error: "Password reset service is not configured." }, 500);
      }

      const redirectOrigin = configuredSiteUrl || req.headers.get("origin") || "";
      const publicClient = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error: resetErr } = await publicClient.auth.resetPasswordForEmail(targetProfile.email, {
        redirectTo: redirectOrigin ? `${redirectOrigin}/login?recovery=1` : undefined,
      });

      if (resetErr) {
        return jsonResponse(
          { error: resetErr.message || "Unable to dispatch password reset email." },
          400
        );
      }

      await logAdminActivity(
        supabaseAdmin,
        callerProfile,
        `Password Reset Initiated: ${targetProfile.full_name} (${targetProfile.email})`,
        "Security",
        userId
      );

      return jsonResponse({
        success: true,
        message: `Password reset instructions sent to ${targetProfile.email}.`,
      });
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch {
    return jsonResponse({ error: "Unexpected server error." }, 500);
  }
});
