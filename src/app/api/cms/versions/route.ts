import { NextRequest, NextResponse } from "next/server";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { UTILISATEUR } from "@/lib/cms/securite";
import {
  CLE_VALIDE,
  ErreurVersion,
  annulerProgrammation,
  enregistrerVersion,
  historique,
  publier,
  restaurer,
} from "@/lib/cms/versions";

/** Historique d'un contenu : ?cle=accueil.titre */
export async function GET(request: NextRequest) {
  try {
    await exigerApiCms(request);
    const cle = request.nextUrl.searchParams.get("cle") ?? "";
    if (!CLE_VALIDE.test(cle)) return NextResponse.json({ erreur: "Clé invalide." }, { status: 400 });
    return NextResponse.json({ versions: await historique(cle) });
  } catch (err) {
    return reponseErreur(err);
  }
}

/**
 * Actions : enregistrer { cle, valeur } ; publier { cle, quand? } ;
 * restaurer { cle, numero } ; annuler { cle } (programmation).
 */
export async function POST(request: NextRequest) {
  try {
    await exigerApiCms(request);
    const corps = await request.json().catch(() => null);
    const cle = String(corps?.cle ?? "");
    if (!CLE_VALIDE.test(cle)) return NextResponse.json({ erreur: "Clé invalide." }, { status: 400 });

    switch (corps?.action) {
      case "enregistrer": {
        if (corps.valeur === undefined) return NextResponse.json({ erreur: "Valeur manquante." }, { status: 400 });
        if (JSON.stringify(corps.valeur).length > 1_000_000) {
          return NextResponse.json({ erreur: "Contenu trop volumineux." }, { status: 413 });
        }
        return NextResponse.json({ version: await enregistrerVersion(cle, corps.valeur, UTILISATEUR) });
      }
      case "publier": {
        const quand = corps.quand ? new Date(String(corps.quand)) : undefined;
        if (quand && Number.isNaN(quand.getTime())) {
          return NextResponse.json({ erreur: "Date de publication invalide." }, { status: 400 });
        }
        return NextResponse.json({ version: await publier(cle, UTILISATEUR, quand) });
      }
      case "restaurer":
        return NextResponse.json({ version: await restaurer(cle, Number(corps.numero), UTILISATEUR) });
      case "annuler":
        await annulerProgrammation(cle, UTILISATEUR);
        return NextResponse.json({ ok: true });
      default:
        return NextResponse.json({ erreur: "Action inconnue." }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof ErreurVersion) return NextResponse.json({ erreur: err.message }, { status: 400 });
    return reponseErreur(err);
  }
}
