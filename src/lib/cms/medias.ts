import crypto from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { getPool } from "@/lib/db";
import { MAX_TAILLE_MEDIA } from "@/lib/cms/config";
import { journaliser } from "@/lib/cms/journal";
import { verifierSchemaCms } from "@/lib/cms/schema";

/**
 * Fichiers du CMS (photos, documents) : volume persistant, sous-dossier
 * `cms/`. Nom stocké aléatoire ; format contrôlé par l'extension ET par le
 * contenu du fichier.
 */

export const FORMATS_MEDIAS: Record<string, { type: string; libelle: string; image?: boolean }> = {
  ".jpg": { type: "image/jpeg", libelle: "JPEG", image: true },
  ".jpeg": { type: "image/jpeg", libelle: "JPEG", image: true },
  ".png": { type: "image/png", libelle: "PNG", image: true },
  ".webp": { type: "image/webp", libelle: "WebP", image: true },
  ".pdf": { type: "application/pdf", libelle: "PDF" },
  ".ppt": { type: "application/vnd.ms-powerpoint", libelle: "PPT" },
  ".pptx": { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", libelle: "PPTX" },
  ".mp3": { type: "audio/mpeg", libelle: "MP3" },
};

export interface Media {
  id: number;
  nomFichier: string;
  type: string;
  taille: number;
  creeLe: string;
  creePar: string;
  url: string;
}

const extensionDe = (nom: string) => {
  const i = nom.lastIndexOf(".");
  return i > 0 ? nom.slice(i).toLowerCase() : "";
};

/** Signature du contenu (premiers octets) conforme à l'extension annoncée. */
function contenuConforme(ext: string, o: Buffer): boolean {
  const debut = (...octets: number[]) => octets.every((b, i) => o[i] === b);
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return debut(0xff, 0xd8, 0xff);
    case ".png":
      return debut(0x89, 0x50, 0x4e, 0x47);
    case ".webp":
      return o.subarray(0, 4).toString("latin1") === "RIFF" && o.subarray(8, 12).toString("latin1") === "WEBP";
    case ".pdf":
      return o.subarray(0, 5).toString("latin1") === "%PDF-";
    case ".ppt":
      return debut(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
    case ".pptx":
      return debut(0x50, 0x4b, 0x03, 0x04);
    case ".mp3":
      return o.subarray(0, 3).toString("latin1") === "ID3" || (o[0] === 0xff && (o[1] & 0xe0) === 0xe0);
    default:
      return false;
  }
}

function racine(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads"));
}

function cheminAbsolu(pathname: string): string | null {
  const r = racine();
  const absolu = path.resolve(r, pathname);
  return absolu.startsWith(r + path.sep) ? absolu : null;
}

const urlMedia = (id: number, nom: string) => `/medias/${id}/${encodeURIComponent(nom)}`;

type Ligne = { id: number; nom_fichier: string; type: string; taille: number; cree_le: Date; cree_par: string };
const enMedia = (l: Ligne): Media => ({
  id: l.id,
  nomFichier: l.nom_fichier,
  type: l.type,
  taille: l.taille,
  creeLe: new Date(l.cree_le).toISOString(),
  creePar: l.cree_par,
  url: urlMedia(l.id, l.nom_fichier),
});

export class ErreurMedia extends Error {}

export async function ajouterMedia(fichier: File, auteur: string): Promise<Media> {
  const ext = extensionDe(fichier.name);
  const format = FORMATS_MEDIAS[ext];
  if (!format) throw new ErreurMedia("Format refusé (JPEG, PNG, WebP, PDF, PPT, PPTX ou MP3).");
  if (fichier.size === 0) throw new ErreurMedia("Fichier vide.");
  if (fichier.size > MAX_TAILLE_MEDIA) throw new ErreurMedia("Fichier trop lourd (40 Mo au plus).");
  const octets = Buffer.from(await fichier.arrayBuffer());
  if (!contenuConforme(ext, octets)) throw new ErreurMedia("Le contenu du fichier ne correspond pas à son extension.");

  await verifierSchemaCms();
  const pathname = `cms/${crypto.randomUUID()}${ext === ".jpeg" ? ".jpg" : ext}`;
  const destination = cheminAbsolu(pathname);
  if (!destination) throw new ErreurMedia("Emplacement de stockage invalide.");
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, octets);

  const nom = path.basename(fichier.name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 150) || `fichier${ext}`;
  const r = await getPool().query<Ligne>(
    `INSERT INTO cms_medias (nom_fichier, pathname, type, taille, empreinte, cree_par)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, nom_fichier, type, taille, cree_le, cree_par`,
    [nom, pathname, format.type, fichier.size, crypto.createHash("sha256").update(octets).digest("hex"), auteur]
  );
  const media = enMedia(r.rows[0]);
  await journaliser({ acteur: auteur, action: "media_ajoute", objet: nom, detail: { id: media.id, taille: media.taille } });
  return media;
}

export async function listerMedias(): Promise<Media[]> {
  await verifierSchemaCms();
  const r = await getPool().query<Ligne>(
    `SELECT id, nom_fichier, type, taille, cree_le, cree_par FROM cms_medias ORDER BY id DESC`
  );
  return r.rows.map(enMedia);
}

export async function lireMedia(id: number): Promise<{ contenu: Buffer; type: string; nomFichier: string } | null> {
  await verifierSchemaCms();
  const r = await getPool().query<{ pathname: string; type: string; nom_fichier: string }>(
    `SELECT pathname, type, nom_fichier FROM cms_medias WHERE id = $1`,
    [id]
  );
  const l = r.rows[0];
  const absolu = l && cheminAbsolu(l.pathname);
  if (!absolu) return null;
  try {
    return { contenu: await readFile(absolu), type: l.type, nomFichier: l.nom_fichier };
  } catch {
    return null;
  }
}

export async function supprimerMedia(id: number, auteur: string): Promise<boolean> {
  await verifierSchemaCms();
  const r = await getPool().query<{ pathname: string; nom_fichier: string }>(
    `DELETE FROM cms_medias WHERE id = $1 RETURNING pathname, nom_fichier`,
    [id]
  );
  const l = r.rows[0];
  if (!l) return false;
  const absolu = cheminAbsolu(l.pathname);
  if (absolu) await rm(absolu, { force: true });
  await journaliser({ acteur: auteur, action: "media_supprime", objet: l.nom_fichier, detail: { id } });
  return true;
}
