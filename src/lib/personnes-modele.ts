import { z } from "zod";
import { TOUS_LES_DISTRICTS } from "@/lib/districts";
import type { PieceJointe, StatutDossier } from "@/lib/types";
import { telephoneFacultatif, validateTelephoneMadagascar } from "@/lib/validation";

/**
 * Dossiers de personnes physiques (« olona tsirairay »), partagé entre le
 * formulaire public et le serveur. Les dossiers d'associations ne changent pas.
 */

export const PREFIXE_REFERENCE_PERSONNE = "VFM-P-";
export const estReferencePersonne = (reference: string) => reference.startsWith(PREFIXE_REFERENCE_PERSONNE);

/** Formulaire d'adhésion d'une personne, rétabli tel qu'au lot I (après la conférence du 14 novembre 2026). */
export interface PersonneInput {
  idempotencyKey: string;
  nom: string;
  prenom: string;
  /** AAAA-MM-JJ */
  dateNaissance: string;
  district: string;
  activite: string;
  descriptionActivite: string;
  projet: string;
  telephone: string;
  email?: string;
  cv?: PieceJointe;
}

export interface DossierPersonne extends Omit<PersonneInput, "dateNaissance"> {
  reference: string;
  dateDepot: string;
  statut: StatutDossier;
  emailConfirmation?: "envoye" | "echoue";
  /** Code secret de la page de remerciement (et du QR code de la conférence). */
  qrJeton: string;
  /** AAAA-MM-JJ — absente des inscriptions à la conférence (lots K à R). */
  dateNaissance?: string;
  /** Inscriptions à la conférence (lot K) uniquement. */
  commune?: string;
  communePcode?: string;
  fokontany?: string;
  fokontanyPcode?: string;
  /** Lot R : nombre de personnes représentées par cette inscription (1 par défaut). */
  nombreParticipants: number;
  /** Lot R : association ou structure indiquée sur une liste papier. */
  association?: string;
  /** Lot R : origine de l'inscription ("liste_papier" pour un import admin, absent pour le formulaire). */
  source?: string;
  /** Archive : "conference-2026-11-14" pour les inscriptions à la conférence, absent pour une adhésion. */
  campagne?: string;
}

/** Date de naissance plausible : après 1900 et avant aujourd'hui. */
export function dateNaissanceValide(valeur: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return false;
  const d = new Date(`${valeur}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valeur && valeur >= "1900-01-01" && d < new Date();
}

const pieceSchema = z.object({
  nom: z.string().min(1),
  pathname: z.string().min(1),
  taille: z.number().positive(),
  type: z.string().min(1),
});

/** Ligne d'un import de liste papier par le super-administrateur (lot R). */
export const importPersonnesSchema = z.object({
  source: z.string().trim().min(1).max(60),
  lignes: z
    .array(
      z.object({
        // Clé fixe par ligne : un nouvel envoi du même import ne crée rien deux fois.
        idempotencyKey: z.string().uuid(),
        nom: z.string().trim().min(1).max(120),
        prenom: z.string().trim().max(120).optional().transform((v) => v ?? ""),
        association: z.string().trim().max(200).optional().transform((v) => v || undefined),
        nombreParticipants: z.number().int().min(1).max(200),
        telephone: telephoneFacultatif,
      })
    )
    .min(1)
    .max(500),
});
export type ImportPersonnes = z.infer<typeof importPersonnesSchema>;

export const personneInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  nom: z.string().trim().min(1, "Soraty ny anaranao.").max(120),
  prenom: z.string().trim().min(1, "Soraty ny fanampin'anaranao.").max(120),
  dateNaissance: z.string().refine(dateNaissanceValide, "Toa diso ny daty nahaterahana."),
  district: z.string().refine((d) => TOUS_LES_DISTRICTS.includes(d), "Safidio ny distrika misy anao."),
  activite: z.string().trim().min(1, "Soraty ny asanao ankehitriny.").max(200),
  descriptionActivite: z.string().trim().min(1, "Hazavao ny asanao.").max(5000),
  projet: z.string().trim().min(1, "Hazavao ny tetikasanao manokana.").max(5000),
  telephone: z
    .string()
    .trim()
    .refine((v) => validateTelephoneMadagascar(v).valide, "Toa diso ny laharana finday."),
  email: z
    .string()
    .trim()
    .email("Toa diso ny adiresy mailaka.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  cv: pieceSchema.optional(),
});
