import { NextRequest, NextResponse } from "next/server";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { COOKIE_CMS } from "@/lib/cms/config";
import { journaliser } from "@/lib/cms/journal";
import { UTILISATEUR, fermerSession } from "@/lib/cms/securite";

export async function POST(request: NextRequest) {
  try {
    const { session, ip } = await exigerApiCms(request);
    if (session) await fermerSession(session.id);
    await journaliser({ acteur: UTILISATEUR, action: "deconnexion", ip });
    const reponse = NextResponse.json({ ok: true });
    reponse.cookies.delete(COOKIE_CMS);
    return reponse;
  } catch (err) {
    return reponseErreur(err);
  }
}
