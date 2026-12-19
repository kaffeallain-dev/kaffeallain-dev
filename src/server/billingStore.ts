import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_BETA_SLOT_LIMIT,
  MBOAFIT_PRO_PLANS,
  type BillingPlanId,
  type PaymentMethodId,
  type BillingPlanDescriptor
} from '../features/entitlements/billingPlans';
import {
  computeFreeScanQuota,
  DEFAULT_FREE_SCAN_LIMIT,
  DEFAULT_FREE_SCAN_WINDOW,
  getFreeScanPeriodKey,
  isValidFreeScanWindow,
  MAX_FREE_SCAN_LIMIT,
  MIN_FREE_SCAN_LIMIT,
  normalizeFreeScanPolicy,
  type FreeScanPolicy,
  type FreeScanQuotaSnapshot,
  type FreeScanUsageRecord
} from '../features/entitlements/scanQuota';

export {
  DEFAULT_BETA_SLOT_LIMIT,
  MBOAFIT_PRO_PLANS,
  type BillingPlanId,
  type PaymentMethodId,
  type BillingPlanDescriptor
};

export type BetaInviteSlotStatus = 'available' | 'claimed' | 'revoked';

export interface BetaInviteSlot {
  slotNumber: number;
  code: string;
  status: BetaInviteSlotStatus;
  assignedEmail?: string;
  assignedLabel?: string;
  claimedByOwnerId?: string;
  claimedByEmail?: string;
  claimedByName?: string;
  claimedAt?: number;
  createdAt: number;
}

export interface BetaSlotStatusSnapshot {
  ownerId: string;
  isOwner: boolean;
  isPro: boolean;
  source: 'owner' | 'beta_slot' | 'none';
  inviteOnly: boolean;
  hasBetaSlot: boolean;
  slotNumber: number | null;
  claimedAt: number | null;
  slotsTotal: number;
  slotsUsed: number;
  slotsRemaining: number;
  livePaymentsConfigured: boolean;
  supportedPaymentMethods: PaymentMethodId[];
  freeScanPolicy?: FreeScanPolicy;
  freeScansUsed?: number;
  freeScansPeriodKey?: string;
}

export type ClaimInviteSlotErrorCode =
  | 'SIGN_IN_REQUIRED'
  | 'INVITE_REQUIRED'
  | 'INVALID_INVITE_CODE'
  | 'INVITE_REVOKED'
  | 'INVITE_ALREADY_USED'
  | 'EMAIL_MISMATCH'
  | 'SLOTS_EXHAUSTED';

export type ClaimInviteSlotResult =
  | {
      ok: true;
      alreadyClaimed: boolean;
      slotNumber: number;
      claimedAt: number;
      slotsTotal: number;
      slotsUsed: number;
      slotsRemaining: number;
    }
  | {
      ok: false;
      code: ClaimInviteSlotErrorCode;
      error: string;
      slotsTotal: number;
      slotsUsed: number;
      slotsRemaining: number;
    };

export type AdminSlotActionResult =
  | { ok: true; slot: BetaInviteSlot }
  | { ok: false; code: 'INVALID_SLOT' | 'SLOT_ALREADY_CLAIMED' | 'INVALID_EMAIL'; error: string };

export interface CheckoutValidationResult {
  ok: true;
  plan: BillingPlanDescriptor;
  paymentMethod: PaymentMethodId;
  normalizedPhone?: string;
}

export interface CheckoutValidationError {
  ok: false;
  status: number;
  code: 'INVALID_OWNER' | 'INVALID_PLAN' | 'INVALID_PAYMENT_METHOD' | 'INVALID_PHONE';
  error: string;
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode(prefix: string = 'MBOA'): string {
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
    part2 += INVITE_ALPHABET[bytes[i + 4] % INVITE_ALPHABET.length];
  }
  return `${prefix}-${part1}-${part2}`;
}

export function normalizeInviteCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return null;
  const compact = trimmed.replace(/[\s-]+/g, '');
  if (!/^[A-Z0-9]{4,32}$/.test(compact)) return null;
  if (compact.startsWith('MBOA') && compact.length === 12) {
    return `MBOA-${compact.slice(4, 8)}-${compact.slice(8, 12)}`;
  }
  return trimmed.replace(/\s+/g, '');
}

function timingSafeInviteEquals(a: string, b: string): boolean {
  const da = crypto.createHash('sha256').update(a, 'utf8').digest();
  const db = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(da, db);
}

export function sanitizeBillingOwnerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (cleaned.length < 2 || cleaned.length > 128) return null;
  if (/[\r\n\t/\\]/.test(cleaned)) return null;
  return cleaned;
}

function isSignedInAccountOwnerId(ownerId: string | null): ownerId is string {
  if (!ownerId) return false;
  if (ownerId === 'guest' || ownerId === 'g_guest' || ownerId.startsWith('g_')) return false;
  return true;
}

function normalizeEmailValue(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

/**
 * Validates and normalizes Cameroon Mobile Money numbers (MTN MoMo / Orange Money):
 * Accepts `6XXXXXXXX`, `2376XXXXXXXX`, `+2376XXXXXXXX` (with optional spaces/dashes).
 */
export function normalizeCameroonPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/[\s\-().+]/g, '');
  if (/^6\d{8}$/.test(digits)) {
    return `+237${digits}`;
  }
  if (/^2376\d{8}$/.test(digits)) {
    return `+${digits}`;
  }
  return null;
}

export function validateCheckoutRequest(body: unknown): CheckoutValidationResult | CheckoutValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, code: 'INVALID_PLAN', error: 'Invalid checkout request body.' };
  }
  const b = body as Record<string, unknown>;
  const ownerId = sanitizeBillingOwnerId(b.ownerId);
  if (!ownerId) {
    return { ok: false, status: 400, code: 'INVALID_OWNER', error: 'A valid account ID is required.' };
  }
  const plan = MBOAFIT_PRO_PLANS.find(p => p.id === b.planId);
  if (!plan) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PLAN',
      error: 'Selected plan must be weekly, monthly, or yearly.'
    };
  }
  const paymentMethod = b.paymentMethod as PaymentMethodId;
  if (!['mtn_momo', 'orange_money', 'card'].includes(paymentMethod)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PAYMENT_METHOD',
      error: 'Payment method must be mtn_momo, orange_money, or card.'
    };
  }
  if (paymentMethod === 'mtn_momo' || paymentMethod === 'orange_money') {
    const normalizedPhone = normalizeCameroonPhone(b.phoneNumber);
    if (!normalizedPhone) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PHONE',
        error: 'Enter a valid Cameroon Mobile Money number (e.g. 67XXXXXXX or +237 6XX XXX XXX).'
      };
    }
    return { ok: true, plan, paymentMethod, normalizedPhone };
  }
  return { ok: true, plan, paymentMethod };
}

export function isLivePaymentGatewayConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(
    env.STRIPE_SECRET_KEY?.trim() ||
    env.CAMPAY_TOKEN?.trim() ||
    env.CINETPAY_API_KEY?.trim() ||
    env.FLUTTERWAVE_SECRET_KEY?.trim()
  );
}

/**
 * Persistent server-side store for 10 invite-only PRO tester slots.
 * Each slot has a cryptographic single-use invite code and optional Google email lock.
 */
export class BetaTesterSlotStore {
  private readonly maxSlots: number;
  private readonly storageFilePath: string | null;
  private slots: BetaInviteSlot[] = [];
  private freeScanPolicy: FreeScanPolicy;
  private freeScanUsage: Record<string, FreeScanUsageRecord> = {};

  constructor(options?: {
    maxSlots?: number;
    storageFilePath?: string | null;
    seedCodes?: string[];
    seedAllowedEmails?: Array<{ slotNumber?: number; email: string }>;
  }) {
    const rawLimit = options?.maxSlots ?? DEFAULT_BETA_SLOT_LIMIT;
    this.maxSlots = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : DEFAULT_BETA_SLOT_LIMIT;
    this.freeScanPolicy = normalizeFreeScanPolicy({
      limit: process.env.MBOAFIT_FREE_SCAN_LIMIT,
      window: process.env.MBOAFIT_FREE_SCAN_WINDOW
    }, {
      limit: DEFAULT_FREE_SCAN_LIMIT,
      window: DEFAULT_FREE_SCAN_WINDOW
    });
    const envPath =
      process.env.MBOAFIT_BETA_SLOTS_FILE?.trim() ||
      process.env.BILLING_STORAGE_PATH?.trim();
    this.storageFilePath =
      options?.storageFilePath === undefined
        ? envPath || path.join(process.cwd(), '.mboafit-beta-slots.json')
        : options.storageFilePath;

    const loadedFromDisk = this.loadFromDisk();
    const changedSeeds = this.applySeedOverrides(options?.seedCodes, options?.seedAllowedEmails);
    if (!loadedFromDisk || changedSeeds) {
      this.persistToDisk();
    }
  }

  private createUniqueCode(existingCodes: Set<string>): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = generateInviteCode();
      if (!existingCodes.has(candidate)) {
        existingCodes.add(candidate);
        return candidate;
      }
    }
    const fallback = `MBOA-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    existingCodes.add(fallback);
    return fallback;
  }

  private ensureAllSlotsInitialized(rawSlots: BetaInviteSlot[]): BetaInviteSlot[] {
    const byNum = new Map<number, BetaInviteSlot>();
    const usedCodes = new Set<string>();
    const now = Date.now();

    for (const s of rawSlots) {
      if (
        s &&
        typeof s.slotNumber === 'number' &&
        Number.isFinite(s.slotNumber) &&
        s.slotNumber >= 1 &&
        s.slotNumber <= this.maxSlots &&
        !byNum.has(s.slotNumber)
      ) {
        const normCode = normalizeInviteCode(s.code) || this.createUniqueCode(usedCodes);
        usedCodes.add(normCode);
        const status: BetaInviteSlotStatus =
          s.status === 'claimed' || s.status === 'revoked' ? s.status : 'available';
        byNum.set(s.slotNumber, {
          slotNumber: s.slotNumber,
          code: normCode,
          status,
          assignedEmail: normalizeEmailValue(s.assignedEmail),
          assignedLabel:
            typeof s.assignedLabel === 'string' && s.assignedLabel.trim()
              ? s.assignedLabel.trim().slice(0, 80)
              : undefined,
          claimedByOwnerId: status === 'claimed' ? sanitizeBillingOwnerId(s.claimedByOwnerId) ?? undefined : undefined,
          claimedByEmail: status === 'claimed' ? normalizeEmailValue(s.claimedByEmail) : undefined,
          claimedAt:
            status === 'claimed' && typeof s.claimedAt === 'number' && Number.isFinite(s.claimedAt)
              ? s.claimedAt
              : undefined,
          createdAt: typeof s.createdAt === 'number' && Number.isFinite(s.createdAt) ? s.createdAt : now
        });
      }
    }

    const result: BetaInviteSlot[] = [];
    for (let n = 1; n <= this.maxSlots; n++) {
      const existing = byNum.get(n);
      if (existing) {
        result.push(existing);
      } else {
        result.push({
          slotNumber: n,
          code: this.createUniqueCode(usedCodes),
          status: 'available',
          createdAt: now
        });
      }
    }
    return result;
  }

  private loadFromDisk(): boolean {
    if (!this.storageFilePath) {
      this.slots = this.ensureAllSlotsInitialized([]);
      return false;
    }
    try {
      if (!fs.existsSync(this.storageFilePath)) {
        this.slots = this.ensureAllSlotsInitialized([]);
        return false;
      }
      const raw = fs.readFileSync(this.storageFilePath, 'utf8');
      const parsed = JSON.parse(raw);

      if (parsed && parsed.version === 2 && Array.isArray(parsed.slots)) {
        this.slots = this.ensureAllSlotsInitialized(parsed.slots);
        if (parsed.freeScanPolicy && typeof parsed.freeScanPolicy === 'object') {
          this.freeScanPolicy = normalizeFreeScanPolicy(parsed.freeScanPolicy, this.freeScanPolicy);
        }
        if (parsed.freeScanUsage && typeof parsed.freeScanUsage === 'object' && !Array.isArray(parsed.freeScanUsage)) {
          const loadedUsage: Record<string, FreeScanUsageRecord> = {};
          for (const [uid, entry] of Object.entries(parsed.freeScanUsage as Record<string, unknown>)) {
            const safeUid = sanitizeBillingOwnerId(uid);
            if (!safeUid || !isSignedInAccountOwnerId(safeUid) || !entry || typeof entry !== 'object') continue;
            const rec = entry as Record<string, unknown>;
            if (typeof rec.periodKey === 'string' && rec.periodKey.length > 0 && typeof rec.used === 'number' && Number.isFinite(rec.used) && rec.used >= 0) {
              loadedUsage[safeUid] = { periodKey: rec.periodKey, used: Math.floor(rec.used) };
            }
          }
          this.freeScanUsage = loadedUsage;
        }
        return true;
      }

      // Migrate legacy v1 { claims: [...] } format cleanly into v2
      if (parsed && Array.isArray(parsed.claims)) {
        const now = Date.now();
        const usedCodes = new Set<string>();
        const migrated: BetaInviteSlot[] = [];
        for (const entry of parsed.claims) {
          if (
            entry &&
            typeof entry.ownerId === 'string' &&
            typeof entry.slotNumber === 'number' &&
            Number.isFinite(entry.slotNumber) &&
            entry.slotNumber >= 1 &&
            entry.slotNumber <= this.maxSlots
          ) {
            migrated.push({
              slotNumber: entry.slotNumber,
              code: this.createUniqueCode(usedCodes),
              status: 'claimed',
              claimedByOwnerId: entry.ownerId,
              claimedByEmail: normalizeEmailValue(entry.email),
              claimedAt: typeof entry.claimedAt === 'number' ? entry.claimedAt : now,
              createdAt: now
            });
          }
        }
        this.slots = this.ensureAllSlotsInitialized(migrated);
        return false; // force rewrite as v2
      }
    } catch {
      // Corrupt or unreadable state file: initialize cleanly in memory
    }
    this.slots = this.ensureAllSlotsInitialized([]);
    return false;
  }

  private applySeedOverrides(
    seedCodes?: string[],
    seedAllowedEmails?: Array<{ slotNumber?: number; email: string }>
  ): boolean {
    let changed = false;

    const envCodesRaw = process.env.MBOAFIT_BETA_INVITE_CODES;
    const codesList =
      seedCodes ??
      (typeof envCodesRaw === 'string' && envCodesRaw.trim()
        ? envCodesRaw.split(',').map(c => c.trim()).filter(Boolean)
        : []);

    if (codesList.length > 0) {
      const takenCodes = new Set(
        this.slots.filter(s => s.status === 'claimed').map(s => s.code)
      );
      codesList.slice(0, this.maxSlots).forEach((rawCode, idx) => {
        const norm = normalizeInviteCode(rawCode);
        const slot = this.slots[idx];
        if (norm && slot && slot.status === 'available' && !takenCodes.has(norm) && slot.code !== norm) {
          slot.code = norm;
          takenCodes.add(norm);
          changed = true;
        }
      });
    }

    const envEmailsRaw = process.env.MBOAFIT_BETA_ALLOWED_EMAILS;
    const parsedEnvEmails: Array<{ slotNumber?: number; email: string }> =
      typeof envEmailsRaw === 'string' && envEmailsRaw.trim()
        ? envEmailsRaw
            .split(',')
            .map(token => token.trim())
            .filter(Boolean)
            .map(token => {
              const colonIdx = token.indexOf(':');
              if (colonIdx > 0) {
                const n = Number(token.slice(0, colonIdx));
                const email = token.slice(colonIdx + 1).trim();
                if (Number.isInteger(n) && n >= 1 && n <= this.maxSlots) {
                  return { slotNumber: n, email };
                }
              }
              return { email: token };
            })
        : [];

    const emailList = seedAllowedEmails ?? parsedEnvEmails;
    if (emailList.length > 0) {
      emailList.forEach((item, idx) => {
        const cleanEmail = normalizeEmailValue(item.email);
        if (!cleanEmail) return;
        const targetIndex =
          typeof item.slotNumber === 'number' && item.slotNumber >= 1 && item.slotNumber <= this.maxSlots
            ? item.slotNumber - 1
            : idx;
        const slot = this.slots[targetIndex];
        if (slot && slot.status === 'available' && slot.assignedEmail !== cleanEmail) {
          slot.assignedEmail = cleanEmail;
          changed = true;
        }
      });
    }

    return changed;
  }

  private persistToDisk(): void {
    if (!this.storageFilePath) return;
    try {
      const hasUsage = Object.keys(this.freeScanUsage).length > 0;
      const payload = JSON.stringify(
        {
          version: 2,
          maxSlots: this.maxSlots,
          freeScanPolicy: this.freeScanPolicy,
          ...(hasUsage ? { freeScanUsage: this.freeScanUsage } : {}),
          slots: [...this.slots].sort((a, b) => a.slotNumber - b.slotNumber)
        },
        null,
        2
      );
      fs.mkdirSync(path.dirname(this.storageFilePath), { recursive: true });
      const tmpPath = `${this.storageFilePath}.tmp`;
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, this.storageFilePath);
    } catch {
      // Read-only container or transient I/O error: keep in-memory state intact
    }
  }

  private countSlots() {
    let slotsUsed = 0;
    let slotsRemaining = 0;
    for (const s of this.slots) {
      if (s.status === 'claimed') slotsUsed += 1;
      else if (s.status === 'available') slotsRemaining += 1;
    }
    return { slotsUsed, slotsRemaining };
  }

  private findClaimedSlotForUser(
    ownerId: string,
    verifiedEmail?: string,
    emailVerified?: boolean
  ): BetaInviteSlot | null {
    if (!isSignedInAccountOwnerId(ownerId)) return null;
    const normEmail = emailVerified ? normalizeEmailValue(verifiedEmail) : undefined;
    for (const slot of this.slots) {
      if (slot.status !== 'claimed') continue;
      if (slot.claimedByOwnerId === ownerId) return slot;
      if (normEmail && slot.claimedByEmail && slot.claimedByEmail === normEmail) return slot;
    }
    return null;
  }

  public getStatus(
    ownerIdRaw: unknown,
    env?: Record<string, string | undefined>,
    options?: { verifiedEmail?: string; emailVerified?: boolean; isOwner?: boolean }
  ): BetaSlotStatusSnapshot {
    const ownerId = sanitizeBillingOwnerId(ownerIdRaw) || 'guest';
    const isOwner = Boolean(options?.isOwner);
    const claimedSlot = this.findClaimedSlotForUser(
      ownerId,
      options?.verifiedEmail,
      options?.emailVerified
    );
    const hasBetaSlot = Boolean(claimedSlot);
    const { slotsUsed, slotsRemaining } = this.countSlots();
    const isPro = isOwner || hasBetaSlot;
    const source: BetaSlotStatusSnapshot['source'] = isOwner
      ? 'owner'
      : hasBetaSlot
        ? 'beta_slot'
        : 'none';

    const usage = this.getFreeScanUsage(ownerId);

    return {
      ownerId,
      isOwner,
      isPro,
      source,
      inviteOnly: true,
      hasBetaSlot,
      slotNumber: claimedSlot ? claimedSlot.slotNumber : null,
      claimedAt: claimedSlot?.claimedAt ?? null,
      slotsTotal: this.maxSlots,
      slotsUsed,
      slotsRemaining,
      livePaymentsConfigured: isLivePaymentGatewayConfigured(env),
      supportedPaymentMethods: ['mtn_momo', 'orange_money', 'card'],
      freeScanPolicy: this.getFreeScanPolicy(),
      freeScansUsed: usage.used,
      freeScansPeriodKey: usage.periodKey
    };
  }

  public claimInviteSlot(params: {
    ownerId: unknown;
    email?: unknown;
    emailVerified?: boolean;
    displayName?: unknown;
    inviteCode: unknown;
    now?: number;
  }): ClaimInviteSlotResult {
    const ownerId = sanitizeBillingOwnerId(params.ownerId);
    const { slotsUsed, slotsRemaining } = this.countSlots();

    if (!isSignedInAccountOwnerId(ownerId)) {
      return {
        ok: false,
        code: 'SIGN_IN_REQUIRED',
        error: 'Please sign in with Google before redeeming an invite code.',
        slotsTotal: this.maxSlots,
        slotsUsed,
        slotsRemaining
      };
    }

    const cleanEmail = normalizeEmailValue(params.email);
    const existingClaim = this.findClaimedSlotForUser(ownerId, cleanEmail, params.emailVerified);
    if (existingClaim) {
      return {
        ok: true,
        alreadyClaimed: true,
        slotNumber: existingClaim.slotNumber,
        claimedAt: existingClaim.claimedAt ?? Date.now(),
        slotsTotal: this.maxSlots,
        slotsUsed,
        slotsRemaining
      };
    }

    const normalizedCode = normalizeInviteCode(params.inviteCode);
    if (!normalizedCode) {
      return {
        ok: false,
        code: 'INVITE_REQUIRED',
        error: 'A private invite code is required to unlock one of the 10 guest tester seats.',
        slotsTotal: this.maxSlots,
        slotsUsed,
        slotsRemaining
      };
    }

    let matchedSlot: BetaInviteSlot | null = null;
    for (const slot of this.slots) {
      if (timingSafeInviteEquals(slot.code, normalizedCode)) {
        matchedSlot = slot;
        break;
      }
    }

    if (!matchedSlot) {
      return {
        ok: false,
        code: 'INVALID_INVITE_CODE',
        error: 'This invite code is not valid. Check the code from your invitation and try again.',
        slotsTotal: this.maxSlots,
        slotsUsed,
        slotsRemaining
      };
    }

    if (matchedSlot.status === 'revoked') {
      return {
        ok: false,
        code: 'INVITE_REVOKED',
        error: 'This invite code has been revoked by the MboaFit owner.',
        slotsTotal: this.maxSlots,
        slotsUsed,
        slotsRemaining
      };
    }

    if (matchedSlot.status === 'claimed') {
      return {
        ok: false,
        code: 'INVITE_ALREADY_USED',
        error: 'This invite code has already been redeemed by another account.',
        slotsTotal: this.maxSlots,
        slotsUsed,
        slotsRemaining
      };
    }

    if (matchedSlot.assignedEmail) {
      if (!params.emailVerified || !cleanEmail || cleanEmail !== matchedSlot.assignedEmail) {
        return {
          ok: false,
          code: 'EMAIL_MISMATCH',
          error: 'This invite seat is reserved for a different verified Google email address.',
          slotsTotal: this.maxSlots,
          slotsUsed,
          slotsRemaining
        };
      }
    }

    if (slotsUsed >= this.maxSlots) {
      return {
        ok: false,
        code: 'SLOTS_EXHAUSTED',
        error: `All ${this.maxSlots} guest tester seats have already been claimed.`,
        slotsTotal: this.maxSlots,
        slotsUsed,
        slotsRemaining: 0
      };
    }

    const claimedAt = params.now ?? Date.now();
    matchedSlot.status = 'claimed';
    matchedSlot.claimedByOwnerId = ownerId;
    matchedSlot.claimedByEmail = cleanEmail;
    matchedSlot.claimedByName = undefined;
    matchedSlot.claimedAt = claimedAt;

    this.persistToDisk();

    const updated = this.countSlots();
    return {
      ok: true,
      alreadyClaimed: false,
      slotNumber: matchedSlot.slotNumber,
      claimedAt,
      slotsTotal: this.maxSlots,
      slotsUsed: updated.slotsUsed,
      slotsRemaining: updated.slotsRemaining
    };
  }

  public listSlotsForAdmin(): BetaInviteSlot[] {
    return this.slots.map(s => ({ ...s })).sort((a, b) => a.slotNumber - b.slotNumber);
  }

  public assignSlot(
    slotNumber: number,
    params: { email?: string | null; label?: string | null }
  ): AdminSlotActionResult {
    const slot = this.slots.find(s => s.slotNumber === slotNumber);
    if (!slot) {
      return { ok: false, code: 'INVALID_SLOT', error: `Slot #${slotNumber} does not exist.` };
    }
    if (slot.status === 'claimed') {
      return {
        ok: false,
        code: 'SLOT_ALREADY_CLAIMED',
        error: `Slot #${slotNumber} is already claimed. Revoke or regenerate it first.`
      };
    }

    if (typeof params.email === 'string' && params.email.trim().length > 0) {
      const cleanEmail = normalizeEmailValue(params.email);
      if (!cleanEmail) {
        return {
          ok: false,
          code: 'INVALID_EMAIL',
          error: 'Enter a valid email address or leave blank.'
        };
      }
      slot.assignedEmail = cleanEmail;
    } else if (params.email === null || params.email === '') {
      slot.assignedEmail = undefined;
    }

    if (typeof params.label === 'string') {
      const cleanLabel = params.label.trim().slice(0, 80);
      slot.assignedLabel = cleanLabel || undefined;
    } else if (params.label === null) {
      slot.assignedLabel = undefined;
    }

    this.persistToDisk();
    return { ok: true, slot: { ...slot } };
  }

  public revokeSlot(slotNumber: number): AdminSlotActionResult {
    const slot = this.slots.find(s => s.slotNumber === slotNumber);
    if (!slot) {
      return { ok: false, code: 'INVALID_SLOT', error: `Slot #${slotNumber} does not exist.` };
    }
    slot.status = 'revoked';
    slot.assignedEmail = undefined;
    slot.assignedLabel = undefined;
    slot.claimedByOwnerId = undefined;
    slot.claimedByEmail = undefined;
    slot.claimedByName = undefined;
    slot.claimedAt = undefined;
    this.persistToDisk();
    return { ok: true, slot: { ...slot } };
  }

  public regenerateSlotCode(slotNumber: number): AdminSlotActionResult {
    const slot = this.slots.find(s => s.slotNumber === slotNumber);
    if (!slot) {
      return { ok: false, code: 'INVALID_SLOT', error: `Slot #${slotNumber} does not exist.` };
    }
    const existingCodes = new Set(this.slots.filter(s => s.slotNumber !== slotNumber).map(s => s.code));
    slot.code = this.createUniqueCode(existingCodes);
    slot.status = 'available';
    slot.assignedEmail = undefined;
    slot.assignedLabel = undefined;
    slot.claimedByOwnerId = undefined;
    slot.claimedByEmail = undefined;
    slot.claimedByName = undefined;
    slot.claimedAt = undefined;
    this.persistToDisk();
    return { ok: true, slot: { ...slot } };
  }

  public getFreeScanPolicy(): FreeScanPolicy {
    return { ...this.freeScanPolicy };
  }

  public setFreeScanPolicy(
    input: unknown
  ): { ok: true; policy: FreeScanPolicy } | { ok: false; error: string } {
    if (!input || typeof input !== 'object') {
      return { ok: false, error: 'Policy payload must be an object.' };
    }
    const raw = input as Record<string, unknown>;
    const rawLimit = typeof raw.limit === 'number' ? raw.limit : Number(raw.limit);
    if (
      !Number.isFinite(rawLimit) ||
      !Number.isInteger(rawLimit) ||
      rawLimit < MIN_FREE_SCAN_LIMIT ||
      rawLimit > MAX_FREE_SCAN_LIMIT
    ) {
      return {
        ok: false,
        error: `Free scan limit must be a whole number between ${MIN_FREE_SCAN_LIMIT} and ${MAX_FREE_SCAN_LIMIT}.`
      };
    }
    if (!isValidFreeScanWindow(raw.window)) {
      return {
        ok: false,
        error: 'Reset period must be lifetime, daily, weekly, or monthly.'
      };
    }
    this.freeScanPolicy = { limit: rawLimit, window: raw.window };
    this.persistToDisk();
    return { ok: true, policy: { ...this.freeScanPolicy } };
  }

  public getFreeScanUsage(ownerIdRaw: unknown, nowMs: number = Date.now()): FreeScanUsageRecord {
    const ownerId = sanitizeBillingOwnerId(ownerIdRaw);
    const currentKey = getFreeScanPeriodKey(this.freeScanPolicy.window, nowMs);
    if (!isSignedInAccountOwnerId(ownerId)) {
      return { periodKey: currentKey, used: 0 };
    }
    const existing = this.freeScanUsage[ownerId];
    if (!existing || existing.periodKey !== currentKey) {
      return { periodKey: currentKey, used: 0 };
    }
    return { periodKey: currentKey, used: existing.used };
  }

  public recordFreeScanUsage(
    ownerIdRaw: unknown,
    nowMs: number = Date.now()
  ): FreeScanQuotaSnapshot {
    const ownerId = sanitizeBillingOwnerId(ownerIdRaw);
    const currentKey = getFreeScanPeriodKey(this.freeScanPolicy.window, nowMs);
    if (!isSignedInAccountOwnerId(ownerId)) {
      return computeFreeScanQuota({
        used: 0,
        periodKey: currentKey,
        policy: this.freeScanPolicy,
        isPro: false,
        nowMs
      });
    }
    const prev = this.getFreeScanUsage(ownerId, nowMs);
    const nextUsed = prev.used + 1;
    this.freeScanUsage[ownerId] = { periodKey: currentKey, used: nextUsed };
    this.persistToDisk();
    return computeFreeScanQuota({
      used: nextUsed,
      periodKey: currentKey,
      policy: this.freeScanPolicy,
      isPro: false,
      nowMs
    });
  }

  public purgeUserData(
    ownerIdRaw: unknown,
    verifiedEmail?: string,
    emailVerified?: boolean
  ): { removedSlots: number } {
    const ownerId = sanitizeBillingOwnerId(ownerIdRaw);
    const normEmail = emailVerified ? normalizeEmailValue(verifiedEmail) : undefined;
    if (!isSignedInAccountOwnerId(ownerId) && !normEmail) {
      return { removedSlots: 0 };
    }

    let removedSlots = 0;
    let removedUsage = false;
    if (ownerId && ownerId in this.freeScanUsage) {
      delete this.freeScanUsage[ownerId];
      removedUsage = true;
    }

    const existingCodes = new Set(this.slots.map(s => s.code));
    for (const slot of this.slots) {
      const matchesUid = Boolean(ownerId && slot.claimedByOwnerId === ownerId);
      const matchesEmail = Boolean(
        normEmail &&
          (slot.claimedByEmail === normEmail || slot.assignedEmail === normEmail)
      );
      if (!matchesUid && !matchesEmail) continue;

      removedSlots += 1;
      slot.assignedEmail = undefined;
      slot.assignedLabel = undefined;
      slot.claimedByOwnerId = undefined;
      slot.claimedByEmail = undefined;
      slot.claimedByName = undefined;
      slot.claimedAt = undefined;
      if (slot.status === 'claimed' || slot.status === 'revoked') {
        existingCodes.delete(slot.code);
        slot.code = this.createUniqueCode(existingCodes);
        slot.status = 'available';
      }
    }

    if (removedSlots > 0 || removedUsage) {
      this.persistToDisk();
    }
    return { removedSlots };
  }
}
