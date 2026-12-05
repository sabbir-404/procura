/**
 * Procura — Multi-Viewport Responsive, Visual & Functional UI/UX Audit Suite
 *
 * Uses isolated Playwright network route interception for populated/empty state
 * verification without mutating the live Supabase database or inserting dummy data.
 *
 * Usage:
 *   PROCURA_URL=http://localhost:4176 node tests/e2e/ui_responsive_audit.mjs
 */

import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE_URL = process.env.PROCURA_URL || 'http://localhost:4176';
const PROJECT_REF = 'hblfyuqnxgjdsiiwapoz';

const MOCK_USER_ID = '00000000-0000-4000-8000-000000000001';
const MOCK_ORG_ID = '00000000-0000-4000-8000-000000000010';
const MOCK_TENDER_ID = '00000000-0000-4000-8000-000000000100';

const FAKE_SESSION = {
  access_token: 'header.payload.signature',
  refresh_token: 'refresh-token-audit',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user: {
    id: MOCK_USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'admin@procura.com',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    user_metadata: { full_name: 'System Administrator' },
    app_metadata: { provider: 'email' },
    created_at: '2026-01-01T00:00:00Z',
  },
};

const ADMIN_PROFILE = {
  id: MOCK_USER_ID,
  email: 'admin@procura.com',
  full_name: 'System Administrator',
  role: 'admin',
  role_label: 'Organization Administrator',
  department: 'Procurement Governance',
  title: 'System Administrator',
  organization_id: MOCK_ORG_ID,
  organization_name: 'Procura Enterprise',
  supplier_id: null,
  location: '',
  phone: '',
  avatar_url: null,
  spend_authority: 50000000,
  account_status: 'Active',
  created_at: '2026-01-01T00:00:00Z',
};

const ORG_ROW = {
  id: MOCK_ORG_ID,
  name: 'Procura Enterprise',
  tin: '123-456-7890',
  bin: '001234567-0101',
  address: 'Corporate Procurement Directorate',
  currency: 'BDT (৳)',
  fiscal_year: 'July 1 – June 30',
  dofp_lead_limit: 500000,
  dofp_director_limit: 5000000,
  enforce_anonymous_bidding: true,
  require_quorum_min_bids: 3,
  auto_audit_identity_disclosure: true,
  created_at: '2026-01-01T00:00:00Z',
};

const POPULATED_FIXTURES = {
  suppliers: [
    {
      id: 'sup-1',
      code: 'SUP-117',
      name: 'Leading Edge Technologies & Enterprise Cloud Solutions Ltd',
      category: 'IT Hardware & Cloud',
      contact_person: 'Sabbir Islam',
      email: 'sabbirislam7088+procurement-desk@enterprise-supplier.example.com',
      phone: '+880 1711-000000',
      location: 'Banani Commercial Area, Dhaka',
      division: 'Dhaka',
      status: 'Preferred',
      rating: 4.8,
      on_time_delivery: 97.5,
      quality_score: 98.0,
      total_orders: 6,
      total_spend: 4250000,
      contract_expires: '2027-06-30',
      tags: [],
      ai_summary: '',
      created_at: '2026-12-04T10:15:29Z',
    },
    {
      id: 'sup-2',
      code: 'SUP-113',
      name: 'test',
      category: 'IT Hardware & Cloud',
      contact_person: 'test',
      email: 't@c.c',
      phone: '',
      location: '',
      division: '',
      status: 'Under Evaluation',
      rating: 4.5,
      on_time_delivery: 95.0,
      quality_score: 96.0,
      total_orders: 0,
      total_spend: 0,
      contract_expires: null,
      tags: [],
      ai_summary: '',
      created_at: '2026-11-30T09:28:56Z',
    },
  ],
  tenders: [
    {
      id: MOCK_TENDER_ID,
      code: 'TND-2026-001',
      requisition_id: null,
      title: 'Enterprise Workstation & Core Network Switch Upgrade Package',
      category: 'IT Hardware & Infrastructure',
      department: 'Information Technology',
      officer_id: MOCK_USER_ID,
      officer_name: 'System Administrator',
      publication_date: '2026-12-01',
      submission_deadline: '2026-12-28',
      estimated_budget: 2400000,
      quantity: 12,
      unit: 'Units',
      delivery_timeline: '14 Business Days',
      delivery_location: 'Central Warehouse',
      description: 'Sealed competitive tender for enterprise hardware under double-blind evaluation.',
      technical_specs: 'Enterprise specification matrix and warranty terms.',
      eligibility_criteria: 'Verified supplier registration.',
      evaluation_criteria: 'Technical (40%), Price (35%), Delivery SLA (15%), Warranty (10%)',
      required_documents: ['Trade License', 'Tax Certificate'],
      invited_vendors_count: 0,
      status: 'Under Evaluation',
      is_anonymous: true,
      awarded_bid_id: null,
      timeline: [],
      created_at: '2026-12-01T09:00:00Z',
    },
  ],
  requisitions: [
    {
      id: 'req-1',
      code: 'REQ-2026-001',
      title: 'Annual Core Switch & Security Firewall Refresh',
      requested_by_id: MOCK_USER_ID,
      requested_by_name: 'System Administrator',
      department: 'Information Technology',
      request_date: '2026-12-01',
      required_date: '2026-12-29',
      delivery_location: 'HQ Data Center',
      justification: 'Replace end-of-life network hardware.',
      estimated_amount: 1850000,
      priority: 'High',
      status: 'Pending',
      items: [{ name: 'Managed L3 Switch', quantity: 4, unit: 'Units', unitPrice: 462500 }],
      attachments: [],
      timeline: [],
      created_at: '2026-12-01T09:00:00Z',
    },
  ],
  purchase_orders: [
    {
      id: 'po-1',
      code: 'PO-2026-001',
      supplier_id: 'sup-1',
      supplier_name: 'Leading Edge Technologies & Enterprise Cloud Solutions Ltd',
      department: 'Information Technology',
      order_date: '2026-12-02',
      delivery_date: '2026-12-20',
      delivery_location: 'HQ Data Center',
      total_amount: 1450000,
      payment_status: 'Pending',
      order_status: 'Issued',
      tracking_number: 'TRK-2026-001',
      items: [{ name: 'Enterprise Server Node', quantity: 2, unit: 'Units', unitPrice: 725000, totalPrice: 1450000 }],
      timeline: [],
      created_at: '2026-12-02T10:00:00Z',
    },
  ],
  users: [
    { ...ADMIN_PROFILE, supplier_code: null, supplier_name: null, email_confirmed: true },
    {
      id: 'user-vendor-1',
      email: 'sabbirislam7088+procurement-desk@enterprise-supplier.example.com',
      full_name: 'Sabbir Islam',
      role: 'vendor',
      role_label: 'Verified Vendor (Supplier)',
      department: 'External Vendor',
      title: 'Authorized Representative',
      organization_id: MOCK_ORG_ID,
      organization_name: 'Procura Enterprise',
      supplier_id: 'sup-1',
      supplier_code: 'SUP-117',
      supplier_name: 'Leading Edge Technologies & Enterprise Cloud Solutions Ltd',
      account_status: 'Active',
      created_at: '2026-12-04T10:15:29Z',
    },
  ],
};

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, label, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    const msg = detail ? `${label} — ${detail}` : label;
    failures.push(msg);
    console.error(`  FAIL  ${msg}`);
  }
}

async function attachSupabaseFixtureRoute(ctx, { populated }) {
  await ctx.addInitScript(
    ({ key, session }) => {
      window.localStorage.setItem(key, JSON.stringify(session));
    },
    { key: `sb-${PROJECT_REF}-auth-token`, session: FAKE_SESSION }
  );

  await ctx.route(`**/${PROJECT_REF}.supabase.co/**`, async (route) => {
    const url = route.request().url();
    const json = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(data),
      });

    if (url.includes('/auth/v1/user')) return json(FAKE_SESSION.user);
    if (url.includes('/auth/v1/token')) return json(FAKE_SESSION);
    if (url.includes('/rest/v1/profiles')) {
      const accept = route.request().headers()['accept'] || '';
      return json(accept.includes('vnd.pgrst.object') ? ADMIN_PROFILE : [ADMIN_PROFILE]);
    }
    if (url.includes('/rest/v1/organizations')) {
      const accept = route.request().headers()['accept'] || '';
      return json(accept.includes('vnd.pgrst.object') ? ORG_ROW : [ORG_ROW]);
    }
    if (url.includes('/rest/v1/suppliers')) return json(populated ? POPULATED_FIXTURES.suppliers : []);
    if (url.includes('/rest/v1/tenders')) return json(populated ? POPULATED_FIXTURES.tenders : []);
    if (url.includes('/rest/v1/requisitions')) return json(populated ? POPULATED_FIXTURES.requisitions : []);
    if (url.includes('/rest/v1/purchase_orders')) return json(populated ? POPULATED_FIXTURES.purchase_orders : []);
    if (url.includes('/rest/v1/rpc/get_tender_bid_counts')) {
      return json(populated ? [{ tender_id: MOCK_TENDER_ID, bid_count: 2 }] : []);
    }
    if (url.includes('/functions/v1/admin-users')) {
      const users = populated ? POPULATED_FIXTURES.users : [];
      return json({
        users,
        totalFiltered: users.length,
        summary: {
          total: users.length,
          admins: users.filter((u) => u.role === 'admin').length,
          procurement_officers: 0,
          approvers: 0,
          vendors: users.filter((u) => u.role === 'vendor').length,
          active: users.length,
          pending_verification: 0,
          disabled: 0,
        },
        organization: { id: MOCK_ORG_ID, name: 'Procura Enterprise' },
        requireEmailVerification: false,
      });
    }
    return json([]);
  });
}

async function run() {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });

  try {
    console.log('\n[1] Public Pages Responsive Audit (6 Viewports: 1440, 1280, 1024, 768, 390, 320)');
    const viewports = [
      { name: '1440', width: 1440, height: 900 },
      { name: '1280', width: 1280, height: 800 },
      { name: '1024', width: 1024, height: 768 },
      { name: '768', width: 768, height: 1024 },
      { name: '390', width: 390, height: 844 },
      { name: '320', width: 320, height: 568 },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });

      for (const routePath of ['/', '/login', '/register-vendor']) {
        await page.goto(`${BASE_URL}${routePath}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(200);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        assert(!overflow, `Public ${routePath} @ ${vp.name}px has zero horizontal overflow`);
      }
      assert(errors.length === 0, `Public routes @ ${vp.name}px zero console/page errors`, errors.join('; '));
      await ctx.close();
    }

    console.log('\n[2] Authenticated App — Multi-Viewport Overflow, Table Fit, Focus & Modals (Populated Fixtures)');
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await attachSupabaseFixtureRoute(ctx, { populated: true });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });

      const appRoutes = [
        '/dashboard',
        '/suppliers',
        '/tenders',
        '/requisitions',
        '/purchase-orders',
        '/approvals',
        '/quotations',
        '/analytics',
        '/notifications',
        '/settings',
      ];

      for (const r of appRoutes) {
        await page.goto(`${BASE_URL}${r}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(250);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        assert(!overflow, `Populated ${r} @ ${vp.name}px has zero horizontal overflow`);
      }

      // Detailed desktop 1280px visual/layout assertions
      if (vp.width === 1280) {
        // Suppliers: verify Topbar heading not crushed, active sidebar has no blue outline on mouse click,
        // and Actions column fits visibly inside table container without clipping
        await page.goto(`${BASE_URL}/suppliers`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(300);

        const headingRect = await page.locator('header h1').boundingBox();
        assert(
          headingRect && headingRect.width >= 140,
          'Topbar page title ("Suppliers Directory") is not crushed at 1280px',
          `width=${headingRect?.width}`
        );

        await page.locator('aside a[href="/suppliers"]').click();
        await page.waitForTimeout(150);
        const focusStyle = await page.locator('aside a[href="/suppliers"]').evaluate((el) => {
          const cs = window.getComputedStyle(el);
          return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth };
        });
        assert(
          focusStyle.outlineStyle === 'none' || focusStyle.outlineWidth === '0px',
          'Active sidebar item has no browser-default blue outline on click',
          JSON.stringify(focusStyle)
        );

        const tableCheck = await page.evaluate(() => {
          const wrapper = document.querySelector('table')?.parentElement;
          const actionsTh = Array.from(document.querySelectorAll('table thead th')).at(-1);
          if (!wrapper || !actionsTh) return null;
          const wRect = wrapper.getBoundingClientRect();
          const aRect = actionsTh.getBoundingClientRect();
          return {
            wrapperOverflow: wrapper.scrollWidth - wrapper.clientWidth,
            actionsVisible: aRect.right <= wRect.right + 2,
          };
        });
        assert(
          tableCheck && tableCheck.actionsVisible && tableCheck.wrapperOverflow <= 4,
          'Suppliers table Actions column fits completely within 1280px without horizontal clipping',
          JSON.stringify(tableCheck)
        );

        // Verify filter & reset + modal open/close + accessible delete confirmation modal
        await page.getByLabel('Search suppliers').fill('Leading Edge');
        await page.waitForTimeout(150);
        const filteredRows = await page.locator('table tbody tr').count();
        assert(filteredRows === 1, 'Suppliers search filter narrows table to 1 matching row', `rows=${filteredRows}`);
        await page.getByRole('button', { name: /Reset/i }).click();
        await page.waitForTimeout(150);
        const resetRows = await page.locator('table tbody tr').count();
        assert(resetRows === 2, 'Suppliers Reset button restores all rows', `rows=${resetRows}`);

        await page.getByRole('button', { name: /Add New Supplier/i }).click();
        await page.waitForTimeout(200);
        assert(await page.getByRole('dialog').isVisible(), 'Add New Supplier modal opens cleanly');
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 2000 }).catch(() => {});
        assert((await page.getByRole('dialog').count()) === 0, 'Add New Supplier modal closes cleanly on Escape');

        // Verify Tenders table Actions column fits completely within 1280px
        await page.goto(`${BASE_URL}/tenders`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(250);
        const tendersTableCheck = await page.evaluate(() => {
          const wrapper = document.querySelector('table')?.parentElement;
          const actionsTh = Array.from(document.querySelectorAll('table thead th')).at(-1);
          if (!wrapper || !actionsTh) return null;
          const wRect = wrapper.getBoundingClientRect();
          const aRect = actionsTh.getBoundingClientRect();
          return {
            wrapperOverflow: wrapper.scrollWidth - wrapper.clientWidth,
            actionsVisible: aRect.right <= wRect.right + 2,
          };
        });
        assert(
          tendersTableCheck && tendersTableCheck.actionsVisible && tendersTableCheck.wrapperOverflow <= 4,
          'Tenders table Actions column fits completely within 1280px without clipping',
          JSON.stringify(tendersTableCheck)
        );

        // Verify Settings -> User Management table fits at 1280px
        await page.goto(`${BASE_URL}/settings`, { waitUntil: 'networkidle' });
        await page.getByRole('tab', { name: /User Management/i }).click();
        await page.waitForTimeout(350);
        const umTableCheck = await page.evaluate(() => {
          const wrapper = document.querySelector('table')?.parentElement;
          const actionsTh = Array.from(document.querySelectorAll('table thead th')).at(-1);
          if (!wrapper || !actionsTh) return null;
          const wRect = wrapper.getBoundingClientRect();
          const aRect = actionsTh.getBoundingClientRect();
          return {
            wrapperOverflow: wrapper.scrollWidth - wrapper.clientWidth,
            actionsVisible: aRect.right <= wRect.right + 2,
          };
        });
        assert(
          umTableCheck && umTableCheck.actionsVisible && umTableCheck.wrapperOverflow <= 4,
          'Settings User Management Actions column fits completely within 1280px without clipping',
          JSON.stringify(umTableCheck)
        );

        // Direct nested route refresh test
        await page.goto(`${BASE_URL}/requisitions/create`, { waitUntil: 'networkidle' });
        await page.reload({ waitUntil: 'networkidle' });
        const createHeadingVisible = await page.locator('h2').first().isVisible();
        assert(createHeadingVisible, 'Direct nested route /requisitions/create survives browser refresh');
      }

      assert(errors.length === 0, `Populated app @ ${vp.name}px zero console/page errors`, errors.join('; '));
      await ctx.close();
    }

    console.log('\n[3] Authenticated App — Clean Empty State Verification (1280px & 390px)');
    for (const vp of [
      { name: '1280', width: 1280, height: 800 },
      { name: '390', width: 390, height: 844 },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await attachSupabaseFixtureRoute(ctx, { populated: false });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      });

      for (const r of ['/dashboard', '/suppliers', '/tenders', '/requisitions', '/purchase-orders', '/settings']) {
        await page.goto(`${BASE_URL}${r}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(200);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        assert(!overflow, `Empty state ${r} @ ${vp.name}px renders cleanly without overflow`);
      }

      // Check AiInsightCard no longer mentions "Simulated recommendation"
      await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
      const bodyText = await page.locator('body').innerText();
      assert(
        !bodyText.includes('Simulated recommendation'),
        `Empty dashboard @ ${vp.name}px contains no "Simulated recommendation" label`
      );
      assert(errors.length === 0, `Empty state @ ${vp.name}px zero console/page errors`, errors.join('; '));
      await ctx.close();
    }
  } finally {
    await browser.close();
  }

  console.log(`\n=== UI/UX Responsive Audit Summary: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    console.error('Failures:\n - ' + failures.join('\n - '));
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal audit error:', err);
  process.exit(1);
});
