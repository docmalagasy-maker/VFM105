import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { envoisListe, lireListe } from "@/lib/sms-listes";

/** Numéros de la liste ayant déjà reçu (ou allant recevoir) chaque message. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const id = Number((await params).id);
  const liste = Number.isInteger(id) && id > 0 ? await lireListe(id) : null;
  if (!liste) return NextResponse.json({ erreur: "Liste introuvable." }, { status: 404 });
  return NextResponse.json({ envois: await envoisListe(liste.nom) }, { headers: { "Cache-Control": "no-store" } });
}
