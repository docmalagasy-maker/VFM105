import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/db";
import { lireDocument, obtenirDocument } from "@/lib/documents";

/** Téléchargement public d'un document de l'onglet « Téléchargement ». */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isDatabaseConfigured()) return new NextResponse("Introuvable", { status: 404 });
  const doc = await obtenirDocument(Number((await params).id));
  const contenu = doc ? await lireDocument(doc) : null;
  if (!doc || !contenu) return new NextResponse("Introuvable", { status: 404 });

  // Nom d'origine proposé à l'enregistrement (forme ASCII de secours + forme UTF-8).
  const ascii = doc.nomFichier.replace(/[^\x20-\x7e]+/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(new Uint8Array(contenu), {
    headers: {
      "Content-Type": doc.type,
      "Content-Length": String(contenu.length),
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.nomFichier)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=300",
    },
  });
}
