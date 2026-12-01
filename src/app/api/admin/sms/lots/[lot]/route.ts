import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { detailLot } from "@/lib/sms-campagnes";

const LOT = /^[a-z0-9-]{1,60}$/;

/** Détail d'un envoi : chaque SMS avec son bloc, son numéro d'ordre et son statut. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ lot: string }> }) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const { lot } = await params;
  if (!LOT.test(lot)) return NextResponse.json({ erreur: "Envoi inconnu." }, { status: 404 });
  return NextResponse.json({ sms: await detailLot(lot) }, { headers: { "Cache-Control": "no-store" } });
}
