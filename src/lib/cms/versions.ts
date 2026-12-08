import type { PoolClient } from "pg";
import { getPool } from "@/lib/db";
import { journaliser } from "@/lib/cms/journal";
import { verifierSchemaCms } from "@/lib/cms/schema";

/**
 * Versions des contenus du CMS. Chaque contenu (clé « accueil.titre »,
 * « page.vaovao »…) a au plus une version en attente (visible en aperçu),
 * au plus une version publiée, et garde toutes ses anciennes versions.
 */

export type EtatVersion = "en_attente" | "programmee" | "publiee" | "archivee";

export interface Version {
  id: number;
  cle: string;
  numero: number;
  valeur: unknown;
  etat: EtatVersion;
  programmeePour: string | null;
  creeLe: string;
  creePar: string;
  publieeLe: string | null;
}

type Ligne = {
  id: number;
  cle: string;
  numero: number;
  valeur: unknown;
  etat: EtatVersion;
  programmee_pour: Date | null;
  cree_le: Date;
  cree_par: string;
  publiee_le: Date | null;
};

const enVersion = (l: Ligne): Version => ({
  id: l.id,
  cle: l.cle,
  numero: l.numero,
  valeur: l.valeur,
  etat: l.etat,
  programmeePour: l.programmee_pour ? new Date(l.programmee_pour).toISOString() : null,
  creeLe: new Date(l.cree_le).toISOString(),
  creePar: l.cree_par,
  publieeLe: l.publiee_le ? new Date(l.publiee_le).toISOString() : null,
});

const COLONNES = "id, cle, numero, valeur, etat, programmee_pour, cree_le, cree_par, publiee_le";

export const CLE_VALIDE = /^[a-z0-9][a-z0-9._-]{0,119}$/;

async function enTransaction<T>(travail: (c: PoolClient) => Promise<T>): Promise<T> {
  await verifierSchemaCms();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const resultat = await travail(client);
    await client.query("COMMIT");
    return resultat;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Enregistre une modification : elle remplace la version en attente s'il y en a une. */
export async function enregistrerVersion(cle: string, valeur: unknown, auteur: string): Promise<Version> {
  if (!CLE_VALIDE.test(cle)) throw new Error(`Clé de contenu invalide : ${cle}`);
  const version = await enTransaction(async (c) => {
    await c.query(`INSERT INTO cms_contenus (cle) VALUES ($1) ON CONFLICT (cle) DO NOTHING`, [cle]);
    await c.query(`SELECT cle FROM cms_contenus WHERE cle = $1 FOR UPDATE`, [cle]);
    const attente = await c.query<Ligne>(
      `UPDATE cms_versions SET valeur = $2, cree_le = now(), cree_par = $3
       WHERE cle = $1 AND etat = 'en_attente' RETURNING ${COLONNES}`,
      [cle, JSON.stringify(valeur), auteur]
    );
    if (attente.rows[0]) return enVersion(attente.rows[0]);
    const r = await c.query<Ligne>(
      `INSERT INTO cms_versions (cle, numero, valeur, cree_par)
       VALUES ($1, COALESCE((SELECT max(numero) FROM cms_versions WHERE cle = $1), 0) + 1, $2, $3)
       RETURNING ${COLONNES}`,
      [cle, JSON.stringify(valeur), auteur]
    );
    return enVersion(r.rows[0]);
  });
  await journaliser({ acteur: auteur, action: "version_enregistree", objet: cle, detail: { numero: version.numero } });
  return version;
}

/** Met en ligne une version (dans une transaction déjà ouverte). */
async function mettreEnLigne(c: PoolClient, cle: string, id: number): Promise<void> {
  await c.query(`UPDATE cms_versions SET etat = 'archivee' WHERE cle = $1 AND etat = 'publiee'`, [cle]);
  const r = await c.query<{ numero: number }>(
    `UPDATE cms_versions SET etat = 'publiee', publiee_le = now(), programmee_pour = NULL
     WHERE id = $1 RETURNING numero`,
    [id]
  );
  await c.query(`UPDATE cms_contenus SET version_publiee = $2, modifie_le = now() WHERE cle = $1`, [cle, r.rows[0].numero]);
}

/**
 * Publie la version en attente (ou programmée) d'un contenu, tout de suite ou
 * à la date donnée (heure exacte, fuseau inclus).
 */
export async function publier(cle: string, auteur: string, quand?: Date): Promise<Version> {
  const futur = quand && quand.getTime() > Date.now() + 30_000;
  const version = await enTransaction(async (c) => {
    await c.query(`SELECT cle FROM cms_contenus WHERE cle = $1 FOR UPDATE`, [cle]);
    const r = await c.query<Ligne>(
      `SELECT ${COLONNES} FROM cms_versions WHERE cle = $1 AND etat IN ('en_attente', 'programmee')
       ORDER BY numero DESC LIMIT 1`,
      [cle]
    );
    const v = r.rows[0];
    if (!v) throw new ErreurVersion("Aucune modification en attente pour ce contenu.");
    if (futur) {
      const p = await c.query<Ligne>(
        `UPDATE cms_versions SET etat = 'programmee', programmee_pour = $2 WHERE id = $1 RETURNING ${COLONNES}`,
        [v.id, quand]
      );
      return enVersion(p.rows[0]);
    }
    await mettreEnLigne(c, cle, v.id);
    const p = await c.query<Ligne>(`SELECT ${COLONNES} FROM cms_versions WHERE id = $1`, [v.id]);
    return enVersion(p.rows[0]);
  });
  await journaliser({
    acteur: auteur,
    action: futur ? "version_programmee" : "version_publiee",
    objet: cle,
    detail: { numero: version.numero, ...(futur ? { pour: version.programmeePour } : {}) },
  });
  return version;
}

/** Une version programmée redevient simplement « en attente ». */
export async function annulerProgrammation(cle: string, auteur: string): Promise<void> {
  await verifierSchemaCms();
  const r = await getPool().query(
    `UPDATE cms_versions SET etat = 'en_attente', programmee_pour = NULL WHERE cle = $1 AND etat = 'programmee'`,
    [cle]
  );
  if (r.rowCount) await journaliser({ acteur: auteur, action: "programmation_annulee", objet: cle });
}

/** Restaurer = reprendre une ancienne valeur comme nouvelle modification en attente. */
export async function restaurer(cle: string, numero: number, auteur: string): Promise<Version> {
  await verifierSchemaCms();
  const r = await getPool().query<{ valeur: unknown }>(
    `SELECT valeur FROM cms_versions WHERE cle = $1 AND numero = $2`,
    [cle, numero]
  );
  if (!r.rows[0]) throw new ErreurVersion("Version introuvable.");
  const version = await enregistrerVersion(cle, r.rows[0].valeur, auteur);
  await journaliser({ acteur: auteur, action: "version_restauree", objet: cle, detail: { depuis: numero, numero: version.numero } });
  return version;
}

/**
 * Publie les versions programmées arrivées à échéance. Appelée à la lecture
 * des contenus et à l'ouverture du CMS (pas de tâche planifiée à part).
 */
export async function publierEcheances(): Promise<number> {
  await verifierSchemaCms();
  const dues = await getPool().query<{ id: number; cle: string; numero: number }>(
    `SELECT id, cle, numero FROM cms_versions WHERE etat = 'programmee' AND programmee_pour <= now()`
  );
  for (const v of dues.rows) {
    await enTransaction(async (c) => {
      await c.query(`SELECT cle FROM cms_contenus WHERE cle = $1 FOR UPDATE`, [v.cle]);
      const encore = await c.query(`SELECT 1 FROM cms_versions WHERE id = $1 AND etat = 'programmee'`, [v.id]);
      if (encore.rowCount) await mettreEnLigne(c, v.cle, v.id);
    });
    await journaliser({ acteur: "Publication programmée", action: "version_publiee", objet: v.cle, detail: { numero: v.numero } });
  }
  return dues.rows.length;
}

/** Valeur en ligne d'un contenu (null s'il n'a jamais été publié). */
export async function valeurPubliee<T = unknown>(cle: string): Promise<T | null> {
  await publierEcheances();
  const r = await getPool().query<{ valeur: T }>(
    `SELECT valeur FROM cms_versions WHERE cle = $1 AND etat = 'publiee'`,
    [cle]
  );
  return r.rows[0]?.valeur ?? null;
}

/** Valeur de l'aperçu : version en attente ou programmée, sinon version en ligne. */
export async function valeurApercu<T = unknown>(cle: string): Promise<T | null> {
  await verifierSchemaCms();
  const r = await getPool().query<{ valeur: T }>(
    `SELECT valeur FROM cms_versions WHERE cle = $1 AND etat <> 'archivee'
     ORDER BY CASE etat WHEN 'en_attente' THEN 0 WHEN 'programmee' THEN 1 ELSE 2 END LIMIT 1`,
    [cle]
  );
  return r.rows[0]?.valeur ?? null;
}

export async function historique(cle: string): Promise<Version[]> {
  await verifierSchemaCms();
  const r = await getPool().query<Ligne>(`SELECT ${COLONNES} FROM cms_versions WHERE cle = $1 ORDER BY numero DESC`, [cle]);
  return r.rows.map(enVersion);
}

/** Publications programmées à venir (tableau de bord). */
export async function programmations(): Promise<Version[]> {
  await verifierSchemaCms();
  const r = await getPool().query<Ligne>(
    `SELECT ${COLONNES} FROM cms_versions WHERE etat = 'programmee' ORDER BY programmee_pour`
  );
  return r.rows.map(enVersion);
}

export async function compterContenus(): Promise<{ contenus: number; enAttente: number; programmes: number }> {
  await verifierSchemaCms();
  const r = await getPool().query<{ contenus: string; en_attente: string; programmes: string }>(
    `SELECT (SELECT count(*) FROM cms_contenus) AS contenus,
            (SELECT count(*) FROM cms_versions WHERE etat = 'en_attente') AS en_attente,
            (SELECT count(*) FROM cms_versions WHERE etat = 'programmee') AS programmes`
  );
  const l = r.rows[0];
  return { contenus: Number(l.contenus), enAttente: Number(l.en_attente), programmes: Number(l.programmes) };
}

export class ErreurVersion extends Error {}
