"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

interface MediaAffiche {
  id: number;
  nomFichier: string;
  type: string;
  tailleTexte: string;
  creeLe: string;
  url: string;
}

const ACCEPTES = ".jpg,.jpeg,.png,.webp,.pdf,.ppt,.pptx,.mp3";

export default function Mediatheque({ medias }: { medias: MediaAffiche[] }) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  async function envoyer(fichiers: FileList | null) {
    if (!fichiers?.length) return;
    setErreur(null);
    const erreurs: string[] = [];
    for (const [i, fichier] of Array.from(fichiers).entries()) {
      setEnCours(`Envoi ${i + 1} / ${fichiers.length} : ${fichier.name}`);
      const donnees = new FormData();
      donnees.append("fichier", fichier);
      const reponse = await fetch("/api/cms/medias", { method: "POST", body: donnees }).catch(() => null);
      if (!reponse?.ok) {
        const json = await reponse?.json().catch(() => null);
        erreurs.push(`${fichier.name} : ${json?.erreur ?? "échec de l'envoi"}`);
      }
    }
    setEnCours(null);
    if (champ.current) champ.current.value = "";
    if (erreurs.length) setErreur(erreurs.join("\n"));
    router.refresh();
  }

  async function supprimer(m: MediaAffiche) {
    if (!window.confirm(`Supprimer définitivement « ${m.nomFichier} » ?\nLes pages qui l'utilisent ne l'afficheront plus.`)) return;
    const reponse = await fetch(`/api/cms/medias?id=${m.id}`, { method: "DELETE" }).catch(() => null);
    if (!reponse?.ok) return window.alert("Suppression impossible.");
    router.refresh();
  }

  return (
    <>
      <section className="adm-card">
        <div className="adm-card-head">
          <div>
            <h3>Ajouter des fichiers</h3>
            <p className="adm-hint">Photos (JPEG, PNG, WebP), documents (PDF, PPT, PPTX) ou sons (MP3), 40 Mo au plus.</p>
          </div>
          <label className="rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white">
            {enCours ? "Envoi…" : "Choisir des fichiers"}
            <input
              ref={champ}
              type="file"
              multiple
              accept={ACCEPTES}
              className="sr-only"
              disabled={!!enCours}
              onChange={(e) => envoyer(e.target.files)}
            />
          </label>
        </div>
        {enCours && <p className="adm-hint">{enCours}</p>}
        {erreur && (
          <p role="alert" className="mt-3 whitespace-pre-line rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {erreur}
          </p>
        )}
      </section>

      {medias.length === 0 ? (
        <p className="mt-6 text-sm text-zinc-500">Aucun fichier pour l&apos;instant.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {medias.map((m) => (
            <li key={m.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
              <div className="flex aspect-[4/3] items-center justify-center bg-zinc-100">
                {m.type.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element -- aperçu brut du fichier envoyé
                  <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-sm font-semibold text-zinc-500">{m.nomFichier.split(".").pop()?.toUpperCase()}</span>
                )}
              </div>
              <div className="p-3 text-sm">
                <p className="truncate font-medium text-zinc-900" title={m.nomFichier}>
                  {m.nomFichier}
                </p>
                <p className="text-xs text-zinc-500">
                  {m.tailleTexte} · {m.creeLe}
                </p>
                <div className="mt-2 flex gap-4">
                  <button
                    type="button"
                    className="font-medium text-zinc-900 underline"
                    onClick={() => navigator.clipboard?.writeText(new URL(m.url, window.location.href).pathname)}
                  >
                    Copier l&apos;adresse
                  </button>
                  <button type="button" className="font-medium text-red-700 underline" onClick={() => supprimer(m)}>
                    Supprimer
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
