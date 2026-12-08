import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { exigerApiCms, optionsCookieCms, reponseErreur } from "@/lib/cms/acces";
import { chiffrer, dechiffrer } from "@/lib/cms/chiffrement";
import { COOKIE_CMS, COOKIE_ETAPE } from "@/lib/cms/config";
import { journaliser } from "@/lib/cms/journal";
import {
  UTILISATEUR,
  activerTotp,
  blocageJusqua,
  changerPhase,
  codeEmailValide,
  dernierPasTotp,
  effacerEchecs,
  lireEtape,
  messageBlocage,
  noterEchec,
  noterPasTotp,
  ouvrirSession,
  secretTotp,
  supprimerEtape,
} from "@/lib/cms/securite";
import { nouveauSecret, uriOtpauth, verifierCode } from "@/lib/cms/totp";

const NOUVEAU = "totp_nouveau:";

/** Étape 2 : code de l'application d'authentification ou code reçu par e-mail. */
export async function POST(request: NextRequest) {
  try {
    const { ip } = await exigerApiCms(request, { sansSession: true });
    const cleBlocage = `ip:${ip}`;
    const jusqua = await blocageJusqua(cleBlocage);
    if (jusqua) return NextResponse.json({ erreur: messageBlocage(jusqua) }, { status: 429 });

    const etape = await lireEtape(request.cookies.get(COOKIE_ETAPE)?.value, ip);
    if (!etape) return NextResponse.json({ erreur: "Étape expirée. Recommencez la connexion." }, { status: 401 });

    const corps = await request.json().catch(() => null);
    const code = String(corps?.code ?? "");
    const methode = corps?.methode === "email" ? "email" : "totp";

    // Première configuration, après le code e-mail : premier code de l'application.
    if (etape.phase.startsWith(NOUVEAU)) {
      const secret = dechiffrer(etape.phase.slice(NOUVEAU.length));
      const pas = secret ? verifierCode(secret, code) : null;
      if (secret && pas !== null) {
        await activerTotp(secret);
        await noterPasTotp(pas);
        await journaliser({ acteur: UTILISATEUR, action: "totp_active", ip });
        return await ouvrir(request, etape.id, ip, cleBlocage);
      }
      return await echec(cleBlocage, ip, "Code incorrect. Vérifiez l'heure du téléphone et réessayez.");
    }

    if (etape.phase === "inscription") {
      if (methode === "email" && codeEmailValide(etape, code)) {
        const secret = nouveauSecret();
        await changerPhase(etape.id, NOUVEAU + chiffrer(secret));
        const uri = uriOtpauth(secret, process.env.ADMIN_USER ?? "admin");
        return NextResponse.json({
          etape: "totp_nouveau",
          secret: secret.replace(/(.{4})/g, "$1 ").trim(),
          qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }),
        });
      }
      return await echec(cleBlocage, ip, "Code incorrect ou expiré.");
    }

    // Connexion habituelle
    if (methode === "email") {
      if (codeEmailValide(etape, code)) return await ouvrir(request, etape.id, ip, cleBlocage);
      return await echec(cleBlocage, ip, "Code incorrect ou expiré.");
    }
    const secret = await secretTotp();
    const pas = secret ? verifierCode(secret, code, await dernierPasTotp()) : null;
    if (pas !== null) {
      await noterPasTotp(pas);
      return await ouvrir(request, etape.id, ip, cleBlocage);
    }
    return await echec(cleBlocage, ip, "Code incorrect.");
  } catch (err) {
    return reponseErreur(err);
  }
}

async function ouvrir(request: NextRequest, etapeId: number, ip: string, cleBlocage: string) {
  await supprimerEtape(etapeId);
  await effacerEchecs(cleBlocage);
  const jeton = await ouvrirSession(ip, request.headers.get("user-agent") ?? "");
  await journaliser({ acteur: UTILISATEUR, action: "connexion", objet: "session ouverte", ip });
  const reponse = NextResponse.json({ ok: true });
  reponse.cookies.set(COOKIE_CMS, jeton, optionsCookieCms);
  reponse.cookies.delete(COOKIE_ETAPE);
  return reponse;
}

async function echec(cleBlocage: string, ip: string, message: string) {
  const bloque = await noterEchec(cleBlocage);
  await journaliser({ acteur: UTILISATEUR, action: "code_faux", ip });
  if (bloque) {
    await journaliser({ acteur: UTILISATEUR, action: "blocage", ip });
    const fin = await blocageJusqua(cleBlocage);
    return NextResponse.json({ erreur: messageBlocage(fin ?? Date.now()) }, { status: 429 });
  }
  return NextResponse.json({ erreur: message }, { status: 401 });
}
