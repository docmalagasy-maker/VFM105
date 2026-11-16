/** « desactive » : dossier déposé pendant que l'envoi de SMS est désactivé (src/lib/sms.ts). */
export type StatutSms = "a_envoyer" | "envoye" | "echoue" | "desactive";

export type StatutDossier =
  | "recu"
  | "en_cours"
  | "informations_demandees"
  | "accepte"
  | "refuse"
  | "archive";

export interface Responsable {
  nom: string;
  prenom: string;
}

export interface AutreCoordonnee {
  type: string;
  valeur: string;
}

export interface PieceJointe {
  nom: string;
  /** Chemin interne dans le stockage disque privé (pas une URL publique). */
  pathname: string;
  taille: number;
  type: string;
}

export interface DossierInput {
  idempotencyKey: string;
  association: {
    nom: string;
    adresse: string;
    district: string;
    /** Commune : nom du référentiel officiel, ou saisi à la main (communePcode vide). */
    commune: string;
    communePcode?: string;
    fokontany?: string;
    fokontanyPcode?: string;
    activite: string;
    /** Facultatif depuis le lot Q : null si non renseigné. */
    nombreMembres: number | null;
  };
  responsables: Responsable[];
  coordonnees: {
    telephone: string;
    email?: string;
    autres?: AutreCoordonnee[];
  };
  description: string;
  pieces: PieceJointe[];
}

export interface Dossier extends DossierInput {
  reference: string;
  dateDepot: string;
  statut: StatutDossier;
  statutSms: StatutSms;
  smsDate?: string;
  /** E-mail de confirmation au déposant : absent si aucune adresse fournie. */
  emailConfirmation?: "envoye" | "echoue";
  /** Code secret de la page de remerciement (et du QR code de la conférence). */
  qrJeton: string;
  /** Archive : "conference-2026-11-14" pour les inscriptions à la conférence, absent pour une adhésion. */
  campagne?: string;
}
