import { LEGAL_BUSINESS_DETAILS, type LegalPageId } from './legalConfig';
import type { AppLanguage } from '../types';

export interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface LegalDocument {
  id: LegalPageId;
  navLabel: string;
  title: string;
  subtitle: string;
  sections: LegalSection[];
}

const B = LEGAL_BUSINESS_DETAILS;

export const LEGAL_CONTENT: Record<AppLanguage, Record<LegalPageId, LegalDocument>> = {
  en: {
    privacy: {
      id: 'privacy',
      navLabel: 'Privacy Policy',
      title: 'Privacy Policy',
      subtitle:
        'How MboaFit collects, stores, processes, and deletes your personal and nutrition information.',
      sections: [
        {
          heading: '1. Data Controller & Contact',
          paragraphs: [
            `MboaFit is operated by ${B.operatorName} (${B.legalForm}), established in ${B.countryEn} at ${B.registeredAddress}.`,
            `For any privacy question, data access request, or deletion request, contact ${B.supportEmail}.`
          ]
        },
        {
          heading: '2. Data Minimization & Categories of Data We Process',
          paragraphs: [
            'MboaFit is offline-first and designed so you can track meals in Guest Mode without creating an account. We only collect information necessary for the features you choose to use:'
          ],
          bullets: [
            'Account identifiers (optional, only if you sign in with Google): Firebase User ID (UID), verified email address, and Google account display name provided via Firebase Authentication.',
            'Meal & custom food logs: meal names, timestamps, categories (Breakfast, Lunch, Dinner, Snacks), serving multipliers, calorie and macronutrient estimates, and any custom foods you create.',
            'Optional health & nutrition profile (sensitive health-related category): age, sex, height, current weight, target weight, weight history (capped locally to the 60 most recent entries), activity level, goal, dietary preferences (e.g., Vegetarian, No Pork, Dairy-Free), and optional pregnancy/breastfeeding indicator used strictly to adjust informational nutrition estimates and disable automated deficit targets where inappropriate.',
            'Camera & offline scan queue (optional): when offline, captured photos can be queued locally on your device until you submit them for analysis or delete them. On online scans, the client resizes and draws your photo onto a canvas to strip camera EXIF/GPS metadata before sending it to our server.',
            'Invite-only beta access & billing foundation: if you claim one of the 10 invite-only PRO tester seats or are invited by the owner, our server stores your slot number, invite code, optional label/email reservation, verified Google UID, verified email address, and claim timestamp. For signed-in free accounts, our server also tracks your AI meal photo scan count and active quota period so your free allowance persists accurately (deleted on account erasure). MboaFit does NOT collect or store Mobile Money phone numbers or payment card details while live paid checkout is disabled.'
          ]
        },
        {
          heading: '3. What We Do NOT Collect or Do',
          paragraphs: [
            'MboaFit operates with strict privacy boundaries:'
          ],
          bullets: [
            'Zero third-party analytics, tracking pixels, session replay, or ad networks are installed.',
            'Zero advertising SDKs, profiling for marketing, or sale/rental of personal data.',
            'Zero first-party HTTP tracking cookies.',
            'Zero background GPS or location tracking (geolocation is explicitly blocked via browser policy; microphone permission is scoped to same-origin user-initiated voice meal dictation only, and no audio is stored by MboaFit).'
          ]
        },
        {
          heading: '4. Legal Basis & Applicable Laws',
          paragraphs: [
            'Depending on your location, we process personal and health-related nutrition data in line with Cameroon Law No. 2024/017 of 23 December 2024 on the Protection of Personal Data, Law No. 2010/021 on Electronic Commerce, and (where applicable to residents of the EEA/UK) the EU GDPR and ePrivacy Directive.',
            'Your legal bases are: (a) explicit, informed, revocable consent for optional sensitive health/profile fields, Google account sync, AI photo/coach submissions, and invite redemption; (b) performance of the service you requested (calorie tracking and backup export); and (c) legitimate security interest (hashed ephemeral rate-limiting to prevent abuse).'
          ]
        },
        {
          heading: '5. Third-Party Processors & Cross-Border Transfers',
          paragraphs: [
            'Using online features involves transferring data to the following infrastructure and AI service providers outside Cameroon:'
          ],
          bullets: [
            `Google Cloud Run & Cloud Firestore (${B.hostingRegion}): hosts the MboaFit API proxy and stores synced user profiles, meal logs, and custom foods for signed-in accounts.`,
            'Firebase Authentication & Firebase Hosting (Google LLC, US / global): handles optional Google Sign-In tokens and serves static application assets.',
            'Google Gemini Developer API (Google LLC, US / global): processes meal photos submitted for online recognition (/api/detect-food), nutrition label OCR (/api/scan-label), menu/ingredient scans (/api/scan-menu), optional visual Q&A (/api/visual-qa), meal text parsing (/api/parse-meal-text), optional Google Search grounding lookups for uncatalogued foods (/api/lookup-food-grounded, sending only the food query text), and optional PRO AI Nutrition Coach requests (/api/nutrition-coach, which send only aggregated counts and up to 5 frequent dish names—never your name or email).',
            'Open Food Facts (non-profit open database, France / EU): receives only scanned product barcode numbers proxied through our server (/api/barcode/:code) so your browser IP is not exposed directly to Open Food Facts.'
          ]
        },
        {
          heading: '6. Data Retention & Storage Locations',
          paragraphs: [
            'Guest data stays strictly in your browser (IndexedDB and localStorage) until you clear it via Settings or your browser settings.',
            'Signed-in cloud data remains in Cloud Firestore until you delete individual records or delete your entire account & cloud data. Ephemeral server response caches expire within 3 to 30 minutes, and rate-limiter buckets use salted HMAC-SHA256 IP hashes that automatically expire after the short rate-limit window. Please note that local browser storage on your device is not encrypted at rest by MboaFit—protect your device with a screen lock.'
          ]
        },
        {
          heading: '7. Minimum Age Requirement (18+)',
          paragraphs: [
            'MboaFit account features, paid/PRO nutrition coaching, and alcoholic beverage catalogue tracking are intended for adults aged 18 and older. We do not knowingly collect cloud account or sensitive health profiles from children under 18 without verifiable parental/guardian consent.'
          ]
        },
        {
          heading: '8. Your Privacy Rights & How to Exercise Them',
          paragraphs: [
            'Under Cameroon Law No. 2024/017 and GDPR, you have the right to access your data, export it in portable JSON or CSV format (via Profile → Data & Privacy), correct inaccurate entries, withdraw consent at any time, object to processing, and request erasure of local and cloud data.',
            `You can clear local device data or permanently delete your Google-synced account and cloud data directly in-app (Profile → Data & Privacy) or by following our web deletion instructions at /delete-account or emailing ${B.supportEmail}. You also have the right to lodge a complaint with the competent data protection supervisory authority.`
          ]
        }
      ]
    },
    terms: {
      id: 'terms',
      navLabel: 'Terms & Conditions',
      title: 'Terms & Conditions',
      subtitle:
        'Rules, medical disclaimer, acceptable use, intellectual property, and service terms for using MboaFit.',
      sections: [
        {
          heading: '1. Acceptance of Terms & Eligibility',
          paragraphs: [
            `By accessing or using MboaFit (operated by ${B.operatorName}, ${B.registeredAddress}), you agree to these Terms & Conditions. If you do not agree, do not use the application.`,
            'You confirm that you are at least 18 years old (or the age of legal majority in your jurisdiction) to create a synced account, submit health profile parameters, or redeem PRO access.'
          ]
        },
        {
          heading: '2. Important Non-Medical & Nutrition Estimate Disclaimer',
          paragraphs: [
            'MboaFit is an educational wellness and food-logging companion. It is NOT a medical device, medical diagnosis service, or clinical dietary prescription.',
            'All calorie, macronutrient, micronutrient, and compatibility estimates (including traditional Cameroonian dishes, AI photo estimates, and barcode lookups) are approximate reference figures only. Actual cooking oil, portion weight, meat/fish cuts, and ingredients vary widely. Do NOT rely on MboaFit for diabetic insulin dosing, clinical blood-pressure management, allergy safety guarantees, or pregnancy care—always consult a qualified doctor or registered dietitian.'
          ]
        },
        {
          heading: '3. Guest Mode, Accounts & Security',
          paragraphs: [
            'Guest Mode stores entries exclusively inside your browser; clearing browser storage or losing the device permanently erases guest data unless you have exported a JSON/CSV backup.',
            'If you sign in with Google, you are responsible for safeguarding your Google account and maintaining accurate information. We may suspend or revoke access in cases of abuse or security threats.'
          ]
        },
        {
          heading: '4. Invite-Only 10-Guest Beta & Planned Paid PRO Plans',
          paragraphs: [
            'During private testing, MboaFit PRO is available free of charge only to the service owner and up to 10 invited guests with valid single-use invite codes (MBOA-XXXX-XXXX). Invite seats have no cash value and may be revoked or regenerated by the operator.',
            'Planned paid PRO tiers (Weekly 750 XAF / $1.49, Monthly 2,500 XAF / $4.99, Annual 20,000 XAF / $39.99) are displayed for transparency, but live paid checkout is currently NOT activated. No payments are processed until an authorized payment gateway is connected and pre-contractual checkout disclosures are confirmed.'
          ]
        },
        {
          heading: '5. Acceptable Use',
          paragraphs: [
            'When using MboaFit, you agree not to:'
          ],
          bullets: [
            'Upload non-food sensitive images, illegal content, or another person’s personal data without authorization.',
            'Attempt to bypass rate limits, reverse-engineer invite codes, probe endpoints, or scrape catalogue data.',
            'Imply medical endorsement or misrepresent MboaFit nutrition estimates as certified clinical facts.'
          ]
        },
        {
          heading: '6. Intellectual Property, Open Data & Third-Party Trademarks',
          paragraphs: [
            'The MboaFit codebase, UI design, and original local dish write-ups remain the property of the operator, excluding open-source dependencies and third-party open data. The welcome screen hero visual is an AI-generated editorial illustration, not a live photograph.',
            'Packaged product barcode data is retrieved from Open Food Facts (https://world.openfoodfacts.org) and used under the Open Database License (ODbL 1.0: https://opendatacommons.org/licenses/odbl/1.0/).',
            'Any third-party product, beverage, restaurant, or payment brand names mentioned in the food catalogue or UI (such as Coca-Cola, Guinness, 33 Export, Malta Guinness, MTN MoMo, Orange Money, or Open Food Facts) are the trademarks of their respective owners and are used purely for descriptive nutrition identification or planned payment labeling. MboaFit has no affiliation with, sponsorship by, or endorsement from these trademark owners.'
          ]
        },
        {
          heading: '7. Limitation of Liability & Statutory Consumer Rights',
          paragraphs: [
            'To the maximum extent permitted by applicable law, MboaFit is provided "as is" and "as available" without warranties of uninterrupted availability or exact nutritional accuracy.',
            'Nothing in these Terms limits or excludes any mandatory consumer protection rights that cannot be waived under Cameroon Law No. 2011/012 (Consumer Protection), Law No. 2010/021 (Electronic Commerce), or mandatory local law.'
          ]
        },
        {
          heading: '8. Governing Law & Contact',
          paragraphs: [
            `These Terms are governed by the laws of the ${B.countryEn} and applicable OHADA Uniform Acts, without prejudice to mandatory consumer protections where you reside. Contact: ${B.supportEmail}.`
          ]
        }
      ]
    },
    cookies: {
      id: 'cookies',
      navLabel: 'Cookie Policy',
      title: 'Cookie & Local Storage Policy',
      subtitle:
        'Transparent disclosure of cookies, IndexedDB, localStorage, sessionStorage, and Service Worker caching in MboaFit.',
      sections: [
        {
          heading: '1. Do We Use Cookies? (Short Answer: Zero Tracking Cookies)',
          paragraphs: [
            'MboaFit does NOT set any first-party HTTP cookies, advertising cookies, analytics cookies, or cross-site tracking cookies.',
            'When you optionally click "Sign in with Google", Google/Firebase Authentication may set strictly necessary authentication and security cookies on Google-controlled domains (accounts.google.com / firebaseapp.com) inside the login popup window.',
            'We also removed remote font CDN links (such as Google Fonts) so external font servers do not receive your IP address or browser headers on page load.'
          ]
        },
        {
          heading: '2. Why No Tracking-Cookie Consent Banner Is Needed Right Now',
          paragraphs: [
            'Under ePrivacy rules (Article 5(3)) and Cameroon data protection principles, prior opt-in consent is required for non-essential cookies, analytics, ads, and non-essential device storage. Because MboaFit currently uses zero analytics, zero advertising, and zero non-essential tracking cookies, a tracking-cookie banner is not required today.',
            'Every local storage item below is strictly necessary to run the offline-first tracker, remember your language/theme, or preserve user-initiated preferences. If MboaFit ever adds analytics or any optional external embed in the future, an explicit opt-in consent banner will be implemented BEFORE those scripts load.'
          ]
        },
        {
          heading: '3. Complete Device Storage Inventory',
          paragraphs: [
            'For full transparency under ePrivacy rules, here is everything MboaFit may store locally inside your browser:'
          ],
          table: {
            headers: ['Storage Mechanism & Key Pattern', 'Category', 'Purpose & Retention'],
            rows: [
              [
                'IndexedDB: mboafit_store_guest / mboafit_store_u_*',
                'Strictly necessary (core app)',
                'Offline-first meals, custom foods, settings, and pending cloud sync outbox. Kept until cleared.'
              ],
              [
                'IndexedDB: firebaseLocalStorageDb & firebase-heartbeat-database',
                'Strictly necessary (auth)',
                'Created by Firebase SDK only to maintain Google Sign-In session state and SDK compatibility.'
              ],
              [
                'Service Worker Cache: mboafit-static-v2',
                'Strictly necessary (PWA offline)',
                'Caches app shell (/index.html, /theme-init.js, /icon.svg, /manifest.webmanifest) so MboaFit loads offline.'
              ],
              [
                'localStorage: mboafit_lang, mboafit_theme',
                'Functional preference',
                'Remembers your chosen language (EN/FR) and Light/Dark theme across visits.'
              ],
              [
                'localStorage: mboafit_welcome_seen, mboafit_onboarding_*, onboarding_completed_*, import_dismissed_*, mboafit_profile_prompt_dismissed*, mboafit_health_consent_*',
                'Functional UI state',
                'Remembers whether you saw/completed setup, dismissed prompts, or gave health-data consent.'
              ],
              [
                'localStorage: mboafit_pending_scans_*',
                'User-initiated offline queue',
                'Stores up to 5 offline meal photos (max local cache) only when you explicitly capture/save while offline.'
              ],
              [
                'localStorage: mboafit_food_memory_*, mboafit_engagement_state_*, mboafit_completed_log_days_*, mboafit_choplab_v1_*, mboafit_monthly_recap_*',
                'Optional local features',
                'Stores learned portion suggestions, reminder toggle, challenge progress, and local recap state. Clearable anytime in Profile.'
              ],
              [
                'sessionStorage: mboafit_pending_invite',
                'Strictly necessary (invite flow)',
                'Temporarily holds a ?invite= code during your browser tab session until redeemed or cleared.'
              ]
            ]
          }
        },
        {
          heading: '4. How to Clear Local Storage & Manage Preferences',
          paragraphs: [
            'You can reset learned food memory, reminders, and ChopLab preferences anytime via Profile → Clear learned preferences, or wipe all local meals and profile data via Profile → Data & Privacy → Clear local data.',
            'You can also clear site data, unregister the Service Worker, or block storage in your browser settings at any time (note: blocking IndexedDB/localStorage prevents offline meal saving).'
          ]
        }
      ]
    },
    refund: {
      id: 'refund',
      navLabel: 'Refund Policy',
      title: 'Refund & Cancellation Policy',
      subtitle:
        'Clear terms for invite-only free testing, planned PRO plans, billing errors, and statutory consumer remedies.',
      sections: [
        {
          heading: '1. Current Private Beta Status (No Paid Charges Today)',
          paragraphs: [
            'Live paid checkout in MboaFit is currently NOT active. Right now, PRO access is granted exclusively to the app owner and up to 10 invited guests using free single-use invite codes.',
            'Because no paid subscription or Mobile Money charge is collected today, you will not be billed through the app.'
          ]
        },
        {
          heading: '2. Planned Paid Tiers & Cancellation (When Activated)',
          paragraphs: [
            'Once a licensed payment processor is connected and announced, the following planned plans will apply:'
          ],
          bullets: [
            'Weekly Pass: 750 XAF ($1.49) per 7-day period.',
            'Monthly Plan: 2,500 XAF ($4.99) per month.',
            'Annual Plan: 20,000 XAF ($39.99) per year.',
            'For direct Mobile Money plans (MTN MoMo / Orange Money), MboaFit intends to use manual USSD PIN confirmation for renewals rather than hidden auto-debit. Any recurring card or Google Play Store subscription will display clear renewal and cancellation instructions prior to purchase and can be canceled before the next billing cycle.'
          ]
        },
        {
          heading: '3. Eligible Refunds & Consumer Protection Guarantees',
          paragraphs: [
            'In compliance with Cameroon Law No. 2011/012 on Consumer Protection (which prohibits unfair "no refund" clauses when digital services fail) and Law No. 2010/021 on Electronic Commerce, MboaFit does NOT impose a blanket "all sales final" rule. Once paid plans launch, you are entitled to a full refund if:'
          ],
          bullets: [
            'You were charged twice or billed an incorrect amount due to a technical or gateway error.',
            'A verified unauthorized charge occurred on your MboaFit billing account.',
            'Your PRO entitlement was not activated within 24 hours of a confirmed payment and support cannot resolve it promptly.',
            'A material, reproducible technical defect prevents you from using core paid PRO features despite reasonable troubleshooting.',
            'For consumers in the EU/UK: statutory 14-day cooling-off withdrawal rights apply unless you explicitly consented to immediate digital performance and acknowledged losing the right of withdrawal prior to purchase (mandatory defect/non-conformity remedies always remain intact).'
          ]
        },
        {
          heading: '4. Google Play Purchases & How to Request a Refund',
          paragraphs: [
            'If you later subscribe through Google Play Billing inside the Android app, Google Play handles billing and refunds according to Google Play refund policies, in addition to contacting us for account assistance.',
            `To request a refund or report a billing issue for any future direct charge, email ${B.supportEmail} with your Google account email, payment date, amount, and transaction reference. We aim to respond within 5 business days and process approved refunds within 14 calendar days back to the original payment method.`
          ]
        }
      ]
    },
    'delete-account': {
      id: 'delete-account',
      navLabel: 'Delete Account',
      title: 'Account & Data Deletion',
      subtitle:
        'How to permanently delete your MboaFit Google account link, cloud Firestore data, server invite slot, and local browser data.',
      sections: [
        {
          heading: '1. Option A — Delete Directly Inside MboaFit (Recommended)',
          paragraphs: [
            'If you are signed in with Google on this device, you can permanently erase all local, cloud, and account data in a few taps:'
          ],
          bullets: [
            'Open MboaFit and tap Profile (User icon in the bottom navigation bar).',
            'Scroll down to the Data & Privacy section. (Optional: tap Export JSON Backup or Export CSV first if you want a personal copy.)',
            'Tap "Delete Account & Cloud Data", read what will be removed, tick the confirmation box, and confirm.',
            'MboaFit will erase your server beta-invite slot PII (if any), delete your Firestore user profile, meals, and custom foods, clear all local browser databases and queued offline photos on this device, and delete your Firebase Authentication account. (For security, Google/Firebase may ask you to sign in again briefly if your session is old.)'
          ]
        },
        {
          heading: '2. Option B — Request Deletion Without Signing In (Web / Email)',
          paragraphs: [
            `If you cannot access the app or want us to delete your cloud data and server invite slot manually, email ${B.supportEmail} from the Google email address associated with your MboaFit account with the subject line "MboaFit Account Deletion Request".`,
            'After verifying account ownership, we will permanently delete your Firestore documents, beta-slot association, and authentication record within 30 calendar days and confirm completion by email.'
          ]
        },
        {
          heading: '3. Guest Mode Users (Local Browser Only)',
          paragraphs: [
            'If you never signed in with Google, MboaFit holds NO cloud profile or meal database for you. Go to Profile → Data & Privacy → Clear All Data (or clear site data in your browser settings) to remove all guest logs, queued photos, and preferences from this device.'
          ]
        },
        {
          heading: '4. What Is Deleted vs. Temporarily Retained',
          paragraphs: [
            'Permanently deleted: Firebase Auth account, Firestore user profile, all synced meals and custom foods, server beta invite slot UID/email, local IndexedDB databases, offline queued photos, and learned preferences.',
            'Not kept as personal profiles: short-lived API response caches automatically expire within 3–30 minutes, rate-limiter buckets use one-way salted hashes and expire automatically, and if paid billing is later launched, legally required financial invoices/tax records would only be retained as mandated by Cameroon commercial/tax law.'
          ]
        }
      ]
    }
  },
  fr: {
    privacy: {
      id: 'privacy',
      navLabel: 'Confidentialité',
      title: 'Politique de confidentialité',
      subtitle:
        'Comment MboaFit collecte, stocke, traite et supprime vos données personnelles et nutritionnelles.',
      sections: [
        {
          heading: '1. Responsable du traitement & Contact',
          paragraphs: [
            `MboaFit est édité par ${B.operatorName} (${B.legalForm}), établi en ${B.countryFr} à l’adresse : ${B.registeredAddress}.`,
            `Pour toute question sur la confidentialité ou pour exercer vos droits d’accès ou de suppression, écrivez à ${B.supportEmail}.`
          ]
        },
        {
          heading: '2. Minimisation des données & Catégories collectées',
          paragraphs: [
            'MboaFit fonctionne hors ligne en priorité : vous pouvez suivre vos repas en Mode Invité sans créer de compte. Nous collectons uniquement les données nécessaires aux fonctionnalités que vous utilisez :'
          ],
          bullets: [
            'Identifiants de compte (facultatifs, uniquement avec Connexion Google) : identifiant Firebase (UID), adresse e-mail vérifiée et nom d’affichage fournis par Firebase Authentication.',
            'Journal des repas & aliments personnalisés : noms des plats, date/heure, catégorie (Petit-déjeuner, Déjeuner, Dîner, Collations), multiplicateurs de portion, calories/macros et aliments personnalisés.',
            'Profil de santé et de nutrition (catégorie sensible, facultative) : âge, sexe, taille, poids actuel, poids cible, historique de poids (plafonné localement aux 60 dernières entrées), niveau d’activité, objectif, préférences alimentaires et indicateur facultatif grossesse/allaitement servant uniquement à adapter les repères informatifs.',
            'Caméra & file hors ligne (facultatif) : hors connexion, vos photos peuvent être conservées localement jusqu’à l’analyse ou suppression. En ligne, le navigateur redessine l’image sur canvas pour retirer les métadonnées EXIF/GPS avant l’envoi au serveur.',
            'Accès privé sur invitation (10 places) & fondation paiement : si vous activez une place invitée PRO, le serveur enregistre le numéro de place, le code, la réservation éventuelle par e-mail, votre UID Firebase, votre e-mail vérifié et la date d’activation. Pour les comptes gratuits connectés, le serveur conserve également le compteur de scans photo IA et la période en cours (supprimés lors de l’effacement du compte). MboaFit ne collecte ni numéro Mobile Money ni carte bancaire tant que le paiement en ligne est désactivé.'
          ]
        },
        {
          heading: '3. Ce que nous ne faisons JAMAIS',
          paragraphs: ['MboaFit applique une politique stricte de sobriété :'],
          bullets: [
            'Aucun outil d’analytics tiers, pixel publicitaire, enregistrement de session ou réseau publicitaire.',
            'Aucune vente, location ou profilage marketing de vos données.',
            'Aucun cookie de suivi interne (first-party tracking cookie).',
            'Aucun suivi GPS ou accès microphone en arrière-plan (la géolocalisation est bloquée par en-tête de sécurité ; le microphone est restreint à la dictée vocale volontaire sur le même domaine et aucun audio n’est stocké par MboaFit).'
          ]
        },
        {
          heading: '4. Bases légales & Lois applicables',
          paragraphs: [
            'Selon votre lieu de résidence, nous traitons vos données conformément à la Loi camerounaise n° 2024/017 du 23 décembre 2024 relative à la protection des données à caractère personnel, à la Loi n° 2010/021 sur le commerce électronique et, le cas échéant, au RGPD / directive ePrivacy.',
            'Nos bases légales sont : (a) votre consentement explicite, éclairé et révocable pour les données de santé facultatives, la connexion Google, l’envoi de photos/coaching à l’IA et l’activation d’une invitation ; (b) l’exécution du service demandé ; et (c) notre intérêt légitime de sécurité (limitation de débit par IP hachée et éphémère).'
          ]
        },
        {
          heading: '5. Sous-traitants & Transferts internationaux',
          paragraphs: [
            'Les fonctions en ligne impliquent l’envoi limité de données hors du Cameroun vers :'
          ],
          bullets: [
            `Google Cloud Run & Cloud Firestore (${B.hostingRegion}) : API MboaFit et stockage synchronisé des profils et repas pour les comptes connectés.`,
            'Firebase Authentication & Hosting (Google LLC, États-Unis / mondial) : gestion de la connexion Google et distribution des fichiers de l’application.',
            'Google Gemini Developer API (Google LLC, États-Unis / mondial) : analyse des photos envoyées (/api/detect-food), lecture d’étiquettes nutritionnelles (/api/scan-label), scan de menu ou ingrédients (/api/scan-menu), questions visuelles facultatives (/api/visual-qa), analyse de description de repas (/api/parse-meal-text), recherche Google Search Grounding facultative pour aliments absents du catalogue (/api/lookup-food-grounded, uniquement le texte de recherche) et reformulation facultative Coach IA PRO (/api/nutrition-coach, uniquement agrégats et noms de plats fréquents — sans nom ni e-mail).',
            'Open Food Facts (base ouverte associative, France / UE) : reçoit uniquement le numéro de code-barres via notre proxy serveur (/api/barcode/:code), sans exposer votre IP directement.'
          ]
        },
        {
          heading: '6. Durée de conservation & Sécurité',
          paragraphs: [
            'En Mode Invité, tout reste dans votre navigateur (IndexedDB et localStorage) jusqu’à effacement.',
            'Les données Cloud Firestore sont conservées jusqu’à suppression par vos soins ou suppression du compte. Les caches serveur expirent sous 3 à 30 minutes et le hachage HMAC des IP anti-abus est purgé automatiquement. Attention : le stockage local du navigateur n’est pas chiffré par MboaFit — verrouillez votre appareil.'
          ]
        },
        {
          heading: '7. Âge minimum (18 ans)',
          paragraphs: [
            'Les comptes synchronisés, l’accès PRO et le suivi incluant des boissons alcoolisées s’adressent aux personnes âgées d’au moins 18 ans. Nous ne collectons pas sciemment de profils de santé ou comptes cloud de mineurs sans autorisation parentale.'
          ]
        },
        {
          heading: '8. Vos droits & Exercice de vos droits',
          paragraphs: [
            'Vous disposez des droits d’accès, de portabilité (export JSON/CSV dans Profil → Données et confidentialité), de rectification, de retrait du consentement, d’opposition et d’effacement complet.',
            `Vous pouvez supprimer vos données locales ou votre compte cloud directement dans l’application (Profil → Données et confidentialité), consulter /delete-account ou écrire à ${B.supportEmail}.`
          ]
        }
      ]
    },
    terms: {
      id: 'terms',
      navLabel: 'Conditions',
      title: 'Conditions générales d’utilisation',
      subtitle:
        'Règles d’utilisation, avertissement non médical, propriété intellectuelle et limitation de responsabilité de MboaFit.',
      sections: [
        {
          heading: '1. Acceptation & Éligibilité',
          paragraphs: [
            `En utilisant MboaFit (édité par ${B.operatorName}, ${B.registeredAddress}), vous acceptez les présentes conditions. Vous confirmez avoir au moins 18 ans pour créer un compte synchronisé, saisir un profil santé ou activer MboaFit PRO.`
          ]
        },
        {
          heading: '2. Avertissement médical & Estimations nutritionnelles',
          paragraphs: [
            'MboaFit est un outil éducatif de suivi alimentaire et de bien-être. Il ne s’agit PAS d’un dispositif médical ni d’un avis diététique ou médical clinique.',
            'Toutes les calories, macronutriments et fiches plats (y compris les plats camerounais, analyses photo IA et codes-barres) sont des estimations indicatives. La quantité réelle d’huile, de viande, de poisson ou de sel varie selon la préparation. N’utilisez pas MboaFit pour doser de l’insuline, gérer une hypertension ou des allergies sévères sans avis médical.'
          ]
        },
        {
          heading: '3. Mode Invité & Compte Google',
          paragraphs: [
            'En Mode Invité, les données restent uniquement dans votre navigateur et peuvent être perdues si vous videz le cache ou changez d’appareil. Exportez régulièrement une sauvegarde JSON/CSV.',
            'Avec un compte Google, vous êtes responsable de la confidentialité de vos accès.'
          ]
        },
        {
          heading: '4. Bêta privée (10 places) & Offres PRO futures',
          paragraphs: [
            'Pendant la phase de test privée, l’accès PRO gratuit est strictement limité au propriétaire et à 10 invités disposant d’un code unique (MBOA-XXXX-XXXX). Ces places sont gratuites, sans valeur monétaire et révocables.',
            'Les tarifs PRO prévus (Hebdo 750 XAF / 1,49 $, Mensuel 2 500 XAF / 4,99 $, Annuel 20 000 XAF / 39,99 $) sont affichés à titre indicatif : le paiement en ligne n’est pas encore activé.'
          ]
        },
        {
          heading: '5. Usages interdits',
          paragraphs: ['Il est interdit de :'],
          bullets: [
            'Envoyer des images sensibles sans rapport alimentaire ou les données d’autrui sans autorisation.',
            'Contourner les limites de débit, tenter de deviner des codes d’invitation ou aspirer le catalogue.',
            'Présenter les repères de MboaFit comme une prescription médicale certifiée.'
          ]
        },
        {
          heading: '6. Propriété intellectuelle, Open Data & Marques tierces',
          paragraphs: [
            'Le logiciel et l’interface MboaFit appartiennent à l’éditeur (hors dépendances open source). Le visuel d’accueil est une illustration éditoriale générée par IA, et non une photo réelle.',
            'Les données codes-barres proviennent d’Open Food Facts (https://world.openfoodfacts.org) sous licence ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1.0/).',
            'Toutes les marques commerciales ou de paiement mentionnées dans le catalogue ou l’interface (ex. Coca-Cola, Guinness, 33 Export, Malta Guinness, MTN MoMo, Orange Money, Open Food Facts) appartiennent à leurs propriétaires respectifs et ne sont citées qu’à titre purement descriptif, sans affiliation ni parrainage.'
          ]
        },
        {
          heading: '7. Responsabilité & Droits impératifs',
          paragraphs: [
            'MboaFit est fourni « en l’état » sans garantie de disponibilité permanente ni d’exactitude nutritionnelle absolue. Rien dans ces conditions ne limite vos droits légaux impératifs au titre de la Loi camerounaise n° 2011/012 (protection du consommateur) et de la Loi n° 2010/021.'
          ]
        },
        {
          heading: '8. Droit applicable',
          paragraphs: [
            `Les présentes conditions sont régies par le droit de la ${B.countryFr} et les Actes uniformes OHADA applicables, sous réserve des dispositions protectrices impératives de votre pays de résidence. Contact : ${B.supportEmail}.`
          ]
        }
      ]
    },
    cookies: {
      id: 'cookies',
      navLabel: 'Cookies',
      title: 'Politique Cookies & Stockage local',
      subtitle:
        'Transparence complète sur les cookies, IndexedDB, localStorage, sessionStorage et le cache hors ligne de MboaFit.',
      sections: [
        {
          heading: '1. Utilisons-nous des cookies ? (Zéro cookie traceur)',
          paragraphs: [
            'MboaFit ne dépose AUCUN cookie HTTP interne, aucun cookie publicitaire et aucun cookie de suivi ou d’analytics.',
            'Lors d’une connexion Google facultative, Google/Firebase peut utiliser ses propres cookies techniques strictement nécessaires sur ses domaines (accounts.google.com / firebaseapp.com).',
            'Nous avons également supprimé les liens distants vers Google Fonts afin qu’aucun serveur de polices externe ne reçoive votre adresse IP.'
          ]
        },
        {
          heading: '2. Faut-il une bannière de consentement aux cookies ?',
          paragraphs: [
            'En l’absence totale d’analytics, de publicité et de cookies non essentiels, aucune bannière de suivi n’est requise actuellement (exemption strictement nécessaire ePrivacy art. 5(3)).',
            'Tous les éléments ci-dessous sont nécessaires au fonctionnement hors ligne ou correspondent à des préférences que vous activez vous-même. Si un traceur optionnel était ajouté un jour, un consentement préalable explicite sera exigé avant son chargement.'
          ]
        },
        {
          heading: '3. Inventaire du stockage sur votre appareil',
          paragraphs: ['Voici l’ensemble des clés stockées localement par MboaFit :'],
          table: {
            headers: ['Support & Clés', 'Catégorie', 'Finalité & Durée'],
            rows: [
              [
                'IndexedDB : mboafit_store_guest / mboafit_store_u_*',
                'Strictement nécessaire',
                'Repas, aliments personnalisés, réglages et file d’attente cloud hors ligne.'
              ],
              [
                'IndexedDB : firebaseLocalStorageDb & firebase-heartbeat-database',
                'Strictement nécessaire (Auth)',
                'Session d’authentification Google gérée par le SDK Firebase.'
              ],
              [
                'Service Worker : mboafit-static-v2',
                'Strictement nécessaire (Hors ligne)',
                'Met en cache les fichiers statiques essentiels pour démarrer sans connexion.'
              ],
              [
                'localStorage : mboafit_lang, mboafit_theme',
                'Préférence fonctionnelle',
                'Conserve votre langue (FR/EN) et votre thème (Clair/Sombre).'
              ],
              [
                'localStorage : mboafit_welcome_seen, mboafit_onboarding_*, onboarding_completed_*, import_dismissed_*, mboafit_profile_prompt_dismissed*, mboafit_health_consent_*',
                'État d’interface',
                'Mémorise l’accueil, l’état de configuration et les consentements saisis.'
              ],
              [
                'localStorage : mboafit_pending_scans_*',
                'File photo hors ligne',
                'Stocke jusqu’à 5 photos en attente lorsque vous capturez hors connexion.'
              ],
              [
                'localStorage : mboafit_food_memory_*, mboafit_engagement_state_*, mboafit_completed_log_days_*, mboafit_choplab_v1_*, mboafit_monthly_recap_*',
                'Fonctionnalités locales optionnelles',
                'Mémoire des portions, rappels doux, défis et récaps locaux. Effaçables dans Profil.'
              ],
              [
                'sessionStorage : mboafit_pending_invite',
                'Strictement nécessaire',
                'Conserve temporairement un code ?invite= pendant la session de l’onglet.'
              ]
            ]
          }
        },
        {
          heading: '4. Effacer vos données locales',
          paragraphs: [
            'Utilisez Profil → Effacer mes préférences apprises ou Profil → Données et confidentialité → Effacer les données locales, ou videz les données du site dans votre navigateur.'
          ]
        }
      ]
    },
    refund: {
      id: 'refund',
      navLabel: 'Remboursement',
      title: 'Politique de remboursement et d’annulation',
      subtitle:
        'Conditions applicables aux invitations gratuites, futurs abonnements PRO, erreurs de facturation et droits légaux.',
      sections: [
        {
          heading: '1. Phase bêta privée actuelle (aucun paiement actif)',
          paragraphs: [
            'Le paiement en ligne n’est pas encore activé dans MboaFit. L’accès PRO est actuellement offert gratuitement uniquement au propriétaire et à 10 testeurs invités via code unique.',
            'Aucun montant n’est facturé aujourd’hui via l’application.'
          ]
        },
        {
          heading: '2. Offres payantes prévues & Renouvellement',
          paragraphs: ['Lors de l’activation future d’un prestataire de paiement agréé :'],
          bullets: [
            'Pass Hebdo : 750 XAF (1,49 $) / semaine ; Mensuel : 2 500 XAF (4,99 $) / mois ; Annuel : 20 000 XAF (39,99 $) / an.',
            'Pour MTN MoMo et Orange Money, nous prévoyons une validation manuelle par code PIN USSD à chaque échéance sans prélèvement caché. Tout abonnement carte ou Google Play affichera clairement ses règles d’annulation avant paiement.'
          ]
        },
        {
          heading: '3. Cas de remboursement éligibles',
          paragraphs: [
            'Conformément à la Loi camerounaise n° 2011/012 sur la protection du consommateur (interdisant les clauses abusives privant le consommateur de recours) et à la Loi n° 2010/021, MboaFit garantit un remboursement intégral en cas de :'
          ],
          bullets: [
            'Double débit ou montant erroné dû à une panne technique.',
            'Débit non autorisé vérifié.',
            'Accès PRO non débloqué dans les 24 heures après paiement confirmé.',
            'Défaut technique majeur empêchant l’utilisation normale des fonctions payantes.',
            'Pour l’UE/Royaume-Uni : le droit de rétractation légal de 14 jours s’applique sauf consentement exprès à l’exécution immédiate du contenu numérique (les garanties légales de conformité restent toujours acquises).'
          ]
        },
        {
          heading: '4. Achats Google Play & Demande de remboursement',
          paragraphs: [
            'Pour tout futur abonnement souscrit via Google Play Billing, la gestion des annulations et remboursements relève également des règles Google Play.',
            `Pour toute réclamation de facturation future, contactez ${B.supportEmail} avec votre e-mail de compte, date, montant et référence de transaction (réponse visée sous 5 jours ouvrés, remboursement sous 14 jours sur le moyen d’origine).`
          ]
        }
      ]
    },
    'delete-account': {
      id: 'delete-account',
      navLabel: 'Supprimer le compte',
      title: 'Suppression de compte et des données',
      subtitle:
        'Comment supprimer définitivement votre compte MboaFit, vos données Cloud Firestore, votre place invitée et vos données locales.',
      sections: [
        {
          heading: '1. Option A — Suppression directe dans l’application',
          paragraphs: [
            'Si vous êtes connecté avec Google sur cet appareil :'
          ],
          bullets: [
            'Ouvrez MboaFit puis touchez Profil (icône utilisateur en bas).',
            'Descendez jusqu’à Données et confidentialité (exportez d’abord en JSON/CSV si souhaité).',
            'Touchez « Supprimer mon compte et mes données cloud », cochez la confirmation et validez.',
            'MboaFit supprime alors vos données d’invitation sur le serveur, votre profil/repas/aliments Cloud Firestore, toutes vos bases locales et photos en file d’attente, puis supprime votre compte Firebase Authentication (Google peut demander une reconnexion récente par sécurité).'
          ]
        },
        {
          heading: '2. Option B — Demande web / e-mail sans accès à l’application',
          paragraphs: [
            `Envoyez un e-mail à ${B.supportEmail} depuis l’adresse Google liée à votre compte avec l’objet « Demande de suppression de compte MboaFit ». Après vérification d’identité, nous supprimerons vos données serveur, Firestore et Auth sous 30 jours maximum.`
          ]
        },
        {
          heading: '3. Utilisateurs en Mode Invité uniquement',
          paragraphs: [
            'Si vous ne vous êtes jamais connecté avec Google, aucune donnée cloud n’existe. Utilisez Profil → Données et confidentialité → Effacer les données locales (ou videz les données du site dans votre navigateur).'
          ]
        },
        {
          heading: '4. Périmètre exact de suppression',
          paragraphs: [
            'Supprimé définitivement : compte Firebase Auth, profil Firestore, repas et aliments personnalisés, identifiant/e-mail de place invitée, bases IndexedDB, photos hors ligne et préférences apprises.',
            'Conservation technique temporaire : les caches API expirent en 3 à 30 minutes et la limitation anti-abus utilise un hachage salé éphémère sans profil nominatif.'
          ]
        }
      ]
    }
  }
};
