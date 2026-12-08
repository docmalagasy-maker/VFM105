import { NextRequest, NextResponse } from "next/server";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { egal } from "@/lib/cms/chiffrement";
import { COOKIE_ETAPE, ETAPE_MAX_MS } from "@/lib/cms/config";
import { journaliser } from "@/lib/cms/journal";
import {
  UTILISATEUR,
  blocageJusqua,
  creerEtape,
  envoyerCodeEmail,
  lireEtape,
  messageBlocage,
  noterEchec,
  totpActive,
} from "@/lib/cms/securite";

/** Étape 1 : identifiant et mot de passe du super-administrateur. */
export async function POST(request: NextRequest) {
  try {
    const { ip } = await exigerApiCms(request, { sansSession: true });
    const superUser = process.env.ADMIN_USER ?? "";
    const superMdp = process.env.ADMIN_PASSWORD ?? "";
    if (!superUser || !superMdp) {
      return NextResponse.json({ erreur: "CMS non configuré (ADMIN_USER / ADMIN_PASSWORD)." }, { status: 503 });
    }

    const cleBlocage = `ip:${ip}`;
    const jusqua = await blocageJusqua(cleBlocage);
    if (jusqua) return NextResponse.json({ erreur: messageBlocage(jusqua) }, { status: 429 });

    const corps = await request.json().catch(() => null);
    const identifiant = String(corps?.identifiant ?? "").trim();
    const motDePasse = String(corps?.motDePasse ?? "");
    if (!identifiant || !motDePasse) {
      return NextResponse.json({ erreur: "Identifiant et mot de passe requis." }, { status: 400 });
    }

    // Les deux comparaisons sont toujours faites (durée constante).
    const idOk = egal(identifiant, superUser);
    const mdpOk = egal(motDePasse, superMdp);
    if (!idOk || !mdpOk) {
      const bloque = await noterEchec(cleBlocage);
      await journaliser({ acteur: identifiant.slice(0, 60), action: "mot_de_passe_faux", ip });
      if (bloque) {
        await journaliser({ acteur: identifiant.slice(0, 60), action: "blocage", ip });
        const fin = await blocageJusqua(cleBlocage);
        return NextResponse.json({ erreur: messageBlocage(fin ?? Date.now()) }, { status: 429 });
      }
      return NextResponse.json({ erreur: "Identifiant ou mot de passe incorrect." }, { status: 401 });
    }

    const { active } = await totpActive();
    const jeton = await creerEtape(active ? "code" : "inscription", ip);
    let email: string | undefined;
    if (!active) {
      // Première connexion : un code e-mail confirme l'identité avant de
      // configurer l'application d'authentification.
      const etape = await lireEtape(jeton, ip);
      if (etape) email = (await envoyerCodeEmail(etape)).adresse;
    }
    await journaliser({ acteur: UTILISATEUR, action: "connexion", objet: "mot de passe accepté", ip });

    const reponse = NextResponse.json({ etape: active ? "code" : "inscription", email });
    reponse.cookies.set(COOKIE_ETAPE, jeton, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ETAPE_MAX_MS / 1000,
    });
    return reponse;
  } catch (err) {
    return reponseErreur(err);
  }
}
