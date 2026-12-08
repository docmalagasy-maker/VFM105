import { NextRequest, NextResponse } from "next/server";
import { estHoteCms } from "@/lib/cms/config";
import { COOKIE_SESSION, lireJeton } from "@/lib/jeton";

export const config = {
  // Toutes les pages sauf les fichiers statiques de Next.js : le CMS dépend du
  // nom d'hôte (cms.vfm105.com), qui ne peut pas figurer dans le matcher.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

// Pages d'administration accessibles sans être connecté
const PAGES_PUBLIQUES = ["/admin/connexion", "/admin/inscription"];

const estCheminCms = (p: string) => p === "/cms" || p.startsWith("/cms/") || p === "/api/cms" || p.startsWith("/api/cms/");

/**
 * - cms.vfm105.com ne sert que le CMS (/cms, /api/cms) ; tout le reste y
 *   renvoie vers /cms.
 * - Les autres adresses (vfm105.com…) ne servent jamais le CMS.
 * - /admin : premier contrôle de session (les droits fins sont vérifiés dans
 *   chaque page et route).
 * La restriction IP et la session du CMS sont vérifiées par chaque page et
 * route du CMS (src/lib/cms/acces.ts), qui lisent la base.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hoteCms = estHoteCms(request.headers.get("host"));

  if (hoteCms) {
    if (!estCheminCms(pathname) && !pathname.startsWith("/medias/")) {
      return NextResponse.redirect(new URL("/cms", request.url));
    }
    const reponse = NextResponse.next();
    reponse.headers.set("X-Frame-Options", "DENY");
    reponse.headers.set("Referrer-Policy", "no-referrer");
    reponse.headers.set("X-Robots-Tag", "noindex, nofollow");
    reponse.headers.set("Cache-Control", "no-store");
    return reponse;
  }

  if (estCheminCms(pathname)) return new NextResponse("Introuvable", { status: 404 });

  if (!pathname.startsWith("/admin") && !pathname.startsWith("/api/admin")) return NextResponse.next();
  if (PAGES_PUBLIQUES.includes(pathname)) return NextResponse.next();

  if (!process.env.ADMIN_USER || !process.env.ADMIN_PASSWORD) {
    return new NextResponse("Interface d'administration non configurée.", { status: 503 });
  }

  if (lireJeton(request.cookies.get(COOKIE_SESSION)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ erreur: "Connexion requise." }, { status: 401 });
  }
  const connexion = new URL("/admin/connexion", request.url);
  connexion.searchParams.set("suite", pathname + search);
  return NextResponse.redirect(connexion);
}
