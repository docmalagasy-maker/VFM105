import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { annulerLot, reprendreLot, suspendreLot } from "@/lib/sms-campagnes";

const LOT = /^[a-z0-9-]{1,60}$/;
const ACTIONS = { suspendre: suspendreLot, reprendre: reprendreLot, annuler: annulerLot } as const;

/** Suspendre, reprendre ou annuler définitivement les SMS non partis d'un envoi. */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ lot: string; action: string }> }) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const { lot, action } = await params;
  const traiter = Object.hasOwn(ACTIONS, action) ? ACTIONS[action as keyof typeof ACTIONS] : null;
  if (!LOT.test(lot) || !traiter) return NextResponse.json({ erreur: "Introuvable." }, { status: 404 });
  return NextResponse.json({ ok: true, modifies: await traiter(lot) });
}
