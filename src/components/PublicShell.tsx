import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import MenuPublic from "@/components/MenuPublic";

export const EMAIL_CONTACT = "contact.vfm@0550.site";

/**
 * Habillage commun des pages publiques, style « Écharpe » (DESIGN.md) :
 * en-tête marine (logo, nom, menu), contenu sur blanc, pied de page marine
 * avec le filet tricolore et l'adresse de contact (« Resaho izahay »).
 */
export default function PublicShell({
  children,
  cardClassName = "max-w-md",
  sansCarte = false,
}: {
  children: ReactNode;
  /** Largeur maximale du contenu des pages intérieures (classe Tailwind max-w-…). */
  cardClassName?: string;
  /** Contenu pleine largeur, sans marges (ex. la une de l'accueil). */
  sansCarte?: boolean;
}) {
  return (
    <div className="ech">
      <header className="ech-tete">
        <Link className="ech-marque" href="/">
          <span className="ech-sceau">
            {/* Toujours sur fond blanc : le texte gris du logo est illisible sur le marine */}
            <Image src="/images/logo-vfm-detoure.png" alt="VFM 105" width={44} height={39} priority />
          </span>
          <span>
            <strong>Vovonan&apos;ny Fihavaozan&apos;i Madagasikara</strong>
            <em>Olomboafidy sy Mpitarika</em>
          </span>
        </Link>
        <MenuPublic />
      </header>

      <main className={sansCarte ? "flex-1" : "ech-contenu"}>
        {sansCarte ? children : <div className={`ech-page ${cardClassName}`}>{children}</div>}
      </main>

      <footer className="ech-pied" id="resaho-izahay">
        <div className="ech-pied-ligne">
          <div>
            <strong>Vovonan&apos;ny Fihavaozan&apos;i Madagasikara</strong>
            <p className="ech-devise">Olomboafidy sy Mpitarika</p>
          </div>
          <div>
            <small>Resaho izahay</small>
            <a className="ech-mailaka" href={`mailto:${EMAIL_CONTACT}`}>
              {EMAIL_CONTACT}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
