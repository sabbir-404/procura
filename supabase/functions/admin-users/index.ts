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

const ALLOWED_STAFF_ROLES = new Set(["admin", "procurement_officer", "approver"]);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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
      .select("id, role, organization_id, organization_name")
      .eq("id", caller.id)
      .single();

    if (profErr || callerProfile?.role !== "admin" || !callerProfile.organization_id) {
      return jsonResponse(
        { error: "Forbidden: Only an Organization Administrator can manage internal accounts." },
        403
      );
    }

    const body = await req.json();
    const { action } = body || {};

    if (action === "create_staff") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const fullName = String(body.fullName || "").trim();
      const role = String(body.role || "").trim();
      const department = String(body.department || "").trim();
      const title = String(body.title || "").trim();
      const phone = String(body.phone || "").trim();
      const spendAuthority = Number(body.spendAuthority ?? 0);

      if (!email || !EMAIL_REGEX.test(email) || email.length > 254) {
        return jsonResponse({ error: "Please provide a valid corporate email address." }, 400);
      }
      if (!fullName || fullName.length > 120) {
        return jsonResponse({ error: "Full name is required (max 120 characters)." }, 400);
      }
      if (!ALLOWED_STAFF_ROLES.has(role)) {
        return jsonResponse({ error: "Invalid internal staff role specified." }, 400);
      }
      if (password.length < 8 || password.length > 128) {
        return jsonResponse({ error: "Password must be between 8 and 128 characters." }, 400);
      }
      if (!Number.isFinite(spendAuthority) || spendAuthority < 0) {
        return jsonResponse({ error: "Spend authority must be a non-negative number." }, 400);
      }

      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          organization_id: callerProfile.organization_id,
          organization_name: callerProfile.organization_name || "Procura Enterprise",
          skip_auto_supplier: "true",
        },
      });

      if (createErr || !created.user) {
        const msg = createErr?.message || "Failed to create auth user.";
        const isDup = msg.toLowerCase().includes("already") || msg.toLowerCase().includes("registered");
        return jsonResponse(
          { error: isDup ? "An account with this email already exists." : msg },
          isDup ? 409 : 400
        );
      }

      const { data: updatedProfile, error: updateErr } = await supabaseAdmin
        .from("profiles")
        .update({
          full_name: fullName,
          role,
          role_label: ROLE_LABELS[role],
          department: department || "Procurement Directorate",
          title: title || ROLE_LABELS[role],
          phone,
          organization_id: callerProfile.organization_id,
          organization_name: callerProfile.organization_name || "Procura Enterprise",
          spend_authority:
            spendAuthority || (role === "admin" ? 50000000 : role === "approver" ? 20000000 : 5000000),
        })
        .eq("id", created.user.id)
        .select("*")
        .single();

      if (updateErr || !updatedProfile) {
        await supabaseAdmin.auth.admin.deleteUser(created.user.id);
        return jsonResponse({ error: "Failed to configure staff profile; account creation rolled back." }, 500);
      }

      return jsonResponse({ success: true, user: updatedProfile }, 201);
    }

    if (action === "delete_user") {
      const userId = String(body.userId || "").trim();
      if (!userId) return jsonResponse({ error: "userId is required." }, 400);
      if (userId === caller.id) {
        return jsonResponse({ error: "You cannot delete your own active Administrator account." }, 400);
      }

      const { data: targetProfile, error: targetErr } = await supabaseAdmin
        .from("profiles")
        .select("id, role, organization_id")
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

      if (targetProfile.role === "admin") {
        const { count: adminCount } = await supabaseAdmin
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", callerProfile.organization_id)
          .eq("role", "admin");

        if ((adminCount ?? 0) <= 1) {
          return jsonResponse(
            { error: "Cannot delete the last remaining Administrator for this organization." },
            400
          );
        }
      }

      const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (delErr) {
        return jsonResponse({ error: delErr.message }, 400);
      }

      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch {
    return jsonResponse({ error: "Unexpected server error." }, 500);
  }
});
