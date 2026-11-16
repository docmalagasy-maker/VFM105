import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { ajouterDocument } from "@/lib/documents";
import { isDatabaseConfigured } from "@/lib/db";

/** Ajout d'un document public (onglet « Téléchargement »), réservé au super-administrateur. */
export async function POST(request: NextRequest) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ erreur: "Base de données non configurée." }, { status: 503 });
  }
  const formData = await request.formData().catch(() => null);
  const fichier = formData?.get("fichier");
  const titre = String(formData?.get("titre") ?? "").trim().slice(0, 200);
  const description = String(formData?.get("description") ?? "").trim().slice(0, 1000);
  if (!(fichier instanceof File)) {
    return NextResponse.json({ erreur: "Aucun fichier reçu." }, { status: 400 });
  }
  if (!titre) {
    return NextResponse.json({ erreur: "Indiquez le titre du document." }, { status: 400 });
  }
  try {
    const resultat = await ajouterDocument(fichier, titre, description);
    if (!resultat.ok) return NextResponse.json({ erreur: resultat.erreur }, { status: 400 });
    return NextResponse.json({ document: resultat.document }, { status: 201 });
  } catch (err) {
    console.error("Ajout de document", err);
    return NextResponse.json({ erreur: "Enregistrement impossible. Réessayez." }, { status: 500 });
  }
}
