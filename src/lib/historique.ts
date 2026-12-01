import { getPool } from "@/lib/db";
import { CAMPAGNE_CONFERENCE } from "@/lib/inscriptions";
import { verifierSchema } from "@/lib/schema";
import { normaliserNumero } from "@/lib/sms-campagnes";

/**
 * Onglet admin « Historique des dossiers » : tous les dossiers jamais déposés,
 * associations et personnes, adhésions et inscriptions à la conférence,
 * futurs dossiers compris. Lecture seule : aucune donnée n'est modifiée.
 */

export type TypeHistorique = "association" | "personne";

export interface LigneHistorique {
  reference: string;
  type: TypeHistorique;
  dateDepot: string;
  campagne: string | null;
  nom: string;
  district: string;
  commune: string;
  telephone: string;
  participants: number;
  statut: string;
}

export interface FiltresHistorique {
  recherche?: string;
  type?: TypeHistorique;
  /** "adhesion" : campagne vide ; "conference" : conférence du 14 novembre 2026. */
  inscription?: "adhesion" | "conference";
  district?: string;
}

export interface Historique {
  lignes: LigneHistorique[];
  total: number;
  associations: number;
  personnes: number;
  participants: number;
}

export const LIMITE_HISTORIQUE = 2000;

/** Libellé de l'inscription d'un dossier selon sa campagne. */
export function libelleInscription(campagne: string | null): string {
  if (!campagne) return "Adhésion";
  if (campagne === CAMPAGNE_CONFERENCE) return "Conférence 14 novembre 2026";
  return campagne;
}

/** Filtres lus dans l'adresse (?q=&type=&inscription=), district imposé aux administrateurs de district. */
export function lireFiltres(
  p: { q?: string | null; type?: string | null; inscription?: string | null },
  district?: string
): FiltresHistorique {
  return {
    recherche: p.q ?? undefined,
    type: p.type === "association" || p.type === "personne" ? p.type : undefined,
    inscription: p.inscription === "adhesion" || p.inscription === "conference" ? p.inscription : undefined,
    district,
  };
}

/** Tous les dossiers sous une même forme (associations puis personnes), et leurs filtres $1 à $4. */
const TOUS = `WITH tous AS (
       SELECT reference, 'association' AS type, date_depot, campagne, association_nom AS nom,
         coalesce(association_district, '') AS district, coalesce(association_commune, '') AS commune,
         telephone, nombre_participants AS participants, statut,
         coalesce(responsables->0->>'nom', '') AS contact_nom, coalesce(responsables->0->>'prenom', '') AS contact_prenom,
         association_nom AS association,
         concat_ws(' ', reference, association_nom, association_district, association_commune,
           association_fokontany, telephone, responsables::text) AS texte
       FROM dossiers
       UNION ALL
       SELECT reference, 'personne', date_depot, campagne, trim(concat_ws(' ', nom, prenom)),
         coalesce(district, ''), coalesce(commune, ''), telephone, nombre_participants, statut,
         coalesce(nom, ''), coalesce(prenom, ''), coalesce(association, ''),
         concat_ws(' ', reference, nom, prenom, district, commune, fokontany, activite, telephone, association)
       FROM dossiers_personnes
     )`;
const FILTRES = `($1::text IS NULL OR texte ILIKE $1)
       AND ($2::text IS NULL OR type = $2)
       AND ($3::text IS NULL OR ($3 = 'adhesion' AND campagne IS NULL) OR campagne = $3)
       AND ($4::text IS NULL OR district = $4)`;

function parametres(filtres: FiltresHistorique) {
  const motif = filtres.recherche?.trim() ? `%${filtres.recherche.trim()}%` : null;
  const inscription = filtres.inscription === "conference" ? CAMPAGNE_CONFERENCE : (filtres.inscription ?? null);
  return [motif, filtres.type ?? null, inscription, filtres.district ?? null];
}

export interface ContactDiffusion {
  /** Numéro mobile au format +261XXXXXXXXX. */
  numero: string;
  nom: string;
  prenom: string;
  type: TypeHistorique;
  association: string;
  district: string;
  reference: string;
}

/** Une liste de diffusion compte au plus 5 000 numéros (comme sur le site Rado Milijaona). */
export const LIMITE_DIFFUSION = 5000;

/**
 * Liste de diffusion SMS des dossiers filtrés : responsable de chaque
 * association et chaque personne inscrite, dossiers refusés exclus, chaque
 * numéro mobile valide une seule fois, du plus ancien dépôt au plus récent
 * (le numéro d'ordre des destinataires reste ainsi stable d'un export à l'autre).
 */
export async function contactsDiffusion(filtres: FiltresHistorique): Promise<{
  contacts: ContactDiffusion[];
  sansNumero: number;
  doublons: number;
}> {
  await verifierSchema();
  const r = await getPool().query(
    `${TOUS}
     SELECT reference, type, telephone, contact_nom, contact_prenom, association, district
     FROM tous
     WHERE statut <> 'refuse' AND ${FILTRES}
     ORDER BY date_depot, reference`,
    parametres(filtres)
  );
  const vus = new Map<string, ContactDiffusion>();
  let sansNumero = 0;
  let doublons = 0;
  for (const l of r.rows) {
    const numero = normaliserNumero(l.telephone ?? "");
    if (!numero) sansNumero++;
    else if (vus.has(numero)) doublons++;
    else
      vus.set(numero, {
        numero,
        nom: String(l.contact_nom).replace(/\s+/g, " ").trim(),
        prenom: String(l.contact_prenom).replace(/\s+/g, " ").trim(),
        type: l.type,
        association: String(l.association ?? "").trim(),
        district: l.district,
        reference: l.reference,
      });
  }
  return { contacts: [...vus.values()], sansNumero, doublons };
}

export async function listerHistorique(filtres: FiltresHistorique): Promise<Historique> {
  await verifierSchema();
  const r = await getPool().query(
    `${TOUS}
     SELECT reference, type, date_depot, campagne, nom, district, commune, telephone, participants, statut,
       count(*) OVER () AS total,
       count(*) FILTER (WHERE type = 'association') OVER () AS associations,
       count(*) FILTER (WHERE type = 'personne') OVER () AS personnes,
       sum(participants) OVER () AS total_participants
     FROM tous
     WHERE ${FILTRES}
     ORDER BY date_depot DESC, reference DESC
     LIMIT ${LIMITE_HISTORIQUE}`,
    parametres(filtres)
  );
  const premiere = r.rows[0];
  return {
    lignes: r.rows.map((l) => ({
      reference: l.reference,
      type: l.type,
      dateDepot: new Date(l.date_depot).toISOString(),
      campagne: l.campagne,
      nom: l.nom,
      district: l.district,
      commune: l.commune,
      telephone: l.telephone,
      participants: Number(l.participants) || 1,
      statut: l.statut,
    })),
    total: Number(premiere?.total ?? 0),
    associations: Number(premiere?.associations ?? 0),
    personnes: Number(premiere?.personnes ?? 0),
    participants: Number(premiere?.total_participants ?? 0),
  };
}
