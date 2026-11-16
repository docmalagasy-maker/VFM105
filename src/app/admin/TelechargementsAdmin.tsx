"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { extension, FORMATS_DOCUMENTS, libelleFormat, MAX_TAILLE_DOCUMENT, tailleLisible, type DocumentPublic } from "@/lib/documents-format";

/** Onglet admin « Téléchargements » : documents de la page publique /telechargement (super-administrateur). */
export default function TelechargementsAdmin({ documents }: { documents: DocumentPublic[] }) {
  const router = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    const fichier = donnees.get("fichier");
    if (!(fichier instanceof File) || fichier.size === 0) {
      setMessage({ texte: "Choisissez un fichier PDF, PPT ou PPTX.", erreur: true });
      return;
    }
    // Contrôles rapides avant l'envoi (le serveur vérifie aussi le contenu du fichier)
    if (!FORMATS_DOCUMENTS[extension(fichier.name)]) {
      setMessage({ texte: "Format refusé : seuls les fichiers PDF, PPT et PPTX sont acceptés.", erreur: true });
      return;
    }
    if (fichier.size > MAX_TAILLE_DOCUMENT) {
      setMessage({ texte: "Fichier trop lourd (40 Mo au maximum).", erreur: true });
      return;
    }
    setEnvoiEnCours(true);
    setMessage(null);
    try {
      const reponse = await fetch(new URL("/api/admin/documents", window.location.origin), { method: "POST", body: donnees });
      const json = await reponse.json().catch(() => null);
      if (!reponse.ok) throw new Error(json?.erreur ?? "Échec de l'envoi.");
      setMessage({ texte: `« ${json.document.titre} » est publié.`, erreur: false });
      formulaire.current?.reset();
      router.refresh();
    } catch (err) {
      setMessage({ texte: err instanceof Error ? err.message : "Échec de l'envoi.", erreur: true });
    } finally {
      setEnvoiEnCours(false);
    }
  }

  async function supprimer(doc: DocumentPublic) {
    if (!window.confirm(`Retirer définitivement « ${doc.titre} » de la page Téléchargement ?`)) return;
    try {
      const reponse = await fetch(new URL(`/api/admin/documents/${doc.id}`, window.location.origin), { method: "DELETE" });
      if (!reponse.ok) throw new Error();
      router.refresh();
    } catch {
      window.alert("La suppression a échoué.");
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      <section className="rounded-lg border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">Publier un document</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Il apparaît immédiatement sur la page publique{" "}
          <a href="/telechargement" target="_blank" rel="noreferrer" className="underline">
            /telechargement
          </a>
          . PDF, PPT ou PPTX, 40 Mo maximum.
        </p>
        <form ref={formulaire} onSubmit={envoyer} className="mt-4 grid gap-3 sm:max-w-xl">
          <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
            Titre affiché
            <input name="titre" required maxLength={200} className="input" placeholder="Ex. : Sata ny VFM 105" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
            Description (facultative)
            <textarea name="description" maxLength={1000} rows={2} className="input" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
            Fichier
            <input
              name="fichier"
              type="file"
              required
              accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              className="text-sm"
            />
          </label>
          <div>
            <button
              type="submit"
              disabled={envoiEnCours}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {envoiEnCours ? "Envoi en cours..." : "Publier"}
            </button>
          </div>
          {message && <p className={`text-sm ${message.erreur ? "text-red-700" : "text-green-700"}`}>{message.texte}</p>}
        </form>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">Documents publiés ({documents.length})</h2>
        {documents.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500">Aucun document pour le moment.</p>
        ) : (
          <ul className="mt-4 divide-y divide-zinc-100">
            {documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-zinc-900">{d.titre}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {libelleFormat(d.nomFichier)} · {tailleLisible(d.taille)} · {d.nomFichier} · publié le{" "}
                    {new Date(d.creeLe).toLocaleDateString("fr-FR")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <a href={`/telechargement/fichier/${d.id}`} className="text-xs font-medium text-zinc-700 underline">
                    Télécharger
                  </a>
                  <button type="button" onClick={() => supprimer(d)} className="text-xs font-medium text-red-700 hover:underline">
                    Retirer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
