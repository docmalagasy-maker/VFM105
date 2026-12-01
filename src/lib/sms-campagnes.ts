import crypto from "node:crypto";
import { getPool } from "@/lib/db";
import { verifierSchema } from "@/lib/schema";
import { personnaliser, type FicheSms } from "@/lib/sms-personnaliser";
import { validateTelephoneMadagascar } from "@/lib/validation";

/**
 * Onglet admin « SMS » : envoi progressif par blocs (repris du site Rado
 * Milijaona). Les SMS sont envoyés par la même
 * passerelle Android que les SMS de confirmation des dossiers
 * (src/app/api/sms-gateway/*) ; leur référence passerelle est « sms-<id> ».
 */

export const PREFIXE_PASSERELLE = "sms-";

export type StatutEnvoi = "a_envoyer" | "en_cours" | "envoye" | "echec" | "suspendu" | "annule";
export type Remise = "recu" | "indisponible" | "non_remis";

export interface Destinataire extends FicheSms {
  numero: string;
  /** Numéro d'ordre imposé (place dans la liste de diffusion) ; sinon la position dans l'envoi. */
  rang?: number;
}

/** Numéro mobile malgache au format +261XXXXXXXXX, ou null. */
export function normaliserNumero(valeur: string): string | null {
  const r = validateTelephoneMadagascar(String(valeur ?? ""));
  return r.valide && r.formate ? r.formate.replace(/\s/g, "") : null;
}

/**
 * Personnes ayant laissé leur numéro : responsables d'association et
 * personnes inscrites (dossiers refusés exclus), chaque numéro une seule fois.
 */
export async function contactsAvecNumero(): Promise<Destinataire[]> {
  await verifierSchema();
  const r = await getPool().query<{ telephone: string; nom: string; prenom: string }>(
    `SELECT telephone, nom, prenom FROM (
       SELECT telephone, coalesce(responsables->0->>'nom', '') AS nom, coalesce(responsables->0->>'prenom', '') AS prenom, date_depot
         FROM dossiers WHERE statut <> 'refuse' AND telephone <> ''
       UNION ALL
       SELECT telephone, nom, prenom, date_depot
         FROM dossiers_personnes WHERE statut <> 'refuse' AND telephone <> ''
     ) t ORDER BY date_depot`
  );
  const vus = new Map<string, Destinataire>();
  for (const ligne of r.rows) {
    const numero = normaliserNumero(ligne.telephone);
    if (numero && !vus.has(numero)) vus.set(numero, { numero, nom: ligne.nom.trim(), prenom: ligne.prenom.trim() });
  }
  return [...vus.values()];
}

/**
 * Envoi par blocs de `taille` SMS, un bloc toutes les `intervalle` minutes ;
 * sans taille, un seul bloc immédiat. Le numéro d'ordre (rang) de chaque
 * destinataire reste celui de sa place dans l'envoi du début à la fin.
 */
export async function programmerSms(
  destinataires: Destinataire[],
  modele: string,
  {
    taille = 0,
    intervalle = 0,
    liste = null,
  }: { taille?: number; intervalle?: number; liste?: string | null } = {}
): Promise<string> {
  await verifierSchema();
  const lot = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  const depart = Date.now();
  const colonnes = {
    bloc: [] as number[],
    rang: [] as number[],
    telephone: [] as string[],
    nom: [] as string[],
    prenom: [] as string[],
    message: [] as string[],
    envoiApres: [] as string[],
  };
  destinataires.forEach((d, index) => {
    const bloc = taille > 0 ? Math.floor(index / taille) + 1 : 1;
    colonnes.bloc.push(bloc);
    colonnes.rang.push(d.rang ?? index + 1);
    colonnes.telephone.push(d.numero);
    colonnes.nom.push(d.nom);
    colonnes.prenom.push(d.prenom);
    colonnes.message.push(personnaliser(modele, d));
    colonnes.envoiApres.push(new Date(depart + (bloc - 1) * intervalle * 60000).toISOString());
  });
  await getPool().query(
    `INSERT INTO sms_envois (lot, bloc, rang, telephone, nom, prenom, modele, message, intervalle, envoi_apres, liste)
     SELECT $1, t.bloc, t.rang, t.telephone, t.nom, t.prenom, $2, t.message, $3, t.envoi_apres, $11
     FROM unnest($4::int[], $5::int[], $6::text[], $7::text[], $8::text[], $9::text[], $10::timestamptz[])
       AS t(bloc, rang, telephone, nom, prenom, message, envoi_apres)`,
    [
      lot,
      modele,
      taille > 0 ? intervalle : 0,
      colonnes.bloc,
      colonnes.rang,
      colonnes.telephone,
      colonnes.nom,
      colonnes.prenom,
      colonnes.message,
      colonnes.envoiApres,
      liste,
    ]
  );
  return lot;
}

export interface LotSms {
  lot: string;
  cree_le: string;
  message: string;
  personnalise: boolean;
  total: number;
  distincts: number;
  blocs: number;
  envoyes: number;
  recus: number;
  echecs: number;
  indisponibles: number;
  en_attente: number;
  suspendus: number;
  traites: number;
  annules: number;
  telephone: string | null;
  /** Liste de diffusion de l'envoi, s'il y en a une. */
  liste: string | null;
  /** Premier et dernier numéro d'ordre des destinataires. */
  premier: number;
  dernier: number;
  /** Numéros d'ordre, seulement s'ils ne se suivent pas tous (plage choisie dans une liste). */
  rangs: number[] | null;
}

export async function listerLots(): Promise<LotSms[]> {
  await verifierSchema();
  const r = await getPool().query<LotSms>(
    `SELECT lot, min(cree_le) AS cree_le, min(modele) AS message, count(*)::int AS total,
       bool_or(modele <> message) AS personnalise,
       count(DISTINCT telephone)::int AS distincts, max(bloc)::int AS blocs,
       count(*) FILTER (WHERE statut = 'envoye' AND coalesce(remise, '') NOT IN ('indisponible', 'non_remis'))::int AS envoyes,
       count(*) FILTER (WHERE remise = 'recu')::int AS recus,
       count(*) FILTER (WHERE statut = 'echec' OR remise = 'non_remis')::int AS echecs,
       count(*) FILTER (WHERE statut = 'envoye' AND remise = 'indisponible')::int AS indisponibles,
       count(*) FILTER (WHERE statut IN ('a_envoyer', 'en_cours'))::int AS en_attente,
       count(*) FILTER (WHERE statut = 'suspendu')::int AS suspendus,
       count(*) FILTER (WHERE statut IN ('envoye', 'echec'))::int AS traites,
       count(*) FILTER (WHERE statut = 'annule')::int AS annules,
       CASE WHEN count(*) = 1 THEN min(telephone) END AS telephone,
       min(liste) AS liste,
       min(rang)::int AS premier, max(rang)::int AS dernier,
       CASE WHEN max(rang) - min(rang) + 1 <> count(*) THEN array_agg(rang ORDER BY rang) END AS rangs
     FROM sms_envois GROUP BY lot ORDER BY min(id) DESC LIMIT 100`
  );
  return r.rows.map((l) => ({ ...l, cree_le: new Date(l.cree_le).toISOString() }));
}

export interface SmsDuLot {
  id: number;
  bloc: number;
  rang: number;
  telephone: string;
  nom: string;
  prenom: string;
  statut: StatutEnvoi;
  remise: Remise | null;
  envoi_apres: string;
  /** Texte envoyé, seulement s'il diffère du modèle (message personnalisé). */
  message: string | null;
}

export async function detailLot(lot: string): Promise<SmsDuLot[]> {
  await verifierSchema();
  const r = await getPool().query<SmsDuLot>(
    `SELECT id, bloc, rang, telephone, nom, prenom, statut, remise, envoi_apres,
       CASE WHEN modele <> message THEN message END AS message
     FROM sms_envois WHERE lot = $1 ORDER BY bloc, rang, id`,
    [lot]
  );
  return r.rows.map((s) => ({ ...s, envoi_apres: new Date(s.envoi_apres).toISOString() }));
}

export async function annulerLot(lot: string): Promise<number> {
  const r = await getPool().query(
    `UPDATE sms_envois SET statut = 'annule', traite_le = now() WHERE lot = $1 AND statut IN ('a_envoyer', 'suspendu')`,
    [lot]
  );
  return r.rowCount ?? 0;
}

/** Suspension : les SMS non partis sont mis de côté, avec leur numéro d'ordre et leur bloc. */
export async function suspendreLot(lot: string): Promise<number> {
  const r = await getPool().query(
    `UPDATE sms_envois SET statut = 'suspendu' WHERE lot = $1 AND statut = 'a_envoyer'`,
    [lot]
  );
  return r.rowCount ?? 0;
}

/** Reprise : le premier bloc suspendu part tout de suite, les suivants gardent leur intervalle. */
export async function reprendreLot(lot: string): Promise<number> {
  const r = await getPool().query(
    `WITH blocs AS (
       SELECT bloc, max(intervalle) OVER () AS intervalle, row_number() OVER (ORDER BY bloc) - 1 AS position
       FROM (SELECT DISTINCT bloc, intervalle FROM sms_envois WHERE lot = $1 AND statut = 'suspendu') b
     )
     UPDATE sms_envois s
       SET statut = 'a_envoyer', envoi_apres = now() + make_interval(mins => (blocs.position * blocs.intervalle)::int)
     FROM blocs
     WHERE s.lot = $1 AND s.bloc = blocs.bloc AND s.statut = 'suspendu'`,
    [lot]
  );
  return r.rowCount ?? 0;
}

// ---------- Passerelle Android ----------

/**
 * Contact du téléphone passerelle. Avec `sim`, l'application (1.1 et suivantes)
 * signale aussi l'état de la carte SIM d'envoi : un sondage des SMS en attente
 * vaut « SIM disponible ».
 */
export async function noterContactPasserelle(
  sim?: { ok: boolean; detail?: string | null; version?: string | null }
): Promise<void> {
  await verifierSchema();
  if (!sim) {
    await getPool().query(
      `INSERT INTO sms_passerelle (id, dernier_contact) VALUES (1, now())
       ON CONFLICT (id) DO UPDATE SET dernier_contact = excluded.dernier_contact`
    );
    return;
  }
  await getPool().query(
    `INSERT INTO sms_passerelle (id, dernier_contact, sim_ok, sim_detail, version) VALUES (1, now(), $1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET dernier_contact = excluded.dernier_contact, sim_ok = excluded.sim_ok,
       sim_detail = excluded.sim_detail, version = coalesce(excluded.version, sms_passerelle.version)`,
    [sim.ok, sim.ok ? null : (sim.detail ?? "").slice(0, 300), sim.version?.slice(0, 20) ?? null]
  );
}

export async function etatPasserelle() {
  await verifierSchema();
  const r = await getPool().query<{
    dernier_contact: Date;
    ecart: number;
    sim_ok: boolean | null;
    sim_detail: string | null;
    version: string | null;
  }>(
    `SELECT dernier_contact, extract(epoch FROM now() - dernier_contact)::float AS ecart, sim_ok, sim_detail, version
     FROM sms_passerelle WHERE id = 1`
  );
  const ligne = r.rows[0];
  return {
    configuree: Boolean(process.env.SMS_GATEWAY_SECRET),
    dernierContact: ligne ? new Date(ligne.dernier_contact).toISOString() : null,
    // Calculé avec l'horloge de la base : une horloge d'ordinateur décalée ne fausse pas l'état.
    connectee: Boolean(ligne) && ligne.ecart < 120,
    /** Carte SIM d'envoi : true disponible, false envois suspendus, null inconnu (application 1.0). */
    simOk: ligne?.sim_ok ?? null,
    simDetail: ligne?.sim_detail ?? null,
    version: ligne?.version ?? null,
  };
}

/**
 * SMS à remettre au téléphone : seuls les blocs dont l'heure est venue
 * partent ; un SMS remis sans compte rendu après 10 minutes repart.
 */
export async function remettreSms(limite: number): Promise<{ id: number; telephone: string; message: string }[]> {
  await verifierSchema();
  const r = await getPool().query<{ id: number; telephone: string; message: string }>(
    `UPDATE sms_envois SET statut = 'en_cours', remis_le = now()
     WHERE id IN (
       SELECT id FROM sms_envois
       WHERE (statut = 'a_envoyer' AND envoi_apres <= now())
          OR (statut = 'en_cours' AND remis_le < now() - interval '10 minutes')
       ORDER BY id LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING id, telephone, message`,
    [limite]
  );
  return r.rows.sort((a, b) => a.id - b.id);
}

export async function resultatSms(id: number, succes: boolean): Promise<void> {
  await getPool().query(
    `UPDATE sms_envois SET statut = $1, traite_le = now() WHERE id = $2 AND statut IN ('a_envoyer', 'en_cours')`,
    [succes ? "envoye" : "echec", id]
  );
}

/**
 * Compte rendu de remise de l'opérateur : 'recu', 'indisponible' (téléphone
 * éteint ou injoignable) ou 'non_remis'.
 */
export async function remiseSms(id: number, remise: Remise): Promise<void> {
  await getPool().query(
    `UPDATE sms_envois SET remise = $1, remise_le = now() WHERE id = $2 AND statut = 'envoye'`,
    [remise, id]
  );
}
