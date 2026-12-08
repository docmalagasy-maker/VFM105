"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Compte les visites, les pages vues et les clics des pages publiques
 * (onglet admin « Visiteurs »). Aucun cookie ni identifiant : un indicateur
 * en sessionStorage évite seulement de compter deux fois la même visite.
 */
function envoyer(corps: { type: "visite" | "page" | "clic"; page: string; cible?: string }) {
  try {
    void fetch("/api/visites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

const suivi = (chemin: string) =>
  !chemin.startsWith("/admin") && !chemin.startsWith("/api") && !chemin.startsWith("/cms");

/** Libellé lisible de l'élément cliqué : attribut data-suivi, aria-label, texte, titre ou adresse. */
function libelle(element: HTMLElement): string {
  const texte =
    element.dataset.suivi ||
    element.getAttribute("aria-label") ||
    element.innerText ||
    element.getAttribute("title") ||
    (element instanceof HTMLInputElement ? element.value : "") ||
    element.getAttribute("href") ||
    "";
  return texte.replace(/\s+/g, " ").trim().slice(0, 80);
}

export default function SuiviVisites() {
  const chemin = usePathname();

  useEffect(() => {
    if (!suivi(chemin) || navigator.webdriver) return;
    try {
      if (!sessionStorage.getItem("vfm-visite")) {
        sessionStorage.setItem("vfm-visite", "1");
        envoyer({ type: "visite", page: chemin });
      }
    } catch {}
    envoyer({ type: "page", page: chemin });
  }, [chemin]);

  useEffect(() => {
    function surClic(e: MouseEvent) {
      const page = window.location.pathname;
      if (!suivi(page) || navigator.webdriver) return;
      const element = (e.target as Element | null)?.closest<HTMLElement>(
        'a, button, summary, [role="button"], input[type="submit"], input[type="button"]'
      );
      if (!element) return;
      const cible = libelle(element);
      if (cible) envoyer({ type: "clic", page, cible });
    }
    document.addEventListener("click", surClic, { capture: true });
    return () => document.removeEventListener("click", surClic, { capture: true });
  }, []);

  return null;
}
