import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 15;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (ipHits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipHits.set(ip, timestamps);
  return false;
}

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

  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip") ||
    "unknown";

  if (isRateLimited(clientIp)) {
    return jsonResponse(
      { error: "Too many registration attempts. Please wait a few minutes and try again." },
      429
    );
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    // Explicit deployment toggle: set REQUIRE_VENDOR_EMAIL_VERIFICATION=true once custom SMTP is configured
    const requireEmailVerification =
      Deno.env.get("REQUIRE_VENDOR_EMAIL_VERIFICATION")?.toLowerCase() === "true";
    const configuredSiteUrl = Deno.env.get("PUBLIC_SITE_URL")?.replace(/\/+$/, "") || "";

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const action = String(body.action || "register").trim();
    const email = String(body.email || "").trim().toLowerCase();

    if (!email || !EMAIL_REGEX.test(email) || email.length > 254) {
      return jsonResponse({ error: "Please provide a valid corporate email address." }, 400);
    }

    if (action === "resend_verification") {
      if (!requireEmailVerification) {
        return jsonResponse(
          { error: "Email verification is not currently enabled on this deployment." },
          400
        );
      }
      if (!anonKey) {
        return jsonResponse({ error: "Verification mail client is not configured." }, 500);
      }
      const redirectOrigin = configuredSiteUrl || req.headers.get("origin") || "";
      const publicClient = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error: resendErr } = await publicClient.auth.resend({
        type: "signup",
        email,
        options: redirectOrigin ? { emailRedirectTo: `${redirectOrigin}/login?verified=1` } : undefined,
      });
      if (resendErr) {
        return jsonResponse({ error: resendErr.message || "Could not resend verification email." }, 400);
      }
      return jsonResponse({
        success: true,
        message: "If an unverified account exists for this email, a new verification link has been sent.",
      });
    }

    const password = String(body.password || "");
    const fullName = String(body.fullName || "").trim();
    const organizationName = String(body.organizationName || "").trim();
    const rawCategory = String(body.supplierCategory || "IT Hardware & Cloud").trim();
    const supplierCategory = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "IT Hardware & Cloud";
    const phone = String(body.phone || "").trim().slice(0, 40);
    const location = String(body.location || "Dhaka, Bangladesh").trim().slice(0, 120);
    const tradeLicense = String(body.tradeLicense || "").trim().slice(0, 80);
    const tinBin = String(body.tinBin || "").trim().slice(0, 80);

    if (password.length < 8 || password.length > 128) {
      return jsonResponse({ error: "Password must be between 8 and 128 characters." }, 400);
    }
    if (!fullName || fullName.length > 120 || !organizationName || organizationName.length > 160) {
      return jsonResponse(
        { error: "Authorized representative name and legal company name are required." },
        400
      );
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: !requireEmailVerification,
      user_metadata: {
        full_name: fullName,
        organization_name: organizationName,
        supplier_category: supplierCategory,
        phone,
        location,
        trade_license: tradeLicense,
        tin_bin: tinBin,
        title: "Authorized Vendor Representative",
        skip_auto_supplier: "false",
      },
    });

    if (createErr || !created.user) {
      const msg = createErr?.message || "Could not create vendor account.";
      const isDuplicate = msg.toLowerCase().includes("already") || msg.toLowerCase().includes("registered");
      return jsonResponse(
        { error: isDuplicate ? "An account with this email address is already registered." : msg },
        isDuplicate ? 409 : 400
      );
    }

    const { data: verifiedProfile, error: verifyErr } = await adminClient
      .from("profiles")
      .select("id, role, supplier_id")
      .eq("id", created.user.id)
      .single();

    if (verifyErr || !verifiedProfile || verifiedProfile.role !== "vendor" || !verifiedProfile.supplier_id) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return jsonResponse(
        { error: "Vendor profile provisioning failed verification; registration rolled back." },
        500
      );
    }

    if (requireEmailVerification) {
      const redirectOrigin = configuredSiteUrl || req.headers.get("origin") || "";
      if (anonKey) {
        const publicClient = createClient(supabaseUrl, anonKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { error: mailErr } = await publicClient.auth.resend({
          type: "signup",
          email,
          options: redirectOrigin ? { emailRedirectTo: `${redirectOrigin}/login?verified=1` } : undefined,
        });
        if (mailErr) {
          await adminClient.auth.admin.deleteUser(created.user.id);
          return jsonResponse(
            { error: "Verification email could not be dispatched. Please try again later." },
            502
          );
        }
      }

      return jsonResponse(
        {
          user: {
            id: created.user.id,
            email: created.user.email,
            role: "vendor",
            supplierId: verifiedProfile.supplier_id,
          },
          requiresEmailVerification: true,
          message:
            "Registration submitted! Please confirm your email address via the verification link sent to your inbox before signing in.",
        },
        201
      );
    }

    return jsonResponse(
      {
        user: {
          id: created.user.id,
          email: created.user.email,
          role: "vendor",
          supplierId: verifiedProfile.supplier_id,
        },
        requiresEmailVerification: false,
      },
      201
    );
  } catch {
    return jsonResponse({ error: "Unexpected server error during registration." }, 500);
  }
});
