import React, { useEffect } from 'react';
import { ArrowLeft, Globe, Shield, Trash2, Sun, Moon, ExternalLink } from 'lucide-react';
import {
  LEGAL_BUSINESS_DETAILS,
  LEGAL_PAGE_IDS,
  LEGAL_ROUTES,
  type LegalPageId
} from '../data/legalConfig';
import { LEGAL_CONTENT } from '../data/legalContent';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';

export interface LegalPagesViewProps {
  pageId: LegalPageId;
  onNavigate: (pageId: LegalPageId) => void;
  onBackToApp: (openSettings?: boolean) => void;
}

export function LegalPagesView({ pageId, onNavigate, onBackToApp }: LegalPagesViewProps) {
  const { lang, setLanguage } = useI18n();
  const { isDark, toggleTheme } = useTheme();
  const doc = LEGAL_CONTENT[lang][pageId];
  const allDocs = LEGAL_CONTENT[lang];
  const biz = LEGAL_BUSINESS_DETAILS;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = document.title;
    document.title = `${doc.title} — ${biz.appName}`;
    return () => {
      document.title = prev;
    };
  }, [doc.title, biz.appName]);

  return (
    <div
      data-testid="legal-pages-view"
      data-legal-page={pageId}
      className="min-h-dvh-shell w-full bg-[var(--mboa-bg-canvas)] text-[var(--mboa-text-primary)] overflow-y-auto"
    >
      <a
        href="#legal-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-xl focus:bg-[#064E3B] focus:text-white focus:text-xs focus:font-bold"
      >
        {lang === 'fr' ? 'Aller au contenu principal' : 'Skip to main content'}
      </a>

      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-gray-200 px-4 sm:px-6 py-3">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="legal-back-to-app-btn"
            onClick={() => onBackToApp(false)}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs sm:text-sm font-bold text-gray-800 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{lang === 'fr' ? 'Retour à MboaFit' : 'Back to MboaFit'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={lang === 'fr' ? 'Basculer le thème clair/sombre' : 'Toggle light or dark theme'}
              className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 inline-flex items-center justify-center"
            >
              {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>

            <div
              role="group"
              aria-label={lang === 'fr' ? 'Choisir la langue' : 'Select language'}
              className="inline-flex items-center gap-1 bg-white border border-gray-200 rounded-xl p-1"
            >
              <Globe className="w-3.5 h-3.5 text-gray-600 ml-1" aria-hidden="true" />
              <button
                type="button"
                aria-pressed={lang === 'en'}
                aria-label="English"
                onClick={() => setLanguage('en')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold ${
                  lang === 'en' ? 'bg-emerald-700 text-white' : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                aria-pressed={lang === 'fr'}
                aria-label="Français"
                onClick={() => setLanguage('fr')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold ${
                  lang === 'fr' ? 'bg-emerald-700 text-white' : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                FR
              </button>
            </div>
          </div>
        </div>

        <nav
          aria-label={lang === 'fr' ? 'Pages légales' : 'Legal documents'}
          className="max-w-3xl mx-auto mt-3 flex flex-wrap gap-1.5"
        >
          {LEGAL_PAGE_IDS.map(id => {
            const active = id === pageId;
            return (
              <a
                key={id}
                href={LEGAL_ROUTES[id]}
                aria-current={active ? 'page' : undefined}
                onClick={e => {
                  e.preventDefault();
                  onNavigate(id);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center border transition-colors ${
                  active
                    ? 'bg-[#064E3B] text-white border-[#064E3B]'
                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50 hover:text-emerald-800'
                }`}
              >
                {allDocs[id].navLabel}
              </a>
            );
          })}
        </nav>
      </header>

      <main id="legal-main-content" tabIndex={-1} className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="bg-white rounded-3xl border border-gray-200 p-5 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
              <Shield className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
                {doc.title}
              </h1>
              <p className="text-sm text-gray-600 mt-1 leading-relaxed">{doc.subtitle}</p>
              <p className="text-xs font-semibold text-gray-600 mt-2">
                {lang === 'fr' ? 'Date d’entrée en vigueur :' : 'Effective date:'} {biz.effectiveDate}
              </p>
            </div>
          </div>

          <div
            role="note"
            className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 leading-relaxed"
          >
            {lang === 'fr'
              ? 'Note opérateur : les champs entre crochets ([...]) doivent être remplacés par les coordonnées réelles de l’éditeur avant la mise en ligne publique. Ces textes décrivent fidèlement le code MboaFit mais ne constituent pas un avis juridique : faites-les relire par un juriste qualifié.'
              : 'Operator notice: bracketed placeholders ([...]) must be replaced with your verified legal details before public commercial launch. This document reflects the current MboaFit codebase accurately but does not constitute legal advice—have a qualified attorney review it before launch.'}
          </div>

          {pageId === 'delete-account' && (
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                data-testid="legal-open-settings-btn"
                onClick={() => onBackToApp(true)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{lang === 'fr' ? 'Ouvrir Profil → Données et confidentialité' : 'Open Profile → Data & Privacy'}</span>
              </button>
              <a
                href={`mailto:${biz.supportEmail}?subject=${encodeURIComponent('MboaFit Account Deletion Request')}`}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
              >
                <span>{lang === 'fr' ? 'Demander par e-mail' : 'Request by Email'}</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          )}

          <div className="space-y-6 pt-2">
            {doc.sections.map(sec => (
              <section key={sec.heading} className="space-y-2.5 border-t border-gray-100 pt-5 first:border-t-0 first:pt-0">
                <h2 className="text-base sm:text-lg font-bold text-gray-900">{sec.heading}</h2>
                {sec.paragraphs.map((p, idx) => (
                  <p key={idx} className="text-sm text-gray-700 leading-relaxed">
                    {p}
                  </p>
                ))}
                {sec.bullets && sec.bullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-700 leading-relaxed">
                    {sec.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
                {sec.table && (
                  <div className="overflow-x-auto rounded-2xl border border-gray-200 mt-2">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead className="bg-gray-50 text-gray-900 font-bold">
                        <tr>
                          {sec.table.headers.map(h => (
                            <th key={h} scope="col" className="p-3 border-b border-gray-200">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-gray-700">
                        {sec.table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="align-top">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="p-3 leading-snug">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>

        {/* Business Details / Mentions légales */}
        <section
          aria-labelledby="business-details-heading"
          className="bg-white rounded-3xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-3"
        >
          <h2 id="business-details-heading" className="text-base font-bold text-gray-900">
            {lang === 'fr' ? 'Coordonnées de l’éditeur (Mentions légales)' : 'Business & Operator Details'}
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Application' : 'Service'}</dt>
              <dd className="text-gray-600">{biz.appName}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Exploitant légal' : 'Legal Operator'}</dt>
              <dd className="text-gray-600">{biz.operatorName}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Forme juridique' : 'Legal Form'}</dt>
              <dd className="text-gray-600">{biz.legalForm}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Pays' : 'Country'}</dt>
              <dd className="text-gray-600">{lang === 'fr' ? biz.countryFr : biz.countryEn}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Adresse physique' : 'Registered Address'}</dt>
              <dd className="text-gray-600">{biz.registeredAddress}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Immatriculation (RCCM)' : 'Business Registry (RCCM)'}</dt>
              <dd className="text-gray-600">{biz.rccmNumber}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Numéro Contribuable (NIU)' : 'Taxpayer ID (NIU)'}</dt>
              <dd className="text-gray-600">{biz.taxNiu}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'E-mail support & confidentialité' : 'Support & Privacy Email'}</dt>
              <dd className="text-gray-600">
                <a href={`mailto:${biz.supportEmail}`} className="text-emerald-700 underline font-semibold">
                  {biz.supportEmail}
                </a>
              </dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'Téléphone' : 'Support Phone'}</dt>
              <dd className="text-gray-600">{biz.supportPhone}</dd>
            </div>
            <div>
              <dt className="font-bold text-gray-700">{lang === 'fr' ? 'URL officielle' : 'Official URL'}</dt>
              <dd className="text-gray-600 break-all">{biz.websiteUrl}</dd>
            </div>
          </dl>
        </section>

        <footer className="text-center text-xs text-gray-600 space-y-1.5 pb-6">
          <p>
            {lang === 'fr'
              ? 'Données codes-barres issues d’Open Food Facts (licence ODbL 1.0). Toutes les marques citées appartiennent à leurs propriétaires respectifs.'
              : 'Barcode data attributed to Open Food Facts (ODbL 1.0 license). All third-party trademarks belong to their respective owners.'}{' '}
            <a
              href="https://opendatacommons.org/licenses/odbl/1.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 underline font-semibold"
            >
              ODbL 1.0
            </a>
          </p>
        </footer>
      </main>
    </div>
  );
}

export default LegalPagesView;
