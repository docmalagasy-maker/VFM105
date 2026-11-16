import crypto from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { getPool, isDatabaseConfigured } from "@/lib/db";
import { extension as extensionDe, FORMATS_DOCUMENTS, MAX_TAILLE_DOCUMENT, type DocumentPublic } from "@/lib/documents-format";
import { verifierSchema } from "@/lib/schema";

/**
 * Documents publics de l'onglet « Téléchargement » (PDF, PPT, PPTX), envoyés
 * par le super-administrateur. Fichiers sur le disque du serveur (volume
 * persistant, sous-dossier `documents/`), description en base (table `documents`).
 */

function ligneVersDocument(row: Record<string, unknown>): DocumentPublic {
  return {
    id: row.id as number,
    titre: row.titre as string,
    description: row.description as string,
    nomFichier: row.nom_fichier as string,
    pathname: row.pathname as string,
    type: row.type as string,
    taille: row.taille as number,
    creeLe: (row.cree_le as Date).toISOString(),
  };
}

function racine(): string {
  // Chemin choisi à l'exécution : ne pas l'inclure dans le traçage du build.
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads"));
}

/** Chemin absolu d'un document, en refusant toute sortie du dossier de stockage. */
function cheminAbsolu(pathname: string): string | null {
  const base = racine();
  const absolu = path.resolve(base, pathname);
  return absolu.startsWith(base + path.sep) ? absolu : null;
}

/** Signature du début du fichier : PDF (%PDF), PPT (format OLE) ou PPTX (archive ZIP). */
function contenuConforme(extension: string, debut: Buffer): boolean {
  if (extension === ".pdf") return debut.subarray(0, 4).toString("latin1") === "%PDF";
  if (extension === ".ppt") return debut.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  if (extension === ".pptx") return debut.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  return false;
}

/** Du plus récent au plus ancien ; liste vide si la base n'est pas configurée (développement local). */
export async function listerDocuments(): Promise<DocumentPublic[]> {
  if (!isDatabaseConfigured()) return [];
  await verifierSchema();
  const r = await getPool().query(`SELECT * FROM documents ORDER BY cree_le DESC, id DESC`);
  return r.rows.map(ligneVersDocument);
}

export async function obtenirDocument(id: number): Promise<DocumentPublic | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  await verifierSchema();
  const r = await getPool().query(`SELECT * FROM documents WHERE id = $1`, [id]);
  return r.rows[0] ? ligneVersDocument(r.rows[0]) : null;
}

export async function ajouterDocument(
  fichier: File,
  titre: string,
  description: string
): Promise<{ ok: true; document: DocumentPublic } | { ok: false; erreur: string }> {
  const extension = extensionDe(fichier.name);
  const format = FORMATS_DOCUMENTS[extension];
  if (!format) return { ok: false, erreur: "Format refusé : seuls les fichiers PDF, PPT et PPTX sont acceptés." };
  if (fichier.size === 0) return { ok: false, erreur: "Le fichier est vide." };
  if (fichier.size > MAX_TAILLE_DOCUMENT) return { ok: false, erreur: "Fichier trop lourd (40 Mo au maximum)." };
  const contenu = Buffer.from(await fichier.arrayBuffer());
  if (!contenuConforme(extension, contenu)) {
    return { ok: false, erreur: `Le contenu du fichier ne correspond pas à un ${format.libelle}.` };
  }

  // Nom stocké aléatoire : le nom d'origine ne sert qu'à l'affichage et au téléchargement.
  const pathname = `documents/${crypto.randomUUID()}${extension}`;
  const destination = cheminAbsolu(pathname);
  if (!destination) return { ok: false, erreur: "Emplacement de stockage invalide." };
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, contenu);

  await verifierSchema();
  try {
    const r = await getPool().query(
      `INSERT INTO documents (titre, description, nom_fichier, pathname, type, taille)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [titre, description, fichier.name, pathname, format.type, fichier.size]
    );
    return { ok: true, document: ligneVersDocument(r.rows[0]) };
  } catch (err) {
    await rm(destination, { force: true });
    throw err;
  }
}

export async function lireDocument(doc: DocumentPublic): Promise<Buffer | null> {
  const absolu = cheminAbsolu(doc.pathname);
  if (!absolu) return null;
  return readFile(absolu).catch(() => null);
}

/** Supprime le document de la liste et son fichier du disque. */
export async function supprimerDocument(id: number): Promise<boolean> {
  await verifierSchema();
  const r = await getPool().query<{ pathname: string }>(`DELETE FROM documents WHERE id = $1 RETURNING pathname`, [id]);
  if (r.rows.length === 0) return false;
  const absolu = cheminAbsolu(r.rows[0].pathname);
  if (absolu) await rm(absolu, { force: true }).catch((err) => console.error("Suppression du document impossible", err));
  return true;
}
