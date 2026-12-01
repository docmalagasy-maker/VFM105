import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { lireLignesListe } from "@/lib/lire-liste";

const TAILLE_MAX = 2 * 1024 * 1024;

/** Lit un fichier de liste (Excel, CSV ou texte, 2 Mo au plus) et renvoie ses lignes, sans rien enregistrer. */
export async function POST(request: NextRequest) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const data = await request.json().catch(() => null);
  if (typeof data?.contenu !== "string" || typeof data?.fichier !== "string") {
    return NextResponse.json({ erreur: "Fichier illisible." }, { status: 400 });
  }
  const tampon = Buffer.from(data.contenu, "base64");
  if (tampon.length > TAILLE_MAX) {
    return NextResponse.json({ erreur: "Fichier trop volumineux (2 Mo maximum)." }, { status: 413 });
  }
  try {
    return NextResponse.json({ lignes: lireLignesListe(tampon, data.fichier) });
  } catch (err) {
    return NextResponse.json(
      { erreur: err instanceof Error && err.message ? err.message : "Fichier illisible." },
      { status: 400 }
    );
  }
}
