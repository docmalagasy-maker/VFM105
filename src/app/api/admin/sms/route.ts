import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db";
import {
  contactsAvecNumero,
  etatPasserelle,
  listerLots,
  normaliserNumero,
  programmerSms,
  type Destinataire,
} from "@/lib/sms-campagnes";
import { listerListes, lireListe } from "@/lib/sms-listes";
import { decouperNom, LIMITE_SMS, personnaliser } from "@/lib/sms-personnaliser";

/** Onglet « SMS » : historique, passerelle, personnes joignables et listes de diffusion (super-administrateur). */
export async function GET() {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ erreur: "Base de données non configurée." }, { status: 503 });
  }
  // Requêtes successives : une seule connexion à la base par rafraîchissement (toutes les 10 s).
  const lots = await listerLots();
  const passerelle = await etatPasserelle();
  const contacts = await contactsAvecNumero();
  const listes = await listerListes();
  return NextResponse.json({ lots, passerelle, contacts, listes }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Programme un envoi par blocs : un numéro, les destinataires cochés d'une
 * liste de diffusion (numéro d'ordre = place dans la liste), ou toutes les
 * personnes ayant laissé leur numéro.
 */
export async function POST(request: NextRequest) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ erreur: "Base de données non configurée." }, { status: 503 });
  }
  const data = await request.json().catch(() => null);
  const message = typeof data?.message === "string" ? data.message.replace(/\r\n/g, "\n").trim() : "";
  if (!message || message.length > LIMITE_SMS) {
    return NextResponse.json({ erreur: `Écrivez un message de ${LIMITE_SMS} caractères maximum.` }, { status: 400 });
  }

  let destinataires: Destinataire[];
  let nomListe: string | null = null;
  if (data?.destinataire === "numero") {
    const numero = normaliserNumero(String(data.numero ?? ""));
    if (!numero) return NextResponse.json({ erreur: "Numéro non reconnu." }, { status: 400 });
    destinataires = [{ numero, nom: "", prenom: "" }];
  } else if (data?.destinataire === "liste") {
    const liste = Number.isInteger(Number(data.liste)) ? await lireListe(Number(data.liste)) : null;
    if (!liste) return NextResponse.json({ erreur: "Liste introuvable." }, { status: 404 });
    // Destinataires cochés, sinon toute la liste ; chaque numéro une seule fois.
    const coches = Array.isArray(data.numeros) ? new Set(data.numeros.map(String)) : null;
    destinataires = liste.contacts
      .map((c, index) => ({ numero: c.numero, ...decouperNom(c.nom), rang: index + 1 }))
      .filter((c) => !coches || coches.has(c.numero));
    nomListe = liste.nom;
  } else if (data?.destinataire === "contacts") {
    destinataires = await contactsAvecNumero();
  } else {
    return NextResponse.json({ erreur: "Choisissez un destinataire." }, { status: 400 });
  }
  if (!destinataires.length) {
    return NextResponse.json({ erreur: "Aucun numéro valide à contacter." }, { status: 400 });
  }

  // Une fois les noms insérés, chaque SMS doit rester dans la limite de 640 caractères.
  const tropLongs = destinataires.filter((d) => personnaliser(message, d).length > LIMITE_SMS).length;
  if (tropLongs) {
    return NextResponse.json(
      {
        erreur: `Une fois les noms insérés, ${tropLongs} SMS dépasse${tropLongs > 1 ? "nt" : ""} ${LIMITE_SMS} caractères : raccourcissez le message.`,
      },
      { status: 400 }
    );
  }

  // Envoi progressif : blocs de `taille` SMS espacés de `intervalle` minutes.
  const taille = Number.isInteger(data?.taille) && data.taille > 0 && data.taille <= 1000 ? data.taille : 0;
  const intervalle =
    Number.isInteger(data?.intervalle) && data.intervalle >= 0 && data.intervalle <= 1440 ? data.intervalle : 0;
  await programmerSms(destinataires, message, { taille, intervalle, liste: nomListe });
  return NextResponse.json({
    ok: true,
    total: destinataires.length,
    blocs: taille ? Math.ceil(destinataires.length / taille) : 1,
  });
}
