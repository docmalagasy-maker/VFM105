import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { supprimerListe } from "@/lib/sms-listes";

/** Supprime une liste de diffusion (l'historique de ses envois est conservé). */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || !(await supprimerListe(id))) {
    return NextResponse.json({ erreur: "Liste introuvable." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
