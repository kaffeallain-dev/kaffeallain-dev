import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Crown,
  Copy,
  Check,
  RefreshCw,
  Ban,
  Mail,
  Link2,
  Loader2,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';
import {
  assignAdminBetaSlot,
  fetchAdminBetaSlots,
  regenerateAdminBetaSlot,
  revokeAdminBetaSlot,
  type BetaInviteSlot
} from '../features/entitlements/billingClient';
import { useI18n } from '../lib/i18n';
import type { LegalPageId } from '../data/legalConfig';
import { useDialogFocusTrap } from '../lib/useDialogFocusTrap';

interface OwnerInviteManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  getIdToken: () => Promise<string | null>;
  onSlotsChanged?: () => void;
  onOpenLegal?: (pageId: LegalPageId) => void;
}

export function OwnerInviteManagerModal({
  isOpen,
  onClose,
  getIdToken,
  onSlotsChanged,
  onOpenLegal
}: OwnerInviteManagerModalProps) {
  const { lang } = useI18n();
  const [slots, setSlots] = useState<BetaInviteSlot[]>([]);
  const [slotsTotal, setSlotsTotal] = useState(10);
  const [slotsUsed, setSlotsUsed] = useState(0);
  const [slotsRemaining, setSlotsRemaining] = useState(10);
  const [loading, setLoading] = useState(false);
  const [busySlot, setBusySlot] = useState<number | null>(null);
  const [confirmRevokeSlot, setConfirmRevokeSlot] = useState<number | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<number, { email: string; label: string }>>({});
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const getIdTokenRef = useRef(getIdToken);
  getIdTokenRef.current = getIdToken;
  const onSlotsChangedRef = useRef(onSlotsChanged);
  onSlotsChangedRef.current = onSlotsChanged;

  const loadSlots = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    const token = await getIdTokenRef.current();
    if (!token) {
      setLoading(false);
      setFeedback({
        tone: 'error',
        message: lang === 'fr' ? 'Session Google requise.' : 'Signed-in owner session required.'
      });
      return;
    }
    const res = await fetchAdminBetaSlots(token);
    setLoading(false);
    if (!res.ok) {
      setFeedback({
        tone: 'error',
        message: res.error || (lang === 'fr' ? 'Impossible de charger les invitations.' : 'Unable to load guest invites.')
      });
      return;
    }
    setSlots(res.slots);
    setSlotsTotal(res.slotsTotal);
    setSlotsUsed(res.slotsUsed);
    setSlotsRemaining(res.slotsRemaining);
    const nextDrafts: Record<number, { email: string; label: string }> = {};
    for (const s of res.slots) {
      nextDrafts[s.slotNumber] = {
        email: s.assignedEmail || '',
        label: s.assignedLabel || ''
      };
    }
    setDrafts(nextDrafts);
  }, [lang]);

  useDialogFocusTrap(isOpen, dialogRef, onClose);

  useEffect(() => {
    if (!isOpen) return;
    void loadSlots();
  }, [isOpen, loadSlots]);

  if (!isOpen) return null;

  const copyText = async (text: string, tag: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedToken(tag);
      setTimeout(() => {
        setCopiedToken(prev => (prev === tag ? null : prev));
      }, 1800);
    } catch {
      setFeedback({
        tone: 'error',
        message: lang === 'fr' ? 'Copie non supportée sur ce navigateur.' : 'Clipboard copy unavailable in this browser.'
      });
    }
  };

  const buildInviteLink = (code: string) => {
    if (typeof window === 'undefined') return `/?invite=${encodeURIComponent(code)}`;
    return `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
  };

  const handleAssign = async (slotNumber: number) => {
    const token = await getIdTokenRef.current();
    if (!token) return;
    const draft = drafts[slotNumber] || { email: '', label: '' };
    setBusySlot(slotNumber);
    setFeedback(null);
    const res = await assignAdminBetaSlot(token, slotNumber, {
      email: draft.email.trim(),
      label: draft.label.trim()
    });
    setBusySlot(null);
    if (!res.ok) {
      setFeedback({ tone: 'error', message: res.error || 'Could not save invite lock.' });
      return;
    }
    await loadSlots();
    onSlotsChangedRef.current?.();
    setFeedback({
      tone: 'success',
      message:
        lang === 'fr'
          ? `Place #${slotNumber} mise à jour.`
          : `Slot #${slotNumber} updated.`
    });
  };

  const handleRevoke = async (slotNumber: number) => {
    const token = await getIdTokenRef.current();
    if (!token) return;
    setBusySlot(slotNumber);
    setConfirmRevokeSlot(null);
    setFeedback(null);
    const res = await revokeAdminBetaSlot(token, slotNumber);
    setBusySlot(null);
    if (!res.ok) {
      setFeedback({ tone: 'error', message: res.error || 'Could not revoke slot.' });
      return;
    }
    await loadSlots();
    onSlotsChangedRef.current?.();
    setFeedback({
      tone: 'success',
      message: lang === 'fr' ? `Place #${slotNumber} révoquée.` : `Slot #${slotNumber} revoked.`
    });
  };

  const handleRegenerate = async (slotNumber: number) => {
    const token = await getIdTokenRef.current();
    if (!token) return;
    setBusySlot(slotNumber);
    setConfirmRevokeSlot(null);
    setFeedback(null);
    const res = await regenerateAdminBetaSlot(token, slotNumber);
    setBusySlot(null);
    if (!res.ok) {
      setFeedback({ tone: 'error', message: res.error || 'Could not regenerate code.' });
      return;
    }
    await loadSlots();
    onSlotsChangedRef.current?.();
    setFeedback({
      tone: 'success',
      message:
        lang === 'fr'
          ? `Nouveau code généré pour la place #${slotNumber}.`
          : `Fresh invite code generated for slot #${slotNumber}.`
    });
  };

  const handleCopyAllAvailable = async () => {
    const lines = slots
      .filter(s => s.status === 'available')
      .map(s => {
        const who = [s.assignedLabel, s.assignedEmail].filter(Boolean).join(' · ');
        return `#${s.slotNumber}${who ? ` (${who})` : ''}: ${s.code} -> ${buildInviteLink(s.code)}`;
      });
    if (lines.length === 0) return;
    await copyText(lines.join('\n'), 'all-available');
  };

  return (
    <div
      data-testid="owner-invite-manager-modal"
      className="fixed inset-0 z-[85] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => onCloseRef.current()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="owner-invite-manager-title"
        aria-describedby="owner-invite-manager-desc"
        onClick={e => e.stopPropagation()}
        className="bg-white w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl border border-gray-100 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="owner-invite-manager-title" className="text-lg font-bold text-gray-900">
                {lang === 'fr' ? 'Gestion des 10 invitations PRO' : '10-Guest PRO Invite Manager'}
              </h2>
              <p id="owner-invite-manager-desc" className="text-xs text-gray-600">
                {lang === 'fr'
                  ? 'Votre compte propriétaire a déjà accès à tout sans utiliser ces 10 places.'
                  : 'Your owner account already has full PRO access without using any guest slot.'}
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

        {/* Summary & Quick Copy */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs">
          <div className="flex items-center gap-3 font-bold text-emerald-950">
            <span className="inline-flex items-center gap-1">
              <Crown className="w-3.5 h-3.5 text-emerald-700" />
              {slotsUsed}/{slotsTotal} {lang === 'fr' ? 'utilisées' : 'claimed'}
            </span>
            <span className="text-emerald-700">
              · {slotsRemaining} {lang === 'fr' ? 'disponibles' : 'available'}
            </span>
          </div>
          {slotsRemaining > 0 && (
            <button
              type="button"
              onClick={handleCopyAllAvailable}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-emerald-800 font-bold hover:bg-emerald-100 transition-colors inline-flex items-center gap-1.5"
            >
              {copiedToken === 'all-available' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{lang === 'fr' ? 'Copier tous les liens' : 'Copy available links'}</span>
            </button>
          )}
        </div>

        <span className="sr-only" aria-live="polite">
          {copiedToken ? (lang === 'fr' ? 'Copié dans le presse-papiers' : 'Copied to clipboard') : ''}
        </span>

        {feedback && (
          <div
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
              feedback.tone === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedback.message}</span>
          </div>
        )}

        <p className="text-[11px] text-gray-600 leading-relaxed">
          {lang === 'fr'
            ? 'N’enregistrez l’e-mail Google d’un invité qu’avec son accord pour verrouiller son invitation.'
            : 'Only enter a guest’s Google email with their permission to lock that invite seat.'}{' '}
          {onOpenLegal && (
            <button
              type="button"
              onClick={() => { onCloseRef.current(); onOpenLegal('privacy'); }}
              className="underline text-emerald-700 hover:text-emerald-900 font-semibold"
            >
              {lang === 'fr' ? 'Confidentialité' : 'Privacy Policy'}
            </button>
          )}
        </p>

        {loading && slots.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{lang === 'fr' ? 'Chargement des places...' : 'Loading invite slots...'}</span>
          </div>
        ) : (
          <div className="space-y-3">
            {slots.map(slot => {
              const draft = drafts[slot.slotNumber] || { email: '', label: '' };
              const isBusy = busySlot === slot.slotNumber;
              return (
                <div
                  key={slot.slotNumber}
                  data-testid={`owner-slot-${slot.slotNumber}`}
                  className="p-3.5 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-gray-900">#{slot.slotNumber}</span>
                      <code className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-white border border-gray-200 text-emerald-900">
                        {slot.code}
                      </code>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          slot.status === 'claimed'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : slot.status === 'revoked'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-white text-gray-700 border-gray-200'
                        }`}
                      >
                        {slot.status === 'claimed'
                          ? lang === 'fr' ? 'Activée' : 'Claimed'
                          : slot.status === 'revoked'
                            ? lang === 'fr' ? 'Révoquée' : 'Revoked'
                            : lang === 'fr' ? 'Disponible' : 'Available'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {slot.status === 'available' && (
                        <>
                          <button
                            type="button"
                            aria-label={lang === 'fr' ? `Copier le code de la place #${slot.slotNumber}` : `Copy code for slot #${slot.slotNumber}`}
                            onClick={() => copyText(slot.code, `code-${slot.slotNumber}`)}
                            className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[11px] font-semibold text-gray-700 hover:bg-gray-100 inline-flex items-center gap-1"
                          >
                            {copiedToken === `code-${slot.slotNumber}` ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                            <span>{lang === 'fr' ? 'Code' : 'Code'}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={lang === 'fr' ? `Copier le lien d’invitation de la place #${slot.slotNumber}` : `Copy invite link for slot #${slot.slotNumber}`}
                            onClick={() => copyText(buildInviteLink(slot.code), `link-${slot.slotNumber}`)}
                            className="px-2 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold hover:bg-emerald-800 inline-flex items-center gap-1"
                          >
                            {copiedToken === `link-${slot.slotNumber}` ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                            <span>{lang === 'fr' ? 'Lien' : 'Link'}</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRegenerate(slot.slotNumber)}
                        aria-label={lang === 'fr' ? `Régénérer le code de la place #${slot.slotNumber}` : `Regenerate code for slot #${slot.slotNumber}`}
                        title={lang === 'fr' ? 'Régénérer un nouveau code' : 'Regenerate fresh code'}
                        className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-600 hover:text-gray-900 disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {slot.status === 'claimed' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-700 bg-white rounded-xl p-2.5 border border-gray-100">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">
                          {slot.claimedByName || slot.assignedLabel || slot.claimedByEmail || slot.claimedByOwnerId}
                        </p>
                        {slot.claimedByEmail && (
                          <p className="text-[11px] text-gray-500 truncate">{slot.claimedByEmail}</p>
                        )}
                      </div>
                      {confirmRevokeSlot === slot.slotNumber ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeSlot(null)}
                            className="px-2 py-1 rounded-lg border border-gray-200 text-[11px] font-semibold text-gray-600"
                          >
                            {lang === 'fr' ? 'Annuler' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRevoke(slot.slotNumber)}
                            aria-label={lang === 'fr' ? `Confirmer la révocation de la place #${slot.slotNumber}` : `Confirm revoke slot #${slot.slotNumber}`}
                            className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold"
                          >
                            {lang === 'fr' ? 'Confirmer' : 'Revoke'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeSlot(slot.slotNumber)}
                          aria-label={lang === 'fr' ? `Révoquer la place #${slot.slotNumber}` : `Revoke slot #${slot.slotNumber}`}
                          className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Ban className="w-3 h-3" />
                          <span>{lang === 'fr' ? 'Révoquer' : 'Revoke'}</span>
                        </button>
                      )}
                    </div>
                  ) : slot.status === 'available' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-1.5 items-center">
                      <input
                        type="text"
                        autoComplete="off"
                        aria-label={lang === 'fr' ? `Nom ou note pour la place #${slot.slotNumber}` : `Guest label for slot #${slot.slotNumber}`}
                        value={draft.label}
                        onChange={e =>
                          setDrafts(prev => ({
                            ...prev,
                            [slot.slotNumber]: { ...draft, label: e.target.value }
                          }))
                        }
                        placeholder={lang === 'fr' ? 'Nom / note (optionnel)' : 'Guest label (optional)'}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-xs text-gray-800"
                      />
                      <div className="relative flex items-center">
                        <Mail className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 pointer-events-none" />
                        <input
                          type="email"
                          autoComplete="off"
                          aria-label={lang === 'fr' ? `E-mail Google pour la place #${slot.slotNumber}` : `Google email for slot #${slot.slotNumber}`}
                          value={draft.email}
                          onChange={e =>
                            setDrafts(prev => ({
                              ...prev,
                              [slot.slotNumber]: { ...draft, email: e.target.value }
                            }))
                          }
                          placeholder={lang === 'fr' ? 'Verrouiller à un Gmail...' : 'Lock to Google email...'}
                          className="w-full pl-7 pr-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-xs text-gray-800"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAssign(slot.slotNumber)}
                        aria-label={lang === 'fr' ? `Enregistrer l’invité pour la place #${slot.slotNumber}` : `Save guest for slot #${slot.slotNumber}`}
                        className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white text-[11px] font-bold"
                      >
                        {lang === 'fr' ? 'Enregistrer' : 'Save'}
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[11px] text-gray-600 leading-relaxed pt-1 border-t border-gray-100">
          {lang === 'fr'
            ? 'Astuce Cloud Run : configurez BILLING_STORAGE_PATH ou MBOAFIT_BETA_SLOTS_FILE sur un volume persistant (ou MBOAFIT_BETA_INVITE_CODES) pour conserver ces 10 places entre deux déploiements.'
            : 'Cloud Run tip: mount BILLING_STORAGE_PATH or MBOAFIT_BETA_SLOTS_FILE on persistent storage (or set MBOAFIT_BETA_INVITE_CODES / MBOAFIT_BETA_ALLOWED_EMAILS) so invites survive container restarts.'}
        </p>
      </div>
    </div>
  );
}
