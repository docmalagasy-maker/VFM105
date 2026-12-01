"use client";

import { useState } from "react";
import type { ListeDiffusion } from "@/lib/sms-listes";
import { numeroLocal, plages } from "@/lib/sms-personnaliser";

const nombre = new Intl.NumberFormat("fr-FR");
const AFFICHES = 1000;

/**
 * Choix des destinataires d'une liste de diffusion (repris du site Rado
 * Milijaona) : toute la liste par défaut, puis recherche, regroupement, plage
 * de numéros d'ordre et cases à cocher. Le numéro d'ordre d'un destinataire
 * est sa place dans la liste complète, quel que soit le filtre.
 */
export default function ChoixListe({
  listes,
  liste,
  choisirListe,
  selection,
  setSelection,
  dejaServis,
  messageEcrit,
}: {
  listes: ListeDiffusion[];
  liste: ListeDiffusion | undefined;
  choisirListe: (id: number) => void;
  /** Numéros cochés. */
  selection: Set<string>;
  setSelection: (s: Set<string>) => void;
  /** Numéros de la liste ayant déjà reçu (ou allant recevoir) exactement ce message. */
  dejaServis: Set<string>;
  messageEcrit: boolean;
}) {
  const [recherche, setRecherche] = useState("");
  const [groupe, setGroupe] = useState("");
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");

  if (!liste) {
    return (
      <p className="text-sm text-zinc-500">
        Aucune liste de diffusion : importez un fichier ou créez une liste dans « Listes de diffusion ».
      </p>
    );
  }

  const contacts = liste.contacts;
  const rangs = new Map(contacts.map((c, i) => [c.numero, i + 1]));
  const groupes = [...new Set(contacts.map((c) => c.groupe).filter(Boolean))].sort();
  const texte = recherche.trim().toLowerCase();
  const chiffres = texte.replace(/\D/g, "");
  const visibles = contacts.filter(
    (c) =>
      (!groupe || c.groupe === groupe) &&
      (!texte || c.nom.toLowerCase().includes(texte) || (chiffres.length > 2 && c.numero.includes(chiffres.replace(/^0/, ""))))
  );
  const choisis = contacts.filter((c) => selection.has(c.numero));
  const deuxFois = choisis.filter((c) => dejaServis.has(c.numero));
  const prochain = dejaServis.size ? contacts.findIndex((c) => !dejaServis.has(c.numero)) : -1;
  const indication = !messageEcrit
    ? "Écrivez le message : les destinataires qui l’ont déjà reçu seront signalés."
    : !dejaServis.size
      ? "Ce message n’a encore été envoyé à personne de cette liste."
      : prochain < 0
        ? "Tous les destinataires de la liste ont déjà reçu ce message."
        : `Ce message a déjà été envoyé ou prévu pour ${nombre.format(dejaServis.size)} destinataire${dejaServis.size > 1 ? "s" : ""} de la liste (n° ${plages(contacts.flatMap((c, i) => (dejaServis.has(c.numero) ? [i + 1] : [])))}). Premier n° pas encore servi : ${prochain + 1}.`;

  function changerListe(id: number) {
    setRecherche("");
    setGroupe("");
    setDu("");
    setAu("");
    choisirListe(id);
  }

  // Plage par numéro d'ordre : la sélection devient exactement n° début à n° fin.
  function choisirPlage() {
    let debut = Math.floor(Number(du)) || 1;
    let fin = Math.floor(Number(au)) || contacts.length;
    debut = Math.min(Math.max(debut, 1), contacts.length);
    fin = Math.min(Math.max(fin, 1), contacts.length);
    if (debut > fin) [debut, fin] = [fin, debut];
    setDu(String(debut));
    setAu(String(fin));
    setRecherche("");
    setGroupe("");
    setSelection(new Set(contacts.slice(debut - 1, fin).map((c) => c.numero)));
  }

  function basculer(numero: string, coche: boolean) {
    const suivant = new Set(selection);
    if (coche) suivant.add(numero);
    else suivant.delete(numero);
    setSelection(suivant);
  }

  // Les deux boutons agissent sur les destinataires affichés (après recherche ou filtre).
  function toutes(coche: boolean) {
    const suivant = new Set(selection);
    for (const c of visibles) {
      if (coche) suivant.add(c.numero);
      else suivant.delete(c.numero);
    }
    setSelection(suivant);
  }

  const petitBouton =
    "rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

  return (
    <div className="grid gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
        Liste
        <select className="input" value={liste.id} onChange={(e) => changerListe(Number(e.target.value))}>
          {listes.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nom} ({nombre.format(l.contacts.length)})
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <input
            type="search"
            className="input"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher un nom ou un numéro"
            aria-label="Rechercher un destinataire"
          />
          {groupes.length > 0 && (
            <select
              className="input sm:max-w-52"
              value={groupe}
              onChange={(e) => setGroupe(e.target.value)}
              aria-label="Filtrer par regroupement"
            >
              <option value="">Tous les regroupements</option>
              {groupes.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-zinc-200 bg-white px-3 py-2">
          <span className="text-sm font-semibold text-zinc-900">Plage de destinataires</span>
          {(
            [
              ["du n°", du, setDu],
              ["au n°", au, setAu],
            ] as const
          ).map(([libelle, valeur, changer]) => (
            <label key={libelle} className="flex items-center gap-1.5 text-sm font-medium text-zinc-700">
              {libelle}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={contacts.length}
                className="input w-24"
                style={{ padding: "6px 8px" }}
                value={valeur}
                placeholder={libelle === "du n°" ? "1" : String(contacts.length)}
                onChange={(e) => changer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    choisirPlage();
                  }
                }}
              />
            </label>
          ))}
          <button
            type="button"
            onClick={choisirPlage}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
          >
            Sélectionner cette plage
          </button>
          <p className="basis-full text-xs text-zinc-500" aria-live="polite">
            {indication}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={petitBouton} onClick={() => toutes(true)}>
            Tout sélectionner
          </button>
          <button type="button" className={petitBouton} onClick={() => toutes(false)}>
            Tout désélectionner
          </button>
          <span className="ml-auto text-sm font-semibold text-zinc-900" aria-live="polite">
            {nombre.format(choisis.length)} / {nombre.format(contacts.length)} sélectionné{choisis.length > 1 ? "s" : ""}
            {choisis.length > 0 && ` (n° ${plages(choisis.map((c) => rangs.get(c.numero)!))})`}
          </span>
        </div>

        {deuxFois.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
            <span>
              ⚠ {nombre.format(deuxFois.length)} destinataire{deuxFois.length > 1 ? "s" : ""} sélectionné
              {deuxFois.length > 1 ? "s ont" : " a"} déjà reçu ou vont recevoir ce message (n°{" "}
              {plages(deuxFois.map((c) => rangs.get(c.numero)!))}).
            </span>
            <button
              type="button"
              className={petitBouton}
              onClick={() => setSelection(new Set([...selection].filter((n) => !dejaServis.has(n))))}
            >
              Les retirer de la sélection
            </button>
          </p>
        )}

        <ul className="max-h-80 divide-y divide-zinc-100 overflow-y-auto rounded-md border border-zinc-200 bg-white">
          {visibles.slice(0, AFFICHES).map((c) => (
            <li key={c.numero}>
              <label className="grid cursor-pointer grid-cols-[2.6em_auto_1fr_auto] items-center gap-2.5 px-3 py-2 text-sm">
                <span className="text-right text-xs font-bold tabular-nums text-zinc-500">{rangs.get(c.numero)}</span>
                <input
                  type="checkbox"
                  checked={selection.has(c.numero)}
                  onChange={(e) => basculer(c.numero, e.target.checked)}
                />
                <span className="min-w-0 break-words">
                  {c.nom || numeroLocal(c.numero)}
                  {c.nom && <small className="block text-xs text-zinc-500">{numeroLocal(c.numero)}</small>}
                </span>
                <span className="flex flex-wrap justify-end gap-1">
                  {dejaServis.has(c.numero) && (
                    <span className="whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900">
                      déjà envoyé ou prévu
                    </span>
                  )}
                  {c.groupe && (
                    <span className="whitespace-nowrap rounded-full bg-sky-50 px-2 py-0.5 text-[11px] text-zinc-800">
                      {c.groupe}
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
          {visibles.length === 0 && (
            <li className="px-3 py-4 text-center text-sm text-zinc-500">Aucun destinataire ne correspond.</li>
          )}
          {visibles.length > AFFICHES && (
            <li className="px-3 py-2 text-center text-xs text-zinc-500">
              {nombre.format(AFFICHES)} premiers affichés : affinez la recherche ou utilisez la plage.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
