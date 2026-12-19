export const DEFAULT_BETA_SLOT_LIMIT = 10;

export type BillingPlanId = 'weekly' | 'monthly' | 'yearly';
export type PaymentMethodId = 'mtn_momo' | 'orange_money' | 'card';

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
