import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function loadEnv() {
  const envPath = path.join(ROOT, '.env');
  const merged = { ...process.env };
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx > 0) {
        const k = trimmed.slice(0, idx).trim();
        const v = trimmed.slice(idx + 1).trim();
        if (!merged[k]) merged[k] = v;
      }
    }
  }
  return merged;
}

const env = loadEnv();
const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY;
const BASE_URL = env.PROCURA_URL || 'http://localhost:4173';
const ADMIN_EMAIL = env.PROCURA_ADMIN_EMAIL;
const ADMIN_PASS = env.PROCURA_ADMIN_PASSWORD;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY.');
  process.exit(1);
}

const results = [];
function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  console.log(`  [${passed ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
  if (!passed) throw new Error(`FAILED: ${name} (${detail})`);
}

function makeClient(accessToken = null) {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(accessToken ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } } : {}),
  });
}

async function callAdminUsers(token, body) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // ignore
  }
  return { status: res.status, data: json };
}

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const consoleErrors = [];
  const pageErrors = [];
  const createdUserIds = [];
  const createdReqIds = [];
  const createdPoRecords = []; // { id, code }
  let cleanupErrors = [];
  let adminToken = null;
  let adminClient = null;
  let adminUserId = null;
  let ts = null;

  const attachListeners = (page) => {
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          !text.includes('400') &&
          !text.includes('401') &&
          !text.includes('403') &&
          !text.includes('404') &&
          !text.includes('409') &&
          !text.includes('Failed to load resource')
        ) {
          consoleErrors.push(text);
        }
      }
    });
  };

  try {
    console.log('\n=== 1. Public & Unauthenticated Security Checks ===');
    const unauthRes = await callAdminUsers(null, { action: 'list_users' });
    record('Unauthenticated call to admin-users rejected (401)', unauthRes.status === 401, `HTTP ${unauthRes.status}`);

    const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pubPage = await pubCtx.newPage();
    attachListeners(pubPage);

    await pubPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    const heroHeading = await pubPage.locator('h1').first().textContent();
    record('Public homepage renders cleanly', Boolean(heroHeading?.toLowerCase().includes('procurement')));

    await pubPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    const loginHtml = await pubPage.content();
    record(
      'Login page has zero demo/mock login buttons',
      !/demo login|sample account|quick demo/i.test(loginHtml)
    );

    await pubPage.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    const regTitle = await pubPage.locator('h1, h2').first().textContent();
    record('Public Vendor Registration page renders', Boolean(regTitle?.toLowerCase().includes('vendor')));
    await pubCtx.close();

    if (!ADMIN_EMAIL || !ADMIN_PASS) {
      console.log(
        '\n[BLOCKED] PROCURA_ADMIN_EMAIL / PROCURA_ADMIN_PASSWORD not set in environment; authenticated Admin CRUD & RBAC tests were NOT executed.'
      );
      record('Zero unhandled page errors (public checks)', pageErrors.length === 0, pageErrors.join('; '));
      record('Zero unexpected console errors (public checks)', consoleErrors.length === 0, consoleErrors.join('; '));
      console.log(`\nPublic Smoke Summary: ${results.filter((r) => r.passed).length}/${results.length} passed (authenticated suite requires env credentials).`);
      return;
    }

    console.log('\n=== 2. Authenticated Admin User Management Full Suite (All 20 Cases) ===');
    const authClient = makeClient();
    const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
      email: ADMIN_EMAIL,
      password: ADMIN_PASS,
    });
    record('Admin signs in via Supabase Auth', !signInErr && Boolean(signInData?.session));
    adminToken = signInData.session.access_token;
    adminUserId = signInData.user.id;
    adminClient = makeClient(adminToken);

    ts = Date.now();
    const PASS = 'ProcuraAdminTest!2026';
    const OFFICER_EMAIL = `e2e.um.officer.${ts}@procura-test.local`;
    const APPROVER_EMAIL = `e2e.um.approver.${ts}@procura-test.local`;
    const VENDOR_EMAIL = `e2e.um.vendor.${ts}@procura-test.local`;
    const ADMIN2_EMAIL = `e2e.um.admin2.${ts}@procura-test.local`;
    const HIST_OFFICER_EMAIL = `e2e.um.hist.${ts}@procura-test.local`;

    // Baseline directory snapshot
    const initialList = await callAdminUsers(adminToken, { action: 'list_users' });
    record('Admin list_users returns 200 with summary counts', initialList.status === 200 && Boolean(initialList.data?.summary));
    const baselineSummary = initialList.data.summary;
    const callerOrgId = initialList.data.organization?.id;
    const allSameOrg = (initialList.data.users || []).every((u) => u.organization_id === callerOrgId);
    record('list_users strictly scoped to caller organization', allSameOrg && Boolean(callerOrgId), `org=${callerOrgId}`);

    const listStr = JSON.stringify(initialList.data);
    record(
      'list_users never exposes password hashes or tokens',
      !listStr.includes('encrypted_password') && !listStr.includes('refresh_token') && !listStr.includes('service_role')
    );

    // Verify all 3 genuine pre-existing accounts appear in Admin directory
    const baselineEmails = new Set((initialList.data.users || []).map((u) => u.email));
    record(
      'All genuine existing accounts (admin@procura.com, t@c.c, sabbirislam7088@gmail.com) visible in Admin directory',
      baselineEmails.has('admin@procura.com') &&
        baselineEmails.has('t@c.c') &&
        baselineEmails.has('sabbirislam7088@gmail.com')
    );

    // Last-admin & self-protection BEFORE adding second admin
    if (baselineSummary.admins === 1) {
      const lastAdminSelfDel = await callAdminUsers(adminToken, { action: 'delete_user', userId: adminUserId });
      const lastAdminSelfDemote = await callAdminUsers(adminToken, {
        action: 'update_user',
        userId: adminUserId,
        role: 'approver',
      });
      const lastAdminSelfDisable = await callAdminUsers(adminToken, {
        action: 'update_user_status',
        userId: adminUserId,
        accountStatus: 'Disabled',
      });
      record(
        'Last-admin & self-protection block delete, demote, and disable on sole active admin',
        lastAdminSelfDel.status === 400 && lastAdminSelfDemote.status === 400 && lastAdminSelfDisable.status === 400
      );
    }

    // Create Procurement Officer
    const officerRes = await callAdminUsers(adminToken, {
      action: 'create_user',
      role: 'procurement_officer',
      fullName: `E2E Officer ${ts}`,
      email: OFFICER_EMAIL,
      password: PASS,
      department: 'Procurement Operations',
      title: 'Senior Officer',
      spendAuthority: 2500000,
    });
    record('Admin creates Procurement Officer', officerRes.status === 201 && officerRes.data?.user?.role === 'procurement_officer');
    const officerId = officerRes.data.user.id;
    createdUserIds.push(officerId);

    // Create Approver
    const approverRes = await callAdminUsers(adminToken, {
      action: 'create_user',
      role: 'approver',
      fullName: `E2E Approver ${ts}`,
      email: APPROVER_EMAIL,
      password: PASS,
      department: 'Finance Committee',
      title: 'Committee Approver',
      spendAuthority: 10000000,
    });
    record('Admin creates Approver', approverRes.status === 201 && approverRes.data?.user?.role === 'approver');
    const approverId = approverRes.data.user.id;
    createdUserIds.push(approverId);

    // Create Vendor with automatically linked supplier
    const missingCoRes = await callAdminUsers(adminToken, {
      action: 'create_user',
      role: 'vendor',
      fullName: 'Missing Company Vendor',
      email: `e2e.noco.${ts}@procura-test.local`,
      password: PASS,
    });
    record('Vendor creation without Legal Company Name rejected (400)', missingCoRes.status === 400);

    const vendorCompanyName = `E2E UserMgmt Supplies ${ts}`;
    const vendorRes = await callAdminUsers(adminToken, {
      action: 'create_user',
      role: 'vendor',
      fullName: `E2E Vendor Rep ${ts}`,
      email: VENDOR_EMAIL,
      password: PASS,
      companyName: vendorCompanyName,
      supplierCategory: 'IT Hardware & Cloud',
      location: 'Chattogram',
      phone: '+8801700000000',
      tradeLicense: 'TL-TEST-99',
      tinBin: 'BIN-TEST-99',
    });
    record(
      'Admin creates Vendor with automatically linked supplier record',
      vendorRes.status === 201 &&
        vendorRes.data?.user?.role === 'vendor' &&
        Boolean(vendorRes.data?.supplier?.id) &&
        vendorRes.data?.user?.supplier_id === vendorRes.data?.supplier?.id
    );
    const vendorId = vendorRes.data.user.id;
    const vendorSupplierId = vendorRes.data.supplier.id;
    createdUserIds.push(vendorId);

    // Create Additional Administrator
    const admin2Res = await callAdminUsers(adminToken, {
      action: 'create_user',
      role: 'admin',
      fullName: `E2E Admin Two ${ts}`,
      email: ADMIN2_EMAIL,
      password: PASS,
      department: 'Executive Governance',
    });
    record('Admin creates additional Administrator', admin2Res.status === 201 && admin2Res.data?.user?.role === 'admin');
    const admin2Id = admin2Res.data.user.id;
    createdUserIds.push(admin2Id);

    // Verify Admin2 can authenticate & list users
    const admin2Login = await makeClient().auth.signInWithPassword({ email: ADMIN2_EMAIL, password: PASS });
    record('Created Administrator can authenticate', !admin2Login.error && Boolean(admin2Login.data?.session));
    const admin2List = await callAdminUsers(admin2Login.data.session.access_token, { action: 'list_users' });
    record('Created Administrator can access admin-users list_users (200)', admin2List.status === 200);

    // Duplicate email rejected
    const dupRes = await callAdminUsers(adminToken, {
      action: 'create_user',
      role: 'approver',
      fullName: 'Duplicate Email',
      email: OFFICER_EMAIL,
      password: PASS,
    });
    record('Duplicate email rejected (409)', dupRes.status === 409);

    // Non-admin RBAC & privilege escalation checks
    for (const [label, email] of [
      ['Procurement Officer', OFFICER_EMAIL],
      ['Approver', APPROVER_EMAIL],
      ['Vendor', VENDOR_EMAIL],
    ]) {
      const login = await makeClient().auth.signInWithPassword({ email, password: PASS });
      record(`${label} authenticates with newly created credentials`, !login.error && Boolean(login.data?.session));
      const tok = login.data.session.access_token;
      const forbiddenList = await callAdminUsers(tok, { action: 'list_users' });
      const forbiddenCreate = await callAdminUsers(tok, {
        action: 'create_user',
        role: 'admin',
        fullName: 'Unauthorized',
        email: `unauth.${ts}@procura-test.local`,
        password: PASS,
      });
      const forbiddenDel = await callAdminUsers(tok, { action: 'delete_user', userId: adminUserId });
      record(
        `${label} blocked from admin-users list/create/delete (403)`,
        forbiddenList.status === 403 && forbiddenCreate.status === 403 && forbiddenDel.status === 403
      );

      const userClient = makeClient(tok);
      const { error: escErr } = await userClient
        .from('profiles')
        .update({ role: 'admin', account_status: 'Disabled' })
        .eq('id', login.data.user.id);
      record(`${label} blocked from self-escalation / status tampering via DB RLS/trigger`, Boolean(escErr));
    }

    // Cross-organization / foreign user guard checks
    const foreignUuid = '00000000-0000-4000-8000-000000000999';
    const crossUpdate = await callAdminUsers(adminToken, {
      action: 'update_user',
      userId: foreignUuid,
      fullName: 'Cross Org Attempt',
    });
    const crossDelete = await callAdminUsers(adminToken, {
      action: 'delete_user',
      userId: foreignUuid,
    });
    record(
      'Cross-org / unknown userId update and delete rejected cleanly',
      [403, 404].includes(crossUpdate.status) && [403, 404].includes(crossDelete.status)
    );

    // Edit user details, email via Supabase Auth, & change permitted role
    const UPDATED_OFFICER_EMAIL = `e2e.um.officer.renamed.${ts}@procura-test.local`;
    const editRes = await callAdminUsers(adminToken, {
      action: 'update_user',
      userId: officerId,
      fullName: `E2E Officer Updated ${ts}`,
      email: UPDATED_OFFICER_EMAIL,
      role: 'approver',
      department: 'Updated Dept',
      title: 'Lead Reviewer',
    });
    record(
      'Admin edits user details, email, and changes role (procurement_officer -> approver)',
      editRes.status === 200 &&
        editRes.data?.user?.role === 'approver' &&
        editRes.data?.user?.email === UPDATED_OFFICER_EMAIL &&
        editRes.data?.user?.full_name === `E2E Officer Updated ${ts}`
    );

    const renamedLogin = await makeClient().auth.signInWithPassword({ email: UPDATED_OFFICER_EMAIL, password: PASS });
    record('User authenticates with updated email address', !renamedLogin.error && Boolean(renamedLogin.data?.session));

    // Restore original email & role back to procurement_officer for balanced summary check
    const revertRoleRes = await callAdminUsers(adminToken, {
      action: 'update_user_role',
      userId: officerId,
      email: OFFICER_EMAIL,
      role: 'procurement_officer',
    });
    record(
      'Admin changes role back (approver -> procurement_officer)',
      revertRoleRes.status === 200 &&
        revertRoleRes.data?.user?.role === 'procurement_officer' &&
        revertRoleRes.data?.user?.email === OFFICER_EMAIL
    );

    // Disable & re-enable account
    const disableRes = await callAdminUsers(adminToken, {
      action: 'update_user_status',
      userId: officerId,
      accountStatus: 'Disabled',
    });
    record('Admin disables user account', disableRes.status === 200 && disableRes.data?.user?.account_status === 'Disabled');

    const blockedLogin = await makeClient().auth.signInWithPassword({ email: OFFICER_EMAIL, password: PASS });
    record('Disabled user is blocked from signing in', Boolean(blockedLogin.error));

    // Self-protection checks (with multiple admins present)
    const selfDel = await callAdminUsers(adminToken, { action: 'delete_user', userId: adminUserId });
    const selfDemote = await callAdminUsers(adminToken, { action: 'update_user', userId: adminUserId, role: 'approver' });
    const selfDisable = await callAdminUsers(adminToken, { action: 'update_user_status', userId: adminUserId, accountStatus: 'Disabled' });
    record(
      'Admin blocked from deleting, demoting, or disabling own active account',
      selfDel.status === 400 && selfDemote.status === 400 && selfDisable.status === 400
    );

    // Historical procurement record protection on delete_user
    const histRes = await callAdminUsers(adminToken, {
      action: 'create_user',
      role: 'procurement_officer',
      fullName: `E2E History Officer ${ts}`,
      email: HIST_OFFICER_EMAIL,
      password: PASS,
    });
    const histUserId = histRes.data.user.id;
    createdUserIds.push(histUserId);

    const histLogin = await makeClient().auth.signInWithPassword({ email: HIST_OFFICER_EMAIL, password: PASS });
    const histClient = makeClient(histLogin.data.session.access_token);
    const { data: reqData, error: reqErr } = await histClient.rpc('submit_requisition_with_approval', {
      p_requisition_id: null,
      p_title: `E2E History Guard Req ${ts}`,
      p_department: 'Engineering',
      p_required_date: '2027-01-15',
      p_priority: 'Medium',
      p_justification: 'Testing history protection on user deletion',
      p_preferred_supplier_id: null,
      p_preferred_supplier_name: null,
      p_delivery_location: 'Test Hub',
      p_tax_rate: 7.5,
      p_status: 'Draft',
      p_items: [{ name: 'Test Item', description: 'Spec', quantity: 1, unit: 'Units', unit_price: 50000 }],
      p_attachments: [],
    });
    record('Test requisition created for history protection check', !reqErr && Boolean(reqData?.id));
    if (reqData?.id) createdReqIds.push(reqData.id);

    const histDel = await callAdminUsers(adminToken, { action: 'delete_user', userId: histUserId });
    record(
      'Deleting user with historical procurement records deactivates instead of hard-deleting',
      histDel.status === 200 && histDel.data?.mode === 'deactivated'
    );
    const { data: reqStillThere, error: reqCheckErr } = await adminClient
      .from('requisitions')
      .select('id')
      .eq('id', reqData.id)
      .maybeSingle();
    record(
      'Historical requisition remains intact after deactivation',
      !reqCheckErr && Boolean(reqStillThere?.id),
      reqCheckErr?.message || ''
    );

    // Historical VENDOR protection check: create temp PO via official create_purchase_order RPC
    const { data: poRpcData, error: poErr } = await adminClient.rpc('create_purchase_order', {
      p_supplier_id: vendorSupplierId,
      p_department: 'Procurement Operations',
      p_delivery_date: '2027-02-01',
      p_delivery_location: 'HQ Test Hub',
      p_requisition_id: null,
      p_notes: `E2E historical vendor protection test ${ts}`,
      p_items: [
        {
          name: `E2E Protected Vendor Item ${ts}`,
          description: 'Historical PO guard line item',
          quantity: 2,
          unit: 'Units',
          unit_price: 60000,
        },
      ],
    });
    record(
      'Test PO created for historical vendor protection check',
      !poErr && Boolean(poRpcData?.id),
      poErr?.message || (poRpcData?.code ? `${poRpcData.code}` : 'No PO returned')
    );
    if (poRpcData?.id) {
      createdPoRecords.push({ id: poRpcData.id, code: poRpcData.code });
    }

    // Verify actual PO database state (supplier_id, organization_id, total_amount)
    const { data: poDbBefore, error: poReadBeforeErr } = await adminClient
      .from('purchase_orders')
      .select('id, code, supplier_id, organization_id, total_amount, payment_status, order_status')
      .eq('id', poRpcData.id)
      .maybeSingle();
    record(
      'Test PO linked to correct vendor supplier and organization in database',
      !poReadBeforeErr &&
        Boolean(poDbBefore?.id) &&
        poDbBefore.supplier_id === vendorSupplierId &&
        poDbBefore.organization_id === callerOrgId &&
        Number(poDbBefore.total_amount) === 120000,
      poReadBeforeErr?.message || (poDbBefore ? `${poDbBefore.code} (${poDbBefore.payment_status})` : 'PO missing')
    );

    const histVendorDel = await callAdminUsers(adminToken, { action: 'delete_user', userId: vendorId });
    record(
      'Deleting vendor with historical PO deactivates safely instead of hard-deleting',
      histVendorDel.status === 200 && histVendorDel.data?.mode === 'deactivated',
      `status=${histVendorDel.status} mode=${histVendorDel.data?.mode}`
    );

    // Verify vendor profile is Disabled (not deleted), cannot log in, and PO remains intact in database
    const { data: vendorProfileAfter, error: vendorProfErr } = await adminClient
      .from('profiles')
      .select('id, account_status, supplier_id')
      .eq('id', vendorId)
      .maybeSingle();
    record(
      'Deactivated vendor profile preserved with Disabled status in database',
      !vendorProfErr &&
        Boolean(vendorProfileAfter?.id) &&
        vendorProfileAfter.account_status === 'Disabled' &&
        vendorProfileAfter.supplier_id === vendorSupplierId,
      vendorProfErr?.message || vendorProfileAfter?.account_status || 'Missing profile'
    );

    const disabledVendorLogin = await makeClient().auth.signInWithPassword({ email: VENDOR_EMAIL, password: PASS });
    record('Deactivated historical vendor is blocked from signing in', Boolean(disabledVendorLogin.error));

    const { data: poDbAfter, error: poReadAfterErr } = await adminClient
      .from('purchase_orders')
      .select('id, supplier_id')
      .eq('id', poRpcData.id)
      .maybeSingle();
    record(
      'Historical Purchase Order remains intact in database after vendor deactivation',
      !poReadAfterErr && Boolean(poDbAfter?.id) && poDbAfter.supplier_id === vendorSupplierId,
      poReadAfterErr?.message || ''
    );

    const histVendorDetail = await callAdminUsers(adminToken, { action: 'get_user_history', userId: vendorId });
    record(
      'get_user_history returns live historical PO count and recent activities',
      histVendorDetail.status === 200 &&
        histVendorDetail.data?.hasHistory === true &&
        (histVendorDetail.data?.historyCounts?.purchaseOrders ?? 0) >= 1,
      `poCount=${histVendorDetail.data?.historyCounts?.purchaseOrders ?? 0}`
    );

    // Re-enable test vendor so UI checks see it active and clean up temp PO later
    const reEnableVendorRes = await callAdminUsers(adminToken, {
      action: 'update_user_status',
      userId: vendorId,
      accountStatus: 'Active',
    });
    record(
      'Deactivated vendor re-enabled for UI verification',
      reEnableVendorRes.status === 200 && reEnableVendorRes.data?.user?.account_status === 'Active'
    );

    // Fetch live post-creation summary to assert against UI cards
    const liveList = await callAdminUsers(adminToken, { action: 'list_users' });
    const expectedSummary = liveList.data.summary;
    record(
      'Live summary counts incremented accurately across all 4 roles',
      expectedSummary.total === baselineSummary.total + 5 &&
        expectedSummary.admins === baselineSummary.admins + 1 &&
        expectedSummary.procurement_officers === baselineSummary.procurement_officers + 2 &&
        expectedSummary.approvers === baselineSummary.approvers + 1 &&
        expectedSummary.vendors === baselineSummary.vendors + 1
    );

    console.log('\n=== 3. Playwright UI Verification (Settings -> User Management) ===');
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await adminCtx.newPage();
    attachListeners(page);

    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', ADMIN_EMAIL);
    await page.fill('input[type="password"]', ADMIN_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 15000 });
    await page.goto(`${BASE_URL}/settings`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: /User Management/i }).click();
    // Wait until the live user directory and summary cards finish loading & settling
    await page.locator('tbody tr').first().waitFor({ state: 'visible', timeout: 15000 });
    await page
      .waitForFunction(
        (expectedTotal) => {
          const el = document.querySelector('[data-testid="summary-value-total"]');
          return el && el.textContent?.trim() === String(expectedTotal);
        },
        expectedSummary.total,
        { timeout: 10000 }
      )
      .catch(() => {});

    const umText = await page.textContent('main');
    record(
      'User Management UI renders all 4 roles (other Admin, Officer, Approver, Vendor) & supplier name',
      umText.includes(ADMIN2_EMAIL) &&
        umText.includes(OFFICER_EMAIL) &&
        umText.includes(APPROVER_EMAIL) &&
        umText.includes(VENDOR_EMAIL) &&
        umText.includes(vendorCompanyName)
    );

    // Strictly verify EVERY ONE of the 5 summary cards against live admin-users list_users counts
    const expectedCards = [
      { key: 'total', label: 'Total Users', count: expectedSummary.total },
      { key: 'admins', label: 'Administrators', count: expectedSummary.admins },
      { key: 'procurement_officers', label: 'Procurement Officers', count: expectedSummary.procurement_officers },
      { key: 'approvers', label: 'Approvers', count: expectedSummary.approvers },
      { key: 'vendors', label: 'Vendors', count: expectedSummary.vendors },
    ];
    const renderedCards = [];
    for (const card of expectedCards) {
      const cardEl = page.getByTestId(`summary-card-${card.key}`);
      const valEl = page.getByTestId(`summary-value-${card.key}`);
      const cardText = (await cardEl.textContent()) || '';
      const valText = ((await valEl.textContent()) || '').trim();
      renderedCards.push(`${card.label}=${valText} (expected ${card.count})`);
      record(
        `Summary card "${card.label}" displays exact live Supabase count`,
        cardText.includes(card.label) && valText === String(card.count),
        `rendered="${valText}" expected="${card.count}"`
      );
    }
    record(
      'All 5 summary cards display live Supabase counts',
      renderedCards.length === 5,
      renderedCards.join(', ')
    );

    // Search by supplier company name
    await page.fill('input[placeholder*="Search name"]', vendorCompanyName);
    await page.waitForTimeout(200);
    record('Search by supplier company name filters table to matching Vendor', (await page.locator('tbody tr').count()) === 1);
    await page.fill('input[placeholder*="Search name"]', '');

    // Search filter by email
    await page.fill('input[placeholder*="Search name"]', VENDOR_EMAIL);
    await page.waitForTimeout(200);
    record('Search filters table to exact matching Vendor', (await page.locator('tbody tr').count()) === 1);
    await page.fill('input[placeholder*="Search name"]', '');

    // Role filters
    for (const [roleVal, expectedEmail] of [
      ['admin', ADMIN2_EMAIL],
      ['procurement_officer', OFFICER_EMAIL],
      ['approver', APPROVER_EMAIL],
      ['vendor', VENDOR_EMAIL],
    ]) {
      await page.selectOption('select[aria-label="Filter by role"]', roleVal);
      await page.waitForTimeout(150);
      const tbodyText = await page.locator('tbody').textContent();
      record(`Role filter (${roleVal}) displays matching users`, tbodyText.includes(expectedEmail));
    }
    await page.selectOption('select[aria-label="Filter by role"]', 'All');

    // Account Status filter
    await page.selectOption('select[aria-label="Filter by status"]', 'Disabled');
    await page.waitForTimeout(150);
    const disabledBody = await page.locator('tbody').textContent();
    record('Status filter (Disabled) shows disabled accounts', disabledBody.includes(OFFICER_EMAIL) && disabledBody.includes(HIST_OFFICER_EMAIL));
    await page.selectOption('select[aria-label="Filter by status"]', 'Active');
    await page.waitForTimeout(150);
    const activeBody = await page.locator('tbody').textContent();
    record('Status filter (Active) excludes disabled accounts', !activeBody.includes(OFFICER_EMAIL) && activeBody.includes(APPROVER_EMAIL));
    await page.selectOption('select[aria-label="Filter by status"]', 'All');

    // Re-enable Officer via API & verify login works again
    const enableRes = await callAdminUsers(adminToken, {
      action: 'update_user_status',
      userId: officerId,
      accountStatus: 'Active',
    });
    record('Admin re-enables user account', enableRes.status === 200 && enableRes.data?.user?.account_status === 'Active');
    const reEnabledLogin = await makeClient().auth.signInWithPassword({ email: OFFICER_EMAIL, password: PASS });
    record('Re-enabled user can authenticate again', !reEnabledLogin.error && Boolean(reEnabledLogin.data?.session));

    // View User Details modal
    await page.fill('input[placeholder*="Search name"]', VENDOR_EMAIL);
    await page.waitForTimeout(150);
    await page.locator('tbody tr').first().locator('button[title="View User Details"]').click();
    await page.waitForTimeout(200);
    const modalText = await page.textContent('body');
    record('View User Details modal displays linked supplier details', modalText.includes(vendorCompanyName) && modalText.includes('TL-TEST-99'));
    await page.getByRole('button', { name: /^Close$/i }).click();
    await page.fill('input[placeholder*="Search name"]', '');
    await adminCtx.close();

    console.log('\n=== 4. Cleanup, Permanent Deletion & Post-Test Integrity Verification ===');
    for (const po of [...createdPoRecords]) {
      const { error: poDelErr } = await adminClient.from('purchase_orders').delete().eq('id', po.id);
      record(`Test PO ${po.code || po.id.slice(0, 8)} deleted cleanly`, !poDelErr, poDelErr?.message || '');
      const { error: poActErr } = await adminClient.from('activities').delete().eq('entity_id', po.id);
      if (poActErr) console.error(`  [WARN] Failed to clean PO activity ${po.id}: ${poActErr.message}`);
      if (po.code) {
        const { error: poNotifErr } = await adminClient
          .from('notifications')
          .delete()
          .eq('title', `Purchase Order ${po.code} Issued`);
        if (poNotifErr) console.error(`  [WARN] Failed to clean PO notification ${po.code}: ${poNotifErr.message}`);
      }
    }
    createdPoRecords.length = 0;

    for (const rid of [...createdReqIds]) {
      const { error: reqDelErr } = await adminClient.from('requisitions').delete().eq('id', rid);
      record(`Test requisition ${rid.slice(0, 8)} deleted cleanly`, !reqDelErr, reqDelErr?.message || '');
      const { error: reqActErr } = await adminClient.from('activities').delete().eq('entity_id', rid);
      if (reqActErr) console.error(`  [WARN] Failed to clean requisition activity ${rid}: ${reqActErr.message}`);
    }
    createdReqIds.length = 0;

    for (const uid of [...createdUserIds]) {
      const delRes = await callAdminUsers(adminToken, { action: 'delete_user', userId: uid });
      record(
        `Test user ${uid.slice(0, 8)} permanently deleted`,
        delRes.status === 200 && delRes.data?.mode === 'deleted',
        `status=${delRes.status} mode=${delRes.data?.mode || delRes.data?.error || ''}`
      );
      const { error: usrActErr } = await adminClient.from('activities').delete().eq('entity_id', uid);
      if (usrActErr) console.error(`  [WARN] Failed to clean user activity ${uid}: ${usrActErr.message}`);
    }
    createdUserIds.length = 0;

    // Clean up any leftover activity entries mentioning this test timestamp
    const { error: tsActErr } = await adminClient
      .from('activities')
      .delete()
      .like('title', `%${ts}%`);
    if (tsActErr) console.error(`  [WARN] Failed to clean timestamped activities: ${tsActErr.message}`);

    const deletedLogin = await makeClient().auth.signInWithPassword({ email: VENDOR_EMAIL, password: PASS });
    record('Deleted user cannot log in anymore', Boolean(deletedLogin.error));

    const { data: orphanSup, error: orphanSupErr } = await adminClient
      .from('suppliers')
      .select('id')
      .eq('id', vendorSupplierId)
      .maybeSingle();
    record(
      'Unused test vendor supplier cleaned up automatically with user deletion',
      !orphanSupErr && !orphanSup,
      orphanSupErr?.message || ''
    );

    const finalList = await callAdminUsers(adminToken, { action: 'list_users' });
    const finalEmails = new Set((finalList.data?.users || []).map((u) => u.email));
    record(
      'All 3 genuine existing user accounts remain intact after full suite',
      finalEmails.has('admin@procura.com') &&
        finalEmails.has('t@c.c') &&
        finalEmails.has('sabbirislam7088@gmail.com')
    );
    record(
      'Database user counts restored exactly to pre-test baseline (zero leftover test accounts)',
      finalList.data.summary.total === baselineSummary.total &&
        finalList.data.summary.admins === baselineSummary.admins &&
        finalList.data.summary.vendors === baselineSummary.vendors
    );

    record('Zero unhandled page errors', pageErrors.length === 0, pageErrors.join('; '));
    record('Zero unexpected console errors', consoleErrors.length === 0, consoleErrors.join('; '));

    console.log(`\nALL AUTHENTICATED CHECKS PASSED: ${results.filter((r) => r.passed).length}/${results.length}`);
  } finally {
    if (adminToken && adminClient) {
      for (const po of createdPoRecords) {
        try {
          const { error } = await adminClient.from('purchase_orders').delete().eq('id', po.id);
          if (error) {
            cleanupErrors.push(`PO ${po.id}: ${error.message}`);
            console.error(`  [CLEANUP ERROR] Failed to delete PO ${po.id}: ${error.message}`);
          }
          await adminClient.from('activities').delete().eq('entity_id', po.id);
          if (po.code) {
            await adminClient.from('notifications').delete().eq('title', `Purchase Order ${po.code} Issued`);
          }
        } catch (err) {
          cleanupErrors.push(`PO ${po.id}: ${err.message}`);
          console.error(`  [CLEANUP ERROR] Exception deleting PO ${po.id}: ${err.message}`);
        }
      }
      for (const rid of createdReqIds) {
        try {
          const { error } = await adminClient.from('requisitions').delete().eq('id', rid);
          if (error) {
            cleanupErrors.push(`Requisition ${rid}: ${error.message}`);
            console.error(`  [CLEANUP ERROR] Failed to delete requisition ${rid}: ${error.message}`);
          }
          await adminClient.from('activities').delete().eq('entity_id', rid);
        } catch (err) {
          cleanupErrors.push(`Requisition ${rid}: ${err.message}`);
          console.error(`  [CLEANUP ERROR] Exception deleting requisition ${rid}: ${err.message}`);
        }
      }
      for (const uid of createdUserIds) {
        try {
          const res = await callAdminUsers(adminToken, { action: 'delete_user', userId: uid });
          if (res.status !== 200) {
            cleanupErrors.push(`User ${uid}: HTTP ${res.status} ${res.data?.error || ''}`);
            console.error(`  [CLEANUP ERROR] Failed to delete user ${uid}: HTTP ${res.status} ${res.data?.error || ''}`);
          }
          await adminClient.from('activities').delete().eq('entity_id', uid);
        } catch (err) {
          cleanupErrors.push(`User ${uid}: ${err.message}`);
          console.error(`  [CLEANUP ERROR] Exception deleting user ${uid}: ${err.message}`);
        }
      }
      if (ts) {
        try {
          const { error: tsActErr } = await adminClient
            .from('activities')
            .delete()
            .like('title', `%${ts}%`);
          if (tsActErr) {
            cleanupErrors.push(`Activities (${ts}): ${tsActErr.message}`);
            console.error(`  [CLEANUP ERROR] Failed to clean timestamped activities: ${tsActErr.message}`);
          }
        } catch (err) {
          cleanupErrors.push(`Activities (${ts}): ${err.message}`);
        }
      }
      if (cleanupErrors.length > 0) {
        console.error(`\nCleanup encountered ${cleanupErrors.length} error(s):\n - ${cleanupErrors.join('\n - ')}`);
      }
    }
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\nTEST SUITE FAILED:', err.message);
  process.exit(1);
});
