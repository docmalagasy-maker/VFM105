import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { COOKIE_CMS, DUREE_MAX_MS, nomHote } from "@/lib/cms/config";
import { ipVisiteur } from "@/lib/cms/ip";
import { journaliser } from "@/lib/cms/journal";
import { ipAutorisee, lireSession, type SessionCms } from "@/lib/cms/securite";

export const optionsCookieCms = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: DUREE_MAX_MS / 1000,
};

/** Pour les pages : adresse refusée → page d'information ; pas de session → connexion. */
export async function exigerPageCms(): Promise<{ session: SessionCms; ip: string }> {
  const ip = ipVisiteur(await headers());
  if (!(await ipAutorisee(ip))) redirect("/cms/refuse");
  const session = await lireSession((await cookies()).get(COOKIE_CMS)?.value);
  if (!session) redirect("/cms/connexion");
  return { session, ip };
}

export class ErreurAcces extends Error {
  constructor(public statut: 401 | 403, message: string) {
    super(message);
  }
}

/** Contrôles communs des routes /api/cms : adresse, origine, session. */
export async function exigerApiCms(
  request: NextRequest,
  options: { sansSession?: boolean } = {}
): Promise<{ session: SessionCms | null; ip: string }> {
  const ip = ipVisiteur(request.headers);
  if (!(await ipAutorisee(ip))) {
    await journaliser({ acteur: "Inconnu", action: "ip_refusee", objet: request.nextUrl.pathname, ip }).catch(() => {});
    throw new ErreurAcces(403, "Accès refusé depuis cette adresse.");
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    // Une action ne peut venir que d'une page du CMS lui-même.
    let hoteOrigine = "";
    try {
      hoteOrigine = nomHote(new URL(request.headers.get("origin") ?? "").host);
    } catch {}
    if (!hoteOrigine || hoteOrigine !== nomHote(request.headers.get("host"))) {
      throw new ErreurAcces(403, "Origine de la requête refusée.");
    }
  }
  if (options.sansSession) return { session: null, ip };
  const session = await lireSession(request.cookies.get(COOKIE_CMS)?.value);
  if (!session) throw new ErreurAcces(401, "Session expirée. Reconnectez-vous.");
  return { session, ip };
}

export function reponseErreur(err: unknown): Response {
  if (err instanceof ErreurAcces) return Response.json({ erreur: err.message }, { status: err.statut });
  console.error("[CMS]", err);
  return Response.json({ erreur: "Erreur du serveur." }, { status: 500 });
}
