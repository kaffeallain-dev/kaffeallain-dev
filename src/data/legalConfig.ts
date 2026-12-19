export type LegalPageId = 'privacy' | 'terms' | 'cookies' | 'refund' | 'delete-account';

export const LEGAL_PAGE_IDS: readonly LegalPageId[] = [
  'privacy',
  'terms',
  'cookies',
  'refund',
  'delete-account'
] as const;

export const LEGAL_ROUTES: Record<LegalPageId, string> = {
  privacy: '/privacy',
  terms: '/terms',
  cookies: '/cookies',
  refund: '/refund',
  'delete-account': '/delete-account'
};

const LEGAL_ROUTE_ALIASES: Record<string, LegalPageId> = {
  '/privacy': 'privacy',
  '/privacy-policy': 'privacy',
  '/confidentialite': 'privacy',
  '/politique-de-confidentialite': 'privacy',
  '/terms': 'terms',
  '/terms-and-conditions': 'terms',
  '/tos': 'terms',
  '/conditions': 'terms',
  '/cgu': 'terms',
  '/cookies': 'cookies',
  '/cookie-policy': 'cookies',
  '/politique-cookies': 'cookies',
  '/refund': 'refund',
  '/refund-policy': 'refund',
  '/remboursement': 'refund',
  '/delete-account': 'delete-account',
  '/account-deletion': 'delete-account',
  '/supprimer-compte': 'delete-account'
};

export function resolveLegalRoute(pathname: string): LegalPageId | null {
  if (typeof pathname !== 'string' || !pathname.trim()) return null;
  const clean = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';
  return LEGAL_ROUTE_ALIASES[clean] ?? null;
}

export interface BusinessDetailsConfig {
  appName: string;
  operatorName: string;
  legalForm: string;
  registeredAddress: string;
  countryEn: string;
  countryFr: string;
  rccmNumber: string;
  taxNiu: string;
  supportEmail: string;
  supportPhone: string;
  websiteUrl: string;
  effectiveDate: string;
  hostingRegion: string;
}

/**
 * Operator / Business details displayed on legal notices.
 * Note: Replace bracketed placeholders before public commercial launch.
 */
export const LEGAL_BUSINESS_DETAILS: BusinessDetailsConfig = {
  appName: 'MboaFit',
  operatorName: '[Legal Operator / Business Name — e.g., Full Name or SARL]',
  legalForm: '[Legal Form — e.g., Sole Proprietor / ETS / SARL]',
  registeredAddress: '[Registered Street Address / B.P., City, Republic of Cameroon]',
  countryEn: 'Republic of Cameroon',
  countryFr: 'République du Cameroun',
  rccmNumber: '[RCCM Registration Number, if applicable]',
  taxNiu: '[Taxpayer ID (NIU), if applicable]',
  supportEmail: 'kaffeallain@gmail.com',
  supportPhone: '[Support Phone Number, e.g., +237 6XX XXX XXX]',
  websiteUrl: '[Official Production URL, e.g., https://lyrical-crossing-h7854.web.app]',
  effectiveDate: '[Effective Date — e.g., 2026-12-17]',
  hostingRegion: 'europe-west1 (Belgium, EU)'
};
