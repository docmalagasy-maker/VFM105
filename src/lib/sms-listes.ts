import { getPool } from "@/lib/db";
import { verifierSchema } from "@/lib/schema";
import { normaliserNumero } from "@/lib/sms-campagnes";

/**
 * Listes de diffusion de l'onglet admin « SMS » (comme sur le site Rado
 * Milijaona) : fichier importé (Excel, CSV, texte) ou saisie à la main.
 * Chaque numéro figure une seule fois ; sa place dans la liste est son numéro
 * d'ordre lors des envois.
 */

export interface ContactListe {
  /** Numéro mobile au format +261XXXXXXXXX. */
  numero: string;
  /** Nom complet tel qu'importé (« NOM Prénoms » ou « Prénom Nom »). */
  nom: string;
  /** Regroupement facultatif (district, type…), pour filtrer lors de l'envoi. */
  groupe: string;
}

export interface ListeDiffusion {
  id: number;
  nom: string;
  contacts: ContactListe[];
}

export const LIMITE_LISTE = 5000;

export class ErreurListe extends Error {
  constructor(
    message: string,
    public statut = 400
  ) {
    super(message);
  }
}

export async function listerListes(): Promise<ListeDiffusion[]> {
  await verifierSchema();
  const r = await getPool().query<ListeDiffusion>(`SELECT id, nom, contacts FROM sms_listes ORDER BY nom`);
  return r.rows;
}

export async function lireListe(id: number): Promise<ListeDiffusion | null> {
  await verifierSchema();
  const r = await getPool().query<ListeDiffusion>(`SELECT id, nom, contacts FROM sms_listes WHERE id = $1`, [id]);
  return r.rows[0] ?? null;
}

const nettoyer = (texte: unknown, longueur: number) =>
  String(texte ?? "").replace(/\s+/g, " ").trim().slice(0, longueur);

/**
 * Fiches reçues (import) ou lignes « numéro ; nom ; regroupement » (saisie à
 * la main) : numéros vérifiés, chaque numéro une seule fois dans l'ordre reçu.
 */
export function preparerContacts(entrees: { numero?: unknown; nom?: unknown; groupe?: unknown }[]): ContactListe[] {
  const contacts = new Map<string, ContactListe>();
  const invalides: string[] = [];
  for (const entree of entrees) {
    const brut = nettoyer(entree?.numero, 40);
    if (!brut) continue;
    const numero = normaliserNumero(brut);
    if (!numero) {
      invalides.push(brut);
      continue;
    }
    if (!contacts.has(numero)) {
      contacts.set(numero, { numero, nom: nettoyer(entree.nom, 120), groupe: nettoyer(entree.groupe, 60) });
    }
  }
  if (invalides.length) throw new ErreurListe(`Numéros non reconnus : ${invalides.slice(0, 5).join(", ")}`);
  if (!contacts.size) throw new ErreurListe("Ajoutez au moins un numéro.");
  if (contacts.size > LIMITE_LISTE) throw new ErreurListe("Une liste compte au plus 5 000 numéros.");
  return [...contacts.values()];
}

export async function enregistrerListe(id: number | null, nom: string, contacts: ContactListe[]): Promise<void> {
  await verifierSchema();
  try {
    if (id) {
      const r = await getPool().query(
        `UPDATE sms_listes SET nom = $1, contacts = $2, modifie_le = now() WHERE id = $3`,
        [nom, JSON.stringify(contacts), id]
      );
      if (!r.rowCount) throw new ErreurListe("Liste introuvable.", 404);
    } else {
      await getPool().query(`INSERT INTO sms_listes (nom, contacts) VALUES ($1, $2)`, [nom, JSON.stringify(contacts)]);
    }
  } catch (err) {
    if ((err as { code?: string }).code === "23505") throw new ErreurListe("Une liste porte déjà ce nom.", 409);
    throw err;
  }
}

export async function supprimerListe(id: number): Promise<boolean> {
  await verifierSchema();
  const r = await getPool().query(`DELETE FROM sms_listes WHERE id = $1`, [id]);
  return (r.rowCount ?? 0) > 0;
}

/**
 * Destinataires d'une liste déjà servis (ou en cours) avec chaque message,
 * pour signaler ceux qui recevraient deux fois le même message.
 */
export async function envoisListe(nom: string): Promise<{ telephone: string; message: string }[]> {
  await verifierSchema();
  const r = await getPool().query<{ telephone: string; message: string }>(
    `SELECT DISTINCT telephone, modele AS message FROM sms_envois
     WHERE liste = $1 AND statut NOT IN ('annule', 'echec') AND coalesce(remise, '') <> 'non_remis'`,
    [nom]
  );
  return r.rows;
}
