"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

async function envoyer(url: string, method: string, corps?: unknown) {
  const reponse = await fetch(url, {
    method,
    headers: corps ? { "Content-Type": "application/json" } : undefined,
    body: corps ? JSON.stringify(corps) : undefined,
  }).catch(() => null);
  const json = await reponse?.json().catch(() => null);
  return { ok: !!reponse?.ok, erreur: json?.erreur ?? (reponse ? null : "Problème de réseau.") };
}

export function ReinitialiserTotp() {
  const router = useRouter();
  const [enCours, setEnCours] = useState(false);
  async function reinitialiser() {
    if (
      !window.confirm(
        "Changer de téléphone ?\n\nL'application actuelle ne sera plus acceptée et toutes les sessions seront fermées. À la prochaine connexion, un code sera envoyé par e-mail pour configurer le nouveau téléphone."
      )
    )
      return;
    setEnCours(true);
    const r = await envoyer("/api/cms/totp/reinitialiser", "POST");
    setEnCours(false);
    if (!r.ok) return window.alert(r.erreur ?? "Échec.");
    router.push("/cms/connexion");
    router.refresh();
  }
  return (
    <button type="button" disabled={enCours} onClick={reinitialiser} className="adm-btn border border-zinc-300">
      Changer de téléphone
    </button>
  );
}

export function FermerSession({ id }: { id: number }) {
  const router = useRouter();
  async function fermer() {
    const r = await envoyer(`/api/cms/sessions?id=${id}`, "DELETE");
    if (!r.ok) return window.alert(r.erreur ?? "Échec.");
    router.refresh();
  }
  return (
    <button type="button" onClick={fermer} className="font-medium text-red-700 underline">
      Fermer
    </button>
  );
}

export function GestionPlages({ plages }: { plages: { id: number; plage: string; libelle: string; creeLe: string }[] }) {
  const router = useRouter();
  const [plage, setPlage] = useState("");
  const [libelle, setLibelle] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function ajouter(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    const r = await envoyer("/api/cms/plages", "POST", { plage, libelle });
    setEnCours(false);
    if (!r.ok) return setErreur(r.erreur ?? "Échec.");
    setErreur(null);
    setPlage("");
    setLibelle("");
    router.refresh();
  }

  async function retirer(id: number, texte: string) {
    if (!window.confirm(`Retirer la plage ${texte} ?`)) return;
    const r = await envoyer(`/api/cms/plages?id=${id}`, "DELETE");
    if (!r.ok) return window.alert(r.erreur ?? "Échec.");
    router.refresh();
  }

  return (
    <div className="mt-4">
      {plages.length > 0 && (
        <ul className="mb-4 divide-y divide-zinc-100 text-sm">
          {plages.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <code className="font-mono text-zinc-900">{p.plage}</code>
                {p.libelle && <span className="text-zinc-600"> · {p.libelle}</span>}
                <span className="text-zinc-400"> · ajoutée le {p.creeLe}</span>
              </span>
              <button type="button" onClick={() => retirer(p.id, p.plage)} className="font-medium text-red-700 underline">
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={ajouter} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Plage ou adresse</span>
          <input className="input font-mono" placeholder="203.0.113.0/24" value={plage} onChange={(e) => setPlage(e.target.value)} required />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Description (facultatif)</span>
          <input className="input" placeholder="Starlink, bureau…" value={libelle} onChange={(e) => setLibelle(e.target.value)} />
        </label>
        <button type="submit" disabled={enCours} className="rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white">
          Ajouter
        </button>
      </form>
      {erreur && <p role="alert" className="mt-2 text-sm text-red-700">{erreur}</p>}
    </div>
  );
}
