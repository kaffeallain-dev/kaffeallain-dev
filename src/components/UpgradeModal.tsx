import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Crown,
  Sparkles,
  CheckCircle2,
  Smartphone,
  CreditCard,
  Lock,
  AlertCircle,
  Loader2,
  ShieldCheck,
  KeyRound,
  ChevronDown
} from 'lucide-react';
import {
  MBOAFIT_PRO_PLANS,
  MBOAFIT_TIER_CARDS,
  type BillingPlanId,
  type PaymentMethodId,
  type SubscriptionTierId
} from '../features/entitlements/billingPlans';
import {
  fetchBillingStatus,
  redeemBetaInvite,
  startProCheckout,
  type BetaSlotStatusSnapshot
} from '../features/entitlements/billingClient';
import {
  hasProEarlyAccessInterest,
  saveProEarlyAccessInterest,
  type ProEntitlementState
} from '../features/entitlements/proEntitlement';
import { useI18n } from '../lib/i18n';
import type { LegalPageId } from '../data/legalConfig';
import { useDialogFocusTrap } from '../lib/useDialogFocusTrap';
import {
  formatFreeScanResetHint,
  getFreemiumComparisonRows,
  readCachedFreeScanPolicy,
  type FreeScanQuotaSnapshot
} from '../features/entitlements/scanQuota';
import { commonFoods } from '../data/foodDatabase';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId: string;
  isSignedIn: boolean;
  getIdToken: () => Promise<string | null>;
  onSignInWithGoogle?: () => Promise<boolean | void>;
  entitlement: ProEntitlementState;
  highlightedFeatureLabel?: string | null;
  billingStatus: BetaSlotStatusSnapshot | null;
  freeScanQuota?: FreeScanQuotaSnapshot | null;
  initialInviteCode?: string;
  onBetaSlotClaimed: (status: BetaSlotStatusSnapshot) => void;
  onInviteRedeemed?: () => void;
  onOpenOwnerManager?: () => void;
  onOpenLegal?: (pageId: LegalPageId) => void;
}

export function UpgradeModal({
  isOpen,
  onClose,
  ownerId,
  isSignedIn,
  getIdToken,
  onSignInWithGoogle,
  entitlement,
  highlightedFeatureLabel,
  billingStatus,
  freeScanQuota = null,
  initialInviteCode = '',
  onBetaSlotClaimed,
  onInviteRedeemed,
  onOpenOwnerManager,
  onOpenLegal
}: UpgradeModalProps) {
  const { lang } = useI18n();
  const [localStatus, setLocalStatus] = useState<BetaSlotStatusSnapshot | null>(billingStatus);
  const [inviteCode, setInviteCode] = useState<string>(initialInviteCode);
  const [inviteConsentChecked, setInviteConsentChecked] = useState(false);
  const [checkoutConsentChecked, setCheckoutConsentChecked] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<BillingPlanId>('monthly');
  const [selectedTier, setSelectedTier] = useState<SubscriptionTierId>('pro');
  const [earlyAccessSaved, setEarlyAccessSaved] = useState<boolean>(() =>
    hasProEarlyAccessInterest(ownerId)
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('mtn_momo');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const getIdTokenRef = useRef(getIdToken);
  getIdTokenRef.current = getIdToken;

  useEffect(() => {
    setLocalStatus(billingStatus);
  }, [billingStatus]);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
    }
  }, [initialInviteCode]);

  useDialogFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setInviteConsentChecked(false);
    setCheckoutConsentChecked(false);
    setEarlyAccessSaved(hasProEarlyAccessInterest(ownerId));
    let cancelled = false;

    (async () => {
      const token = isSignedIn ? await getIdTokenRef.current() : null;
      const status = await fetchBillingStatus(ownerId, token);
      if (!cancelled && status) {
        setLocalStatus(status);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, ownerId, isSignedIn]);

  if (!isOpen) return null;

  const livePayments = Boolean(localStatus?.livePaymentsConfigured);

  const statusLoaded = localStatus !== null;
  const slotsTotal = localStatus?.slotsTotal ?? 10;
  const slotsRemaining = localStatus?.slotsRemaining ?? 10;
  const slotsUsed = localStatus?.slotsUsed ?? 0;

  const handleGoogleSignIn = async () => {
    if (!onSignInWithGoogle || signingIn) return;
    setSigningIn(true);
    setFeedback(null);
    try {
      await onSignInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const handleRedeemInvite = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (claiming) return;

    if (!isSignedIn) {
      setFeedback({
        tone: 'info',
        message:
          lang === 'fr'
            ? 'Connectez-vous avec Google pour activer votre code d’invitation.'
            : 'Please sign in with Google first to redeem your private invite code.'
      });
      return;
    }

    if (!inviteCode.trim()) {
      setFeedback({
        tone: 'error',
        message:
          lang === 'fr'
            ? 'Entrez votre code d’invitation (ex. MBOA-XXXX-XXXX).'
            : 'Enter your private invite code (e.g. MBOA-XXXX-XXXX).'
      });
      return;
    }

    if (!inviteConsentChecked) {
      setFeedback({
        tone: 'error',
        message:
          lang === 'fr'
            ? 'Veuillez accepter les Conditions et la Politique de confidentialité avant d’activer votre invitation.'
            : 'Please accept the Terms and Privacy Policy before redeeming your invite code.'
      });
      return;
    }

    setClaiming(true);
    setFeedback(null);
    const idToken = await getIdTokenRef.current();
    const res = await redeemBetaInvite({
      inviteCode: inviteCode.trim(),
      idToken
    });
    setClaiming(false);

    if (res.ok) {
      const updated: BetaSlotStatusSnapshot = {
        ownerId,
        isOwner: Boolean(localStatus?.isOwner),
        isPro: true,
        source: localStatus?.isOwner ? 'owner' : 'beta_slot',
        inviteOnly: true,
        hasBetaSlot: true,
        slotNumber: res.slotNumber ?? 1,
        claimedAt: res.claimedAt ?? Date.now(),
        slotsTotal: res.slotsTotal,
        slotsUsed: res.slotsUsed,
        slotsRemaining: res.slotsRemaining,
        livePaymentsConfigured: localStatus?.livePaymentsConfigured ?? false,
        supportedPaymentMethods: localStatus?.supportedPaymentMethods ?? ['mtn_momo', 'orange_money', 'card']
      };
      setLocalStatus(updated);
      onBetaSlotClaimed(updated);
      onInviteRedeemed?.();
      setFeedback({
        tone: 'success',
        message:
          lang === 'fr'
            ? `Invitation activée (place #${updated.slotNumber} sur ${updated.slotsTotal}) ! MboaFit PRO est débloqué.`
            : `Private PRO invite unlocked (seat #${updated.slotNumber} of ${updated.slotsTotal})! All PRO features are active.`
      });
    } else {
      const localizedError =
        res.code === 'INVALID_INVITE_CODE'
          ? lang === 'fr'
            ? 'Code d’invitation invalide. Vérifiez le code reçu.'
            : res.error
          : res.code === 'EMAIL_MISMATCH'
            ? lang === 'fr'
              ? 'Cette invitation est réservée à une autre adresse Google vérifiée.'
              : res.error
            : res.code === 'INVITE_ALREADY_USED'
              ? lang === 'fr'
                ? 'Ce code d’invitation a déjà été utilisé.'
                : res.error
              : res.error;
      setFeedback({
        tone: 'error',
        message:
          localizedError ||
          (lang === 'fr'
            ? 'Impossible d’activer cette invitation pour le moment.'
            : 'Could not redeem invite code right now.')
      });
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingOut) return;
    if (!livePayments) {
      setFeedback({
        tone: 'info',
        message:
          lang === 'fr'
            ? 'Les paiements en ligne ne sont pas encore activés sur cette version.'
            : 'Online payments are not enabled in this build yet.'
      });
      return;
    }
    if (!checkoutConsentChecked) {
      setFeedback({
        tone: 'error',
        message:
          lang === 'fr'
            ? 'Veuillez accepter les Conditions et la Politique de remboursement avant de continuer.'
            : 'Please accept the Terms and Refund Policy before continuing to payment.'
      });
      return;
    }
    setCheckingOut(true);
    setFeedback(null);

    const idToken = isSignedIn ? await getIdTokenRef.current() : null;
    const res = await startProCheckout({
      ownerId,
      planId: selectedPlan,
      paymentMethod,
      phoneNumber: paymentMethod === 'card' ? undefined : phoneNumber,
      idToken
    });
    setCheckingOut(false);

    if (res.ok && res.checkoutUrl) {
      window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      setFeedback({
        tone: 'info',
        message:
          lang === 'fr'
            ? 'Page de paiement ouverte dans un nouvel onglet.'
            : 'Checkout opened in a new tab.'
      });
    } else {
      setFeedback({
        tone: res.code === 'PAYMENT_PROVIDER_NOT_CONFIGURED' ? 'info' : 'error',
        message:
          res.error ||
          (lang === 'fr'
            ? 'Le paiement en ligne n’est pas encore activé.'
            : 'Live checkout is not enabled yet.')
      });
    }
  };

  const effectivePolicy =
    localStatus?.freeScanPolicy ??
    (freeScanQuota
      ? { limit: freeScanQuota.limit, window: freeScanQuota.window }
      : readCachedFreeScanPolicy());
  const comparisonRows = getFreemiumComparisonRows(effectivePolicy);
  const scanUsagePct =
    freeScanQuota && freeScanQuota.limit > 0
      ? Math.min(100, Math.round((freeScanQuota.used / freeScanQuota.limit) * 100))
      : freeScanQuota && freeScanQuota.limit === 0
        ? 100
        : 0;

  return (
    <div
      data-testid="upgrade-modal"
      className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => onCloseRef.current()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-modal-title"
        aria-describedby="upgrade-modal-desc"
        onClick={e => e.stopPropagation()}
        className="bg-white w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl border border-gray-100 p-5 sm:p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#064E3B] text-[#F5D076] border border-[#064E3B]">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 id="upgrade-modal-title" className="text-lg font-bold text-gray-900">
                MboaFit PRO
              </h2>
              <p id="upgrade-modal-desc" className="text-xs text-gray-600">
                {highlightedFeatureLabel
                  ? lang === 'fr'
                    ? `Débloquez : ${highlightedFeatureLabel}`
                    : `Unlock: ${highlightedFeatureLabel}`
                  : lang === 'fr'
                    ? 'Analyses avancées, récaps & caméra PRO'
                    : 'Advanced insights, recaps & Pro camera'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="p-2 rounded-full text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Owner Account Banner (full PRO without consuming a guest slot) */}
        {(entitlement.source === 'owner' || entitlement.isOwner) && (
          <div
            data-testid="upgrade-owner-banner"
            className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3"
          >
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-bold text-emerald-950">
                  {lang === 'fr' ? 'Compte Propriétaire · PRO complet' : 'Owner Account · Full PRO Access'}
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  {lang === 'fr'
                    ? 'Toutes les fonctionnalités PRO sont actives pour tester sans utiliser aucune des 10 places invités.'
                    : 'All PRO features are unlocked for testing without consuming any of the 10 guest seats.'}
                </p>
              </div>
            </div>
            {onOpenOwnerManager && (
              <button
                type="button"
                data-testid="upgrade-open-owner-manager-btn"
                onClick={() => {
                  onCloseRef.current();
                  onOpenOwnerManager();
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors"
              >
                {lang === 'fr'
                  ? `Gérer les 10 invitations (${slotsRemaining} restantes)`
                  : `Manage 10 Guest Invites (${slotsRemaining} left)`}
              </button>
            )}
          </div>
        )}

        {/* Active PRO Status Banner (Non-owner) */}
        {entitlement.isPro && entitlement.source !== 'owner' && (
          <div
            data-testid="upgrade-pro-active-banner"
            className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-bold text-emerald-900">
                {lang === 'fr' ? 'MboaFit PRO est actif' : 'MboaFit PRO is active'}
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                {entitlement.source === 'firestore'
                  ? lang === 'fr'
                    ? 'Accès premium vérifié sur votre compte.'
                    : 'Verified premium access on your database account.'
                  : entitlement.source === 'beta_slot'
                    ? lang === 'fr'
                      ? `Place invitée #${entitlement.slotNumber ?? 1} sur ${slotsTotal}.`
                      : `Invited guest seat #${entitlement.slotNumber ?? 1} of ${slotsTotal}.`
                    : lang === 'fr'
                      ? 'Mode aperçu développeur actif.'
                      : 'Developer preview mode active.'}
              </p>
            </div>
          </div>
        )}

        {/* Invite-Only 10-Guest Access Card */}
        {!entitlement.isPro && !entitlement.isOwner && (
          <form
            onSubmit={handleRedeemInvite}
            data-testid="beta-slots-card"
            className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-emerald-950">
                  {lang === 'fr' ? 'Accès privé sur invitation' : 'Invite-Only Tester Access'}
                </span>
              </div>
              <span
                data-testid="beta-slots-remaining-badge"
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200 shrink-0"
              >
                {statusLoaded
                  ? `${slotsRemaining}/${slotsTotal} ${lang === 'fr' ? 'restantes' : 'reserved left'}`
                  : lang === 'fr'
                    ? 'Sur invitation · 10 places'
                    : 'Invite-only · 10 seats'}
              </span>
            </div>

            <p className="text-xs text-emerald-900/85 leading-relaxed">
              {slotsRemaining > 0 || !statusLoaded
                ? lang === 'fr'
                  ? `Les ${slotsTotal} places gratuites sont strictement réservées aux invités (${slotsUsed} activées). Entrez votre code personnel.`
                  : `All ${slotsTotal} free PRO seats are strictly invite-only for selected guests (${slotsUsed} claimed). Enter your personal invite code below.`
                : lang === 'fr'
                  ? `Les ${slotsTotal} places sur invitation ont toutes été activées.`
                  : `All ${slotsTotal} invited guest seats have been claimed.`}
            </p>

            {slotsRemaining > 0 || !statusLoaded ? (
              <div className="space-y-2.5">
                <div className="relative flex items-center">
                  <label htmlFor="beta-invite-code-input" className="sr-only">
                    {lang === 'fr' ? 'Code d’invitation privé' : 'Private invite code'}
                  </label>
                  <KeyRound className="w-4 h-4 text-emerald-700/80 absolute left-3 pointer-events-none" />
                  <input
                    id="beta-invite-code-input"
                    type="text"
                    data-testid="beta-invite-code-input"
                    value={inviteCode}
                    onChange={e => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="MBOA-XXXX-XXXX"
                    autoCapitalize="characters"
                    autoComplete="off"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-emerald-200 font-mono text-sm font-bold tracking-wider text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                {!isSignedIn ? (
                  <button
                    type="button"
                    data-testid="beta-signin-required-btn"
                    onClick={handleGoogleSignIn}
                    disabled={signingIn || !onSignInWithGoogle}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-sm"
                  >
                    {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>
                      {lang === 'fr'
                        ? 'Se connecter avec Google pour activer'
                        : 'Sign in with Google to redeem'}
                    </span>
                  </button>
                ) : (
                  <>
                    <label htmlFor="upgrade-invite-consent" className="flex items-start gap-2.5 text-xs text-emerald-950 cursor-pointer select-none">
                      <input
                        id="upgrade-invite-consent"
                        data-testid="upgrade-invite-consent"
                        type="checkbox"
                        checked={inviteConsentChecked}
                        onChange={e => setInviteConsentChecked(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-700 focus:ring-emerald-700 shrink-0"
                      />
                      <span className="leading-snug">
                        {lang === 'fr'
                          ? 'J’accepte d’associer mon UID Google et mon e-mail vérifié à cette place bêta selon les Conditions et la Confidentialité.'
                          : 'I agree to link my Google UID and verified email to this beta seat under the Terms and Privacy Policy.'}
                      </span>
                    </label>
                    <button
                      type="submit"
                      data-testid="claim-beta-slot-btn"
                      disabled={claiming}
                      className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-sm"
                    >
                      {claiming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      <span>
                        {lang === 'fr' ? 'Activer mon code d’invitation' : 'Redeem Invite Code'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </form>
        )}

        {/* Free vs PRO Comparison Matrix + Current Free Scan Allowance */}
        <div className="space-y-3">
          {!entitlement.isPro && freeScanQuota && !freeScanQuota.isUnlimited && (
            <div
              data-testid="upgrade-scan-usage-summary"
              className={`p-3 rounded-2xl border space-y-1.5 ${
                freeScanQuota.remaining === 0
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-gray-50 border-gray-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-gray-900">
                  {freeScanQuota.remaining === 0 && freeScanQuota.limit > 0
                    ? lang === 'fr'
                      ? `Vos ${freeScanQuota.limit} scans caméra IA gratuits sont utilisés`
                      : `You've used your ${freeScanQuota.limit} free AI camera scans`
                    : lang === 'fr'
                      ? 'Scans photo IA gratuits'
                      : 'Free AI photo scans'}
                </span>
                <span
                  className={`font-extrabold tabular-nums shrink-0 ${
                    freeScanQuota.remaining === 0 ? 'text-amber-800' : 'text-emerald-700'
                  }`}
                >
                  {freeScanQuota.limit === 0
                    ? lang === 'fr'
                      ? 'PRO requis'
                      : 'PRO only'
                    : `${freeScanQuota.used}/${freeScanQuota.limit} ${lang === 'fr' ? 'utilisés' : 'used'}`}
                </span>
              </div>
              {freeScanQuota.limit > 0 && (
                <div className="h-1.5 w-full rounded-full bg-gray-200 overflow-hidden" aria-hidden="true">
                  <div
                    style={{ width: `${scanUsagePct}%` }}
                    className={`h-full rounded-full transition-all ${
                      freeScanQuota.remaining <= 1 ? 'bg-amber-600' : 'bg-emerald-700'
                    }`}
                  />
                </div>
              )}
              <p className="text-[11px] text-gray-700">
                {freeScanQuota.remaining === 0
                  ? lang === 'fr'
                    ? `La recherche manuelle, les ${commonFoods.length} plats locaux et le code-barres restent gratuits.`
                    : `Manual search, all ${commonFoods.length} local foods & barcode stay free.`
                  : formatFreeScanResetHint(freeScanQuota.window, lang)}
              </p>
            </div>
          )}

          {/* Side-by-Side Visual Tier Picker (Medium 1,500 XAF vs PRO 2,500 XAF) */}
          {!entitlement.isPro && !entitlement.isOwner && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600">
                {lang === 'fr' ? 'Choisir votre formule' : 'Choose your plan'}
              </h3>
              <div
                data-testid="upgrade-tier-cards"
                role="group"
                aria-label={lang === 'fr' ? 'Formules Medium et PRO' : 'Medium and PRO plans'}
                className="grid grid-cols-2 gap-2.5"
              >
                {MBOAFIT_TIER_CARDS.map(tier => {
                  const active = selectedTier === tier.id;
                  const highlights = lang === 'fr' ? tier.highlightsFr : tier.highlightsEn;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      data-testid={`tier-card-${tier.id}`}
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedTier(tier.id);
                        if (tier.id === 'pro') {
                          setSelectedPlan('monthly');
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-colors flex flex-col gap-2 ${
                        active
                          ? tier.id === 'pro'
                            ? 'border-emerald-700 bg-emerald-50/75 ring-1 ring-emerald-700'
                            : 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                          : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-sm font-extrabold text-gray-900">
                            {lang === 'fr' ? tier.nameFr : tier.nameEn}
                          </span>
                          {tier.badgeEn && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-emerald-700 text-white">
                              {lang === 'fr' ? tier.badgeFr : tier.badgeEn}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-gray-600">
                          {lang === 'fr' ? tier.taglineFr : tier.taglineEn}
                        </p>
                      </div>
                      <div className="pt-0.5">
                        <p className="text-sm font-extrabold text-emerald-900 tabular-nums leading-tight">
                          {tier.priceXafMonthly.toLocaleString()} XAF
                          <span className="text-[11px] font-semibold text-gray-600">
                            /{lang === 'fr' ? 'mois' : 'mo'}
                          </span>
                        </p>
                        <p className="text-[10px] text-gray-500 tabular-nums">
                          {lang === 'fr' ? tier.perDayHintFr : tier.perDayHintEn}
                        </p>
                      </div>
                      <ul className="space-y-1 pt-1 border-t border-gray-200/70">
                        {highlights.map((line, i) => (
                          <li key={i} className="flex items-start gap-1 text-[10px] leading-snug text-gray-700">
                            <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
                            <span>{line}</span>
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Collapsible Full 11-Row Comparison Matrix (keeps DOM nodes accessible & mobile sheet compact) */}
          <details
            data-testid="upgrade-compare-details"
            className="group rounded-2xl border border-gray-200 bg-white overflow-hidden"
          >
            <summary className="px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer select-none text-xs font-bold text-gray-800 hover:bg-gray-50 list-none">
              <span>
                {lang === 'fr'
                  ? `Comparer toutes les fonctionnalités (${comparisonRows.length})`
                  : `Compare all features (${comparisonRows.length})`}
              </span>
              <ChevronDown className="w-4 h-4 text-gray-500 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div
              data-testid="freemium-comparison-list"
              className="border-t border-gray-200 overflow-x-auto"
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[10px] font-bold text-gray-600">
                    <th scope="col" className="py-2 px-2.5">
                      {lang === 'fr' ? 'Fonctionnalité' : 'Feature'}
                    </th>
                    <th scope="col" className="py-2 px-1.5 text-center whitespace-nowrap">
                      {lang === 'fr' ? 'Gratuit' : 'Free'}
                    </th>
                    <th scope="col" className="py-2 px-1.5 text-center text-emerald-700 whitespace-nowrap">
                      Medium
                    </th>
                    <th scope="col" className="py-2 px-1.5 text-center text-emerald-900 whitespace-nowrap">
                      PRO
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {comparisonRows.map(row => (
                    <tr key={row.id}>
                      <td className="py-2 px-2.5 text-gray-800 font-medium leading-snug text-[11px]">
                        {lang === 'fr' ? row.labelFr : row.labelEn}
                      </td>
                      <td className="py-2 px-1.5 text-center whitespace-nowrap">
                        {row.freeIncluded === 'no' ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-gray-600">
                            <Lock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span>{lang === 'fr' ? row.freeFr : row.freeEn}</span>
                          </span>
                        ) : row.freeIncluded === 'limited' ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800">
                            <span>{lang === 'fr' ? row.freeFr : row.freeEn}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span>{lang === 'fr' ? row.freeFr : row.freeEn}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-1.5 text-center whitespace-nowrap">
                        {row.mediumIncluded === 'no' ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-gray-500">
                            <Lock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span>{lang === 'fr' ? row.mediumFr : row.mediumEn}</span>
                          </span>
                        ) : row.mediumIncluded === 'limited' ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                            <span>{lang === 'fr' ? row.mediumFr : row.mediumEn}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span>{lang === 'fr' ? row.mediumFr : row.mediumEn}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-1.5 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                          <span>{lang === 'fr' ? row.proFr : row.proEn}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>

        {/* Paid Plans & Payment Method Selector */}
        {!entitlement.isPro && !entitlement.isOwner && (
          <form onSubmit={handleCheckout} className="space-y-4 pt-2 border-t border-gray-100">
            {!livePayments && (
              <div
                data-testid="checkout-disabled-banner"
                className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-snug"
              >
                {lang === 'fr'
                  ? 'Les paiements en ligne (Mobile Money / carte) ne sont pas encore activés sur cette version. Utilisez un code d’invitation privé ci-dessus si vous en avez reçu un.'
                  : 'Online payments (Mobile Money / card) are not enabled in this build yet. Use a private invite code above if you received one.'}
              </div>
            )}
            <div className="space-y-2">
              {selectedTier === 'medium' && (
                <p
                  data-testid="medium-tier-planned-note"
                  className="text-[11px] font-medium text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-xl px-3 py-2 leading-snug"
                >
                  {lang === 'fr'
                    ? 'Formule Medium prévue à 1 500 XAF/mois (~2,99 $/mois) au lancement des paiements. Options PRO ci-dessous.'
                    : 'Medium tier is planned at 1,500 XAF/mo (~$2.99/mo) when live payments open. PRO billing options are listed below.'}
                </p>
              )}
              {MBOAFIT_PRO_PLANS.map(plan => {
                const active = selectedPlan === plan.id;
                const intervalLabel =
                  plan.interval === 'year'
                    ? lang === 'fr' ? 'an' : 'yr'
                    : plan.interval === 'week'
                      ? lang === 'fr' ? 'sem' : 'wk'
                      : lang === 'fr' ? 'mois' : 'mo';
                return (
                  <button
                    key={plan.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`plan-option-${plan.id}`}
                    onClick={() => setSelectedPlan(plan.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left transition-colors flex items-center justify-between gap-3 ${
                      active
                        ? 'border-emerald-500 bg-emerald-50/60 text-emerald-950'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold">
                          {lang === 'fr' ? plan.nameFr : plan.nameEn}
                        </p>
                        {plan.badgeEn && (
                          <span className="inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-700 text-white">
                            {lang === 'fr' ? plan.badgeFr : plan.badgeEn}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {lang === 'fr' ? plan.perDayHintFr : plan.perDayHintEn}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-extrabold text-gray-900 tabular-nums">
                        {plan.priceXaf.toLocaleString()} XAF
                      </p>
                      <p className="text-[11px] text-gray-500 tabular-nums">
                        ${plan.priceUsd}/{intervalLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-gray-700">
                {lang === 'fr' ? 'Mode de paiement' : 'Payment method'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'mtn_momo' as const, label: 'MTN MoMo', icon: Smartphone },
                  { id: 'orange_money' as const, label: 'Orange Money', icon: Smartphone },
                  { id: 'card' as const, label: lang === 'fr' ? 'Carte' : 'Card', icon: CreditCard }
                ].map(m => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPaymentMethod(m.id)}
                      className={`py-2.5 px-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold flex flex-col items-center gap-1 transition-colors ${
                        active
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="text-center leading-tight">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {livePayments && paymentMethod !== 'card' && (
              <div className="space-y-1.5">
                <label htmlFor="upgrade-momo-phone" className="block text-xs font-semibold text-gray-700">
                  {lang === 'fr' ? 'Numéro Mobile Money (Cameroun)' : 'Mobile Money Number (Cameroon)'}
                </label>
                <input
                  id="upgrade-momo-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value)}
                  placeholder={paymentMethod === 'orange_money' ? '69X XXX XXX' : '67X XXX XXX'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
                <p className="text-[11px] text-gray-500 leading-snug">
                  {lang === 'fr'
                    ? 'Sur votre téléphone, chaque renouvellement Mobile Money vous demande de confirmer avec votre code PIN USSD, avec 3 jours de grâce si le paiement expire.'
                    : 'On your phone, each Mobile Money renewal prompts your USSD PIN, with a 3-day grace window if a renewal is missed.'}
                </p>
              </div>
            )}

            {livePayments && (
              <label htmlFor="upgrade-checkout-consent" className="flex items-start gap-2.5 text-xs text-gray-700 cursor-pointer select-none">
                <input
                  id="upgrade-checkout-consent"
                  data-testid="upgrade-checkout-consent"
                  type="checkbox"
                  checked={checkoutConsentChecked}
                  onChange={e => setCheckoutConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-700 shrink-0"
                />
                <span className="leading-snug">
                  {lang === 'fr'
                    ? 'J’accepte les Conditions d’utilisation et la Politique de remboursement avant de poursuivre vers le paiement.'
                    : 'I accept the Terms & Conditions and Refund Policy before continuing to payment.'}
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={!livePayments || checkingOut}
              data-testid="start-checkout-btn"
              className="w-full py-3 px-4 rounded-xl bg-[#064E3B] hover:bg-[#053D2E] disabled:opacity-50 text-[#FAF8F3] border border-emerald-500/30 font-bold text-sm transition-colors flex items-center justify-center gap-2"
            >
              {checkingOut && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {!livePayments
                  ? lang === 'fr'
                    ? 'Paiements bientôt disponibles'
                    : 'Payments coming soon'
                  : lang === 'fr'
                    ? 'Continuer vers le paiement'
                    : 'Continue to Payment'}
              </span>
            </button>
            {!livePayments && (
              <button
                type="button"
                data-testid="upgrade-early-access-btn"
                aria-pressed={earlyAccessSaved}
                disabled={earlyAccessSaved}
                onClick={() => {
                  saveProEarlyAccessInterest(ownerId);
                  setEarlyAccessSaved(true);
                }}
                className="w-full py-2.5 px-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 disabled:bg-emerald-50 disabled:border-emerald-200 disabled:text-emerald-800 text-gray-700 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                {earlyAccessSaved ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                )}
                <span>
                  {earlyAccessSaved
                    ? lang === 'fr'
                      ? 'Intérêt enregistré sur cet appareil'
                      : 'Interest saved on this device'
                    : lang === 'fr'
                      ? 'Noter mon intérêt PRO (cet appareil)'
                      : 'Save interest in PRO launch (this device)'}
                </span>
              </button>
            )}
          </form>
        )}

        {/* Legal links */}
        {onOpenLegal && (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2 border-t border-gray-100 text-[11px] text-gray-500">
            <button
              type="button"
              onClick={() => { onCloseRef.current(); onOpenLegal('terms'); }}
              className="underline hover:text-gray-800"
            >
              {lang === 'fr' ? 'Conditions' : 'Terms'}
            </button>
            <button
              type="button"
              onClick={() => { onCloseRef.current(); onOpenLegal('refund'); }}
              className="underline hover:text-gray-800"
            >
              {lang === 'fr' ? 'Remboursement' : 'Refund Policy'}
            </button>
            <button
              type="button"
              onClick={() => { onCloseRef.current(); onOpenLegal('privacy'); }}
              className="underline hover:text-gray-800"
            >
              {lang === 'fr' ? 'Confidentialité' : 'Privacy'}
            </button>
          </div>
        )}

        {/* Inline Feedback */}
        {feedback && (
          <div
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            data-testid="upgrade-modal-feedback"
            className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
              feedback.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.tone === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedback.message}</span>
          </div>
        )}
      </div>
    </div>
  );
}
