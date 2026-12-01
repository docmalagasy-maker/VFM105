import { NextRequest, NextResponse } from "next/server";
import { egalConstant } from "@/lib/auth";
import { listerSmsEnAttente, messageConfirmation, SMS_ACTIF } from "@/lib/sms";
import { noterContactPasserelle, PREFIXE_PASSERELLE, remettreSms } from "@/lib/sms-campagnes";

/**
 * Interrogée périodiquement par l'application Android (voir
 * android-sms-gateway/). Authentification par secret partagé dans l'en-tête
 * X-Gateway-Secret — jamais par les identifiants admin (client machine, pas
 * un navigateur).
 *
 * Deux sources : les SMS de l'onglet admin « SMS » (toujours actifs) et les
 * SMS de confirmation des dossiers (seulement si SMS_ACTIF=true).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.SMS_GATEWAY_SECRET;
  if (!secret) {
    return NextResponse.json({ erreur: "Passerelle SMS non configurée." }, { status: 503 });
  }
  if (!egalConstant(request.headers.get("x-gateway-secret") ?? "", secret)) {
    return NextResponse.json({ erreur: "Non autorisé." }, { status: 401 });
  }
  await noterContactPasserelle();

  const confirmations = SMS_ACTIF ? await listerSmsEnAttente() : [];
  const envois = await remettreSms(Math.max(0, 20 - confirmations.length));
  return NextResponse.json({
    sms: [
      ...confirmations.map((s) => ({
        reference: s.reference,
        telephone: s.telephone,
        message: messageConfirmation(s.reference),
      })),
      ...envois.map((s) => ({ reference: `${PREFIXE_PASSERELLE}${s.id}`, telephone: s.telephone, message: s.message })),
    ],
  });
}
