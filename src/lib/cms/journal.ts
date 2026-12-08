import { getPool } from "@/lib/db";
import { verifierSchemaCms } from "@/lib/cms/schema";

export interface EntreeJournal {
  id: number;
  quand: string;
  acteur: string;
  action: string;
  objet: string;
  detail: unknown;
  ip: string;
}

/** Libellés lisibles des actions enregistrées. */
export const LIBELLES_ACTIONS: Record<string, string> = {
  connexion: "Connexion",
  connexion_refusee: "Connexion refusée",
  mot_de_passe_faux: "Mot de passe incorrect",
  code_faux: "Code incorrect",
  blocage: "Blocage (trop d'échecs)",
  ip_refusee: "Adresse IP refusée",
  code_email_envoye: "Code envoyé par e-mail",
  totp_active: "Application d'authentification activée",
  totp_reinitialise: "Application d'authentification réinitialisée",
  deconnexion: "Déconnexion",
  session_fermee: "Session fermée",
  plage_ajoutee: "Plage IP ajoutée",
  plage_retiree: "Plage IP retirée",
  version_enregistree: "Modification en attente",
  version_publiee: "Publication",
  version_programmee: "Publication programmée",
  version_restauree: "Restauration",
  programmation_annulee: "Programmation annulée",
  media_ajoute: "Fichier ajouté",
  media_supprime: "Fichier supprimé",
};

export async function journaliser(entree: {
  acteur: string;
  action: keyof typeof LIBELLES_ACTIONS | string;
  objet?: string;
  detail?: unknown;
  ip?: string;
}): Promise<void> {
  await verifierSchemaCms();
  await getPool().query(
    `INSERT INTO cms_journal (acteur, action, objet, detail, ip) VALUES ($1, $2, $3, $4, $5)`,
    [entree.acteur, entree.action, entree.objet ?? "", entree.detail === undefined ? null : JSON.stringify(entree.detail), entree.ip ?? ""]
  );
}

export async function lireJournal(options: { limite?: number; action?: string; avant?: number } = {}): Promise<EntreeJournal[]> {
  await verifierSchemaCms();
  const conditions: string[] = [];
  const valeurs: unknown[] = [];
  if (options.action) {
    valeurs.push(options.action);
    conditions.push(`action = $${valeurs.length}`);
  }
  if (options.avant) {
    valeurs.push(options.avant);
    conditions.push(`id < $${valeurs.length}`);
  }
  valeurs.push(Math.min(options.limite ?? 100, 500));
  const r = await getPool().query<EntreeJournal & { quand: Date }>(
    `SELECT id, quand, acteur, action, objet, detail, ip FROM cms_journal
     ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
     ORDER BY id DESC LIMIT $${valeurs.length}`,
    valeurs
  );
  return r.rows.map((e) => ({ ...e, quand: new Date(e.quand).toISOString() }));
}
