import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
const require = createRequire(import.meta.url);
const postcss = require(
  require.resolve('postcss', { paths: [require.resolve('@tailwindcss/postcss')] })
);
const css = (
  await postcss([require('@tailwindcss/postcss')({ base: process.cwd() })]).process(
    await readFile('src/app/globals.css', 'utf8'),
    { from: resolve('src/app/globals.css') }
  )
).css;
const bundle = await build({
  stdin: {
    contents: `import React from 'react';import{createRoot}from'react-dom/client';import{QueryClient,QueryClientProvider}from'@tanstack/react-query';import{SuppliersView}from'./src/components/suppliers/SuppliersView';import{SupplierDetailView}from'./src/components/suppliers/SupplierDetailView';import{SupplierApplicationReview}from'./src/components/suppliers/SupplierApplicationReview';import{SupplierApplicationsView}from'./src/components/suppliers/SupplierApplicationsView';import{canAccess}from'./src/lib/authorization/authorization';import{getRouteAccessRequirement}from'./src/lib/authorization/route-access';import{useAuthStore}from'./src/store/auth.store';import{usePathname}from'next/navigation';const root=createRoot(document.getElementById('root'));const viewer=document.cookie.includes('fixture-role=viewer');const type=viewer?'ADMIN':'SUPERADMIN',permissions=viewer?['VIEW_SUPPLIER']:[];useAuthStore.getState().setUser({id:'synthetic-admin',email:'admin@example.test',userType:type,status:'ACTIVE',emailVerified:true});useAuthStore.getState().setPermissions(permissions);const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});function Route(){const p=usePathname();if(!canAccess(type,permissions,getRouteAccessRequirement(p)))return <p>Access denied by route permissions</p>;if(p==='/dashboard/suppliers')return <SuppliersView/>;if(p==='/dashboard/supplier-applications'){const stage=new URLSearchParams(location.search).get('stage')==='verification'?'VERIFICATION':'APPLICATION';return <SupplierApplicationsView key={stage} initialStage={stage}/>;}return p.startsWith('/dashboard/supplier-applications/')?<SupplierApplicationReview key={p} id={p.split('/').at(-1)}/>:<SupplierDetailView key={p} supplierId={p.split('/').at(-1)}/>};root.render(<QueryClientProvider client={client}><Route/></QueryClientProvider>);`,
    loader: 'jsx',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'iife',
  jsx: 'automatic',
  define: {
    'process.env': JSON.stringify({
      NODE_ENV: 'development',
      NEXT_PUBLIC_API_URL: '/api',
      NEXT_PUBLIC_APP_ENV: 'local',
    }),
  },
  plugins: [
    {
      name: 'fixture-next',
      setup(builder) {
        builder.onResolve({ filter: /^next\/(navigation|link|image)$/ }, (args) => ({
          path: args.path,
          namespace: 'fixture',
        }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
          resolveDir: process.cwd(),
          contents:
            args.path === 'next/navigation'
              ? `import{useSyncExternalStore}from'react';const sub=f=>{window.addEventListener('popstate',f);return()=>window.removeEventListener('popstate',f)};const snap=()=>location.pathname+location.search;export function nav(path){history.pushState({},'',path);window.dispatchEvent(new PopStateEvent('popstate'))}export function useRouter(){return{push:nav,replace:nav}}export function useSearchParams(){useSyncExternalStore(sub,snap);return new URLSearchParams(location.search)}export function usePathname(){useSyncExternalStore(sub,snap);return location.pathname}`
              : args.path === 'next/link'
                ? `import React from'react';import{nav}from'next/navigation';export default function Link({href,children,...props}){return <a href={href} {...props} onClick={e=>{e.preventDefault();nav(href)}}>{children}</a>}`
                : `import React from'react';export default function Image({unoptimized,...props}){return <img {...props}/>}`,
          loader: 'jsx',
        }));
      },
    },
  ],
});
const identity = {
  supplierType: 'INDIVIDUAL',
  name: 'Synthetic CAD supplier',
  contactName: 'Synthetic CAD supplier',
  country: 'India',
  phone: '',
  website: '',
  role: 'Mechanical CAD designer',
};
const capabilities = {
  offerings: ['Native CAD assembly packages'],
  domains: ['Mechanical engineering', 'CAD/CAM'],
  modalities: ['CAD models'],
  formats: ['Siemens NX .prt', 'STEP'],
  countries: [],
  languages: [],
  description:
    'Mechanical CAD/CAM collection and engineering file preparation. Supplier-reported inventory requires verification.',
  collectionMethods: 'Workshop design and mould making',
  capacity: '13,730+ native NX files, supplier estimate; unique inventory not audited.',
  availability: 'Project-specific',
  equipment: '',
  experience: 'Mechanical design and mould-making',
  rights: 'Supplier claims workshop-origin rights; signed declaration pending.',
  compliance: 'Identity and licensing evidence pending',
  portfolio: 'https://example.test/portfolio',
  notes: 'Supplier declaration only',
};
const now = '2026-10-28T10:00:00.000Z';
const checklist = [
  ['identity', 'Identity Verification'],
  ['address', 'Address Verification'],
  ['rights', 'Data Ownership & Licensing Declaration'],
].map(([key, label]) => ({
  key,
  label,
  required: true,
  acceptedAlternatives: ['Accepted evidence'],
}));
const details = {
  legalName: '',
  registrationCountry: '',
  registrationNumber: '',
  address: '',
  notes: '',
};
const verificationBytes = Buffer.from('%PDF-1.7\nSynthetic verification document.\n%%EOF');
const verificationFile = {
  id: 'synthetic-document',
  requirementKey: 'identity',
  name: 'Synthetic identity.pdf',
  contentType: 'application/pdf',
  size: verificationBytes.length,
  createdAt: now,
};
const record = {
  recordId: 'application:synthetic-app',
  applicationId: 'synthetic-app',
  supplierId: 'synthetic-supplier',
  name: identity.name,
  email: 'cad-supplier@example.test',
  supplierType: 'INDIVIDUAL',
  country: 'India',
  logoUrl: null,
  domains: capabilities.domains,
  offerings: capabilities.offerings,
  stage: 'VERIFICATION_DRAFT',
  accountStatus: null,
  verificationStatus: 'DRAFT',
  contractComplete: null,
  reviewer: null,
  createdAt: now,
  updatedAt: now,
};
let model,
  notes,
  evidence,
  actions = [],
  errors = [],
  requests = [];
let pending;
const reset = () => {
  model = {
    record: { ...record },
    identity,
    capabilities,
    account: {
      id: 'synthetic-supplier',
      email: record.email,
      phone: null,
      emailVerified: true,
      contactEmail: record.email,
      contactEmailVerified: true,
      emergencyContact: null,
      lastLoginAt: now,
      onboardingCompletedAt: null,
    },
    source: {
      source: 'REVIEWED_ENQUIRY',
      requirementRef: 'REQ-SYNTHETIC',
      importRef: 'source:synthetic',
      createdAt: now,
    },
    review: {
      id: 'synthetic-app',
      email: record.email,
      version: 2,
      userId: 'synthetic-supplier',
      emailVerified: false,
      applicationStatus: 'INVITED',
      verificationStatus: 'DRAFT',
      identity,
      capabilities,
      verificationDetails: details,
      documentChecklist: checklist,
      documents: [],
      reviews: [
        {
          id: 'synthetic-review',
          phase: 'APPLICATION',
          version: 1,
          snapshot: {
            identity,
            capabilities,
            verificationDetails: details,
            documentChecklist: checklist,
            documents: [],
          },
          decision: 'INVITE',
          reason: null,
          submittedAt: now,
          reviewedAt: now,
          pickedByAdminId: 'synthetic-admin',
          internalNotes: 'PRIVATE RIGHTS FOLLOW-UP',
        },
      ],
      reason: null,
      reapplyAt: null,
      access: 'APPLICATION',
      canEdit: false,
      invitation: {
        id: 'synthetic-invitation',
        expiresAt: '2026-11-04T10:00:00.000Z',
        acceptedAt: null,
        revokedAt: null,
      },
      notifications: [
        {
          id: 'synthetic-notification',
          queuedAt: now,
          attempts: 1,
          nextAttemptAt: now,
          deliveryState: 'completed',
        },
      ],
    },
    reviewActors: { 'synthetic-review': { id: 'synthetic-admin', name: 'Review admin' } },
    contract: null,
    legacyKyc: {
      provider: 'SIGNZY',
      status: 'VERIFIED',
      failureReason: null,
      updatedAt: now,
      checks: [],
    },
    entries: [],
    entriesTotal: 0,
    activity: [],
    marketplace: null,
    permissions: { review: true, invite: true, analytics: true },
  };
  notes = [];
  evidence = [];
};
reset();
pending = structuredClone(model.review);
pending.id = 'pending-app';
pending.email = 'pending@example.test';
pending.identity = { ...identity, name: 'Synthetic pending applicant' };
pending.userId = null;
pending.applicationStatus = 'SUBMITTED';
pending.reviews[0].id = 'pending-review';
pending.reviews[0].decision = null;
pending.reviews[0].pickedByAdminId = null;
pending.reviews[0].snapshot.identity = pending.identity;
let previewScan = 'PENDING';
const previewImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jA3sAAAAASUVORK5CYII=', 'base64');
const supplierListItem = {
  supplier: {
    id: 'synthetic-supplier',
    email: record.email,
    phone: null,
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  },
  supplierProfile: {
    supplierType: 'INDIVIDUAL',
    companyName: null,
    individualName: identity.name,
    contactPersonName: identity.contactName,
    designation: identity.role,
    websiteUrl: null,
    contactEmail: record.email,
    contactEmailVerified: true,
    businessDomains: ['TECHNOLOGY'],
    primaryDomain: null,
    naturesOfDataProvided: capabilities.description,
    isOfflineContractDone: false,
    createdAt: now,
    updatedAt: now,
  },
  verification: { status: 'DRAFT', source: 'ONBOARDING' },
  country: 'India',
  capabilities,
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://fixture.test');
    const viewer = (req.headers.cookie ?? '').includes('fixture-role=viewer');
    requests.push({ path: url.pathname, query: url.search, method: req.method, viewer });
    if (url.pathname === '/style.css') {
      res.writeHead(200, { 'content-type': 'text/css' });
      return res.end(css);
    }
    if (url.pathname === '/bundle.js') {
      res.writeHead(200, { 'content-type': 'application/javascript' });
      return res.end(bundle.outputFiles[0].text);
    }
    if (!url.pathname.startsWith('/api/')) {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(
        '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body style="background:var(--bg-surface);color:var(--text-primary)"><main id="root"></main><script src="/bundle.js"></script></body></html>'
      );
    }
    let data;
    if (url.pathname.endsWith('/my-permissions'))
      data = { permissions: viewer ? ['VIEW_SUPPLIER'] : [] };
    else if (/^\/api\/v2\/admin\/suppliers\/[^/]+\/capacity$/.test(url.pathname)) {
      data = { limit: 1000, used: 50, remaining: 950, generation: 0, override: 1000 };
    } else if (url.pathname === '/api/v1/admin/suppliers') {
      let items = [
        supplierListItem,
        ...['SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'NOT_RECORDED'].map(
          (status) => ({
            ...supplierListItem,
            supplier: {
              ...supplierListItem.supplier,
              id: status,
              email: status.toLowerCase() + '@example.test',
            },
            supplierProfile: {
              ...supplierListItem.supplierProfile,
              individualName: 'Synthetic ' + status,
              isOfflineContractDone: status === 'APPROVED',
            },
            verification: { status, source: status === 'NOT_RECORDED' ? 'UNKNOWN' : 'ONBOARDING' },
          })
        ),
      ];
      if (url.searchParams.has('verificationStatus'))
        items = items.filter(
          (item) => item.verification.status === url.searchParams.get('verificationStatus')
        );
      if (url.searchParams.has('offlineContractDone'))
        items = items.filter(
          (item) =>
            item.supplierProfile.isOfflineContractDone ===
            (url.searchParams.get('offlineContractDone') === 'true')
        );
      data = { items, total: items.length, page: 1, pageSize: 20 };
    } else if (url.pathname === '/api/v1/admin/supplier-applications') {
      const verification = url.searchParams.get('phase') === 'VERIFICATION';
      const application = verification ? model.review : pending;
      const status = verification ? application.verificationStatus : application.applicationStatus;
      const filter = url.searchParams.get('state');
      const items = !filter || status === filter ? [{ ...application, updatedAt: now }] : [];
      data = { items, total: items.length, page: 1, pageSize: 20 };
    } else if (req.method === 'GET' && url.pathname === '/api/v1/admin/supplier-applications/pending-app') {
      data = pending;
    } else if (req.method === 'GET' && url.pathname === '/api/v1/admin/supplier-applications/synthetic-app') {
      data = model.review;
    } else if (url.pathname === '/api/v1/admin/supplier-verification-mfa') {
      assert.equal(viewer, false);
      data = { enrolled: true, enrollmentAvailable: false, verified: true };
    } else if (/^\/api\/v1\/admin\/supplier-applications\/synthetic-app\/documents\/synthetic-document\/(status|preview\/[12])$/.test(url.pathname)) {
      assert.equal(viewer, false);
      assert.equal(url.searchParams.get('reviewId'), 'verification-review');
      assert.equal(model.review.reviews[0].pickedByAdminId, 'synthetic-admin');
      if (url.pathname.endsWith('/status')) {
        data = { status: previewScan };
      } else if (previewScan === 'CLEAN') {
        res.writeHead(200, { 'content-type': 'image/png', 'x-page-count': '2', 'cache-control': 'private, no-store' });
        return res.end(previewImage);
      } else {
        res.writeHead(409, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: { code: 'DOCUMENT_SCAN_REQUIRED', message: 'Scan pending' } }));
      }
    } else if (url.pathname === '/api/v1/admin/supplier-applications/synthetic-app/documents/synthetic-document') {
      assert.equal(viewer, false);
      assert.equal(url.searchParams.get('reviewId'), 'verification-review');
      assert.equal(model.review.reviews[0].pickedByAdminId, 'synthetic-admin');
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'private, no-store' });
      return res.end(verificationBytes);
    } else if (url.pathname === '/api/v1/admin/suppliers/directory') {
      let items = [model.record];
      const stage = url.searchParams.get('stage');
      if (stage === 'NEEDS_REVIEW' && !model.record.stage.includes('SUBMITTED')) items = [];
      const q = url.searchParams.get('q');
      if (q && !JSON.stringify(model.record).toLowerCase().includes(q.toLowerCase())) items = [];
      data = { items, total: items.length, page: 1, pageSize: 20 };
    } else if (url.pathname.endsWith('/history')) {
      if (viewer) {
        res.writeHead(403, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ success: false, error: { message: 'Forbidden' } }));
      }
      data = {
        items:
          url.searchParams.get('kind') === 'INVITATION'
            ? [
                {
                  id: 'grant',
                  createdAt: now,
                  expiresAt: '2026-11-04T10:00:00.000Z',
                  acceptedAt: null,
                  revokedAt: null,
                  state: 'AWAITING_ACCEPTANCE',
                  createdBy: { id: 'synthetic-admin', name: 'Review admin' },
                },
              ]
            : url.searchParams.get('kind') === 'NOTE'
              ? notes
              : url.searchParams.get('kind') === 'EVIDENCE'
                ? evidence
                : [
                    {
                      id: 'audit1',
                      action: 'CREATED',
                      createdAt: now,
                      actor: { id: 'synthetic-admin', name: 'Review admin' },
                      description: 'Supplier capability import',
                    },
                  ],
        nextCursor: null,
      };
    } else if (req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const bytes = Buffer.concat(chunks);
      const isFile = url.pathname.endsWith('/evidence');
      const body = isFile ? bytes : JSON.parse(bytes.toString());
      actions.push({ path: url.pathname, body, headers: req.headers });
      if (url.pathname.endsWith('/notes')) {
        notes.unshift({
          id: 'note' + notes.length,
          kind: 'NOTE',
          body: body.body,
          name: null,
          sourceUrl: null,
          contentType: null,
          size: null,
          sha256: null,
          createdAt: now,
          author: { id: 'synthetic-admin', name: 'Review admin' },
        });
        data = { id: notes[0].id };
      } else if (isFile) {
        const metadata = JSON.parse(
          Buffer.from(req.headers['x-evidence-metadata'], 'base64').toString()
        );
        evidence.push({
          id: 'evidence1',
          kind: 'EVIDENCE',
          body: metadata.summary,
          name: metadata.name,
          sourceUrl: metadata.sourceUrl,
          contentType: req.headers['content-type'],
          size: bytes.length,
          sha256: 'synthetic-sha256',
          createdAt: now,
          author: { id: 'synthetic-admin', name: 'Review admin' },
        });
        data = { id: 'evidence1' };
      } else if (url.pathname.endsWith('/pick')) {
        const target = url.pathname === '/api/v1/admin/supplier-applications/synthetic-app/pick'
          ? model.review
          : pending;
        target.reviews[0].pickedByAdminId = 'synthetic-admin';
        data = target;
      } else if (url.pathname.endsWith('/decision')) {
        assert.equal(body.reviewId, 'pending-review');
        assert.equal(body.version, pending.version);
        pending.reviews[0].decision = body.decision;
        pending.version++;
        pending.applicationStatus = 'INVITED';
        data = pending;
      } else data = model.review;
    } else if (url.pathname.includes('/evidence/'))
      data = { url: 'https://private.example.test/download' };
    else {
      data = structuredClone(model);
      if (viewer) {
        data.review = null;
        data.entries = [];
        data.activity = [];
        data.permissions = { review: false, invite: false, analytics: false };
      }
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ success: true, data }));
  } catch (error) {
    errors.push(error.message);
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: { message: error.message } }));
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
const artifacts = resolve('.artifacts/supplier-workspace');
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
page.setDefaultTimeout(10000);
const browserErrors = [];
page.on('pageerror', (e) => browserErrors.push(e.message));
try {
  // Exercise the actual route components, not a test-only shared route. Only
  // account rows belong in Suppliers; applications keep their original UI.
  await page.goto(base + '/dashboard/supplier-applications');
  await page.getByRole('heading', { name: 'Review queue', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Synthetic pending applicant', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Document verification', exact: true }).click();
  await page.getByText('Nothing is awaiting review', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Show all statuses', exact: true }).click();
  await page.getByRole('link', { name: identity.name, exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Applications', exact: true }).click();
  assert.equal(await page.getByRole('tab', { name: 'Capabilities', exact: true }).count(), 0);
  await page.getByRole('link', { name: 'Synthetic pending applicant', exact: true }).click();
  await page.getByRole('heading', { name: 'Exact submitted information', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Back to applications', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Application qualification', exact: true }).waitFor();
  assert.equal(await page.getByRole('tab', { name: 'Capabilities', exact: true }).count(), 0);
  assert.equal(await page.getByRole('tab', { name: 'Source evidence', exact: true }).count(), 0);
  assert(
    !requests.some((r) => r.path.includes('/suppliers/directory')),
    'Application screens must use the original application API'
  );
  assert.equal(await page.getByRole('button', { name: 'Invite supplier', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Assign to me', exact: true }).click();
  await page.getByRole('button', { name: 'Request information', exact: true }).click();
  const requestInfo = page.getByRole('dialog', { name: 'Request information', exact: true });
  assert(await requestInfo.getByRole('button', { name: 'Confirm', exact: true }).isDisabled());
  await requestInfo.getByLabel('Supplier feedback (required)').fill('Provide the requested capability information.');
  assert(await requestInfo.getByRole('button', { name: 'Confirm', exact: true }).isEnabled());
  await requestInfo.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Invite supplier', exact: true }).click();
  await page.getByRole('dialog', { name: 'Invite supplier', exact: true })
    .getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByRole('heading', { name: 'Invitation', exact: true }).waitFor();
  assert(
    actions.some(
      (a) =>
        a.path === '/api/v1/admin/supplier-applications/pending-app/decision' &&
        a.body.reviewId === 'pending-review' &&
        a.body.version === 2
    )
  );
  await page.screenshot({
    path: resolve(artifacts, 'restored-application-review.png'),
    fullPage: true,
  });
  await page.goto(base + '/dashboard/suppliers');
  await page.getByRole('tab', { name: 'All suppliers', exact: true }).waitFor();
  const account = page.getByRole('link', { name: 'Open supplier ' + record.email, exact: true });
  await account.waitFor();
  assert.equal(await page.getByText('Synthetic pending applicant', { exact: true }).count(), 0);
  await page.getByRole('columnheader', { name: 'Verification status', exact: true }).waitFor();
  for (const label of [
    'Not submitted',
    'Under review',
    'Changes requested',
    'Approved',
    'Rejected',
    'Not recorded',
  ])
    await page.getByText(label, { exact: true }).waitFor();
  assert(!/Signzy|KYC Status|Not Started/i.test(await page.locator('body').innerText()));
  await page.getByRole('combobox', { name: 'Verification status', exact: true }).click();
  await page.getByRole('option', { name: 'Rejected', exact: true }).click();
  await page.getByText('1 supplier account', { exact: true }).waitFor();
  assert.equal(await account.count(), 0);
  await page.getByRole('combobox', { name: 'Verification status', exact: true }).click();
  await page.getByRole('option', { name: 'All verification states', exact: true }).click();
  await account.waitFor();
  await page.getByRole('combobox', { name: 'Contract', exact: true }).click();
  await page.getByRole('option', { name: 'Completed', exact: true }).click();
  await page.getByText('1 supplier account', { exact: true }).waitFor();
  await page.getByRole('combobox', { name: 'Contract', exact: true }).click();
  await page.getByRole('option', { name: 'All contracts', exact: true }).click();
  await account.waitFor();
  assert(
    requests.some(
      (r) => r.path === '/api/v1/admin/suppliers' && r.query.includes('verificationStatus=REJECTED')
    )
  );
  assert(
    requests.some(
      (r) => r.path === '/api/v1/admin/suppliers' && r.query.includes('offlineContractDone=true')
    )
  );

  assert(
    !requests.some((r) => r.path === '/api/v1/admin/suppliers/directory'),
    'Supplier list must use the account directory API'
  );
  for (const theme of ['light', 'dark'])
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1050 });
      await page.evaluate(
        (theme) => document.documentElement.classList.toggle('dark', theme === 'dark'),
        theme
      );
      await page.screenshot({
        path: resolve(artifacts, `directory-${theme}-${width}.png`),
        fullPage: true,
      });
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'Directory viewport overflow'
      );
      if (width === 1440) {
        const bounds = await page
          .getByRole('columnheader', { name: 'Verification status', exact: true })
          .boundingBox();
        assert(
          bounds && bounds.x + bounds.width <= width,
          'Verification status must remain visible on desktop'
        );
      }
    }
  await account.click();
  assert(new URL(page.url()).pathname === '/dashboard/suppliers/synthetic-supplier');
  model.review.verificationStatus = 'SUBMITTED';
  model.review.reviews.unshift({
    ...model.review.reviews[0],
    id: 'verification-review',
    phase: 'VERIFICATION',
    version: model.review.version,
    decision: null,
    reviewedAt: null,
    pickedByAdminId: null,
    snapshot: { ...model.review.reviews[0].snapshot, documents: [verificationFile] },
  });
  await page.reload();
  await page.getByRole('tab', { name: 'Verification', exact: true }).click();
  assert(!/Signzy|Historical provider verification/i.test(await page.locator('body').innerText()));
  const document = page.getByRole('button', { name: /Synthetic identity\.pdf/ });
  await document.waitFor();
  assert(await document.isDisabled());
  await page.getByRole('button', { name: 'Assign to me', exact: true }).click();
  const downloadEvent = page.waitForEvent('download');
  await document.click();
  const download = await downloadEvent;
  assert.equal(download.suggestedFilename(), 'verification-synthetic-document.pdf');
  assert.deepEqual(await readFile(await download.path()), verificationBytes);
  assert.equal(page.context().pages().length, 1);
  await page.getByRole('tab', { name: 'Capabilities', exact: true }).click();
  await page.getByText(capabilities.capacity, { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Reviews & activity', exact: true }).click();
  await page
    .getByLabel('Add a private note', { exact: true })
    .fill('Private source rights follow-up');
  await page.getByRole('button', { name: 'Save note', exact: true }).click();
  await page.getByText('Private source rights follow-up', { exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Source evidence', exact: true }).click();
  const payload = Buffer.from(JSON.stringify({ synthetic: true, source: 'x'.repeat(130000) }));
  await page
    .getByLabel('Evidence file', { exact: true })
    .setInputFiles({ name: 'review.json', mimeType: 'application/json', buffer: payload });
  await page
    .getByLabel('Evidence summary', { exact: true })
    .fill('Original synthetic source review');
  await page.getByRole('button', { name: 'Store private evidence', exact: true }).click();
  await page.getByRole('button', { name: 'review.json', exact: true }).waitFor();
  assert.equal(actions.find((a) => a.path.endsWith('/evidence')).body.length, payload.length);
  await page.getByRole('tab', { name: 'Capabilities', exact: true }).click();
  for (const theme of ['light', 'dark'])
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1050 });
      await page.evaluate(
        (theme) => document.documentElement.classList.toggle('dark', theme === 'dark'),
        theme
      );
      await page.screenshot({
        path: resolve(artifacts, `detail-${theme}-${width}.png`),
        fullPage: true,
      });
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'Detail viewport overflow'
      );
    }
  await page.getByRole('link', { name: 'Back to suppliers', exact: true }).click();
  await page.getByRole('tab', { name: 'All suppliers', exact: true }).waitFor();
  model.review.reviews[0].snapshot.documents = [{ ...verificationFile, accessMode: 'PORTAL' }];
  model.review.reviews[0].pickedByAdminId = 'someone-else';
  await page.goto(base + '/dashboard/supplier-applications/synthetic-app');
  await page.getByText('Assigned to another reviewer', { exact: true }).waitFor();
  const previewButton = page.getByRole('button', { name: 'Open Synthetic identity.pdf', exact: true });
  assert(await previewButton.isDisabled());
  assert.equal(await page.getByRole('button', { name: 'Approve verification', exact: true }).count(), 0);
  model.review.reviews[0].pickedByAdminId = 'synthetic-admin';
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await previewButton.click();
  const previewDialog = page.getByRole('dialog', { name: 'Verification document', exact: true });
  await previewDialog.getByText('The security check has not cleared this file yet.', { exact: false }).waitFor();
  previewScan = 'CLEAN';
  await previewDialog.getByRole('button', { name: 'Retry preview' }).click();
  await previewDialog.getByRole('img', { name: 'Verification document page 1', exact: true }).waitFor();
  await previewDialog.getByRole('button', { name: 'Next', exact: true }).click();
  await previewDialog.getByRole('img', { name: 'Verification document page 2', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByText('1 of 1 opened on this page', { exact: true }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Review viewport overflow');
  await page.getByRole('link', { name: 'Back to document verification', exact: true }).click();
  await page.getByRole('tab', { name: 'Document verification', exact: true, selected: true }).waitFor();
  const viewer = await browser.newContext();
  await viewer.addCookies([{ name: 'fixture-role', value: 'viewer', url: base }]);
  const restricted = await viewer.newPage();
  restricted.on('pageerror', (e) => browserErrors.push(e.message));
  await restricted.goto(base + '/dashboard/suppliers/synthetic-supplier');
  await restricted.getByRole('tab', { name: 'Capabilities', exact: true }).waitFor();
  assert.equal(
    await restricted.getByRole('tab', { name: 'Source evidence', exact: true }).count(),
    0
  );
  assert.equal(
    await restricted.getByRole('tab', { name: 'Reviews & activity', exact: true }).count(),
    0
  );
  await restricted.getByRole('tab', { name: 'Verification', exact: true }).click();
  await restricted
    .getByText('Document evidence and review decisions require supplier verification permission.', {
      exact: true,
    })
    .waitFor();
  assert(
    !(await restricted
      .locator('body')
      .innerText()
      .then((t) => t.includes('PRIVATE RIGHTS FOLLOW-UP')))
  );
  await restricted.goto(base + '/dashboard/supplier-applications/pending-app');
  await restricted.getByText('Access denied by route permissions', { exact: true }).waitFor();
  assert(
    !requests.some((r) => r.viewer && r.path.startsWith('/api/v1/admin/supplier-applications'))
  );
  await viewer.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(browserErrors, []);
  await writeFile(
    resolve(artifacts, 'verification.json'),
    JSON.stringify(
      {
        accountDirectoryOnly: true,
        currentVerificationAndContractFilters: true,
        providerKycRemoved: true,
        applicationScreensSeparated: true,
        privateNoteSaved: true,
        sourceUploadBytes: payload.length,
        originalApplicationReviewPickAndDecision: true,
        assignedReviewerDocumentDownload: true,
        restrictedRoleRedaction: true,
        responsiveThemes: ['light', 'dark'],
        viewports: [1440, 390],
        browserErrors,
      },
      null,
      2
    )
  );
  console.log(
    'Supplier browser checks passed: account-only directory, current verification and contract filters, no provider KYC, unchanged application review, private notes/evidence, restricted access and responsive themes.'
  );
} catch (error) {
  await page.screenshot({ path: resolve(artifacts, 'failure.png'), fullPage: true });
  await writeFile(resolve(artifacts, 'failure.html'), await page.content());
  throw error;
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
