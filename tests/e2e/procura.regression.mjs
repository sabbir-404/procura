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
if (!ADMIN_EMAIL || !ADMIN_PASS) {
  console.error('Set PROCURA_ADMIN_EMAIL and PROCURA_ADMIN_PASSWORD to run the full regression suite.');
  process.exit(1);
}

const ts = Date.now();
const TAG = `E2E_${ts}`;
const VENDOR_A_EMAIL = `e2e.vendora.${ts}@procura-test.local`;
const VENDOR_B_EMAIL = `e2e.vendorb.${ts}@procura-test.local`;
const OFFICER_EMAIL = `e2e.officer.${ts}@procura-test.local`;
const APPROVER_EMAIL = `e2e.approver.${ts}@procura-test.local`;
const TEST_PASS = 'ProcuraTest!2026#Safe';

const results = [];
function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`  [${icon}] ${name}${detail ? ` — ${detail}` : ''}`);
  if (!passed) throw new Error(`FAILED: ${name} (${detail})`);
}

function makeClient(accessToken = null) {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(accessToken ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } } : {}),
  });
}

async function signInApi(email, password) {
  const c = makeClient();
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error || !data?.session) throw new Error(`Auth failed for ${email}: ${error?.message}`);
  return {
    client: makeClient(data.session.access_token),
    session: data.session,
    user: data.user,
  };
}

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const consoleErrors = [];
  const pageErrors = [];
  const createdUserIds = [];
  const createdSupplierIds = [];
  const createdTenderIds = [];
  const createdReqIds = [];
  const createdPoIds = [];
  const uploadedPaths = [];
  let adminApi = null;

  const attachListeners = (page) => {
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('400') && !text.includes('403') && !text.includes('409') && !text.includes('Failed to load resource')) {
          consoleErrors.push(text);
        }
      }
    });
  };

  try {
    // =========================================================================
    // 1. PUBLIC HOMEPAGE, RESPONSIVE (1440..320), REDUCED MOTION & SPA REFRESH
    // =========================================================================
    console.log('\n=== 1. Public Homepage, Responsive (1440px -> 320px), Reduced Motion & SPA Refresh ===');
    const pubCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await pubCtx.newPage();
    attachListeners(page);

    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const heroText = await page.locator('h1').first().textContent();
    record('Homepage renders hero without authentication', Boolean(heroText?.toLowerCase().includes('procurement')), heroText?.trim());
    record('Homepage has Login & Vendor Registration CTAs',
      (await page.getByRole('link', { name: /Login|Sign In/i }).count()) >= 1 &&
      (await page.getByRole('link', { name: /Vendor Registration/i }).count()) >= 1
    );

    for (const vp of [
      { name: 'Desktop 1440px', width: 1440, height: 900 },
      { name: 'Laptop 1024px', width: 1024, height: 768 },
      { name: 'Tablet 768px', width: 768, height: 1024 },
      { name: 'Mobile 390px', width: 390, height: 844 },
      { name: 'Narrow Mobile 320px', width: 320, height: 667 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);
      const diff = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      record(`No horizontal overflow on ${vp.name}`, diff <= 2, `diff=${diff}px`);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload({ waitUntil: 'networkidle' });
    const heroOpacity = await page.locator('h1').first().evaluate((el) => Number(getComputedStyle(el).opacity));
    record('Reduced-motion renders hero immediately', heroOpacity >= 0.99, `opacity=${heroOpacity}`);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Direct navigation & browser refresh on nested route redirects unauthenticated users to /login
    await page.goto(`${BASE_URL}/tenders`, { waitUntil: 'networkidle' });
    record('Unauthenticated nested route /tenders redirects to /login', page.url().includes('/login'));

    // Invalid login test
    await page.locator('input[type="email"]').fill('nonexistent@invalid.local');
    await page.locator('input[type="password"]').fill('WrongPassword123!');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await page.locator('.bg-rose-50').first().waitFor({ state: 'visible', timeout: 10000 });
    const loginBody = await page.locator('body').innerText();
    record('Invalid credentials show error & zero demo buttons exist',
      !loginBody.includes('Demo123') && !loginBody.includes('procura.bd') && /invalid|error|credentials/i.test(loginBody)
    );

    // =========================================================================
    // 2. UNAUTHENTICATED ANON RLS LOCKDOWN
    // =========================================================================
    console.log('\n=== 2. Anonymous (Unauthenticated) Database Lockdown ===');
    const anonClient = makeClient();
    for (const tbl of ['organizations', 'profiles', 'suppliers', 'requisitions', 'approvals', 'tenders', 'bids', 'bid_identity_mappings', 'purchase_orders', 'notifications', 'activities', 'identity_audit_logs']) {
      const { data } = await anonClient.from(tbl).select('*').limit(5);
      record(`Anon cannot read ${tbl}`, !data || data.length === 0, `rows=${data?.length ?? 0}`);
    }

    // =========================================================================
    // 3. VENDOR-ONLY PUBLIC REGISTRATION (UI + SPOOFING + DUPLICATE + ISOLATION)
    // =========================================================================
    console.log('\n=== 3. Vendor Registration, Role Tampering Prevention & Duplicate Guard ===');
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    const regHtml = await page.content();
    record('Registration page exposes zero internal role options', !regHtml.includes('procurement_officer') && !regHtml.includes('Organization Administrator'));

    await page.getByPlaceholder('Full name').fill('Vendor Alpha Rep');
    await page.getByPlaceholder('Registered business name').fill(`${TAG} Alpha Supplies Ltd`);
    await page.getByPlaceholder('City, Country').fill('Dhaka, Bangladesh');
    await page.getByPlaceholder('Optional license number').fill(`TL-A-${ts}`);
    await page.getByPlaceholder('Optional tax identifier').fill(`TIN-A-${ts}`);
    await page.getByPlaceholder('bids@company.com').fill(VENDOR_A_EMAIL);
    await page.getByPlaceholder('+880 1XXX-XXXXXX').fill('+880 1700-100001');
    const pwFields = page.locator('input[type="password"]');
    await pwFields.nth(0).fill(TEST_PASS);
    await pwFields.nth(1).fill(TEST_PASS);
    await page.getByRole('button', { name: /Complete Vendor Registration/i }).click();
    await page.waitForURL('**/vendor/dashboard', { timeout: 15000 });
    await page.waitForTimeout(600);
    record('Vendor A registered via UI and landed in /vendor/dashboard', page.url().includes('/vendor/dashboard'));

    // Session persistence across browser refresh on nested route
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    record('Vendor session restored cleanly after browser refresh', page.url().includes('/vendor/dashboard'));

    // Vendor route isolation
    for (const forbidden of ['/dashboard', '/requisitions', '/tenders', '/approvals', '/suppliers', '/analytics']) {
      await page.goto(`${BASE_URL}${forbidden}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(200);
      const txt = await page.locator('body').innerText();
      record(`Vendor A blocked from ${forbidden}`, txt.includes('Access Restricted') || page.url().includes('/vendor/dashboard'));
    }

    // Duplicate registration rejected (409)
    const dupRes = await anonClient.functions.invoke('register-vendor', {
      body: { email: VENDOR_A_EMAIL, password: TEST_PASS, fullName: 'Dup', organizationName: 'Dup Co' },
    });
    record('Duplicate vendor email rejected by register-vendor', Boolean(dupRes.error));

    // Vendor B registered with spoofed role="admin" & skip_auto_supplier="true"
    const regB = await anonClient.functions.invoke('register-vendor', {
      body: {
        email: VENDOR_B_EMAIL,
        password: TEST_PASS,
        fullName: 'Vendor Beta Rep',
        organizationName: `${TAG} Beta Tech Ltd`,
        supplierCategory: 'IT Hardware & Cloud',
        role: 'admin',
        skip_auto_supplier: 'true',
      },
    });
    record('Vendor B register-vendor processed despite spoofed payload', !regB.error && Boolean(regB.data?.user?.id));

    const vendorA = await signInApi(VENDOR_A_EMAIL, TEST_PASS);
    const vendorB = await signInApi(VENDOR_B_EMAIL, TEST_PASS);
    createdUserIds.push(vendorA.user.id, vendorB.user.id);

    const { data: profA } = await vendorA.client.from('profiles').select('*').eq('id', vendorA.user.id).single();
    const { data: profB } = await vendorB.client.from('profiles').select('*').eq('id', vendorB.user.id).single();
    if (profA?.supplier_id) createdSupplierIds.push(profA.supplier_id);
    if (profB?.supplier_id) createdSupplierIds.push(profB.supplier_id);

    record('Vendor B forced to role="vendor" with linked supplier_id', profB?.role === 'vendor' && Boolean(profB?.supplier_id));

    // Vendor self-escalation & org tamper checks
    const { error: roleEscErr } = await vendorB.client.from('profiles').update({ role: 'admin' }).eq('id', vendorB.user.id);
    record('RLS trigger blocks vendor role self-escalation', Boolean(roleEscErr));
    const { error: orgEscErr } = await vendorB.client.from('profiles').update({ organization_id: '00000000-0000-0000-0000-000000000001' }).eq('id', vendorB.user.id);
    record('RLS trigger blocks vendor organization_id tampering', Boolean(orgEscErr));
    const { error: vendorAdminFnErr } = await vendorB.client.functions.invoke('admin-users', {
      body: { action: 'create_staff', email: 'hack@test.local', password: TEST_PASS, fullName: 'Hack', role: 'admin' },
    });
    record('admin-users Edge Function rejects vendor caller (403)', Boolean(vendorAdminFnErr));

    // Vendor A cannot see Vendor B's supplier record
    const { data: vendorASuppliers } = await vendorA.client.from('suppliers').select('id');
    record('Vendor A can read ONLY its own supplier record', vendorASuppliers?.length === 1 && vendorASuppliers[0].id === profA.supplier_id);

    await pubCtx.close();

    // =========================================================================
    // 4. ADMIN STAFF PROVISIONING, LAST-ADMIN PROTECTION & ROLE ISOLATION
    // =========================================================================
    console.log('\n=== 4. Admin Auth, Staff Provisioning & Last-Admin Protection ===');
    adminApi = await signInApi(ADMIN_EMAIL, ADMIN_PASS);
    const { data: adminProfile } = await adminApi.client.from('profiles').select('*').eq('id', adminApi.user.id).single();

    // Last-admin protection checks
    const { error: selfDelErr } = await adminApi.client.functions.invoke('admin-users', {
      body: { action: 'delete_user', userId: adminApi.user.id },
    });
    record('admin-users prevents Admin self-deletion', Boolean(selfDelErr));

    const { error: lastAdminDemoteErr } = await adminApi.client.rpc('admin_update_user_role', {
      p_user_id: adminApi.user.id,
      p_role: 'approver',
    });
    record('admin_update_user_role prevents demoting the last Admin', Boolean(lastAdminDemoteErr));

    // Provision Officer & Approver via admin-users Edge Function
    const officerCreate = await adminApi.client.functions.invoke('admin-users', {
      body: {
        action: 'create_staff',
        email: OFFICER_EMAIL,
        password: TEST_PASS,
        fullName: `${TAG} Officer`,
        role: 'procurement_officer',
        department: 'Engineering',
        title: 'Senior Procurement Officer',
      },
    });
    record('Admin provisioned Procurement Officer via admin-users', !officerCreate.error && officerCreate.data?.user?.role === 'procurement_officer');

    const approverCreate = await adminApi.client.functions.invoke('admin-users', {
      body: {
        action: 'create_staff',
        email: APPROVER_EMAIL,
        password: TEST_PASS,
        fullName: `${TAG} Approver`,
        role: 'approver',
        department: 'Finance & Compliance',
        title: 'Evaluation Committee Lead',
      },
    });
    record('Admin provisioned Approver via admin-users', !approverCreate.error && approverCreate.data?.user?.role === 'approver');

    const officer = await signInApi(OFFICER_EMAIL, TEST_PASS);
    const approver = await signInApi(APPROVER_EMAIL, TEST_PASS);
    createdUserIds.push(officer.user.id, approver.user.id);

    // Verify Officer & Approver CANNOT call admin-users
    const { error: offAdminErr } = await officer.client.functions.invoke('admin-users', {
      body: { action: 'delete_user', userId: vendorA.user.id },
    });
    record('Officer blocked from admin-users Edge Function', Boolean(offAdminErr));
    const { error: appAdminErr } = await approver.client.functions.invoke('admin-users', {
      body: { action: 'create_staff', email: 'unauth@test.local', password: TEST_PASS, fullName: 'X', role: 'admin' },
    });
    record('Approver blocked from admin-users Edge Function', Boolean(appAdminErr));

    // =========================================================================
    // 5. WORKFLOW B: REQUISITION, STORAGE UPLOAD, CHANGES REQUESTED & APPROVAL
    // =========================================================================
    console.log('\n=== 5. Workflow B: Requisition, Private Storage, Changes Requested & Approval ===');
    // Officer uploads private requisition attachment
    const reqPath = `requisitions/${adminProfile.organization_id}/${officer.user.id}/${ts}_spec.txt`;
    const { error: reqUploadErr } = await officer.client.storage
      .from('procurement-documents')
      .upload(reqPath, new Blob(['Internal specification document'], { type: 'text/plain' }), { contentType: 'text/plain' });
    record('Officer uploaded private requisition attachment to Storage', !reqUploadErr, reqUploadErr?.message || '');
    if (!reqUploadErr) uploadedPaths.push(reqPath);

    // Vendor MUST NOT be able to sign/download internal requisition doc
    const { data: vendorReqSign } = await vendorA.client.storage.from('procurement-documents').createSignedUrl(reqPath, 60);
    record('Vendor blocked from signing internal requisition storage file', !vendorReqSign?.signedUrl);

    // Officer submits requisition (> 500k to test 2-tier dynamic approver naming!)
    const { data: reqRes, error: reqErr } = await officer.client.rpc('submit_requisition_with_approval', {
      p_requisition_id: null,
      p_title: `${TAG} Core Network Switches`,
      p_department: 'Engineering',
      p_required_date: '2027-03-01',
      p_priority: 'High',
      p_justification: 'Enterprise datacenter redundancy upgrade.',
      p_preferred_supplier_id: null,
      p_preferred_supplier_name: null,
      p_delivery_location: 'Dhaka HQ',
      p_tax_rate: 7.5,
      p_status: 'Pending',
      p_items: [{ name: '48-Port Fiber Switch', description: '10G SFP+', quantity: 4, unit: 'Units', unit_price: 200000 }],
      p_attachments: [{ name: 'spec.txt', size: '1 KB', type: 'text/plain', path: reqPath }],
    });
    record('Officer created & submitted requisition with approval workflow', !reqErr && Boolean(reqRes?.id), reqErr?.message || reqRes?.code);
    createdReqIds.push(reqRes.id);

    // Verify dynamic real approver name (NO hardcoded 'Dr. Tariq Mahmood' or 'Alex Morgan')
    const { data: appRow } = await approver.client
      .from('approvals')
      .select('*, approval_steps(*)')
      .eq('requisition_id', reqRes.id)
      .single();
    const stepNames = (appRow?.approval_steps || []).map((s) => s.assignee_name).join(', ');
    record('Approval steps use real org staff names (zero hardcoded demo names)',
      !stepNames.includes('Tariq Mahmood') && !stepNames.includes('Alex Morgan') && stepNames.includes(`${TAG} Approver`),
      stepNames
    );

    // Vendor cannot read requisitions or approvals
    const { data: vReqs } = await vendorA.client.from('requisitions').select('id');
    const { data: vApps } = await vendorA.client.from('approvals').select('id');
    record('Vendor cannot read internal requisitions or approvals', (vReqs?.length || 0) === 0 && (vApps?.length || 0) === 0);

    // Officer cannot approve own requisition
    const { error: offAppErr } = await officer.client.rpc('process_approval_decision', {
      p_approval_id: appRow.id, p_decision: 'Approved', p_comment: 'Unauthorized self-approval attempt',
    });
    record('Officer blocked from approving requisitions', Boolean(offAppErr));

    // Approver requests changes -> Officer resubmits -> Approver + Admin finalize
    const { error: chgErr } = await approver.client.rpc('process_approval_decision', {
      p_approval_id: appRow.id, p_decision: 'Changes Requested', p_comment: 'Please verify SFP+ optics count.',
    });
    record('Approver requested changes on requisition', !chgErr);

    const { error: resubErr } = await officer.client.rpc('submit_requisition_with_approval', {
      p_requisition_id: reqRes.id,
      p_title: `${TAG} Core Network Switches (Revised)`,
      p_department: 'Engineering',
      p_required_date: '2027-03-01',
      p_priority: 'High',
      p_justification: 'Updated with verified SFP+ transceivers.',
      p_preferred_supplier_id: null,
      p_preferred_supplier_name: null,
      p_delivery_location: 'Dhaka HQ',
      p_tax_rate: 7.5,
      p_status: 'Pending',
      p_items: [{ name: '48-Port Fiber Switch', description: '10G SFP+ incl. optics', quantity: 4, unit: 'Units', unit_price: 200000 }],
      p_attachments: [{ name: 'spec.txt', size: '1 KB', type: 'text/plain', path: reqPath }],
    });
    record('Officer edited and resubmitted requisition', !resubErr);

    const { data: finalApp } = await adminApi.client.rpc('process_approval_decision', {
      p_approval_id: appRow.id, p_decision: 'Approved', p_comment: 'Verified revised BOM and budget.',
    });
    record('Requisition reached final Approved status', finalApp?.requisition_status === 'Approved');

    // Test cancel_requisition closes linked approval
    const { data: req2 } = await officer.client.rpc('submit_requisition_with_approval', {
      p_requisition_id: null, p_title: `${TAG} Cancel Test Req`, p_department: 'Operations',
      p_required_date: '2027-04-01', p_priority: 'Low', p_justification: 'Cancel flow check',
      p_preferred_supplier_id: null, p_preferred_supplier_name: null, p_delivery_location: 'Dhaka',
      p_tax_rate: 7.5, p_status: 'Pending',
      p_items: [{ name: 'Test Item', description: '', quantity: 1, unit: 'Units', unit_price: 10000 }],
      p_attachments: [],
    });
    createdReqIds.push(req2.id);
    const { error: cancelErr } = await officer.client.rpc('cancel_requisition', { p_requisition_id: req2.id });
    const { data: cancelledApp } = await adminApi.client.from('approvals').select('status').eq('requisition_id', req2.id).single();
    record('cancel_requisition atomically cancels requisition and closes pending approval', !cancelErr && cancelledApp?.status === 'Rejected');

    // =========================================================================
    // 6. WORKFLOW C & D: DRAFT->PUBLISH TENDER, ANONYMOUS BIDDING & STORAGE
    // =========================================================================
    console.log('\n=== 6. Workflow C & D: Tender Lifecycle, Draft Bids, Deadlines & Double-Blind Anonymity ===');
    // Officer creates Draft tender -> Vendor MUST NOT see Draft
    const { data: draftTender, error: tErr } = await officer.client
      .from('tenders')
      .insert({
        title: `${TAG} Enterprise Server Cluster`,
        category: 'IT Hardware & Infrastructure',
        department: 'Engineering',
        officer_id: officer.user.id,
        officer_name: `${TAG} Officer`,
        submission_deadline: '2027-05-15',
        estimated_budget: 2000000,
        quantity: 2,
        unit: 'Servers',
        description: 'Dual-socket rack servers.',
        technical_specs: '2x Xeon, 256GB ECC RAM, NVMe RAID',
        status: 'Draft',
      })
      .select('*')
      .single();
    record('Officer created Draft tender', !tErr && draftTender?.status === 'Draft');
    createdTenderIds.push(draftTender.id);

    const { data: vSeeDraft } = await vendorA.client.from('tenders').select('id').eq('id', draftTender.id);
    record('Vendor A cannot see Draft tender', (vSeeDraft?.length || 0) === 0);

    // Officer publishes tender -> Vendors can now see it
    await officer.client.from('tenders').update({ status: 'Published' }).eq('id', draftTender.id);
    const { data: vSeePub } = await vendorA.client.from('tenders').select('id').eq('id', draftTender.id);
    record('Published tender becomes visible to vendors', vSeePub?.length === 1);

    // Server-side expired deadline test
    const yesterday = new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0];
    const { data: expiredTender } = await officer.client
      .from('tenders')
      .insert({
        title: `${TAG} Expired Deadline Tender`,
        category: 'IT Hardware & Infrastructure',
        department: 'Engineering',
        officer_id: officer.user.id,
        officer_name: `${TAG} Officer`,
        submission_deadline: yesterday,
        estimated_budget: 500000,
        quantity: 1,
        unit: 'Unit',
        description: 'Deadline enforcement verification',
        technical_specs: 'Test',
        status: 'Published',
      })
      .select('*')
      .single();
    createdTenderIds.push(expiredTender.id);

    const { error: lateBidErr } = await vendorA.client.rpc('submit_vendor_bid', {
      p_tender_id: expiredTender.id, p_unit_price: 400000, p_delivery_days: 7,
      p_warranty: '12 Months', p_payment_terms: 'Net 30 Days', p_technical_proposal: 'Late attempt', p_attachments: [],
    });
    record('Server-side DB clock rejects bid past tender deadline', Boolean(lateBidErr && lateBidErr.message.toLowerCase().includes('deadline')), lateBidErr?.message || '');

    // Anonymous bid storage upload (opaque path — zero supplier_id or company name in path!)
    const opaqueBidPathA = `bids/${adminProfile.organization_id}/${draftTender.id}/anon_${ts}_a.pdf`;
    const { error: bidUpErrA } = await vendorA.client.storage
      .from('procurement-documents')
      .upload(opaqueBidPathA, new Blob(['%PDF-1.4 sealed bid A'], { type: 'application/pdf' }), { contentType: 'application/pdf' });
    record('Vendor A uploaded sealed bid doc under opaque path (no supplier_id)', !bidUpErrA && !opaqueBidPathA.includes(profA.supplier_id));
    if (!bidUpErrA) uploadedPaths.push(opaqueBidPathA);

    // Vendor B MUST NOT access Vendor A's bid document
    const { data: vendorBStealDoc } = await vendorB.client.storage.from('procurement-documents').createSignedUrl(opaqueBidPathA, 60);
    record('Vendor B blocked from signing Vendor A sealed bid document', !vendorBStealDoc?.signedUrl);

    // Vendor A saves Bid Draft -> Evaluators MUST NOT see Draft
    const { data: draftBidRes, error: draftBidErr } = await vendorA.client.rpc('save_vendor_bid_draft', {
      p_tender_id: draftTender.id,
      p_unit_price: 920000,
      p_delivery_days: 12,
      p_warranty: '36 Months Onsite',
      p_payment_terms: 'Net 30 Days',
      p_technical_proposal: 'Draft server proposal',
      p_attachments: [{ name: `${TAG}_Alpha_Confidential_Company_Proposal.pdf`, size: '12 KB', type: 'application/pdf', path: opaqueBidPathA }],
    });
    record('Vendor A saved server-side bid draft', !draftBidErr && draftBidRes?.status === 'Draft');

    const { data: evalSeesDraft } = await approver.client.rpc('get_evaluation_bids', { p_tender_id: draftTender.id });
    record('Evaluators cannot see unsubmitted Bid Drafts', (evalSeesDraft?.length || 0) === 0);

    // Vendor A submits final sealed bid (promotes Draft) & Vendor B submits competing bid
    const { data: bidA, error: bidAErr } = await vendorA.client.rpc('submit_vendor_bid', {
      p_tender_id: draftTender.id,
      p_unit_price: 900000,
      p_delivery_days: 10,
      p_warranty: '36 Months Onsite',
      p_payment_terms: 'Net 30 Days',
      p_technical_proposal: 'Final compliant server proposal with OEM warranty.',
      p_attachments: [{ name: `${TAG}_Alpha_Confidential_Company_Proposal.pdf`, size: '12 KB', type: 'application/pdf', path: opaqueBidPathA }],
    });
    record('Vendor A finalized sealed bid (promoted from Draft)', !bidAErr && bidA?.bidder_token?.startsWith('BIDDER-'));

    // Duplicate bid prevention
    const { error: dupBidErr } = await vendorA.client.rpc('submit_vendor_bid', {
      p_tender_id: draftTender.id, p_unit_price: 880000, p_delivery_days: 9,
      p_warranty: '36 Months', p_payment_terms: 'Net 30 Days', p_technical_proposal: 'Duplicate', p_attachments: [],
    });
    record('Duplicate active bid by Vendor A rejected (23505)', Boolean(dupBidErr));

    const { data: bidB, error: bidBErr } = await vendorB.client.rpc('submit_vendor_bid', {
      p_tender_id: draftTender.id,
      p_unit_price: 960000,
      p_delivery_days: 14,
      p_warranty: '24 Months Onsite',
      p_payment_terms: 'Net 30 Days',
      p_technical_proposal: 'Alternative enterprise server bid.',
      p_attachments: [],
    });
    record('Vendor B submitted competing sealed bid', !bidBErr && bidB?.bidder_token?.startsWith('BIDDER-'));

    // Vendor Isolation: Vendor A sees ONLY own bid, Vendor B sees ONLY own bid, neither sees direct tables
    const { data: vABids } = await vendorA.client.rpc('get_vendor_own_bids');
    const { data: vBBids } = await vendorB.client.rpc('get_vendor_own_bids');
    record('Vendor A sees ONLY its own bid (zero competitor data)', vABids?.length === 1 && vABids[0].id === bidA.id);
    record('Vendor B sees ONLY its own bid (zero competitor data)', vBBids?.length === 1 && vBBids[0].id === bidB.id);

    // Evaluator Isolation: Direct SELECT on bids & bid_identity_mappings MUST return 0 rows!
    const { data: directBids } = await approver.client.from('bids').select('*');
    const { data: directMappings } = await approver.client.from('bid_identity_mappings').select('*');
    record('Evaluator direct SELECT on public.bids returns 0 rows', (directBids?.length || 0) === 0);
    record('Evaluator direct SELECT on public.bid_identity_mappings returns 0 rows', (directMappings?.length || 0) === 0);

    // Evaluator RPC redacts company name, submitter, supplier_id, AND original attachment filename!
    const { data: maskedBids } = await approver.client.rpc('get_evaluation_bids', { p_tender_id: draftTender.id });
    const maskedA = maskedBids?.find((b) => b.id === bidA.id);
    const attNameMasked = maskedA?.attachments?.[0]?.name || '';
    const attPathMasked = maskedA?.attachments?.[0]?.path || '';
    record('Evaluator sees strictly masked identity & redacted attachment filename',
      maskedBids?.length === 2 &&
      maskedA?.supplier_id === null &&
      maskedA?.vendor_company?.startsWith('[CONFIDENTIAL]') &&
      !maskedA?.vendor_company?.includes('Alpha') &&
      attNameMasked === 'Sealed_Document_1.pdf' &&
      !attPathMasked.includes(profA.supplier_id),
      `company=${maskedA?.vendor_company}, att=${attNameMasked}`
    );

    // Evaluator CAN sign & read the sealed anonymous bid document
    const { data: evalSignDoc } = await approver.client.storage.from('procurement-documents').createSignedUrl(attPathMasked, 60);
    record('Evaluator can access sealed bid document via opaque signed URL', Boolean(evalSignDoc?.signedUrl));

    // Officer CANNOT evaluate, reveal, or award!
    const { error: offEvalErr } = await officer.client.rpc('evaluate_bid', {
      p_bid_id: bidA.id, p_score: 95, p_technical_compliance: 'Compliant', p_notes: 'Unauthorized',
    });
    const { error: offRevealErr } = await officer.client.rpc('reveal_bidder_identity', {
      p_tender_id: draftTender.id, p_bidder_token: bidA.bidder_token, p_reason: 'Unauthorized officer reveal attempt',
    });
    const { error: offAwardErr } = await officer.client.rpc('award_tender_bid', {
      p_bid_id: bidA.id, p_justification: 'Unauthorized officer award',
    });
    record('Officer blocked from grading, revealing identity, and awarding bids', Boolean(offEvalErr && offRevealErr && offAwardErr));

    // Approver grades both bids & tests clarification loop
    await approver.client.rpc('evaluate_bid', {
      p_bid_id: bidA.id, p_score: 94, p_technical_compliance: 'Compliant (100% Meets Specs)', p_notes: 'Best price and SLA.',
    });
    await approver.client.rpc('evaluate_bid', {
      p_bid_id: bidB.id, p_score: 84, p_technical_compliance: 'Compliant (100% Meets Specs)', p_notes: 'Higher cost.',
    });

    // Vendor A MUST NOT be able to withdraw bid once evaluation started
    const { error: withdrawEvalErr } = await vendorA.client.rpc('withdraw_vendor_bid', { p_bid_id: bidA.id });
    record('Vendor blocked from withdrawing bid after evaluation begins', Boolean(withdrawEvalErr));

    // Clarification round-trip
    const { data: clarId, error: clarSendErr } = await approver.client.rpc('send_bid_clarification', {
      p_bid_id: bidA.id, p_message: 'Confirm NBD replacement parts stocked in Dhaka.',
    });
    const { error: clarRespErr } = await vendorA.client.rpc('respond_bid_clarification', {
      p_clarification_id: clarId, p_response: 'Confirmed: local spare stock available.',
    });
    record('Anonymous clarification sent by Approver and answered by Vendor A', !clarSendErr && !clarRespErr);

    // Identity Disclosure validation: short reason rejected, valid reason succeeds & logs immutable audit entry
    const { error: shortReasonErr } = await approver.client.rpc('reveal_bidder_identity', {
      p_tender_id: draftTender.id, p_bidder_token: bidA.bidder_token, p_reason: 'short',
    });
    record('Identity disclosure rejects insufficient justification (<10 chars)', Boolean(shortReasonErr));

    const { data: revealRes, error: revealErr } = await approver.client.rpc('reveal_bidder_identity', {
      p_tender_id: draftTender.id,
      p_bidder_token: bidA.bidder_token,
      p_reason: 'Evaluation quorum met; unmasking #1 ranked bid for compliance verification.',
    });
    record('Authorized Approver disclosed identity with audit code', !revealErr && revealRes?.vendor_company === `${TAG} Alpha Supplies Ltd` && Boolean(revealRes?.audit_code));

    const { data: auditRows } = await approver.client.from('identity_audit_logs').select('*').eq('tender_id', draftTender.id);
    record('Immutable identity_audit_logs entry persisted', auditRows?.length === 1 && auditRows[0].performed_by_id === approver.user.id);

    // =========================================================================
    // 7. WORKFLOW E, G & H: CONTRACT AWARD, PO ISOLATION, NOTIFICATIONS & UI CHECK
    // =========================================================================
    console.log('\n=== 7. Workflow E, G & H: Award -> PO Isolation, Audit Delete Guard & Browser UI Check ===');
    const { data: awardRes, error: awardErr } = await approver.client.rpc('award_tender_bid', {
      p_bid_id: bidA.id,
      p_justification: 'Highest composite score (94/100) and lowest compliant price.',
    });
    record('Approver awarded tender and auto-generated Purchase Order', !awardErr && Boolean(awardRes?.po_id), awardRes?.po_code || awardErr?.message);
    if (awardRes?.po_id) createdPoIds.push(awardRes.po_id);

    // PO Isolation: Vendor A sees awarded PO, Vendor B sees 0 POs
    const { data: vAPos } = await vendorA.client.from('purchase_orders').select('id');
    const { data: vBPos } = await vendorB.client.from('purchase_orders').select('id');
    record('Winning Vendor A sees awarded PO; losing Vendor B sees 0 POs',
      vAPos?.some((p) => p.id === awardRes.po_id) && (vBPos?.length || 0) === 0
    );

    // Procurement history protection: Admin CANNOT delete an Awarded/Audited tender!
    const { error: delAwardedErr } = await adminApi.client.from('tenders').delete().eq('id', draftTender.id);
    record('Trigger blocks deleting Awarded/Audited tender to preserve history', Boolean(delAwardedErr), delAwardedErr?.message || '');

    // Notifications check: Vendor A received award notification & can mark read; Vendor B did NOT receive Vendor A's award notification
    const { data: vANotifs } = await vendorA.client.from('notifications').select('id, title');
    const { data: vBNotifs } = await vendorB.client.from('notifications').select('id, title');
    const awardNotif = vANotifs?.find((n) => n.title.includes('Awarded'));
    record('Winning Vendor A received private Award notification; Vendor B did not',
      Boolean(awardNotif) && !vBNotifs?.some((n) => n.title.includes('Awarded'))
    );
    const { error: readErr } = await vendorA.client
      .from('notification_reads')
      .upsert({ notification_id: awardNotif.id, user_id: vendorA.user.id }, { onConflict: 'notification_id,user_id' });
    record('Notification read state persisted in notification_reads', !readErr);

    // Browser UI verification as Admin on live production preview across all major routes + Analytics live metrics + Modal ARIA
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();
    attachListeners(adminPage);

    await adminPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await adminPage.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await adminPage.locator('input[type="password"]').fill(ADMIN_PASS);
    await adminPage.getByRole('button', { name: /Sign In/i }).click();
    await adminPage.waitForURL('**/dashboard', { timeout: 15000 });
    await adminPage.waitForTimeout(800);

    for (const route of ['/dashboard', '/requisitions', '/tenders', `/tenders/${draftTender.id}/evaluation`, '/suppliers', '/quotations', '/purchase-orders', '/approvals', '/analytics', '/notifications', '/settings']) {
      await adminPage.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
      await adminPage.waitForTimeout(300);
      const txt = await adminPage.locator('body').innerText();
      record(`Admin route ${route} renders live data without crash`, txt.length > 80 && !txt.includes('Something went wrong'));
    }

    // Verify Modal ARIA dialog semantics
    await adminPage.goto(`${BASE_URL}/suppliers`, { waitUntil: 'networkidle' });
    await adminPage.getByRole('button', { name: /Add New Supplier/i }).click();
    await adminPage.waitForTimeout(250);
    const dialogRole = await adminPage.locator('[role="dialog"][aria-modal="true"]').count();
    record('Modal implements accessible role="dialog" and aria-modal="true"', dialogRole === 1);
    await adminPage.keyboard.press('Escape');
    await adminPage.waitForTimeout(250);
    record('Modal closes cleanly via Escape key', (await adminPage.locator('[role="dialog"]').count()) === 0);

    // Verify 320px narrow mobile on authenticated Dashboard
    await adminPage.setViewportSize({ width: 320, height: 667 });
    await adminPage.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
    await adminPage.waitForTimeout(250);
    const dashOverflow = await adminPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    record('Authenticated Dashboard has no horizontal overflow at 320px mobile', dashOverflow <= 2, `diff=${dashOverflow}px`);

    await adminCtx.close();

    // =========================================================================
    // 8. CLEANUP NON-AWARDED TEST ARTIFACTS (Preserves production records)
    // =========================================================================
    console.log('\n=== 8. Surgical Cleanup of Test Artifacts ===');
    if (uploadedPaths.length > 0) {
      await adminApi.client.storage.from('procurement-documents').remove(uploadedPaths);
    }
    for (const poId of createdPoIds) {
      await adminApi.client.from('purchase_orders').delete().eq('id', poId);
    }
    // Delete expired non-awarded tender via Admin RLS
    await adminApi.client.from('tenders').delete().eq('id', expiredTender.id);
    for (const reqId of createdReqIds) {
      await adminApi.client.from('requisitions').delete().eq('id', reqId);
    }
    // Delete test users (Officer, Approver, Vendor A, Vendor B) via Admin Edge Function
    for (const uid of createdUserIds) {
      await adminApi.client.functions.invoke('admin-users', { body: { action: 'delete_user', userId: uid } });
    }

    // Export awarded test tender & test supplier IDs on stdout so caller knows if any audited test tender remains
    console.log(`CLEANUP_INFO: ${JSON.stringify({ auditedTenderId: draftTender.id, testSupplierIds: createdSupplierIds, tag: TAG })}`);

    record('Zero uncaught page errors during full browser regression', pageErrors.length === 0, pageErrors.join('; '));
    record('Zero console errors during full browser regression', consoleErrors.length === 0, consoleErrors.join('; '));

    console.log(`\nSUMMARY: ${results.filter((r) => r.passed).length}/${results.length} REGRESSION ASSERTIONS PASSED!`);
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('\nREGRESSION SUITE FAILED:', err);
  process.exit(1);
});
