import { NextRequest, NextResponse } from "next/server";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { journaliser } from "@/lib/cms/journal";
import { UTILISATEUR, fermerSession } from "@/lib/cms/securite";

/** Ferme une autre session ouverte (autre appareil). */
export async function DELETE(request: NextRequest) {
  try {
    const { session, ip } = await exigerApiCms(request);
    const id = Number(request.nextUrl.searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erreur: "Session invalide." }, { status: 400 });
    await fermerSession(id);
    await journaliser({
      acteur: UTILISATEUR,
      action: "session_fermee",
      objet: id === session?.id ? "session en cours" : `session n° ${id}`,
      ip,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return reponseErreur(err);
  }
}
