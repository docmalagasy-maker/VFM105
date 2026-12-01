import Link from "next/link";
import type { Session } from "@/lib/auth";
import BoutonDeconnexion from "./BoutonDeconnexion";

export type Vue =
  | "liste"
  | "fiches"
  | "personnes"
  | "stats"
  | "visiteurs"
  | "carte"
  | "galerie"
  | "sondages"
  | "sms"
  | "telechargements"
  | "conference"
  | "historique"
  | "admins";

/** Rubriques de l'administration, dans un ordre fixe. */
export const ONGLETS: { vue: Vue; libelle: string; superSeulement?: boolean }[] = [
  { vue: "liste", libelle: "Liste des dossiers" },
  { vue: "fiches", libelle: "Consultation fiche par fiche" },
  { vue: "personnes", libelle: "Personnes" },
  { vue: "stats", libelle: "Statistiques" },
  { vue: "visiteurs", libelle: "Visiteurs", superSeulement: true },
  { vue: "carte", libelle: "Carte" },
  { vue: "galerie", libelle: "Galerie photos" },
  { vue: "sondages", libelle: "Sondages" },
  { vue: "sms", libelle: "SMS", superSeulement: true },
  { vue: "telechargements", libelle: "Téléchargements", superSeulement: true },
  // Archive des inscriptions à la conférence (et des demandes de programme)
  { vue: "conference", libelle: "Conférence 14 novembre" },
  // Tous les dossiers : adhésions, conférence et futurs dépôts
  { vue: "historique", libelle: "Historique des dossiers" },
  { vue: "admins", libelle: "Administrateurs", superSeulement: true },
];

export const ongletsVisibles = (session: Session) =>
  ONGLETS.filter((o) => session.role === "super" || !o.superSeulement);

/**
 * En-tête et menu de l'administration, identiques sur toutes les pages admin.
 * - `vue` : rubrique affichée telle quelle → son onglet est en pilule pleine et inactif ;
 * - `section` : page intérieure d'une rubrique (fiche d'un dossier, résultats
 *   d'un sondage…) → son onglet est en pilule claire et reste cliquable pour revenir
 *   à la liste de la rubrique.
 */
export default function EnteteAdmin({
  session,
  titre,
  vue,
  section,
  q,
}: {
  session: Session;
  titre?: string;
  vue?: Vue;
  section?: Vue;
  /** Recherche en cours, conservée entre « Liste », « Consultation fiche par fiche » et « Personnes ». */
  q?: string;
}) {
  const estSuper = session.role === "super";
  const district = session.role === "district" ? session.district : undefined;

  // En-tête collant repris du site Rado Milijaona (src/app/admin/admin.css).
  return (
    <header className="adm-topbar">
      <div className="adm-topbar-row">
        <div className="adm-brand">
          <span className="adm-logo" aria-hidden="true">
            VFM
          </span>
          <div className="min-w-0">
            <strong>{titre ?? "Administration VFM 105"}</strong>
            <small>
              {estSuper
                ? "Super-administrateur — tous les districts"
                : `Administrateur : ${session.nom} — district ${district}`}
            </small>
          </div>
        </div>
        <div className="adm-actions">
          <a href="/" className="adm-link" target="_blank" rel="noopener">
            Voir le site
          </a>
          <BoutonDeconnexion />
        </div>
      </div>

      <nav aria-label="Rubriques de l'administration" className="adm-tabs">
        {ongletsVisibles(session).map((o) => {
          if (o.vue === vue) {
            return (
              <span key={o.vue} aria-current="page" aria-disabled="true">
                {o.libelle}
              </span>
            );
          }
          const href =
            (o.vue === "liste" ||
              o.vue === "fiches" ||
              o.vue === "personnes" ||
              o.vue === "conference" ||
              o.vue === "historique") &&
            q
              ? `/admin?vue=${o.vue}&q=${encodeURIComponent(q)}`
              : `/admin?vue=${o.vue}`;
          return (
            <Link key={o.vue} href={href} aria-current={o.vue === section ? "location" : undefined}>
              {o.libelle}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
