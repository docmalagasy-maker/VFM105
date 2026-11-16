"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { API_RADIO_URL } from "@/lib/radio";

/** Fréquence de vérification de la diffusion pour l'indicateur LIVE du Podcast. */
const VERIFICATION_RADIO_MS = 30_000;

/** Pages du menu, dans un ordre fixe. `actif` : la page affichée correspond à ce bouton. */
const MENUS: { href: string; libelle: string; actif: (chemin: string) => boolean }[] = [
  { href: "/", libelle: "Dossier", actif: (c) => c === "/" },
  { href: "/birao", libelle: "Birao", actif: (c) => c === "/birao" },
  { href: "/galerie", libelle: "Sary", actif: (c) => c === "/galerie" },
  // « Radio VFM » renommé « Podcast VFM » : même page /radio, même lecteur du direct
  { href: "/radio", libelle: "Podcast", actif: (c) => c === "/radio" },
  { href: "/sondages", libelle: "Manehoa hevitra", actif: (c) => c === "/sondages" || c.startsWith("/sondages/") },
  { href: "/telechargement", libelle: "Téléchargement", actif: (c) => c === "/telechargement" },
];

/**
 * Station en marche (diffusion effective), vérifiée régulièrement auprès
 * d'AzuraCast ; `false` tant que l'information n'est pas confirmée, pour ne
 * jamais afficher un « LIVE » trompeur.
 */
function useRadioEnDirect(): boolean {
  const [enDirect, setEnDirect] = useState(false);
  useEffect(() => {
    let actif = true;
    async function verifier() {
      if (document.visibilityState === "hidden") return;
      try {
        const reponse = await fetch(API_RADIO_URL, { cache: "no-store" });
        const donnees = reponse.ok ? await reponse.json() : null;
        if (actif) setEnDirect(Boolean(donnees?.is_online));
      } catch {
        if (actif) setEnDirect(false);
      }
    }
    verifier();
    const minuterie = setInterval(verifier, VERIFICATION_RADIO_MS);
    document.addEventListener("visibilitychange", verifier);
    return () => {
      actif = false;
      clearInterval(minuterie);
      document.removeEventListener("visibilitychange", verifier);
    };
  }, []);
  return enDirect;
}

/**
 * Menu public, identique et à la même place sur toutes les pages publiques.
 * La page en cours reste à sa place, grisée et inactive. « Resaho izahay »
 * mène à l'adresse de contact du pied de page.
 */
export default function MenuPublic() {
  const chemin = usePathname();
  const enDirect = useRadioEnDirect();

  return (
    <nav className="ech-menu" aria-label="Menu">
      <ul>
        {MENUS.map((m) => {
          const direct = m.href === "/radio" && enDirect ? <span className="ech-direct">LIVE</span> : null;
          return (
            <li key={m.href}>
              {m.actif(chemin) ? (
                <span aria-current="page" aria-disabled="true">
                  {m.libelle}
                  {direct}
                </span>
              ) : (
                <Link href={m.href} title={m.href === "/radio" ? "Podcast VFM 105" : undefined}>
                  {m.libelle}
                  {direct}
                </Link>
              )}
            </li>
          );
        })}
        <li>
          <a className="ech-contact" href="#resaho-izahay">
            Resaho izahay
          </a>
        </li>
      </ul>
    </nav>
  );
}
