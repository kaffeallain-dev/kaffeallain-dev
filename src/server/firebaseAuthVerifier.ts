import crypto from 'node:crypto';
import type { Request } from 'express';

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
  isAnonymous: boolean;
}

export interface OwnerAccountConfig {
  emails: Set<string>;
  uids: Set<string>;
}

const DEFAULT_FIREBASE_PROJECT_ID = 'lyrical-crossing-h7854';
const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export function extractBearerToken(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (typeof raw !== 'string') return null;
  const match = /^\s*Bearer\s+([^\s]+)\s*$/i.exec(raw);
  return match ? match[1] : null;
}

export function extractBearerTokenFromRequest(req: Pick<Request, 'headers'>): string | null {
  return extractBearerToken(req.headers?.authorization);
}

function decodeBase64UrlToBuffer(segment: string): Buffer | null {
  if (!segment || !/^[A-Za-z0-9_-]+$/.test(segment)) return null;
  try {
    return Buffer.from(segment, 'base64url');
  } catch {
    return null;
  }
}

function parseJsonObjectSegment(segment: string): Record<string, any> | null {
  const buf = decodeBase64UrlToBuffer(segment);
  if (!buf) return null;
  try {
    const parsed = JSON.parse(buf.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, any>;
  } catch {
    return null;
  }
}

function parseCacheControlMaxAgeSeconds(headerValue: string | null): number {
  if (!headerValue) return 3600;
  const match = /max-age\s*=\s*(\d+)/i.exec(headerValue);
  if (!match) return 3600;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 86_400) : 3600;
}

export function parseOwnerConfig(
  env: Record<string, string | undefined> = process.env
): OwnerAccountConfig {
  const rawEmails = env.MBOAFIT_OWNER_EMAILS ?? 'kaffeallain@gmail.com';
  const emails = new Set(
    rawEmails
      .split(',')
      .map(e => e.trim().toLowerCase())
      .filter(Boolean)
  );
  const rawUids = env.MBOAFIT_ADMIN_UIDS ?? '';
  const uids = new Set(
    rawUids
      .split(',')
      .map(u => u.trim())
      .filter(Boolean)
  );
  return { emails, uids };
}

export function isOwnerAccount(
  user: VerifiedFirebaseUser | null | undefined,
  config: OwnerAccountConfig
): boolean {
  if (!user || user.isAnonymous) return false;
  if (config.uids.has(user.uid)) return true;
  if (user.emailVerified && typeof user.email === 'string') {
    return config.emails.has(user.email.trim().toLowerCase());
  }
  return false;
}

export function createFirebaseTokenVerifier(options?: {
  projectId?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  certsUrl?: string;
  staticCerts?: Record<string, string>;
}) {
  const projectId =
    (options?.projectId ?? process.env.FIREBASE_PROJECT_ID ?? DEFAULT_FIREBASE_PROJECT_ID).trim() ||
    DEFAULT_FIREBASE_PROJECT_ID;
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  const nowMs = options?.now ?? (() => Date.now());
  const certsUrl = options?.certsUrl ?? GOOGLE_SECURETOKEN_CERTS_URL;

  let cachedCerts: Record<string, string> | null = options?.staticCerts ?? null;
  let cacheExpiresAtMs = options?.staticCerts ? Number.MAX_SAFE_INTEGER : 0;
  let lastFetchMs = options?.staticCerts ? nowMs() : 0;

  async function loadCerts(forceRefresh = false): Promise<Record<string, string> | null> {
    const now = nowMs();
    if (!forceRefresh && cachedCerts && now < cacheExpiresAtMs) {
      return cachedCerts;
    }
    if (options?.staticCerts) {
      return options.staticCerts;
    }
    if (typeof fetchImpl !== 'function') {
      return null;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetchImpl(certsUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });
        if (!res.ok) return cachedCerts;
        const json = (await res.json()) as Record<string, unknown>;
        if (!json || typeof json !== 'object' || Array.isArray(json)) return cachedCerts;
        const clean: Record<string, string> = {};
        for (const [kid, pem] of Object.entries(json)) {
          if (typeof pem === 'string' && pem.includes('BEGIN ')) {
            clean[kid] = pem;
          }
        }
        if (Object.keys(clean).length === 0) return cachedCerts;
        const maxAgeSec = parseCacheControlMaxAgeSeconds(res.headers?.get?.('cache-control') ?? null);
        cachedCerts = clean;
        lastFetchMs = now;
        cacheExpiresAtMs = now + maxAgeSec * 1000;
        return clean;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return cachedCerts;
    }
  }

  async function verifyIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
    if (typeof token !== 'string') return null;
    const trimmed = token.trim();
    if (!trimmed || trimmed.length > 16_384) return null;

    const parts = trimmed.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;

    const header = parseJsonObjectSegment(headerB64);
    const payload = parseJsonObjectSegment(payloadB64);
    const sigBuf = decodeBase64UrlToBuffer(sigB64);
    if (!header || !payload || !sigBuf) return null;

    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
      return null;
    }

    const nowSec = Math.floor(nowMs() / 1000);
    const expectedIssuer = `https://securetoken.google.com/${projectId}`;

    if (payload.aud !== projectId) return null;
    if (payload.iss !== expectedIssuer) return null;
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
      return null;
    }
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
      return null;
    }
    if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSec + 300) {
      return null;
    }
    if (
      payload.auth_time !== undefined &&
      (typeof payload.auth_time !== 'number' ||
        !Number.isFinite(payload.auth_time) ||
        payload.auth_time > nowSec + 300)
    ) {
      return null;
    }

    let certs = await loadCerts(false);
    let certPem = certs?.[header.kid];
    if (!certPem && nowMs() - lastFetchMs > 60_000) {
      certs = await loadCerts(true);
      certPem = certs?.[header.kid];
    }
    if (!certPem) return null;

    try {
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(`${headerB64}.${payloadB64}`);
      verifier.end();
      const valid = verifier.verify(certPem, sigBuf);
      if (!valid) return null;
    } catch {
      return null;
    }

    const signInProvider =
      payload.firebase && typeof payload.firebase === 'object'
        ? payload.firebase.sign_in_provider
        : undefined;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' && payload.email.trim() ? payload.email.trim() : undefined,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : undefined,
      isAnonymous: signInProvider === 'anonymous'
    };
  }

  return { verifyIdToken };
}
