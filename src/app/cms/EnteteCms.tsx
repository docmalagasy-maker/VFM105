import Link from "next/link";
import BoutonDeconnexionCms from "./BoutonDeconnexionCms";

export type RubriqueCms = "accueil" | "medias" | "journal" | "securite";

const RUBRIQUES: { id: RubriqueCms; libelle: string; href: string }[] = [
  { id: "accueil", libelle: "Tableau de bord", href: "/cms" },
  { id: "medias", libelle: "Fichiers", href: "/cms/medias" },
  { id: "journal", libelle: "Journal", href: "/cms/journal" },
  { id: "securite", libelle: "Sécurité", href: "/cms/securite" },
];

/** En-tête du CMS, sur le modèle de l'administration. */
export default function EnteteCms({ rubrique, ip }: { rubrique: RubriqueCms; ip: string }) {
  const site = process.env.SITE_URL || "https://vfm105.com";
  return (
    <header className="adm-topbar">
      <div className="adm-topbar-row">
        <div className="adm-brand">
          <span className="adm-logo" aria-hidden="true">
            CMS
          </span>
          <div className="min-w-0">
            <strong>Gestion des contenus — VFM 105</strong>
            <small>Super-administrateur · adresse {ip}</small>
          </div>
        </div>
        <div className="adm-actions">
          <a href={site} className="adm-link" target="_blank" rel="noopener">
            Voir le site
          </a>
          <BoutonDeconnexionCms />
        </div>
      </div>
      <nav aria-label="Rubriques du CMS" className="adm-tabs">
        {RUBRIQUES.map((r) =>
          r.id === rubrique ? (
            <span key={r.id} aria-current="page" aria-disabled="true">
              {r.libelle}
            </span>
          ) : (
            <Link key={r.id} href={r.href}>
              {r.libelle}
            </Link>
          )
        )}
      </nav>
    </header>
  );
}
