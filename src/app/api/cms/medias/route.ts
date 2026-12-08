import { NextRequest, NextResponse } from "next/server";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { ErreurMedia, ajouterMedia, listerMedias, supprimerMedia } from "@/lib/cms/medias";
import { UTILISATEUR } from "@/lib/cms/securite";

export async function GET(request: NextRequest) {
  try {
    await exigerApiCms(request);
    return NextResponse.json({ medias: await listerMedias() });
  } catch (err) {
    return reponseErreur(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    await exigerApiCms(request);
    const formulaire = await request.formData().catch(() => null);
    const fichier = formulaire?.get("fichier");
    if (!(fichier instanceof File)) return NextResponse.json({ erreur: "Aucun fichier reçu." }, { status: 400 });
    const media = await ajouterMedia(fichier, UTILISATEUR);
    return NextResponse.json({ media }, { status: 201 });
  } catch (err) {
    if (err instanceof ErreurMedia) return NextResponse.json({ erreur: err.message }, { status: 400 });
    return reponseErreur(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await exigerApiCms(request);
    const id = Number(request.nextUrl.searchParams.get("id"));
    if (!(await supprimerMedia(id, UTILISATEUR))) {
      return NextResponse.json({ erreur: "Fichier introuvable." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return reponseErreur(err);
  }
}
