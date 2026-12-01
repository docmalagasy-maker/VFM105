import { getPool } from "@/lib/db";

let schemaVerifie: Promise<unknown> | undefined;

/**
 * Applique les migrations 002 à 007 (et les colonnes, l'archive de la conférence et la table des documents ajoutées depuis) si besoin (idempotent, une fois par
 * démarrage du serveur), pour qu'un déploiement ne casse jamais le site avant
 * une migration manuelle de la base.
 */
export function verifierSchema(): Promise<unknown> {
  schemaVerifie ??= getPool()
    .query(
      `ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS association_district TEXT;
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS association_commune TEXT;
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS association_commune_pcode TEXT;
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS association_fokontany TEXT;
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS association_fokontany_pcode TEXT;
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS email_confirmation TEXT;
       CREATE INDEX IF NOT EXISTS idx_dossiers_district ON dossiers (association_district);
       CREATE TABLE IF NOT EXISTS administrateurs (
         id SERIAL PRIMARY KEY,
         nom TEXT NOT NULL,
         prenom TEXT NOT NULL,
         telephone TEXT NOT NULL,
         district TEXT NOT NULL,
         identifiant TEXT NOT NULL,
         mot_de_passe TEXT NOT NULL,
         statut TEXT NOT NULL DEFAULT 'en_attente',
         jeton_validation TEXT,
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
         traite_le TIMESTAMPTZ
       );
       CREATE UNIQUE INDEX IF NOT EXISTS idx_admins_identifiant ON administrateurs (lower(identifiant));
       CREATE UNIQUE INDEX IF NOT EXISTS idx_admins_district_actif
         ON administrateurs (district) WHERE statut IN ('en_attente', 'valide');
       CREATE TABLE IF NOT EXISTS sondages (
         id SERIAL PRIMARY KEY,
         titre TEXT NOT NULL,
         description TEXT NOT NULL DEFAULT '',
         actif BOOLEAN NOT NULL DEFAULT false,
         questions JSONB NOT NULL DEFAULT '[]'::jsonb,
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
         modifie_le TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       CREATE TABLE IF NOT EXISTS reponses_sondage (
         id SERIAL PRIMARY KEY,
         sondage_id INTEGER NOT NULL REFERENCES sondages (id) ON DELETE CASCADE,
         sexe TEXT NOT NULL,
         district TEXT NOT NULL,
         reponses JSONB NOT NULL,
         participant TEXT NOT NULL,
         ip_empreinte TEXT NOT NULL,
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       CREATE UNIQUE INDEX IF NOT EXISTS idx_reponses_participant ON reponses_sondage (sondage_id, participant);
       CREATE INDEX IF NOT EXISTS idx_reponses_sondage_district ON reponses_sondage (sondage_id, district);
       CREATE INDEX IF NOT EXISTS idx_reponses_sondage_ip ON reponses_sondage (sondage_id, ip_empreinte);
       CREATE TABLE IF NOT EXISTS reference_sequences_personnes (
         annee INTEGER PRIMARY KEY,
         dernier_numero INTEGER NOT NULL DEFAULT 0
       );
       CREATE TABLE IF NOT EXISTS dossiers_personnes (
         reference TEXT PRIMARY KEY,
         idempotency_key UUID NOT NULL UNIQUE,
         date_depot TIMESTAMPTZ NOT NULL,
         statut TEXT NOT NULL DEFAULT 'recu',
         nom TEXT NOT NULL,
         prenom TEXT NOT NULL,
         date_naissance DATE NOT NULL,
         district TEXT NOT NULL,
         activite TEXT NOT NULL,
         description_activite TEXT NOT NULL,
         projet TEXT NOT NULL,
         telephone TEXT NOT NULL,
         email TEXT,
         cv JSONB,
         email_confirmation TEXT,
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       ALTER TABLE dossiers_personnes ALTER COLUMN date_naissance DROP NOT NULL;
       -- Lot Q : nombre de membres facultatif (les champs texte vides sont enregistrés à '')
       ALTER TABLE dossiers ALTER COLUMN association_nombre_membres DROP NOT NULL;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS commune TEXT;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS commune_pcode TEXT;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS fokontany TEXT;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS fokontany_pcode TEXT;
       CREATE INDEX IF NOT EXISTS idx_personnes_district ON dossiers_personnes (district);
       -- Code secret du QR code d'inscription (Tafa & Dinika) : 32 caractères
       -- aléatoires, généré par la base pour chaque dossier, y compris les anciens.
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS qr_jeton TEXT NOT NULL
         DEFAULT replace(gen_random_uuid()::text, '-', '');
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS qr_jeton TEXT NOT NULL
         DEFAULT replace(gen_random_uuid()::text, '-', '');
       CREATE UNIQUE INDEX IF NOT EXISTS idx_dossiers_qr_jeton ON dossiers (qr_jeton);
       CREATE UNIQUE INDEX IF NOT EXISTS idx_personnes_qr_jeton ON dossiers_personnes (qr_jeton);
       CREATE INDEX IF NOT EXISTS idx_personnes_date_depot ON dossiers_personnes (date_depot);
       CREATE TABLE IF NOT EXISTS demandes_programme (
         id SERIAL PRIMARY KEY,
         email TEXT NOT NULL,
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       CREATE UNIQUE INDEX IF NOT EXISTS idx_demandes_programme_email ON demandes_programme (lower(email));
       -- Lot R : une inscription peut représenter plusieurs participants
       -- (inscription collective d'une association, liste papier). 1 par défaut,
       -- donc les inscriptions existantes ne changent pas.
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS nombre_participants INTEGER NOT NULL DEFAULT 1;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS nombre_participants INTEGER NOT NULL DEFAULT 1;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS association TEXT;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS source TEXT;
       -- Retour aux formulaires d'adhésion (novembre 2026) : les inscriptions à la
       -- conférence du 14 novembre (déposées depuis le lot J, 28 octobre 2026) sont
       -- archivées une seule fois ; les adhésions ont une campagne vide.
       ALTER TABLE dossiers ADD COLUMN IF NOT EXISTS campagne TEXT;
       ALTER TABLE dossiers_personnes ADD COLUMN IF NOT EXISTS campagne TEXT;
       CREATE TABLE IF NOT EXISTS operations_appliquees (
         nom TEXT PRIMARY KEY,
         appliquee_le TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       DO $$
       BEGIN
         IF NOT EXISTS (SELECT 1 FROM operations_appliquees WHERE nom = 'archive_conference_2026_11_14') THEN
           UPDATE dossiers SET campagne = 'conference-2026-11-14'
             WHERE campagne IS NULL AND date_depot >= '2026-10-28';
           UPDATE dossiers_personnes SET campagne = 'conference-2026-11-14'
             WHERE campagne IS NULL AND (date_depot >= '2026-10-28' OR source IS NOT NULL);
           INSERT INTO operations_appliquees (nom) VALUES ('archive_conference_2026_11_14');
         END IF;
       END $$;
       -- Onglet « Téléchargement » : documents publics (PDF, PPT, PPTX) envoyés depuis l'admin.
       CREATE TABLE IF NOT EXISTS documents (
         id SERIAL PRIMARY KEY,
         titre TEXT NOT NULL,
         description TEXT NOT NULL DEFAULT '',
         nom_fichier TEXT NOT NULL,
         pathname TEXT NOT NULL,
         type TEXT NOT NULL,
         taille INTEGER NOT NULL,
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       -- Onglet admin « SMS » : envois progressifs par blocs, envoyés par la passerelle Android.
       -- modele = message saisi (avec variables {prenom}…) ; message = texte réellement envoyé.
       CREATE TABLE IF NOT EXISTS sms_envois (
         id SERIAL PRIMARY KEY,
         lot TEXT NOT NULL,
         bloc INTEGER NOT NULL DEFAULT 1,
         rang INTEGER NOT NULL,
         telephone TEXT NOT NULL,
         nom TEXT NOT NULL DEFAULT '',
         prenom TEXT NOT NULL DEFAULT '',
         modele TEXT NOT NULL,
         message TEXT NOT NULL,
         statut TEXT NOT NULL DEFAULT 'a_envoyer',
         intervalle INTEGER NOT NULL DEFAULT 0,
         envoi_apres TIMESTAMPTZ NOT NULL DEFAULT now(),
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
         remis_le TIMESTAMPTZ,
         traite_le TIMESTAMPTZ,
         remise TEXT,
         remise_le TIMESTAMPTZ
       );
       CREATE INDEX IF NOT EXISTS idx_sms_envois_statut ON sms_envois (statut, id);
       CREATE INDEX IF NOT EXISTS idx_sms_envois_lot ON sms_envois (lot, bloc, id);
       -- Onglet admin « Visiteurs » : compteurs agrégés par jour (heure de Madagascar),
       -- sans adresse IP ni identifiant de visiteur. type : visite (arrivée sur le site),
       -- page (page vue) ou clic ; cible : élément cliqué ('' pour les visites et pages).
       CREATE TABLE IF NOT EXISTS frequentation (
         jour DATE NOT NULL,
         type TEXT NOT NULL,
         page TEXT NOT NULL,
         cible TEXT NOT NULL DEFAULT '',
         total INTEGER NOT NULL DEFAULT 0,
         PRIMARY KEY (jour, type, page, cible)
       );
       -- Listes de diffusion SMS (comme sur le site Rado Milijaona) : contacts =
       -- [{ numero, nom, groupe }], chaque numéro une seule fois, dans l'ordre de la liste
       -- (la place d'un contact est son numéro d'ordre lors des envois).
       CREATE TABLE IF NOT EXISTS sms_listes (
         id SERIAL PRIMARY KEY,
         nom TEXT NOT NULL UNIQUE,
         contacts JSONB NOT NULL DEFAULT '[]',
         cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
         modifie_le TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       -- Nom de la liste de diffusion d'un envoi (vide pour un numéro ou les contacts des dossiers).
       ALTER TABLE sms_envois ADD COLUMN IF NOT EXISTS liste TEXT;
       CREATE INDEX IF NOT EXISTS idx_sms_envois_liste ON sms_envois (liste) WHERE liste IS NOT NULL;
       -- Dernier sondage du téléphone passerelle (une seule ligne).
       CREATE TABLE IF NOT EXISTS sms_passerelle (
         id INTEGER PRIMARY KEY,
         dernier_contact TIMESTAMPTZ NOT NULL
       );
       -- État de la carte SIM d'envoi signalé par l'application (version 1.1 et suivantes) :
       -- NULL = inconnu (ancienne version), false = envois suspendus (sim_detail : raison).
       ALTER TABLE sms_passerelle ADD COLUMN IF NOT EXISTS sim_ok BOOLEAN;
       ALTER TABLE sms_passerelle ADD COLUMN IF NOT EXISTS sim_detail TEXT;
       ALTER TABLE sms_passerelle ADD COLUMN IF NOT EXISTS version TEXT;`
    )
    .catch((err) => {
      schemaVerifie = undefined;
      throw err;
    });
  return schemaVerifie;
}
