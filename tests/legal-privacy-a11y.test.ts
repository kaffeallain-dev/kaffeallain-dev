import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  LEGAL_PAGE_IDS,
  LEGAL_ROUTES,
  LEGAL_BUSINESS_DETAILS,
  resolveLegalRoute
} from '../src/data/legalConfig';
import { LEGAL_CONTENT } from '../src/data/legalContent';
import { sanitizeCsvCell } from '../src/lib/utils';
import { commonFoods } from '../src/data/foodDatabase';
import { COACHING_DISCLAIMER, COACHING_DISCLAIMER_FR } from '../src/lib/nutritionGuidelines';
import { createIpRateLimiter } from '../src/server/detectFoodGuards';
import { BetaTesterSlotStore } from '../src/server/billingStore';
import { lookupBarcodeProduct } from '../src/features/vision/data/barcodeLookup';

const ROOT = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

async function runTests() {
  // 1. Legal route resolution
  assert.equal(resolveLegalRoute('/privacy'), 'privacy');
  assert.equal(resolveLegalRoute('/terms'), 'terms');
  assert.equal(resolveLegalRoute('/cookies'), 'cookies');
  assert.equal(resolveLegalRoute('/refund'), 'refund');
  assert.equal(resolveLegalRoute('/delete-account'), 'delete-account');
  assert.equal(resolveLegalRoute('/privacy/'), 'privacy');
  assert.equal(resolveLegalRoute('/delete-account/'), 'delete-account');
  assert.equal(resolveLegalRoute('/privacy-policy'), 'privacy');
  assert.equal(resolveLegalRoute('/tos'), 'terms');
  assert.equal(resolveLegalRoute('/remboursement'), 'refund');
  assert.equal(resolveLegalRoute('/supprimer-compte'), 'delete-account');
  assert.equal(resolveLegalRoute('/dashboard'), null);
  assert.equal(resolveLegalRoute(''), null);

  // 2. Bilingual legal content completeness & business email
  assert.equal(LEGAL_BUSINESS_DETAILS.supportEmail, 'kaffeallain@gmail.com');
  for (const pageId of LEGAL_PAGE_IDS) {
    assert.ok(LEGAL_ROUTES[pageId].startsWith('/'), `Route missing for ${pageId}`);
    for (const lang of ['en', 'fr'] as const) {
      const doc = LEGAL_CONTENT[lang][pageId];
      assert.ok(doc, `Missing legal doc ${lang}.${pageId}`);
      assert.ok(doc.title.trim().length > 3, `Empty title in ${lang}.${pageId}`);
      assert.ok(doc.subtitle.trim().length > 10, `Empty subtitle in ${lang}.${pageId}`);
      assert.ok(doc.sections.length >= 2, `Expected >=2 sections in ${lang}.${pageId}`);
      for (const sec of doc.sections) {
        assert.ok(sec.heading.trim().length > 0, `Empty heading in ${lang}.${pageId}`);
        assert.ok(sec.paragraphs.length > 0 || (sec.bullets && sec.bullets.length > 0));
      }
    }
  }

  // 3. CSV formula sanitization
  assert.equal(sanitizeCsvCell('=CMD()'), `"'=CMD()"`);
  assert.equal(sanitizeCsvCell('+1+1'), `"'+1+1"`);
  assert.equal(sanitizeCsvCell('-10'), `"'-10"`);
  assert.equal(sanitizeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(sanitizeCsvCell(' =HYPERLINK("x")'), `"' =HYPERLINK(""x"")"`);
  assert.equal(sanitizeCsvCell('Ndolé & Plantain'), `"Ndolé & Plantain"`);
  assert.equal(sanitizeCsvCell(420), `"420"`);

  // 4. index.html, external theme-init.js, and SW cache
  const indexHtml = readWorkspaceFile('index.html');
  assert.equal(/fonts\.googleapis\.com/i.test(indexHtml), false, 'index.html must not load Google Fonts');
  assert.equal(/fonts\.gstatic\.com/i.test(indexHtml), false, 'index.html must not preconnect gstatic');
  assert.ok(indexHtml.includes('/theme-init.js'), 'index.html must reference /theme-init.js');
  assert.equal(
    /classList\.add\(['"]dark['"]\)/.test(indexHtml),
    false,
    'index.html should not contain inline dark-mode script body'
  );
  const themeInitJs = readWorkspaceFile('public/theme-init.js');
  assert.ok(themeInitJs.includes('mboafit_theme'), 'public/theme-init.js must apply saved theme');
  const swJs = readWorkspaceFile('public/sw.js');
  assert.ok(swJs.includes('/theme-init.js'), 'public/sw.js must precache /theme-init.js');

  // 5. Security headers in firebase.json
  const firebaseJson = readWorkspaceFile('firebase.json');
  for (const headerName of [
    'Content-Security-Policy',
    'Permissions-Policy',
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Strict-Transport-Security'
  ]) {
    assert.ok(firebaseJson.includes(headerName), `firebase.json missing header ${headerName}`);
  }

  // 6. Food database normalization & ChopLab trademark/claim scrub
  assert.ok(commonFoods.length >= 620, `foodDatabase must contain >= 620 entries (3x expansion), got ${commonFoods.length}`);
  const seenFoodIds = new Set<string>();
  for (const f of commonFoods) {
    assert.equal(seenFoodIds.has(f.id), false, `Duplicate food id: ${f.id}`);
    seenFoodIds.add(f.id);
  }
  assert.equal(
    commonFoods.some(f => f.id === 'sf8'),
    false,
    'Duplicate unverified sf8 entry must remain removed'
  );
  const chopLabEngineSrc = readWorkspaceFile('src/features/arena/chopLabEngine.ts');
  assert.equal(
    /['"`][^'"`\r\n]*Indomie[^'"`\r\n]*['"`]/.test(chopLabEngineSrc),
    false,
    'chopLabEngine user-facing strings must not contain brand name Indomie'
  );

  // 7. Ephemeral IP rate limiter
  const limiter = createIpRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  assert.equal(limiter.check('203.0.113.10', 1000).allowed, true);
  assert.equal(limiter.check('203.0.113.10', 2000).allowed, true);
  const blocked = limiter.check('203.0.113.10', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok((blocked.retryAfterSeconds ?? 0) >= 1);
  assert.equal(limiter.check('198.51.100.7', 3000).allowed, true);

  // 8. BetaTesterSlotStore.purgeUserData using isolated temp file
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mboafit-purge-test-'));
  const tempSlotsFile = path.join(tempDir, 'slots.json');
  try {
    const store = new BetaTesterSlotStore({ storageFilePath: tempSlotsFile });
    const initialSlots = store.listSlotsForAdmin();
    assert.equal(initialSlots.length, 10);

    const slot1Code = initialSlots[0].code;
    store.assignSlot(1, { email: 'tester1@example.com', label: 'Temp Test' });
    const claimRes = store.claimInviteSlot({
      ownerId: 'uid_test_purge_1',
      email: 'tester1@example.com',
      emailVerified: true,
      displayName: 'Should Not Persist',
      inviteCode: slot1Code
    });
    assert.equal(claimRes.ok, true);

    const afterClaim = store.listSlotsForAdmin().find(s => s.slotNumber === 1)!;
    assert.equal(afterClaim.status, 'claimed');
    assert.equal(afterClaim.claimedByName, undefined, 'claimedByName must not be stored');

    const purgeRes = store.purgeUserData('uid_test_purge_1', 'tester1@example.com', true);
    assert.equal(purgeRes.removedSlots, 1);

    const afterPurge = store.listSlotsForAdmin().find(s => s.slotNumber === 1)!;
    assert.equal(afterPurge.status, 'available');
    assert.equal(afterPurge.claimedByOwnerId, undefined);
    assert.equal(afterPurge.claimedByEmail, undefined);
    assert.equal(afterPurge.assignedEmail, undefined);
    assert.equal(afterPurge.assignedLabel, undefined);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  // 9. Browser runtime barcodeLookup must never call world.openfoodfacts.org directly
  const origWindow = (globalThis as Record<string, unknown>).window;
  const origFetch = globalThis.fetch;
  const fetchedUrls: string[] = [];
  try {
    (globalThis as Record<string, unknown>).window = {};
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      fetchedUrls.push(String(input));
      return new Response(JSON.stringify({ error: 'proxy unavailable' }), { status: 503 });
    }) as typeof fetch;

    const barcodeResult = await lookupBarcodeProduct('3017620422003');
    assert.equal(barcodeResult.found, false);
    assert.ok(fetchedUrls.length >= 1, 'Expected client lookup to query /api/barcode proxy');
    assert.ok(
      fetchedUrls.every(url => url.startsWith('/api/barcode/')),
      `Unexpected external fetch from browser context: ${fetchedUrls.join(', ')}`
    );
    assert.equal(
      fetchedUrls.some(url => url.includes('world.openfoodfacts.org')),
      false,
      'Browser runtime must not fall back directly to world.openfoodfacts.org'
    );
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = origWindow;
    }
    globalThis.fetch = origFetch;
  }

  // 10. Coaching disclaimer safety (no restricted empty-insights target words)
  for (const disclaimer of [COACHING_DISCLAIMER, COACHING_DISCLAIMER_FR]) {
    const lower = disclaimer.toLowerCase();
    for (const forbidden of ['budget', 'deficit', 'skipped', '2000']) {
      assert.equal(lower.includes(forbidden), false, `Disclaimer contains forbidden word: ${forbidden}`);
    }
  }

  // 11. Source/static regression assertions for key consent, deletion, privacy, & a11y hooks
  const welcomeSrc = readWorkspaceFile('src/components/WelcomeScreen.tsx');
  assert.ok(welcomeSrc.includes('welcome-google-consent'));

  const upgradeSrc = readWorkspaceFile('src/components/UpgradeModal.tsx');
  assert.ok(upgradeSrc.includes('upgrade-invite-consent'));
  assert.ok(upgradeSrc.includes('checkout-disabled-banner'));

  const settingsSrc = readWorkspaceFile('src/views/SettingsView.tsx');
  assert.ok(settingsSrc.includes('settings-google-consent'));
  assert.ok(settingsSrc.includes('settings-health-consent'));
  assert.ok(settingsSrc.includes('delete-account-modal'));
  assert.ok(settingsSrc.includes('settings-legal-links'));

  for (const disclaimerFile of [
    'src/features/insights/presentation/InsightsView.tsx',
    'src/components/SummaryScreen.tsx',
    'src/views/LogFoodView.tsx'
  ]) {
    const src = readWorkspaceFile(disclaimerFile);
    assert.ok(
      src.includes('data-testid="medical-disclaimer"'),
      `${disclaimerFile} missing medical-disclaimer`
    );
  }

  const serverSrc = readWorkspaceFile('server.ts');
  assert.ok(serverSrc.includes('/api/billing/my-data'));

  const monthlyRecapSrc = readWorkspaceFile('src/features/recap/MonthlyRecapView.tsx');
  const saveFocusIdx = monthlyRecapSrc.indexOf('monthly-recap-save-focus-btn');
  const cardBackEndIdx = monthlyRecapSrc.indexOf('monthly_recap_tap_to_flip_back');
  assert.ok(saveFocusIdx > cardBackEndIdx && cardBackEndIdx > 0, 'Save focus button must sit outside flip card');

  const cameraSrc = readWorkspaceFile('src/components/CameraScreen.tsx');
  assert.ok(
    cameraSrc.includes('EXIF stripped') && cameraSrc.includes("onOpenLegal('privacy')"),
    'CameraScreen must keep visible EXIF/privacy disclosure with link to privacy policy'
  );

  const i18nSrc = readWorkspaceFile('src/lib/i18n.ts');
  for (const altKey of ['pending_scan_photo_alt', 'results_captured_meal_alt', 'scanning_meal_photo_alt']) {
    const matches = i18nSrc.match(new RegExp(`${altKey}:`, 'g')) || [];
    assert.ok(matches.length >= 2, `Expected EN and FR entries for ${altKey} in src/lib/i18n.ts`);
  }

  console.log('✅ All legal, privacy, claims & accessibility checks passed');
}

runTests().catch(err => {
  console.error('❌ legal-privacy-a11y test failed:', err);
  process.exit(1);
});
