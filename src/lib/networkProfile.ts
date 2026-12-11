import { useState, useEffect } from 'react';

export type NetworkQualityTier = 'offline' | 'weak' | 'moderate' | 'good';

export interface NetworkProfile {
  isOnline: boolean;
  tier: NetworkQualityTier;
  effectiveType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  saveData: boolean;
}

export interface AdaptiveCaptureProfile {
  tier: NetworkQualityTier;
  targetWidth: number;
  compressQuality: number;
  timeoutMs: number;
  maxRetries: number;
  retryDelayMs: number;
  isCompactMode: boolean;
}

interface NetworkInformationLike extends EventTarget {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

function getNavigatorConnection(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

/**
 * Classifies current browser/device network conditions using navigator.onLine
 * and the Network Information API (effectiveType, downlink, rtt, saveData).
 */
export function getCurrentNetworkProfile(): NetworkProfile {
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const conn = getNavigatorConnection();

  const effectiveType = typeof conn?.effectiveType === 'string' ? conn.effectiveType : null;
  const downlinkMbps =
    typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) ? conn.downlink : null;
  const rttMs = typeof conn?.rtt === 'number' && Number.isFinite(conn.rtt) ? conn.rtt : null;
  const saveData = Boolean(conn?.saveData);

  if (!isOnline) {
    return {
      isOnline: false,
      tier: 'offline',
      effectiveType,
      downlinkMbps,
      rttMs,
      saveData
    };
  }

  let tier: NetworkQualityTier = 'good';
  if (
    saveData ||
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    (downlinkMbps !== null && downlinkMbps < 0.7) ||
    (rttMs !== null && rttMs >= 600)
  ) {
    tier = 'weak';
  } else if (
    effectiveType === '3g' ||
    (downlinkMbps !== null && downlinkMbps < 2.5) ||
    (rttMs !== null && rttMs >= 250)
  ) {
    tier = 'moderate';
  }

  return {
    isOnline: true,
    tier,
    effectiveType,
    downlinkMbps,
    rttMs,
    saveData
  };
}

/**
 * Selects photo resize/compression dimensions and cloud timeout/retry settings
 * tailored to the active connection so scans succeed reliably on slow 2G/3G networks.
 */
export function getAdaptiveCaptureProfile(profile: NetworkProfile = getCurrentNetworkProfile()): AdaptiveCaptureProfile {
  switch (profile.tier) {
    case 'offline':
    case 'weak':
      return {
        tier: profile.tier,
        targetWidth: 512,
        compressQuality: 0.55,
        timeoutMs: 60000,
        maxRetries: 2,
        retryDelayMs: 350,
        isCompactMode: true
      };
    case 'moderate':
      return {
        tier: 'moderate',
        targetWidth: 640,
        compressQuality: 0.64,
        timeoutMs: 50000,
        maxRetries: 2,
        retryDelayMs: 250,
        isCompactMode: true
      };
    case 'good':
    default:
      return {
        tier: 'good',
        targetWidth: 800,
        compressQuality: 0.74,
        timeoutMs: 45000,
        maxRetries: 1,
        retryDelayMs: 200,
        isCompactMode: false
      };
  }
}

export function useNetworkProfile(): NetworkProfile & { captureProfile: AdaptiveCaptureProfile } {
  const [profile, setProfile] = useState<NetworkProfile>(() => getCurrentNetworkProfile());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const refresh = () => setProfile(getCurrentNetworkProfile());

    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);

    const conn = getNavigatorConnection();
    if (conn && typeof conn.addEventListener === 'function') {
      conn.addEventListener('change', refresh);
    }

    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      if (conn && typeof conn.removeEventListener === 'function') {
        conn.removeEventListener('change', refresh);
      }
    };
  }, []);

  return {
    ...profile,
    captureProfile: getAdaptiveCaptureProfile(profile)
  };
}
