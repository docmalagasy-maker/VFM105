import { NextRequest, NextResponse } from "next/server";
import { egalConstant } from "@/lib/auth";
import { noterContactPasserelle } from "@/lib/sms-campagnes";

/**
 * État de la carte SIM d'envoi signalé par l'application Android (1.1 et
 * suivantes) quand elle suspend les envois : carte SIM du +261 38 78 727 61
 * absente, désactivée, sans réseau ou non choisie. Affiché dans l'onglet
 * admin « SMS ». Même authentification que les autres routes de la passerelle.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.SMS_GATEWAY_SECRET;
  if (!secret) {
    return NextResponse.json({ erreur: "Passerelle SMS non configurée." }, { status: 503 });
  }
  if (!egalConstant(request.headers.get("x-gateway-secret") ?? "", secret)) {
    return NextResponse.json({ erreur: "Non autorisé." }, { status: 401 });
  }
  const data = await request.json().catch(() => null);
  if (typeof data?.simOk !== "boolean") {
    return NextResponse.json({ erreur: "État invalide." }, { status: 400 });
  }
  await noterContactPasserelle({
    ok: data.simOk,
    detail: typeof data.detail === "string" ? data.detail : null,
    version: typeof data.version === "string" ? data.version : request.headers.get("x-gateway-version"),
  });
  return NextResponse.json({ ok: true });
}
