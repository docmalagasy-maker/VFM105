import { lireMedia } from "@/lib/cms/medias";

/** Fichiers publics du CMS (photos et documents utilisés par les pages). */
export async function GET(_request: Request, { params }: RouteContext<"/medias/[id]/[nom]">) {
  const { id } = await params;
  const numero = Number(id);
  if (!Number.isInteger(numero) || numero <= 0) return new Response("Introuvable", { status: 404 });
  const media = await lireMedia(numero).catch(() => null);
  if (!media) return new Response("Introuvable", { status: 404 });
  const image = media.type.startsWith("image/");
  return new Response(new Uint8Array(media.contenu), {
    headers: {
      "Content-Type": media.type,
      "Content-Length": String(media.contenu.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Disposition": `${image ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(media.nomFichier)}`,
    },
  });
}
