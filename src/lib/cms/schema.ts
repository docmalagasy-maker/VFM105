import { getPool } from "@/lib/db";
import { verifierSchema } from "@/lib/schema";

let schemaCms: Promise<unknown> | undefined;

/**
 * Tables du CMS (lot 1), créées au premier appel après chaque démarrage
 * (idempotent). Aucune table existante n'est modifiée.
 */
export function verifierSchemaCms(): Promise<unknown> {
  schemaCms ??= verifierSchema()
    .then(() =>
      getPool().query(
        `-- Réglages du CMS (secret TOTP chiffré, etc.)
         CREATE TABLE IF NOT EXISTS cms_reglages (
           cle TEXT PRIMARY KEY,
           valeur TEXT NOT NULL,
           modifie_le TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         -- Sessions : seule l'empreinte du jeton est enregistrée.
         CREATE TABLE IF NOT EXISTS cms_sessions (
           id SERIAL PRIMARY KEY,
           empreinte TEXT NOT NULL UNIQUE,
           utilisateur TEXT NOT NULL,
           ip TEXT NOT NULL,
           navigateur TEXT NOT NULL DEFAULT '',
           cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
           derniere_activite TIMESTAMPTZ NOT NULL DEFAULT now(),
           fermee_le TIMESTAMPTZ
         );
         -- Connexion en cours : mot de passe accepté, code attendu (10 minutes).
         CREATE TABLE IF NOT EXISTS cms_etapes (
           id SERIAL PRIMARY KEY,
           empreinte TEXT NOT NULL UNIQUE,
           phase TEXT NOT NULL,
           ip TEXT NOT NULL,
           code_email TEXT,
           code_email_expire TIMESTAMPTZ,
           cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         -- Échecs de connexion (blocage après 5 échecs en 15 minutes).
         CREATE TABLE IF NOT EXISTS cms_echecs (
           id SERIAL PRIMARY KEY,
           cle TEXT NOT NULL,
           quand TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         CREATE INDEX IF NOT EXISTS idx_cms_echecs_cle ON cms_echecs (cle, quand);
         -- Plages IP ajoutées à la main (en plus des plages de Madagascar).
         CREATE TABLE IF NOT EXISTS cms_plages_ip (
           id SERIAL PRIMARY KEY,
           plage TEXT NOT NULL UNIQUE,
           libelle TEXT NOT NULL DEFAULT '',
           cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         -- Journal : connexions, sécurité, modifications de contenus.
         CREATE TABLE IF NOT EXISTS cms_journal (
           id SERIAL PRIMARY KEY,
           quand TIMESTAMPTZ NOT NULL DEFAULT now(),
           acteur TEXT NOT NULL,
           action TEXT NOT NULL,
           objet TEXT NOT NULL DEFAULT '',
           detail JSONB,
           ip TEXT NOT NULL DEFAULT ''
         );
         CREATE INDEX IF NOT EXISTS idx_cms_journal_quand ON cms_journal (quand DESC);
         -- Contenus et versions. etat : en_attente (visible en aperçu),
         -- programmee (publication à date), publiee (en ligne), archivee.
         CREATE TABLE IF NOT EXISTS cms_contenus (
           cle TEXT PRIMARY KEY,
           version_publiee INTEGER,
           modifie_le TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         CREATE TABLE IF NOT EXISTS cms_versions (
           id SERIAL PRIMARY KEY,
           cle TEXT NOT NULL REFERENCES cms_contenus (cle) ON DELETE CASCADE,
           numero INTEGER NOT NULL,
           valeur JSONB NOT NULL,
           etat TEXT NOT NULL DEFAULT 'en_attente',
           programmee_pour TIMESTAMPTZ,
           cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
           cree_par TEXT NOT NULL,
           publiee_le TIMESTAMPTZ,
           UNIQUE (cle, numero)
         );
         CREATE INDEX IF NOT EXISTS idx_cms_versions_etat ON cms_versions (etat, programmee_pour);
         -- Fichiers du CMS (photos, documents), dans le volume persistant.
         CREATE TABLE IF NOT EXISTS cms_medias (
           id SERIAL PRIMARY KEY,
           nom_fichier TEXT NOT NULL,
           pathname TEXT NOT NULL,
           type TEXT NOT NULL,
           taille INTEGER NOT NULL,
           empreinte TEXT NOT NULL,
           cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
           cree_par TEXT NOT NULL
         );`
      )
    )
    .catch((err) => {
      schemaCms = undefined;
      throw err;
    });
  return schemaCms;
}
