import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { egalConstant } from "@/lib/auth";
import { marquerStatutSms, SMS_ACTIF } from "@/lib/sms";
import { noterContactPasserelle, PREFIXE_PASSERELLE, remiseSms, resultatSms } from "@/lib/sms-campagnes";

const schema = z.object({
  reference: z.string().min(1),
  succes: z.boolean(),
  // Second compte rendu, plus tard : remise au destinataire signalée par l'opérateur.
  remise: z.enum(["recu", "indisponible", "non_remis"]).optional(),
});

/**
 * Appelée par l'application Android après chaque tentative d'envoi, pour
 * confirmer ou signaler l'échec. Même authentification que /pending.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.SMS_GATEWAY_SECRET;
  if (!secret) {
    return NextResponse.json({ erreur: "Passerelle SMS non configurée." }, { status: 503 });
  }
  if (!egalConstant(request.headers.get("x-gateway-secret") ?? "", secret)) {
    return NextResponse.json({ erreur: "Non autorisé." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erreur: "Requête invalide." }, { status: 400 });
  }
  await noterContactPasserelle();
  const { reference, succes, remise } = parsed.data;

  // SMS de l'onglet admin « SMS » : référence « sms-<id> ».
  if (reference.startsWith(PREFIXE_PASSERELLE)) {
    const id = Number(reference.slice(PREFIXE_PASSERELLE.length));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ erreur: "Requête invalide." }, { status: 400 });
    }
    if (remise) await remiseSms(id, remise);
    else await resultatSms(id, succes);
    return NextResponse.json({ ok: true });
  }

  // SMS de confirmation d'un dossier (désactivés par défaut, voir src/lib/sms.ts).
  if (!SMS_ACTIF) {
    return NextResponse.json({ erreur: "Envoi de SMS désactivé." }, { status: 503 });
  }
  if (!remise) await marquerStatutSms(reference, succes ? "envoye" : "echoue");
  return NextResponse.json({ ok: true });
}
