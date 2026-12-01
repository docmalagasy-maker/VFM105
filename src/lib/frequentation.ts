import { getPool } from "@/lib/db";
import { verifierSchema } from "@/lib/schema";

/**
 * Onglet admin « Visiteurs » : fréquentation des pages publiques.
 * Compteurs agrégés par jour (heure de Madagascar), sans adresse IP ni
 * identifiant de visiteur.
 * - visite : arrivée sur le site (une fois par session de navigateur) ;
 * - page : page affichée ;
 * - clic : lien ou bouton cliqué (cible = son libellé).
 */

export type TypeFrequentation = "visite" | "page" | "clic";

// Jour à Madagascar (UTC+3, sans heure d'été).
const JOUR_MADAGASCAR = `(now() AT TIME ZONE 'UTC' + interval '3 hours')::date`;

/** Pages publiques suivies : chemin normalisé (références et identifiants regroupés) et libellé. */
const PAGES: [RegExp, string, string][] = [
  [/^\/$/, "/", "Accueil (Dossier)"],
  [/^\/deposer\/?$/, "/deposer", "Dépôt d'un dossier d'association"],
  [/^\/deposer\/olona\/?$/, "/deposer/olona", "Dépôt d'un dossier de personne"],
  [/^\/confirmation\/olona\/[^/]+\/?$/, "/confirmation/olona", "Confirmation (personne)"],
  [/^\/confirmation\/[^/]+\/?$/, "/confirmation", "Confirmation (association)"],
  [/^\/birao\/?$/, "/birao", "Birao"],
  [/^\/galerie\/?$/, "/galerie", "Sary (galerie)"],
  [/^\/radio\/?$/, "/radio", "Podcast"],
  [/^\/sondages\/?$/, "/sondages", "Manehoa hevitra (sondages)"],
  [/^\/sondages\/\d+\/?$/, "/sondages/:id", "Manehoa hevitra : un sondage"],
  [/^\/telechargement\/?$/, "/telechargement", "Téléchargement"],
];

export function normaliserPage(chemin: string): string | null {
  for (const [motif, page] of PAGES) if (motif.test(chemin)) return page;
  return null;
}

export function libellePage(page: string): string {
  return PAGES.find(([, p]) => p === page)?.[2] ?? page;
}

// Plafond de cibles de clic distinctes par jour, contre le remplissage abusif.
const MAX_CIBLES_PAR_JOUR = 500;

export async function compter(type: TypeFrequentation, page: string, cible = ""): Promise<void> {
  await verifierSchema();
  if (type === "clic") {
    const r = await getPool().query<{ existe: boolean; n: string }>(
      `SELECT EXISTS (SELECT 1 FROM frequentation WHERE jour = ${JOUR_MADAGASCAR} AND type = 'clic' AND page = $1 AND cible = $2) AS existe,
         (SELECT count(*) FROM frequentation WHERE jour = ${JOUR_MADAGASCAR} AND type = 'clic') AS n`,
      [page, cible]
    );
    if (!r.rows[0].existe && Number(r.rows[0].n) >= MAX_CIBLES_PAR_JOUR) return;
  }
  await getPool().query(
    `INSERT INTO frequentation (jour, type, page, cible, total) VALUES (${JOUR_MADAGASCAR}, $1, $2, $3, 1)
     ON CONFLICT (jour, type, page, cible) DO UPDATE SET total = frequentation.total + 1`,
    [type, page, cible]
  );
}

// ---------- Tableau de bord ----------

export interface Periode {
  /** Dates incluses, AAAA-MM-JJ (heure de Madagascar). */
  du: string;
  au: string;
}

export interface Totaux {
  visites: number;
  pages: number;
  clics: number;
}

export interface TableauFrequentation {
  totaux: Totaux;
  precedent: Totaux;
  /** Une ligne par jour (ou par mois au-delà de 92 jours), période complète, zéros compris. */
  evolution: { date: string; visites: number; pages: number; clics: number }[];
  parMois: boolean;
  parPage: { page: string; libelle: string; pages: number; clics: number; visites: number }[];
  cibles: { page: string; libelle: string; cible: string; clics: number }[];
}

/** Jour courant à Madagascar, AAAA-MM-JJ. */
export function aujourdhuiMadagascar(): string {
  return new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
}

const jours = (p: Periode) => Math.round((Date.parse(p.au) - Date.parse(p.du)) / 86400000) + 1;
const decaler = (date: string, n: number) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);

/** Période de même durée juste avant, pour la comparaison. */
export function periodePrecedente(p: Periode): Periode {
  const n = jours(p);
  return { du: decaler(p.du, -n), au: decaler(p.du, -1) };
}

async function totaux(p: Periode): Promise<Totaux> {
  const r = await getPool().query<{ type: string; total: string }>(
    `SELECT type, sum(total) AS total FROM frequentation WHERE jour BETWEEN $1 AND $2 GROUP BY type`,
    [p.du, p.au]
  );
  const t = Object.fromEntries(r.rows.map((l) => [l.type, Number(l.total)]));
  return { visites: t.visite ?? 0, pages: t.page ?? 0, clics: t.clic ?? 0 };
}

export async function tableauFrequentation(p: Periode): Promise<TableauFrequentation> {
  await verifierSchema();
  const pool = getPool();
  const parMois = jours(p) > 92;
  const pas = parMois ? "month" : "day";

  const actuel = await totaux(p);
  const precedent = await totaux(periodePrecedente(p));

  const evolution = await pool.query<{ date: string; visites: string; pages: string; clics: string }>(
    `SELECT to_char(g.d, 'YYYY-MM-DD') AS date,
       coalesce(sum(f.total) FILTER (WHERE f.type = 'visite'), 0) AS visites,
       coalesce(sum(f.total) FILTER (WHERE f.type = 'page'), 0) AS pages,
       coalesce(sum(f.total) FILTER (WHERE f.type = 'clic'), 0) AS clics
     FROM generate_series(date_trunc('${pas}', $1::date), $2::date, interval '1 ${pas}') AS g(d)
     LEFT JOIN frequentation f ON date_trunc('${pas}', f.jour) = g.d AND f.jour BETWEEN $1 AND $2
     GROUP BY g.d ORDER BY g.d`,
    [p.du, p.au]
  );

  const parPage = await pool.query<{ page: string; pages: string; clics: string; visites: string }>(
    `SELECT page,
       coalesce(sum(total) FILTER (WHERE type = 'page'), 0) AS pages,
       coalesce(sum(total) FILTER (WHERE type = 'clic'), 0) AS clics,
       coalesce(sum(total) FILTER (WHERE type = 'visite'), 0) AS visites
     FROM frequentation WHERE jour BETWEEN $1 AND $2
     GROUP BY page ORDER BY 2 DESC, 3 DESC, page`,
    [p.du, p.au]
  );

  const cibles = await pool.query<{ page: string; cible: string; clics: string }>(
    `SELECT page, cible, sum(total) AS clics FROM frequentation
     WHERE type = 'clic' AND jour BETWEEN $1 AND $2
     GROUP BY page, cible ORDER BY 3 DESC, page, cible LIMIT 50`,
    [p.du, p.au]
  );

  return {
    totaux: actuel,
    precedent,
    parMois,
    evolution: evolution.rows.map((l) => ({
      date: l.date,
      visites: Number(l.visites),
      pages: Number(l.pages),
      clics: Number(l.clics),
    })),
    parPage: parPage.rows.map((l) => ({
      page: l.page,
      libelle: libellePage(l.page),
      pages: Number(l.pages),
      clics: Number(l.clics),
      visites: Number(l.visites),
    })),
    cibles: cibles.rows.map((l) => ({ page: l.page, libelle: libellePage(l.page), cible: l.cible, clics: Number(l.clics) })),
  };
}
