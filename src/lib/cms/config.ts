/**
 * Réglages du CMS (MARKDOWN/cms.md). Fichier sans dépendance Node lourde :
 * il est aussi lu par src/proxy.ts.
 */

/** Adresse réservée au CMS en ligne. `cms.localhost` pour l'essai local. */
export function hoteCms(): string {
  return (process.env.CMS_HOTE || "cms.vfm105.com").toLowerCase();
}

/** Nom d'hôte de la requête, sans port. */
export function nomHote(host: string | null | undefined): string {
  return (host ?? "").toLowerCase().replace(/:\d+$/, "");
}

export const estHoteCms = (host: string | null | undefined) => nomHote(host) === hoteCms();

/** Secours (Coolify) : lève la restriction IP en cas d'urgence. */
export const ipLibre = () => process.env.CMS_IP_LIBRE === "true";

export const COOKIE_CMS = "vfm_cms";
export const COOKIE_ETAPE = "vfm_cms_etape";

/** Session fermée après 30 minutes sans activité, 12 heures au plus. */
export const INACTIVITE_MAX_MS = 30 * 60 * 1000;
export const DUREE_MAX_MS = 12 * 60 * 60 * 1000;

/** Blocage : 5 échecs en 15 minutes = 15 minutes de blocage. */
export const ECHECS_MAX = 5;
export const BLOCAGE_MS = 15 * 60 * 1000;

/** Étape intermédiaire de la connexion (mot de passe accepté, code attendu). */
export const ETAPE_MAX_MS = 10 * 60 * 1000;

/** Code envoyé par e-mail : valable 10 minutes. */
export const CODE_EMAIL_MS = 10 * 60 * 1000;

/** Destinataire des codes de secours. */
export const emailSecours = () => process.env.SUPER_ADMIN_EMAIL || "doc.malagasy@gmail.com";

/** Fichiers du CMS : 40 Mo au plus (comme l'onglet « Téléchargement »). */
export const MAX_TAILLE_MEDIA = 40 * 1024 * 1024;
