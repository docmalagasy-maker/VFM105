import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { supprimerDocument } from "@/lib/documents";

/** Retire un document de l'onglet « Téléchargement » (super-administrateur). */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ erreur: "Document inconnu." }, { status: 404 });
  }
  const supprime = await supprimerDocument(id);
  if (!supprime) return NextResponse.json({ erreur: "Document inconnu." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
