import type { Metadata } from "next";
import { connection } from "next/server";
import PublicShell from "@/components/PublicShell";
import { listerDocuments } from "@/lib/documents";
import { libelleFormat, tailleLisible } from "@/lib/documents-format";

export const metadata: Metadata = {
  title: "Téléchargement — VFM 105",
  description: "PDF · PPT · PPTX — VFM 105.",
};

const Fleche = () => (
  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 3v10M4.5 8.5 9 13l4.5-4.5M4 15.5h10" />
  </svg>
);

/** Onglet « Téléchargement » : documents publiés depuis l'administration (PDF, PPT, PPTX). */
export default async function TelechargementPage() {
  // Liste relue à chaque visite : un document publié depuis l'admin apparaît aussitôt
  await connection();
  const documents = await listerDocuments().catch((err) => {
    console.error("Liste des documents", err);
    return [];
  });

  return (
    <PublicShell cardClassName="max-w-4xl">
      <p className="ech-badge" style={{ color: "var(--ech-doux)" }}>
        <i aria-hidden="true">
          <b style={{ background: "#c9d2dc" }} />
          <b />
          <b />
        </i>
        PDF · PPT · PPTX
      </p>
      <h1 className="ech-titre" style={{ marginTop: 16, marginBottom: 32, maxWidth: "none" }}>
        Téléchargement
      </h1>

      {documents.length === 0 ? (
        <p className="ech-dd" style={{ color: "var(--ech-doux)" }}>
          —
        </p>
      ) : (
        <ul className="ech-docs">
          {documents.map((d) => (
            <li key={d.id}>
              <a href={`/telechargement/fichier/${d.id}`} download>
                <span>
                  <span className="ech-dt">{d.titre}</span>
                  <span className="ech-dd">
                    <span className="ech-format">{libelleFormat(d.nomFichier)}</span> · {tailleLisible(d.taille)}
                    {d.description && <> · {d.description}</>}
                  </span>
                </span>
                <span className="ech-rond" aria-hidden="true">
                  <Fleche />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </PublicShell>
  );
}
