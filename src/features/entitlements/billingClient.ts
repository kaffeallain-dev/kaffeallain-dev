import type {
  BetaInviteSlot,
  BetaSlotStatusSnapshot
} from '../../server/billingStore';
import type {
  BillingPlanDescriptor,
  BillingPlanId,
  PaymentMethodId
} from './billingPlans';
import type { FreeScanPolicy } from './scanQuota';

export type {
  BetaInviteSlot,
  BetaSlotStatusSnapshot,
  BillingPlanDescriptor,
  BillingPlanId,
  PaymentMethodId
};

export interface BillingPlansResponse {
  plans: BillingPlanDescriptor[];
  livePaymentsConfigured: boolean;
  supportedPaymentMethods: PaymentMethodId[];
  betaSlotLimit: number;
  slotsRemaining: number;
  inviteOnly: boolean;
  freeScanPolicy?: FreeScanPolicy;
}

export interface ClaimBetaSlotResponse {
  ok: boolean;
  alreadyClaimed?: boolean;
  slotNumber?: number;
  claimedAt?: number;
  slotsTotal: number;
  slotsUsed: number;
  slotsRemaining: number;
  error?: string;
  code?: string;
}

export interface StartCheckoutResponse {
  ok: boolean;
  checkoutUrl?: string;
  referenceId?: string;
  error?: string;
  code?: string;
}

export interface AdminSlotsResponse {
  ok: boolean;
  slots: BetaInviteSlot[];
  slotsTotal: number;
  slotsUsed: number;
  slotsRemaining: number;
  error?: string;
}

export interface AdminSlotActionResponse {
  ok: boolean;
  slot?: BetaInviteSlot;
  error?: string;
  code?: string;
}

function buildAuthHeaders(idToken?: string | null, withJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (idToken && idToken.trim()) {
    headers['Authorization'] = `Bearer ${idToken.trim()}`;
  }
  return headers;
}

export async function fetchBillingStatus(
  _ownerId: string,
  idToken?: string | null
): Promise<BetaSlotStatusSnapshot | null> {
  try {
    const res = await fetch('/api/billing/status', {
      headers: buildAuthHeaders(idToken)
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.slotsTotal !== 'number') return null;
    return data as BetaSlotStatusSnapshot;
  } catch {
    return null;
  }
}

export async function fetchBillingPlans(): Promise<BillingPlansResponse | null> {
  try {
    const res = await fetch('/api/billing/plans');
    if (!res.ok) return null;
    return (await res.json()) as BillingPlansResponse;
  } catch {
    return null;
  }
}

export async function redeemBetaInvite(params: {
  inviteCode: string;
  idToken?: string | null;
}): Promise<ClaimBetaSlotResponse> {
  try {
    const res = await fetch('/api/billing/claim-beta-slot', {
      method: 'POST',
      headers: buildAuthHeaders(params.idToken, true),
      body: JSON.stringify({
        inviteCode: params.inviteCode
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        slotsTotal: Number(data.slotsTotal) || 10,
        slotsUsed: Number(data.slotsUsed) || 0,
        slotsRemaining: Number(data.slotsRemaining) || 0,
        error: data.error || 'Could not verify this invite code right now.',
        code: data.code
      };
    }
    return {
      ok: true,
      alreadyClaimed: Boolean(data.alreadyClaimed),
      slotNumber: data.slotNumber,
      claimedAt: data.claimedAt,
      slotsTotal: Number(data.slotsTotal) || 10,
      slotsUsed: Number(data.slotsUsed) || 0,
      slotsRemaining: Number(data.slotsRemaining) || 0
    };
  } catch {
    return {
      ok: false,
      slotsTotal: 10,
      slotsUsed: 0,
      slotsRemaining: 0,
      error: 'Unable to reach billing service. Please check your connection and try again.',
      code: 'NETWORK_ERROR'
    };
  }
}

export async function startProCheckout(params: {
  ownerId: string;
  planId: BillingPlanId;
  paymentMethod: PaymentMethodId;
  phoneNumber?: string;
  idToken?: string | null;
}): Promise<StartCheckoutResponse> {
  try {
    const { idToken, ...body } = params;
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers: buildAuthHeaders(idToken, true),
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || 'Checkout is not available yet.',
        code: data.code
      };
    }
    return {
      ok: true,
      checkoutUrl: data.checkoutUrl,
      referenceId: data.referenceId
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach payment service. Please check your connection.',
      code: 'NETWORK_ERROR'
    };
  }
}

export async function deleteMyBillingData(idToken: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/billing/my-data', {
      method: 'DELETE',
      headers: buildAuthHeaders(idToken)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Could not remove server billing data.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error removing server billing data.' };
  }
}

export async function fetchAdminBetaSlots(idToken: string): Promise<AdminSlotsResponse> {
  try {
    const res = await fetch('/api/billing/admin/slots', {
      headers: buildAuthHeaders(idToken)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        slots: [],
        slotsTotal: 10,
        slotsUsed: 0,
        slotsRemaining: 0,
        error: data.error || 'Unable to load guest invite slots.'
      };
    }
    return data as AdminSlotsResponse;
  } catch {
    return {
      ok: false,
      slots: [],
      slotsTotal: 10,
      slotsUsed: 0,
      slotsRemaining: 0,
      error: 'Network error loading guest invite slots.'
    };
  }
}

export async function assignAdminBetaSlot(
  idToken: string,
  slotNumber: number,
  params: { email?: string | null; label?: string | null }
): Promise<AdminSlotActionResponse> {
  try {
    const res = await fetch(`/api/billing/admin/slots/${slotNumber}/assign`, {
      method: 'POST',
      headers: buildAuthHeaders(idToken, true),
      body: JSON.stringify(params)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to update invite slot.', code: data.code };
    }
    return data as AdminSlotActionResponse;
  } catch {
    return { ok: false, error: 'Network error updating invite slot.', code: 'NETWORK_ERROR' };
  }
}

export async function revokeAdminBetaSlot(
  idToken: string,
  slotNumber: number
): Promise<AdminSlotActionResponse> {
  try {
    const res = await fetch(`/api/billing/admin/slots/${slotNumber}/revoke`, {
      method: 'POST',
      headers: buildAuthHeaders(idToken, true),
      body: '{}'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to revoke invite slot.', code: data.code };
    }
    return data as AdminSlotActionResponse;
  } catch {
    return { ok: false, error: 'Network error revoking invite slot.', code: 'NETWORK_ERROR' };
  }
}

export async function recordServerFreeScan(
  idToken: string
): Promise<{ ok: boolean; used?: number; periodKey?: string; remaining?: number }> {
  try {
    const res = await fetch('/api/billing/record-scan', {
      method: 'POST',
      headers: buildAuthHeaders(idToken, true),
      body: '{}'
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as {
      ok: boolean;
      used?: number;
      periodKey?: string;
      remaining?: number;
    };
  } catch {
    return { ok: false };
  }
}

export async function updateAdminFreeScanPolicy(
  idToken: string,
  policy: FreeScanPolicy
): Promise<{ ok: boolean; freeScanPolicy?: FreeScanPolicy; error?: string }> {
  try {
    const res = await fetch('/api/billing/admin/config', {
      method: 'POST',
      headers: buildAuthHeaders(idToken, true),
      body: JSON.stringify(policy)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to update free scan limit.' };
    }
    return data as { ok: boolean; freeScanPolicy?: FreeScanPolicy };
  } catch {
    return { ok: false, error: 'Network error updating free scan limit.' };
  }
}

export async function regenerateAdminBetaSlot(
  idToken: string,
  slotNumber: number
): Promise<AdminSlotActionResponse> {
  try {
    const res = await fetch(`/api/billing/admin/slots/${slotNumber}/regenerate`, {
      method: 'POST',
      headers: buildAuthHeaders(idToken, true),
      body: '{}'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || 'Failed to regenerate invite code.', code: data.code };
    }
    return data as AdminSlotActionResponse;
  } catch {
    return { ok: false, error: 'Network error regenerating invite code.', code: 'NETWORK_ERROR' };
  }
}
