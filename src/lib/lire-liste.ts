import zlib from "node:zlib";

/**
 * Lecture des fichiers de listes de diffusion SMS : CSV, TXT ou classeur Excel
 * (.xlsx), repris du site Rado Milijaona (import-liste.js). Renvoie les lignes
 * du fichier sous forme de tableaux de textes (20 000 lignes au plus).
 */

function decoderXml(texte: string): string {
  return texte
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&");
}

/** Lecteur ZIP minimal : un .xlsx est une archive de fichiers XML. */
function dezipper(tampon: Buffer): Map<string, () => string> {
  let fin = tampon.length - 22;
  while (fin >= 0 && tampon.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error("Classeur Excel illisible.");
  const nombre = tampon.readUInt16LE(fin + 10);
  let position = tampon.readUInt32LE(fin + 16);
  const fichiers = new Map<string, () => string>();
  for (let i = 0; i < nombre; i++) {
    if (position + 46 > tampon.length || tampon.readUInt32LE(position) !== 0x02014b50) {
      throw new Error("Classeur Excel illisible.");
    }
    const methode = tampon.readUInt16LE(position + 10);
    const taille = tampon.readUInt32LE(position + 20);
    const longueurNom = tampon.readUInt16LE(position + 28);
    const longueurExtra = tampon.readUInt16LE(position + 30);
    const longueurCommentaire = tampon.readUInt16LE(position + 32);
    const local = tampon.readUInt32LE(position + 42);
    const nom = tampon.toString("utf8", position + 46, position + 46 + longueurNom);
    const debut = local + 30 + tampon.readUInt16LE(local + 26) + tampon.readUInt16LE(local + 28);
    const donnees = tampon.subarray(debut, debut + taille);
    fichiers.set(nom, () =>
      (methode === 8 ? zlib.inflateRawSync(donnees, { maxOutputLength: 20e6 }) : donnees).toString("utf8")
    );
    position += 46 + longueurNom + longueurExtra + longueurCommentaire;
  }
  return fichiers;
}

const indiceColonne = (ref: string) => [...ref].reduce((total, lettre) => total * 26 + lettre.charCodeAt(0) - 64, 0) - 1;
const echapper = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function lireXlsx(tampon: Buffer): string[][] {
  const fichiers = dezipper(tampon);
  const lire = (nom: string) => fichiers.get(nom)?.() ?? "";
  const textes = [...lire("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((item) =>
    decoderXml([...item[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((partie) => partie[1]).join(""))
  );
  // Première feuille du classeur, d'après le classeur et ses relations.
  const idFeuille = lire("xl/workbook.xml").match(/<sheet\b[^>]*\br:id="([^"]+)"/)?.[1];
  const cible = idFeuille
    ? lire("xl/_rels/workbook.xml.rels").match(
        new RegExp(`<Relationship\\b[^>]*Id="${echapper(idFeuille)}"[^>]*Target="([^"]+)"`)
      )?.[1]
    : undefined;
  const feuille = lire(cible ? `xl/${cible.replace(/^\/?xl\//, "")}` : "xl/worksheets/sheet1.xml");
  if (!feuille) throw new Error("Feuille Excel introuvable.");
  return [...feuille.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((ligne) => {
    const cellules: string[] = [];
    for (const cellule of ligne[1].matchAll(/<c\b[^>]*?r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const corps = cellule[3] ?? "";
      let valeur = corps.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      if (/\bt="s"/.test(cellule[2])) valeur = textes[Number(valeur)];
      else if (/\bt="inlineStr"/.test(cellule[2])) {
        valeur = [...corps.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((partie) => partie[1]).join("");
      }
      const indice = indiceColonne(cellule[1]);
      if (indice < 200) cellules[indice] = decoderXml(String(valeur ?? "")).trim();
    }
    return Array.from(cellules, (v) => v ?? "");
  });
}

function lireCsv(texte: string): string[][] {
  const lignes = texte
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  const echantillon = lignes.slice(0, 20).join("\n");
  const separateur = [";", "\t", ","].find((signe) => echantillon.includes(signe));
  if (!separateur) return lignes.map((l) => [l.trim()]);
  return lignes.map((l) => {
    const cellules: string[] = [];
    let courant = "";
    let entreGuillemets = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"' && entreGuillemets && l[i + 1] === '"') {
        courant += '"';
        i++;
      } else if (c === '"') entreGuillemets = !entreGuillemets;
      else if (c === separateur && !entreGuillemets) {
        cellules.push(courant.trim());
        courant = "";
      } else courant += c;
    }
    cellules.push(courant.trim());
    return cellules;
  });
}

export function lireLignesListe(tampon: Buffer, fichier: string): string[][] {
  const lignes =
    /\.xlsx$/i.test(fichier) || (tampon.length > 4 && tampon.readUInt32LE(0) === 0x04034b50)
      ? lireXlsx(tampon)
      : lireCsv(tampon.toString("utf8"));
  return lignes.filter((l) => l.some((c) => c)).slice(0, 20000);
}
