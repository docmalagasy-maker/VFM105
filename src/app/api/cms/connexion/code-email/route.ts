import { NextRequest, NextResponse } from "next/server";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { CODE_EMAIL_MS, COOKIE_ETAPE } from "@/lib/cms/config";
import { envoyerCodeEmail, lireEtape } from "@/lib/cms/securite";

/** Code de secours par e-mail (une demande par minute au plus). */
export async function POST(request: NextRequest) {
  try {
    const { ip } = await exigerApiCms(request, { sansSession: true });
    const etape = await lireEtape(request.cookies.get(COOKIE_ETAPE)?.value, ip);
    if (!etape || etape.phase.startsWith("totp_nouveau")) {
      return NextResponse.json({ erreur: "Étape expirée. Recommencez la connexion." }, { status: 401 });
    }
    if (etape.codeEmailExpire && etape.codeEmailExpire - Date.now() > CODE_EMAIL_MS - 60_000) {
      return NextResponse.json({ erreur: "Un code vient d'être envoyé. Patientez une minute." }, { status: 429 });
    }
    const { envoye, adresse } = await envoyerCodeEmail(etape);
    if (!envoye) return NextResponse.json({ erreur: "L'e-mail n'a pas pu être envoyé." }, { status: 502 });
    return NextResponse.json({ ok: true, email: adresse });
  } catch (err) {
    return reponseErreur(err);
  }
}
