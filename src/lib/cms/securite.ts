import { getPool } from "@/lib/db";
import { envoyerEmail } from "@/lib/email";
import {
  BLOCAGE_MS,
  CODE_EMAIL_MS,
  DUREE_MAX_MS,
  ECHECS_MAX,
  ETAPE_MAX_MS,
  INACTIVITE_MAX_MS,
  emailSecours,
  ipLibre,
} from "@/lib/cms/config";
import { chiffrer, codeAleatoire, dechiffrer, empreinte, jetonAleatoire } from "@/lib/cms/chiffrement";
import { estBoucleLocale, ipDansPlages, lirePlage } from "@/lib/cms/ip";
import { journaliser } from "@/lib/cms/journal";
import { PLAGES_MADAGASCAR } from "@/lib/cms/plages-defaut";
import { verifierSchemaCms } from "@/lib/cms/schema";

export const UTILISATEUR = "Super-administrateur";

// ---------- Restriction IP ----------

export interface PlageManuelle {
  id: number;
  plage: string;
  libelle: string;
  creeLe: string;
}

export async function plagesManuelles(): Promise<PlageManuelle[]> {
  await verifierSchemaCms();
  const r = await getPool().query<{ id: number; plage: string; libelle: string; cree_le: Date }>(
    `SELECT id, plage, libelle, cree_le FROM cms_plages_ip ORDER BY id`
  );
  return r.rows.map((l) => ({ id: l.id, plage: l.plage, libelle: l.libelle, creeLe: new Date(l.cree_le).toISOString() }));
}

/**
 * Adresse autorisée : plages de Madagascar, plages ajoutées à la main, ou
 * secours CMS_IP_LIBRE. En développement, l'ordinateur lui-même est accepté.
 */
export async function ipAutorisee(ip: string): Promise<boolean> {
  if (ipLibre()) return true;
  if (process.env.NODE_ENV !== "production" && estBoucleLocale(ip)) return true;
  if (ipDansPlages(ip, PLAGES_MADAGASCAR)) return true;
  const manuelles = await plagesManuelles();
  return ipDansPlages(ip, manuelles.map((p) => p.plage));
}

export function plageValide(texte: string): string | null {
  const propre = texte.trim().toLowerCase();
  const p = lirePlage(propre);
  if (!p) return null;
  // Une plage trop large (moins de /8 en IPv4, /16 en IPv6) viderait la protection.
  const longueur = Number(propre.split("/")[1] ?? (p.v === 4 ? 32 : 128));
  if ((p.v === 4 && longueur < 8) || (p.v === 6 && longueur < 16)) return null;
  return propre.includes("/") ? propre : `${propre}/${p.v === 4 ? 32 : 128}`;
}

// ---------- Blocage après 5 échecs ----------

/** Fin du blocage (ms) si la clé est bloquée, sinon null. */
export async function blocageJusqua(cle: string): Promise<number | null> {
  await verifierSchemaCms();
  const r = await getPool().query<{ nombre: string; premier: Date | null }>(
    `SELECT count(*) AS nombre, min(quand) AS premier FROM cms_echecs
     WHERE cle = $1 AND quand > now() - make_interval(secs => $2)`,
    [cle, BLOCAGE_MS / 1000]
  );
  const { nombre, premier } = r.rows[0];
  if (Number(nombre) < ECHECS_MAX || !premier) return null;
  // Le blocage dure 15 minutes à partir du dernier échec qui l'a déclenché.
  const dernier = await getPool().query<{ quand: Date }>(
    `SELECT quand FROM cms_echecs WHERE cle = $1 ORDER BY quand DESC LIMIT 1`,
    [cle]
  );
  return new Date(dernier.rows[0].quand).getTime() + BLOCAGE_MS;
}

/** Enregistre un échec ; renvoie true si ce dernier déclenche le blocage. */
export async function noterEchec(cle: string): Promise<boolean> {
  await verifierSchemaCms();
  await getPool().query(`INSERT INTO cms_echecs (cle) VALUES ($1)`, [cle]);
  await getPool().query(`DELETE FROM cms_echecs WHERE quand < now() - interval '1 day'`);
  return (await blocageJusqua(cle)) !== null;
}

export async function effacerEchecs(cle: string): Promise<void> {
  await getPool().query(`DELETE FROM cms_echecs WHERE cle = $1`, [cle]);
}

export function messageBlocage(jusqua: number): string {
  const minutes = Math.max(1, Math.ceil((jusqua - Date.now()) / 60_000));
  return `Trop d'échecs. Connexion bloquée pendant encore ${minutes} minute${minutes > 1 ? "s" : ""}.`;
}

// ---------- Application d'authentification (TOTP) ----------

async function lireReglage(cle: string): Promise<string | null> {
  await verifierSchemaCms();
  const r = await getPool().query<{ valeur: string }>(`SELECT valeur FROM cms_reglages WHERE cle = $1`, [cle]);
  return r.rows[0]?.valeur ?? null;
}

async function ecrireReglage(cle: string, valeur: string): Promise<void> {
  await getPool().query(
    `INSERT INTO cms_reglages (cle, valeur) VALUES ($1, $2)
     ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur, modifie_le = now()`,
    [cle, valeur]
  );
}

async function effacerReglage(cle: string): Promise<void> {
  await getPool().query(`DELETE FROM cms_reglages WHERE cle = $1`, [cle]);
}

/** Secret TOTP actif (déchiffré), ou null si l'application n'est pas encore configurée. */
export async function secretTotp(): Promise<string | null> {
  const paquet = await lireReglage("totp_secret");
  return paquet ? dechiffrer(paquet) : null;
}

export async function totpActive(): Promise<{ active: boolean; depuis: string | null }> {
  await verifierSchemaCms();
  const r = await getPool().query<{ modifie_le: Date }>(`SELECT modifie_le FROM cms_reglages WHERE cle = 'totp_secret'`);
  const lisible = r.rows[0] ? (await secretTotp()) !== null : false;
  return { active: lisible, depuis: r.rows[0] && lisible ? new Date(r.rows[0].modifie_le).toISOString() : null };
}

export async function activerTotp(secret: string): Promise<void> {
  await ecrireReglage("totp_secret", chiffrer(secret));
  await ecrireReglage("totp_dernier_pas", "-1");
}

export async function reinitialiserTotp(): Promise<void> {
  await effacerReglage("totp_secret");
  await effacerReglage("totp_dernier_pas");
}

export async function dernierPasTotp(): Promise<number> {
  return Number((await lireReglage("totp_dernier_pas")) ?? -1);
}

export async function noterPasTotp(pas: number): Promise<void> {
  await ecrireReglage("totp_dernier_pas", String(pas));
}

// ---------- Étape intermédiaire de la connexion ----------

/**
 * phase :
 * - « code » : mot de passe accepté, code TOTP ou code e-mail attendu ;
 * - « inscription » : pas encore d'application configurée, code e-mail attendu ;
 * - « totp_nouveau:<secret chiffré> » : code e-mail accepté, premier code TOTP attendu.
 */
export interface Etape {
  id: number;
  phase: string;
  ip: string;
  codeEmail: string | null;
  codeEmailExpire: number | null;
}

export async function creerEtape(phase: string, ip: string): Promise<string> {
  await verifierSchemaCms();
  await getPool().query(`DELETE FROM cms_etapes WHERE cree_le < now() - make_interval(secs => $1)`, [ETAPE_MAX_MS / 1000]);
  const jeton = jetonAleatoire();
  await getPool().query(`INSERT INTO cms_etapes (empreinte, phase, ip) VALUES ($1, $2, $3)`, [empreinte(jeton), phase, ip]);
  return jeton;
}

export async function lireEtape(jeton: string | undefined, ip: string): Promise<Etape | null> {
  if (!jeton) return null;
  await verifierSchemaCms();
  const r = await getPool().query<{
    id: number;
    phase: string;
    ip: string;
    code_email: string | null;
    code_email_expire: Date | null;
  }>(
    `SELECT id, phase, ip, code_email, code_email_expire FROM cms_etapes
     WHERE empreinte = $1 AND cree_le > now() - make_interval(secs => $2)`,
    [empreinte(jeton), ETAPE_MAX_MS / 1000]
  );
  const l = r.rows[0];
  // Une étape ne se poursuit que depuis la même adresse.
  if (!l || l.ip !== ip) return null;
  return {
    id: l.id,
    phase: l.phase,
    ip: l.ip,
    codeEmail: l.code_email,
    codeEmailExpire: l.code_email_expire ? new Date(l.code_email_expire).getTime() : null,
  };
}

export async function changerPhase(id: number, phase: string): Promise<void> {
  await getPool().query(`UPDATE cms_etapes SET phase = $2, code_email = NULL, code_email_expire = NULL WHERE id = $1`, [id, phase]);
}

export async function supprimerEtape(id: number): Promise<void> {
  await getPool().query(`DELETE FROM cms_etapes WHERE id = $1`, [id]);
}

/** Envoie un code à 6 chiffres à l'adresse de secours. */
export async function envoyerCodeEmail(etape: Etape): Promise<{ envoye: boolean; adresse: string }> {
  const code = codeAleatoire();
  await getPool().query(
    `UPDATE cms_etapes SET code_email = $2, code_email_expire = now() + make_interval(secs => $3) WHERE id = $1`,
    [etape.id, empreinte(code), CODE_EMAIL_MS / 1000]
  );
  const adresse = emailSecours();
  const texte = `Code de connexion au CMS VFM 105 : ${code}\n\nValable 10 minutes. Demandé depuis l'adresse ${etape.ip}.\nSi vous n'êtes pas à l'origine de cette demande, changez le mot de passe du super-administrateur.`;
  const html = `<p>Code de connexion au CMS VFM 105 :</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>Valable 10 minutes. Demandé depuis l'adresse ${etape.ip}.</p><p>Si vous n'êtes pas à l'origine de cette demande, changez le mot de passe du super-administrateur.</p>`;
  let envoye = await envoyerEmail(adresse, "Code de connexion — CMS VFM 105", texte, html);
  if (!envoye && process.env.NODE_ENV !== "production") {
    // Essai local sans boîte e-mail : le code s'affiche dans le terminal du serveur.
    console.info(`[CMS] Code e-mail (essai local) : ${code}`);
    envoye = true;
  }
  await journaliser({ acteur: UTILISATEUR, action: "code_email_envoye", objet: masquerEmail(adresse), ip: etape.ip });
  return { envoye, adresse: masquerEmail(adresse) };
}

export function codeEmailValide(etape: Etape, code: string): boolean {
  const propre = code.replace(/\s/g, "");
  if (!etape.codeEmail || !etape.codeEmailExpire || etape.codeEmailExpire < Date.now()) return false;
  return /^\d{6}$/.test(propre) && empreinte(propre) === etape.codeEmail;
}

export function masquerEmail(adresse: string): string {
  const [nom, domaine] = adresse.split("@");
  if (!domaine) return adresse;
  return `${nom.slice(0, 2)}${"•".repeat(Math.max(1, nom.length - 2))}@${domaine}`;
}

// ---------- Sessions ----------

export interface SessionCms {
  id: number;
  utilisateur: string;
  ip: string;
  navigateur: string;
  creeLe: string;
  derniereActivite: string;
}

export async function ouvrirSession(ip: string, navigateur: string): Promise<string> {
  await verifierSchemaCms();
  const jeton = jetonAleatoire();
  await getPool().query(
    `INSERT INTO cms_sessions (empreinte, utilisateur, ip, navigateur) VALUES ($1, $2, $3, $4)`,
    [empreinte(jeton), UTILISATEUR, ip, navigateur.slice(0, 300)]
  );
  return jeton;
}

/**
 * Session valide (30 minutes d'inactivité, 12 heures au plus). Chaque lecture
 * prolonge l'activité, sauf `prolonger: false`.
 */
export async function lireSession(jeton: string | undefined, prolonger = true): Promise<SessionCms | null> {
  if (!jeton) return null;
  await verifierSchemaCms();
  const r = await getPool().query<{
    id: number;
    utilisateur: string;
    ip: string;
    navigateur: string;
    cree_le: Date;
    derniere_activite: Date;
  }>(
    `${prolonger ? "UPDATE cms_sessions SET derniere_activite = now()" : "SELECT id, utilisateur, ip, navigateur, cree_le, derniere_activite FROM cms_sessions"}
     WHERE empreinte = $1 AND fermee_le IS NULL
       AND derniere_activite > now() - make_interval(secs => $2)
       AND cree_le > now() - make_interval(secs => $3)
     ${prolonger ? "RETURNING id, utilisateur, ip, navigateur, cree_le, derniere_activite" : ""}`,
    [empreinte(jeton), INACTIVITE_MAX_MS / 1000, DUREE_MAX_MS / 1000]
  );
  const l = r.rows[0];
  if (!l) return null;
  return {
    id: l.id,
    utilisateur: l.utilisateur,
    ip: l.ip,
    navigateur: l.navigateur,
    creeLe: new Date(l.cree_le).toISOString(),
    derniereActivite: new Date(l.derniere_activite).toISOString(),
  };
}

export async function fermerSession(id: number): Promise<void> {
  await getPool().query(`UPDATE cms_sessions SET fermee_le = now() WHERE id = $1 AND fermee_le IS NULL`, [id]);
}

export async function fermerToutesSessions(): Promise<void> {
  await verifierSchemaCms();
  await getPool().query(`UPDATE cms_sessions SET fermee_le = now() WHERE fermee_le IS NULL`);
}

export async function sessionsActives(): Promise<SessionCms[]> {
  await verifierSchemaCms();
  const r = await getPool().query<{
    id: number;
    utilisateur: string;
    ip: string;
    navigateur: string;
    cree_le: Date;
    derniere_activite: Date;
  }>(
    `SELECT id, utilisateur, ip, navigateur, cree_le, derniere_activite FROM cms_sessions
     WHERE fermee_le IS NULL AND derniere_activite > now() - make_interval(secs => $1)
       AND cree_le > now() - make_interval(secs => $2)
     ORDER BY derniere_activite DESC`,
    [INACTIVITE_MAX_MS / 1000, DUREE_MAX_MS / 1000]
  );
  return r.rows.map((l) => ({
    id: l.id,
    utilisateur: l.utilisateur,
    ip: l.ip,
    navigateur: l.navigateur,
    creeLe: new Date(l.cree_le).toISOString(),
    derniereActivite: new Date(l.derniere_activite).toISOString(),
  }));
}
