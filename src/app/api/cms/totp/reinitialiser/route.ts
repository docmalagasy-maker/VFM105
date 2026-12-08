import { NextRequest, NextResponse } from "next/server";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { COOKIE_CMS } from "@/lib/cms/config";
import { journaliser } from "@/lib/cms/journal";
import { UTILISATEUR, fermerToutesSessions, reinitialiserTotp } from "@/lib/cms/securite";

/**
 * Changement de téléphone : efface l'application configurée et ferme toutes
 * les sessions. La prochaine connexion la reconfigure (code par e-mail exigé).
 */
export async function POST(request: NextRequest) {
  try {
    const { ip } = await exigerApiCms(request);
    await reinitialiserTotp();
    await fermerToutesSessions();
    await journaliser({ acteur: UTILISATEUR, action: "totp_reinitialise", ip });
    const reponse = NextResponse.json({ ok: true });
    reponse.cookies.delete(COOKIE_CMS);
    return reponse;
  } catch (err) {
    return reponseErreur(err);
  }
}
