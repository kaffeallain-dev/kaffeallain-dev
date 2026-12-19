export const DEFAULT_BETA_SLOT_LIMIT = 10;

export type BillingPlanId = 'weekly' | 'monthly' | 'yearly';
export type SubscriptionTierId = 'medium' | 'pro';
export type PaymentMethodId = 'mtn_momo' | 'orange_money' | 'card';

export interface SubscriptionTierDescriptor {
  id: SubscriptionTierId;
  nameEn: string;
  nameFr: string;
  taglineEn: string;
  taglineFr: string;
  priceXafMonthly: number;
  priceUsdMonthly: number;
  perDayHintEn: string;
  perDayHintFr: string;
  badgeEn?: string;
  badgeFr?: string;
  highlightsEn: string[];
  highlightsFr: string[];
}

export const MBOAFIT_TIER_CARDS: SubscriptionTierDescriptor[] = [
  {
    id: 'medium',
    nameEn: 'Medium',
    nameFr: 'Medium',
    taglineEn: 'Camera & Speed',
    taglineFr: 'Caméra & Rapidité',
    priceXafMonthly: 1500,
    priceUsdMonthly: 2.99,
    perDayHintEn: '~50 XAF/day',
    perDayHintFr: '~50 XAF/jour',
    highlightsEn: [
      'Unlimited AI plate camera scans',
      'Label OCR & menu scanner',
      'Visual Q&A & Google Search lookup',
      'Voice & quick meal description'
    ],
    highlightsFr: [
      'Scans photo de repas IA illimités',
      'OCR d’étiquettes & scan de menus',
      'Questions visuelles & recherche Google',
      'Dictée vocale & description rapide'
    ]
  },
  {
    id: 'pro',
    nameEn: 'PRO',
    nameFr: 'PRO',
    taglineEn: 'Full Coach',
    taglineFr: 'Coach complet',
    priceXafMonthly: 2500,
    priceUsdMonthly: 4.99,
    perDayHintEn: '~83 XAF/day',
    perDayHintFr: '~83 XAF/jour',
    badgeEn: 'Popular',
    badgeFr: 'Populaire',
    highlightsEn: [
      'Everything in Medium',
      'All 7 PRO insights & 30-day trends',
      'AI Nutrition Coach phrasing',
      'Smart burst camera & full recaps'
    ],
    highlightsFr: [
      'Tout ce qui est dans Medium',
      '7 analyses PRO & tendances 30 j',
      'Coach nutrition IA (reformulation)',
      'Caméra rafale & récaps complets'
    ]
  }
];

export interface BillingPlanDescriptor {
  id: BillingPlanId;
  nameEn: string;
  nameFr: string;
  priceXaf: number;
  priceUsd: number;
  interval: 'week' | 'month' | 'year';
  perDayHintEn: string;
  perDayHintFr: string;
  badgeEn?: string;
  badgeFr?: string;
}

export const MBOAFIT_PRO_PLANS: BillingPlanDescriptor[] = [
  {
    id: 'weekly',
    nameEn: 'MboaFit PRO Weekly Pass',
    nameFr: 'MboaFit PRO Pass Hebdo',
    priceXaf: 750,
    priceUsd: 1.49,
    interval: 'week',
    perDayHintEn: '~107 XAF/day',
    perDayHintFr: '~107 XAF/jour'
  },
  {
    id: 'monthly',
    nameEn: 'MboaFit PRO Monthly',
    nameFr: 'MboaFit PRO Mensuel',
    priceXaf: 2500,
    priceUsd: 4.99,
    interval: 'month',
    perDayHintEn: '~83 XAF/day',
    perDayHintFr: '~83 XAF/jour',
    badgeEn: 'Popular',
    badgeFr: 'Populaire'
  },
  {
    id: 'yearly',
    nameEn: 'MboaFit PRO Annual',
    nameFr: 'MboaFit PRO Annuel',
    priceXaf: 20000,
    priceUsd: 39.99,
    interval: 'year',
    perDayHintEn: '~55 XAF/day',
    perDayHintFr: '~55 XAF/jour',
    badgeEn: 'Save 33%',
    badgeFr: 'Économisez 33 %'
  }
];
