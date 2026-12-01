import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/db";
import { compter, normaliserPage } from "@/lib/frequentation";

const ROBOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|httpclient|facebookexternalhit/i;
const TYPES = new Set(["visite", "page", "clic"]);

/**
 * Compteur de fréquentation des pages publiques (onglet admin « Visiteurs »).
 * Appelé par src/components/SuiviVisites.tsx. Aucune donnée personnelle
 * n'est enregistrée : seulement le jour, la page et l'élément cliqué.
 */
export async function POST(request: NextRequest) {
  const reponse = new NextResponse(null, { status: 204 });
  // Seulement depuis le site lui-même, et pas pour les robots.
  const site = request.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || ROBOTS.test(request.headers.get("user-agent") ?? "")) return reponse;
  if (!isDatabaseConfigured()) return reponse;

  const data = await request.json().catch(() => null);
  const type = typeof data?.type === "string" && TYPES.has(data.type) ? (data.type as "visite" | "page" | "clic") : null;
  const page = typeof data?.page === "string" ? normaliserPage(data.page.slice(0, 200)) : null;
  if (!type || !page) return reponse;
  const cible =
    type === "clic" && typeof data?.cible === "string" ? data.cible.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  if (type === "clic" && !cible) return reponse;

  try {
    await compter(type, page, cible);
  } catch (err) {
    console.error("Compteur de fréquentation", err);
  }
  return reponse;
}
