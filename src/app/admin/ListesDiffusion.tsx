"use client";

import { useRef, useState } from "react";
import type { ContactListe, ListeDiffusion } from "@/lib/sms-listes";
import { mobilesDans, numeroLocal } from "@/lib/sms-personnaliser";

/**
 * Carte « Listes de diffusion » de l'onglet SMS (reprise du site Rado
 * Milijaona) : import d'un fichier Excel, CSV ou texte (colonnes des numéros,
 * des noms et du regroupement trouvées automatiquement), création et
 * modification à la main, suppression.
 */

const nombre = new Intl.NumberFormat("fr-FR");
type Statut = { texte: string; genre: "ok" | "erreur" | "info" } | null;

async function api<T>(chemin: string, corps?: unknown): Promise<T> {
  const reponse = await fetch(chemin, {
    method: corps === undefined ? "GET" : "POST",
    headers: corps === undefined ? undefined : { "Content-Type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
    cache: "no-store",
  });
  const json = await reponse.json().catch(() => null);
  if (!reponse.ok) throw new Error(json?.erreur ?? "La requête a échoué.");
  return json as T;
}

function lireEnBase64(fichier: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result).split(",")[1] ?? "");
    lecteur.onerror = () => reject(new Error("Fichier illisible."));
    lecteur.readAsDataURL(fichier);
  });
}

interface Import {
  fichier: string;
  lignes: string[][];
  entete: boolean;
  largeur: number;
  scores: number[];
}

function MessageStatut({ statut }: { statut: Statut }) {
  if (!statut) return null;
  const couleur = statut.genre === "erreur" ? "text-red-700" : statut.genre === "ok" ? "text-green-700" : "text-zinc-500";
  return (
    <p role="status" className={`text-sm ${couleur}`}>
      {statut.texte}
    </p>
  );
}

export default function ListesDiffusion({
  listes,
  recharger,
}: {
  listes: ListeDiffusion[];
  recharger: () => Promise<void>;
}) {
  const champFichier = useRef<HTMLInputElement>(null);
  const [imp, setImp] = useState<Import | null>(null);
  const [colNumero, setColNumero] = useState(0);
  const [colNom, setColNom] = useState<number | null>(null);
  const [colGroupe, setColGroupe] = useState<number | null>(null);
  const [tousNumeros, setTousNumeros] = useState(false);
  const [nomImport, setNomImport] = useState("");
  const [statutImport, setStatutImport] = useState<Statut>(null);
  const [importOuvert, setImportOuvert] = useState(false);
  const [enCours, setEnCours] = useState(false);

  const [edition, setEdition] = useState<{ id: number | null; nom: string; numeros: string } | null>(null);
  const [statutEdition, setStatutEdition] = useState<Statut>(null);

  async function choisirFichier(fichier: File | undefined) {
    if (!fichier) return;
    setImportOuvert(true);
    setImp(null);
    if (fichier.size > 2 * 1024 * 1024) {
      setStatutImport({ texte: "Fichier trop volumineux (2 Mo maximum).", genre: "erreur" });
      return;
    }
    setStatutImport({ texte: "Lecture du fichier…", genre: "info" });
    try {
      const contenu = await lireEnBase64(fichier);
      const { lignes } = await api<{ lignes: string[][] }>("/api/admin/sms/listes/lire", {
        fichier: fichier.name,
        contenu,
      });
      if (!lignes.length) throw new Error("Le fichier est vide.");
      const largeur = Math.max(...lignes.map((l) => l.length));
      // Colonne des numéros : celle qui en contient le plus.
      const scores = Array.from({ length: largeur }, (_, c) => lignes.filter((l) => mobilesDans(l[c] ?? "").length).length);
      const numero = scores.indexOf(Math.max(...scores));
      const entete = !mobilesDans(lignes[0][numero] ?? "").length;
      const corps = entete ? lignes.slice(1) : lignes;
      // Colonne des noms : celle dont les cellules ressemblent le plus à des noms (plusieurs mots, sans chiffres).
      const scoresNoms = Array.from({ length: largeur }, (_, c) =>
        c === numero ? -1 : corps.filter((l) => /^[^\d]{3,}\s[^\d]{2,}/.test(l[c] ?? "")).length
      );
      // Une colonne intitulée « Nom » (comme dans la liste exportée de l'historique) passe avant.
      const nomParTitre = entete
        ? lignes[0].findIndex((titre, c) => c !== numero && /^\s*(nom|noms|name|anarana)\b/i.test(titre ?? ""))
        : -1;
      const nom = nomParTitre >= 0 ? nomParTitre : scoresNoms.indexOf(Math.max(...scoresNoms));
      if (nomParTitre >= 0) scoresNoms[nom] = Math.max(scoresNoms[nom], 1);
      // Regroupement proposé : la colonne « Regroupement » si elle existe, sinon la première qui s'y prête.
      const groupes = colonnesGroupe(lignes, entete, largeur, numero);
      const parTitre = entete ? groupes.find((c) => /regroup|groupe|coll[eè]ge/i.test(lignes[0][c] ?? "")) : undefined;
      setImp({ fichier: fichier.name, lignes, entete, largeur, scores });
      setColNumero(numero);
      setColNom(scoresNoms[nom] > 0 ? nom : null);
      setColGroupe(parTitre ?? groupes[0] ?? null);
      setTousNumeros(false);
      setNomImport(fichier.name.replace(/\.[^.]+$/, "").slice(0, 60));
      setStatutImport(null);
    } catch (err) {
      setStatutImport({ texte: err instanceof Error ? err.message : "Fichier illisible.", genre: "erreur" });
    }
  }

  const libelle = (c: number) => (imp?.entete && imp.lignes[0][c]) || `Colonne ${String.fromCharCode(65 + c)}`;

  // Fiches de la future liste : chaque numéro une seule fois, lignes sans numéro mobile signalées.
  const plan = (() => {
    if (!imp) return null;
    const corps = imp.entete ? imp.lignes.slice(1) : imp.lignes;
    const contacts = new Map<string, ContactListe>();
    const groupes = new Map<string, number>();
    const manquants: string[] = [];
    corps.forEach((l, i) => {
      const numeros = mobilesDans(l[colNumero] ?? "");
      if (!numeros.length) {
        manquants.push(
          `Ligne ${i + (imp.entete ? 2 : 1)} : ${l.filter(Boolean).slice(0, 2).join(" · ") || "vide"}${
            l[colNumero] ? ` (« ${l[colNumero]} »)` : ""
          }`
        );
        return;
      }
      const groupe = colGroupe === null ? "" : (l[colGroupe] ?? "");
      for (const numero of tousNumeros ? numeros : numeros.slice(0, 1)) {
        if (contacts.has(numero)) continue;
        contacts.set(numero, { numero, nom: colNom === null ? "" : (l[colNom] ?? ""), groupe });
        if (groupe) groupes.set(groupe, (groupes.get(groupe) ?? 0) + 1);
      }
    });
    return { contacts: [...contacts.values()], groupes, manquants, personnes: corps.length - manquants.length };
  })();

  async function creerDepuisImport(e: React.FormEvent) {
    e.preventDefault();
    if (!plan?.contacts.length) return;
    const nom = nomImport.trim().slice(0, 80);
    const existante = listes.find((l) => l.nom === nom);
    if (existante && !window.confirm(`Remplacer les destinataires de la liste existante « ${nom} » ?`)) return;
    setEnCours(true);
    setStatutImport({ texte: "Enregistrement…", genre: "info" });
    try {
      await api("/api/admin/sms/listes", { id: existante?.id ?? "", nom, contacts: plan.contacts });
      setStatutImport({
        texte: `Liste « ${nom} » enregistrée : ${nombre.format(plan.contacts.length)} destinataires. Elle est disponible dans « Nouveau SMS ».`,
        genre: "ok",
      });
      await recharger();
    } catch (err) {
      setStatutImport({ texte: err instanceof Error ? err.message : "Échec de l’enregistrement.", genre: "erreur" });
    } finally {
      setEnCours(false);
    }
  }

  function ouvrirEdition(liste?: ListeDiffusion) {
    setStatutEdition(null);
    setEdition({
      id: liste?.id ?? null,
      nom: liste?.nom ?? "",
      numeros: liste
        ? liste.contacts
            .map((c) => [numeroLocal(c.numero), c.nom, c.groupe].join(" ; ").replace(/( ; )+$/, ""))
            .join("\n")
        : "",
    });
  }

  async function enregistrerEdition(e: React.FormEvent) {
    e.preventDefault();
    if (!edition) return;
    try {
      const r = await api<{ total: number }>("/api/admin/sms/listes", {
        id: edition.id ?? "",
        nom: edition.nom,
        numeros: edition.numeros,
      });
      setStatutEdition({ texte: `Liste enregistrée : ${nombre.format(r.total)} numéros.`, genre: "ok" });
      setEdition(null);
      await recharger();
    } catch (err) {
      setStatutEdition({ texte: err instanceof Error ? err.message : "Échec de l’enregistrement.", genre: "erreur" });
    }
  }

  async function supprimer(liste: ListeDiffusion) {
    if (!window.confirm(`Supprimer la liste « ${liste.nom} » ? Cette action est irréversible.`)) return;
    await api(`/api/admin/sms/listes/${liste.id}/supprimer`, {}).catch(() => {});
    await recharger();
  }

  const petitBouton =
    "rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50";
  const champ = "flex flex-col gap-1 text-sm font-medium text-zinc-700";

  return (
    <section className="grid content-start gap-4 rounded-lg border border-zinc-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-zinc-900">Listes de diffusion</h3>
        <span className="flex flex-wrap gap-2">
          <button type="button" className={petitBouton} onClick={() => champFichier.current?.click()}>
            Importer un fichier
          </button>
          <button type="button" className={petitBouton} onClick={() => ouvrirEdition()}>
            Nouvelle liste
          </button>
        </span>
      </div>
      <input
        ref={champFichier}
        type="file"
        accept=".xlsx,.csv,.txt"
        hidden
        onChange={(e) => {
          void choisirFichier(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <p className="text-xs text-zinc-500">
        Fichier Excel (.xlsx), CSV ou texte, par exemple la liste exportée depuis « Historique des dossiers » ou
        « Conférence 14 novembre » : la colonne des numéros est trouvée automatiquement. Seuls les numéros mobiles
        malgaches sont retenus.
      </p>

      {importOuvert && (
        <form onSubmit={creerDepuisImport} className="grid gap-3 border-t border-zinc-200 pt-4">
          <h3 className="text-base font-semibold text-zinc-900">{imp ? `Import de « ${imp.fichier} »` : "Import"}</h3>
          {imp && plan && (
            <>
              <label className={champ}>
                Colonne des numéros
                <select className="input" value={colNumero} onChange={(e) => setColNumero(Number(e.target.value))}>
                  {Array.from({ length: imp.largeur }, (_, c) => (
                    <option key={c} value={c}>
                      {libelle(c)} ({imp.scores[c]} lignes avec numéro)
                    </option>
                  ))}
                </select>
              </label>
              <label className={champ}>
                Colonne des noms
                <select
                  className="input"
                  value={colNom ?? ""}
                  onChange={(e) => setColNom(e.target.value === "" ? null : Number(e.target.value))}
                >
                  <option value="">Aucune</option>
                  {Array.from({ length: imp.largeur }, (_, c) => (
                    <option key={c} value={c}>
                      {libelle(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={champ}>
                Colonne de regroupement (pour filtrer lors de l’envoi)
                <select
                  className="input"
                  value={colGroupe ?? ""}
                  onChange={(e) => setColGroupe(e.target.value === "" ? null : Number(e.target.value))}
                >
                  <option value="">Aucune</option>
                  {colonnesGroupe(imp.lignes, imp.entete, imp.largeur, colNumero).map((c) => (
                    <option key={c} value={c}>
                      {libelle(c)} ({new Set((imp.entete ? imp.lignes.slice(1) : imp.lignes).map((l) => l[c]).filter(Boolean)).size} valeurs)
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input type="checkbox" checked={tousNumeros} onChange={(e) => setTousNumeros(e.target.checked)} />
                Garder tous les numéros d’une même personne (sinon le premier seulement)
              </label>
              <label className={champ}>
                Nom de la liste
                <input
                  className="input"
                  maxLength={60}
                  required
                  value={nomImport}
                  onChange={(e) => setNomImport(e.target.value)}
                />
              </label>
              <div className="rounded-md bg-zinc-50 px-3 py-2 text-sm">
                <p className="font-semibold text-zinc-900">
                  {nombre.format(plan.personnes)} personne{plan.personnes > 1 ? "s" : ""} avec un numéro mobile,{" "}
                  {nombre.format(plan.contacts.length)} numéro{plan.contacts.length > 1 ? "s" : ""} dans la liste
                </p>
                {plan.groupes.size > 0 && (
                  <p className="mt-1 text-zinc-600">
                    {[...plan.groupes].map(([g, n]) => `${g} : ${nombre.format(n)}`).join(" · ")}
                  </p>
                )}
                {plan.manquants.length > 0 && (
                  <>
                    <p className="mt-1 text-zinc-600">
                      {plan.manquants.length} ligne{plan.manquants.length > 1 ? "s" : ""} sans numéro mobile utilisable
                      (ignorée{plan.manquants.length > 1 ? "s" : ""}) :
                    </p>
                    <ul className="mt-1 list-disc pl-5 text-xs text-zinc-500">
                      {plan.manquants.slice(0, 15).map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                    {plan.manquants.length > 15 && (
                      <p className="text-xs text-zinc-500">… et {plan.manquants.length - 15} autres.</p>
                    )}
                  </>
                )}
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {imp && (
              <button
                type="submit"
                disabled={enCours || !plan?.contacts.length}
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
              >
                Créer la liste
              </button>
            )}
            <button type="button" className={petitBouton} onClick={() => setImportOuvert(false)}>
              Annuler
            </button>
          </div>
          <MessageStatut statut={statutImport} />
        </form>
      )}

      <ul className="grid gap-2">
        {listes.map((l) => (
          <li
            key={l.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-200 px-3 py-2.5"
          >
            <span className="min-w-0">
              <strong className="block text-sm text-zinc-900">{l.nom}</strong>
              <small className="text-xs text-zinc-500">
                {nombre.format(l.contacts.length)} destinataire{l.contacts.length > 1 ? "s" : ""}
              </small>
            </span>
            <span className="flex gap-2">
              <button type="button" className={petitBouton} onClick={() => ouvrirEdition(l)}>
                Modifier
              </button>
              <button type="button" className={petitBouton} onClick={() => void supprimer(l)}>
                Supprimer
              </button>
            </span>
          </li>
        ))}
        {listes.length === 0 && <li className="py-3 text-center text-sm text-zinc-500">Aucune liste pour le moment.</li>}
      </ul>

      {edition && (
        <form onSubmit={enregistrerEdition} className="grid gap-3 border-t border-zinc-200 pt-4">
          <label className={champ}>
            Nom de la liste
            <input
              className="input"
              maxLength={80}
              required
              value={edition.nom}
              onChange={(e) => setEdition({ ...edition, nom: e.target.value })}
            />
          </label>
          <label className={champ}>
            Une ligne par personne : numéro ; nom ; regroupement (nom et regroupement facultatifs)
            <textarea
              className="input font-mono text-sm"
              rows={7}
              required
              value={edition.numeros}
              onChange={(e) => setEdition({ ...edition, numeros: e.target.value })}
              placeholder={"034 12 345 67 ; RAKOTO Jean ; Antananarivo\n+261 33 98 765 43"}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
            >
              Enregistrer
            </button>
            <button type="button" className={petitBouton} onClick={() => setEdition(null)}>
              Annuler
            </button>
          </div>
        </form>
      )}
      <MessageStatut statut={statutEdition} />
    </section>
  );
}

/** Colonnes pouvant servir de regroupement : 2 à 30 valeurs différentes. */
function colonnesGroupe(lignes: string[][], entete: boolean, largeur: number, numero: number): number[] {
  const corps = entete ? lignes.slice(1) : lignes;
  const colonnes: number[] = [];
  for (let c = 0; c < largeur; c++) {
    const valeurs = new Set(corps.map((l) => l[c]).filter(Boolean));
    if (c !== numero && valeurs.size > 1 && valeurs.size <= 30) colonnes.push(c);
  }
  return colonnes;
}
