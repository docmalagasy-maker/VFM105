/**
 * Partie commune (navigateur et serveur) des documents de l'onglet
 * « Téléchargement » : formats acceptés, taille maximale et affichage.
 */

export const MAX_TAILLE_DOCUMENT = 40 * 1024 * 1024; // 40 Mo

/** Formats acceptés, contrôlés par l'extension puis par le contenu du fichier (côté serveur). */
export const FORMATS_DOCUMENTS: Record<string, { type: string; libelle: string }> = {
  ".pdf": { type: "application/pdf", libelle: "PDF" },
  ".ppt": { type: "application/vnd.ms-powerpoint", libelle: "PPT" },
  ".pptx": { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", libelle: "PPTX" },
};

export interface DocumentPublic {
  id: number;
  titre: string;
  description: string;
  nomFichier: string;
  pathname: string;
  type: string;
  taille: number;
  creeLe: string;
}

/** Extension en minuscules, point compris (« .pptx »), ou "" sans extension. */
export function extension(nomFichier: string): string {
  const i = nomFichier.lastIndexOf(".");
  return i > 0 ? nomFichier.slice(i).toLowerCase() : "";
}

export const libelleFormat = (nomFichier: string) => FORMATS_DOCUMENTS[extension(nomFichier)]?.libelle ?? "Fichier";

/** Taille lisible : « 850 Ko », « 4,2 Mo ». */
export function tailleLisible(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`;
  return `${(octets / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}
