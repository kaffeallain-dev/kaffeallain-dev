import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BetaTesterSlotStore,
  DEFAULT_BETA_SLOT_LIMIT,
  MBOAFIT_PRO_PLANS,
  isLivePaymentGatewayConfigured,
  normalizeCameroonPhone,
  validateCheckoutRequest
} from '../src/server/billingStore';
import {
  createFirebaseTokenVerifier,
  isOwnerAccount,
  parseOwnerConfig
} from '../src/server/firebaseAuthVerifier';
import {
  canAccessFeature,
  getProEntitlement,
  hasFirestoreProAccess,
  FEATURE_ACCESS_MATRIX,
  type FeatureKey
} from '../src/features/entitlements/proEntitlement';
import { CameraEngine } from '../src/features/vision/presentation/acquisition/CameraEngine';

// ---------------------------------------------------------------------------
// 1. Firestore Database Pro Account & Feature Access Matrix
// ---------------------------------------------------------------------------

test('Firestore database Pro account (isPro: true) unlocks all premium features', () => {
  const dbSettings = { id: 'uid-founder-1', isPro: true };
  assert.equal(hasFirestoreProAccess(dbSettings), true);

  const ent = getProEntitlement('uid-founder-1', {
    firestoreIsPro: hasFirestoreProAccess(dbSettings)
  });
  assert.equal(ent.isPro, true);
  assert.equal(ent.source, 'firestore');

  const premiumFeatures: FeatureKey[] = [
    'deep_weekly_recap',
    'monthly_recap_cards',
    'monthly_recap_archive',
    'ai_coach_narration',
    'extended_30d_patterns',
    'advanced_camera_pro'
  ];

  for (const feat of premiumFeatures) {
    const decision = canAccessFeature('uid-founder-1', feat, {
      firestoreIsPro: true
    });
    assert.equal(decision.allowed, true, `expected ${feat} allowed for Firestore Pro`);
    assert.equal(decision.reason, 'firestore_entitlement');
  }
});

test('Structured Firestore subscription respects active status and expiresAt', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    hasFirestoreProAccess(
      { subscription: { tier: 'pro', status: 'active', expiresAt: now + 60_000 } },
      now
    ),
    true
  );
  assert.equal(
    hasFirestoreProAccess(
      { subscription: { tier: 'pro', status: 'active', expiresAt: now - 1 } },
      now
    ),
    false,
    'expired subscription must not grant Pro'
  );
  assert.equal(
    hasFirestoreProAccess(
      { subscription: { tier: 'pro', status: 'canceled' } },
      now
    ),
    false
  );
});

test('Free account retains all core features and blocks premium features', () => {
  for (const [key, tier] of Object.entries(FEATURE_ACCESS_MATRIX) as Array<[FeatureKey, 'free' | 'premium']>) {
    const decision = canAccessFeature('uid-free-user', key, {
      firestoreIsPro: false,
      betaSlotActive: false,
      forceDevOverride: false
    });
    if (tier === 'free') {
      assert.equal(decision.allowed, true, `free feature ${key} must stay allowed`);
      assert.equal(decision.reason, 'free_tier');
    } else {
      assert.equal(decision.allowed, false, `premium feature ${key} must require premium`);
      assert.equal(decision.reason, 'requires_premium');
    }
  }
});

// ---------------------------------------------------------------------------
// 2. 10 Free Beta Tester Slots (Idempotency, Exhaustion, Persistence)
// ---------------------------------------------------------------------------

test('BetaTesterSlotStore enforces invite-only 10 guest seats, email lock, revocation, owner bypass, and disk persistence', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mboafit-slots-'));
  const filePath = path.join(tmpDir, 'slots.json');

  try {
    const store = new BetaTesterSlotStore({ storageFilePath: filePath });
    assert.equal(DEFAULT_BETA_SLOT_LIMIT, 10);
    assert.equal(store.getStatus('tester-1').slotsTotal, 10);
    assert.equal(store.getStatus('tester-1').slotsRemaining, 10);
    assert.equal(store.getStatus('tester-1').inviteOnly, true);

    const initialSlots = store.listSlotsForAdmin();
    assert.equal(initialSlots.length, 10);

    // Owner gets automatic PRO access without consuming any guest slot
    const ownerEnt = getProEntitlement('uid-owner-kaffe', { isOwner: true });
    assert.equal(ownerEnt.isPro, true);
    assert.equal(ownerEnt.source, 'owner');
    const ownerPreviewEnt = getProEntitlement('uid-owner-kaffe', { isOwner: true, ownerPreviewAsFree: true });
    assert.equal(ownerPreviewEnt.isPro, false);
    assert.equal(ownerPreviewEnt.isOwner, true);
    assert.equal(store.getStatus('uid-owner-kaffe', {}, { isOwner: true }).slotsUsed, 0);
    assert.equal(store.getStatus('uid-owner-kaffe', {}, { isOwner: true }).isPro, true);
    assert.equal(store.getStatus('uid-owner-kaffe', {}, { isOwner: true }).source, 'owner');

    // Anonymous guest & uninvited / wrong / blank invite codes are rejected
    const guestAttempt = store.claimInviteSlot({
      ownerId: 'guest',
      inviteCode: initialSlots[0].code
    });
    assert.equal(guestAttempt.ok, false);
    if (!('slotNumber' in guestAttempt)) assert.equal(guestAttempt.code, 'SIGN_IN_REQUIRED');

    const missingCode = store.claimInviteSlot({ ownerId: 'tester-1', inviteCode: '' });
    assert.equal(missingCode.ok, false);
    if (!('slotNumber' in missingCode)) assert.equal(missingCode.code, 'INVITE_REQUIRED');

    const wrongCode = store.claimInviteSlot({ ownerId: 'tester-1', inviteCode: 'MBOA-0000-0000' });
    assert.equal(wrongCode.ok, false);
    if (!('slotNumber' in wrongCode)) assert.equal(wrongCode.code, 'INVALID_INVITE_CODE');

    // Lock slot 2 to a specific verified email
    const assignRes = store.assignSlot(2, { email: 'vip2@example.com', label: 'VIP 2' });
    assert.equal(assignRes.ok, true);
    const wrongEmailRes = store.claimInviteSlot({
      ownerId: 'tester-2',
      email: 'stranger@example.com',
      emailVerified: true,
      inviteCode: initialSlots[1].code
    });
    assert.equal(wrongEmailRes.ok, false);
    if (!('slotNumber' in wrongEmailRes)) assert.equal(wrongEmailRes.code, 'EMAIL_MISMATCH');

    const unverifiedEmailRes = store.claimInviteSlot({
      ownerId: 'tester-2',
      email: 'vip2@example.com',
      emailVerified: false,
      inviteCode: initialSlots[1].code
    });
    assert.equal(unverifiedEmailRes.ok, false);
    if (!('slotNumber' in unverifiedEmailRes)) assert.equal(unverifiedEmailRes.code, 'EMAIL_MISMATCH');

    // Claim all 10 unique invited tester slots
    for (let i = 0; i < 10; i++) {
      const slot = initialSlots[i];
      const res = store.claimInviteSlot({
        ownerId: `tester-${i + 1}`,
        email: i === 1 ? 'vip2@example.com' : `t${i + 1}@example.com`,
        emailVerified: true,
        inviteCode: slot.code
      });
      assert.equal(res.ok, true);
      if ('slotNumber' in res) {
        assert.equal(res.alreadyClaimed, false);
        assert.equal(res.slotNumber, i + 1);
        assert.equal(res.slotsRemaining, 9 - i);
      }
    }

    // Re-claiming for an existing tester is idempotent
    const dup = store.claimInviteSlot({
      ownerId: 'tester-3',
      email: 't3@example.com',
      emailVerified: true,
      inviteCode: initialSlots[2].code
    });
    assert.equal(dup.ok, true);
    if ('slotNumber' in dup) {
      assert.equal(dup.alreadyClaimed, true);
      assert.equal(dup.slotNumber, 3);
      assert.equal(dup.slotsRemaining, 0);
    }

    // Reuse of an already-claimed invite code by an 11th user fails
    const reuseCode = store.claimInviteSlot({
      ownerId: 'tester-11',
      email: 't11@example.com',
      emailVerified: true,
      inviteCode: initialSlots[0].code
    });
    assert.equal(reuseCode.ok, false);
    if (!('slotNumber' in reuseCode)) assert.equal(reuseCode.code, 'INVITE_ALREADY_USED');

    // Revoking slot 10 frees a seat, rejects old code, and regenerating gives a fresh working code
    const revoked = store.revokeSlot(10);
    assert.equal(revoked.ok, true);
    const useRevoked = store.claimInviteSlot({
      ownerId: 'tester-12',
      email: 't12@example.com',
      emailVerified: true,
      inviteCode: initialSlots[9].code
    });
    assert.equal(useRevoked.ok, false);
    if (!('slotNumber' in useRevoked)) assert.equal(useRevoked.code, 'INVITE_REVOKED');

    const regen = store.regenerateSlotCode(10);
    assert.equal(regen.ok, true);
    if ('slot' in regen) {
      const reclaimed = store.claimInviteSlot({
        ownerId: 'tester-10b',
        email: 't10b@example.com',
        emailVerified: true,
        inviteCode: regen.slot.code
      });
      assert.equal(reclaimed.ok, true);
    }

    // Reload from disk preserves all 10 slots
    const reloaded = new BetaTesterSlotStore({ storageFilePath: filePath });
    assert.equal(reloaded.getStatus('tester-7').hasBetaSlot, true);
    assert.equal(reloaded.getStatus('tester-7').slotNumber, 7);
    assert.equal(reloaded.getStatus('tester-11').hasBetaSlot, false);
    assert.equal(reloaded.getStatus('tester-11').slotsRemaining, 0);

    // Beta slot grants premium access via canAccessFeature
    const decision = canAccessFeature('tester-7', 'advanced_camera_pro', {
      betaSlotActive: true,
      betaSlotNumber: 7
    });
    assert.equal(decision.allowed, true);
    assert.equal(decision.reason, 'beta_slot');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Offline Firebase ID token RS256 verification and owner config matching', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  const projectId = 'mboafit-test-proj';
  const nowSec = 1_750_000_000;
  const { verifyIdToken } = createFirebaseTokenVerifier({
    projectId,
    staticCerts: { kid1: publicKey },
    now: () => nowSec * 1000
  });

  const signJwt = (payload: Record<string, unknown>, kid = 'kid1') => {
    const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })).toString('base64url');
    const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${h}.${p}`);
    signer.end();
    const sig = signer.sign(privateKey).toString('base64url');
    return `${h}.${p}.${sig}`;
  };

  const validToken = signJwt({
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: 'uid-owner-123',
    email: 'kaffeallain@gmail.com',
    email_verified: true,
    iat: nowSec - 60,
    exp: nowSec + 3600
  });
  const verified = await verifyIdToken(validToken);
  assert.ok(verified, 'valid RS256 token must verify');
  assert.equal(verified!.uid, 'uid-owner-123');
  assert.equal(verified!.emailVerified, true);

  const cfg = parseOwnerConfig({});
  assert.equal(isOwnerAccount(verified, cfg), true);
  assert.equal(isOwnerAccount({ uid: 'other', email: 'guest@example.com', emailVerified: true, isAnonymous: false }, cfg), false);

  const expiredToken = signJwt({
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: 'uid-owner-123',
    iat: nowSec - 7200,
    exp: nowSec - 10
  });
  assert.equal(await verifyIdToken(expiredToken), null, 'expired token must be rejected');
  assert.equal(await verifyIdToken('not.a.jwt'), null, 'malformed token must be rejected');
});

// ---------------------------------------------------------------------------
// 3. Payment Checkout & Cameroon Mobile Money Validation
// ---------------------------------------------------------------------------

test('Payment plans, Cameroon Mobile Money validation, and gateway detection', () => {
  assert.equal(MBOAFIT_PRO_PLANS.length, 3);
  assert.deepEqual(MBOAFIT_PRO_PLANS.map(p => p.id), ['weekly', 'monthly', 'yearly']);

  assert.equal(normalizeCameroonPhone('677123456'), '+237677123456');
  assert.equal(normalizeCameroonPhone('+237 699 00 11 22'), '+237699001122');
  assert.equal(normalizeCameroonPhone('237655443322'), '+237655443322');
  assert.equal(normalizeCameroonPhone('12345'), null);
  assert.equal(normalizeCameroonPhone('+1 555 123 4567'), null);

  const validMomo = validateCheckoutRequest({
    ownerId: 'uid-123',
    planId: 'yearly',
    paymentMethod: 'mtn_momo',
    phoneNumber: '677 12 34 56'
  });
  assert.equal(validMomo.ok, true);
  if (validMomo.ok) {
    assert.equal(validMomo.normalizedPhone, '+237677123456');
    assert.equal(validMomo.plan.id, 'yearly');
  }

  const badPhone = validateCheckoutRequest({
    ownerId: 'uid-123',
    planId: 'monthly',
    paymentMethod: 'orange_money',
    phoneNumber: '000'
  });
  assert.equal(badPhone.ok, false);
  if (!badPhone.ok) assert.equal(badPhone.code, 'INVALID_PHONE');

  const validCard = validateCheckoutRequest({
    ownerId: 'uid-123',
    planId: 'monthly',
    paymentMethod: 'card'
  });
  assert.equal(validCard.ok, true);

  assert.equal(isLivePaymentGatewayConfigured({}), false);
  assert.equal(isLivePaymentGatewayConfigured({ CAMPAY_TOKEN: 'live_token' }), true);
  assert.equal(isLivePaymentGatewayConfigured({ STRIPE_SECRET_KEY: 'sk_test_123' }), true);
});

// ---------------------------------------------------------------------------
// 4. Camera Engine Upgrades: Burst Scoring, Tap-to-Focus, Exposure & Capabilities
// ---------------------------------------------------------------------------

test('CameraEngine.scoreFrameForBurst prefers sharp, well-exposed ready frames over blurry/overexposed ones', () => {
  const sharpReady = CameraEngine.scoreFrameForBurst({
    brightness: 128,
    blurScore: 180,
    isTooDark: false,
    isTooBright: false,
    isBlurry: false,
    isReady: true
  });
  const blurryFrame = CameraEngine.scoreFrameForBurst({
    brightness: 128,
    blurScore: 30,
    isTooDark: false,
    isTooBright: false,
    isBlurry: true,
    isReady: false
  });
  const glareFrame = CameraEngine.scoreFrameForBurst({
    brightness: 250,
    blurScore: 140,
    isTooDark: false,
    isTooBright: true,
    isBlurry: false,
    isReady: false
  });

  assert.ok(sharpReady > blurryFrame, 'sharp ready frame must outscore blurry frame');
  assert.ok(sharpReady > glareFrame, 'balanced frame must outscore overexposed glare frame');
  assert.equal(CameraEngine.scoreFrameForBurst(null), 0);
});

test('CameraEngine.getTrackCapabilities, focusAtPoint, and setExposureCompensation clamp safely', async () => {
  const appliedConstraints: any[] = [];
  const mockTrack = {
    getCapabilities: () => ({
      torch: true,
      zoom: { min: 1, max: 6, step: 0.1 },
      focusMode: ['continuous', 'single-shot'],
      exposureCompensation: { min: -2, max: 2, step: 0.5 },
      pointsOfInterest: true
    }),
    applyConstraints: async (c: any) => {
      appliedConstraints.push(c);
    }
  };
  const mockStream = {
    getVideoTracks: () => [mockTrack]
  } as unknown as MediaStream;

  const caps = CameraEngine.getTrackCapabilities(mockStream);
  assert.equal(caps.torch, true);
  assert.equal(caps.zoom?.max, 4);
  assert.equal(caps.exposureCompensation?.min, -2);
  assert.equal(caps.exposureCompensation?.max, 2);
  assert.equal(caps.pointsOfInterest, true);

  // Out-of-bounds focus coordinates clamp to [0, 1]
  const focused = await CameraEngine.focusAtPoint(mockStream, 1.8, -0.4);
  assert.equal(focused, true);
  assert.deepEqual(appliedConstraints[0].advanced[0].pointsOfInterest, [{ x: 1, y: 0 }]);

  // Out-of-bounds exposure clamps to hardware max (2)
  const exposed = await CameraEngine.setExposureCompensation(mockStream, 9.5);
  assert.equal(exposed, true);
  assert.equal(appliedConstraints[1].advanced[0].exposureCompensation, 2);

  // Ended track must return false cleanly
  const endedStream = {
    getVideoTracks: () => [{ readyState: 'ended', applyConstraints: async () => {} }]
  } as unknown as MediaStream;
  assert.equal(await CameraEngine.focusAtPoint(endedStream, 0.5, 0.5), false);
});
