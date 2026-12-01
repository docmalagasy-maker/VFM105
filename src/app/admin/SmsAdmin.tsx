"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Destinataire, LotSms, SmsDuLot } from "@/lib/sms-campagnes";
import type { ListeDiffusion } from "@/lib/sms-listes";
import ChoixListe from "./ChoixListe";
import ListesDiffusion from "./ListesDiffusion";
import {
  contientVariables,
  decompteSms,
  decouperNom,
  LIMITE_SMS,
  numeroLocal,
  personnaliser,
  plages,
} from "@/lib/sms-personnaliser";

/**
 * Onglet admin « SMS » (super-administrateur) : envoi d'un SMS à un numéro, à
 * une liste de diffusion (destinataires cochés) ou à toutes les personnes
 * ayant laissé leur numéro, par blocs espacés, avec historique par bloc et
 * statut de chaque SMS. Repris du site Rado Milijaona.
 */

interface Passerelle {
  configuree: boolean;
  dernierContact: string | null;
  connectee: boolean;
  simOk: boolean | null;
  simDetail: string | null;
  version: string | null;
}

interface DonneesSms {
  lots: LotSms[];
  passerelle: Passerelle;
  contacts: Destinataire[];
  listes: ListeDiffusion[];
}

type Choix = "numero" | "liste" | "contacts";
type Cible = Destinataire & { rang: number };
const cleMessage = (texte: string) => texte.trim().replace(/\s+/g, " ");
type Genre = "ok" | "wait" | "fail" | "off" | "cancel";

const nombre = new Intl.NumberFormat("fr-FR");
const dateHeure = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

const TAILLES = [10, 20, 30, 40, 50, 100];
const INTERVALLES: [number, string][] = [
  [1, "1 minute"],
  [2, "2 minutes"],
  [5, "5 minutes"],
  [10, "10 minutes"],
  [15, "15 minutes"],
  [30, "30 minutes"],
  [60, "1 heure"],
];
const VARIABLES: [string, string, string][] = [
  ["{prenom}", "Prénom", "Premier prénom du destinataire"],
  ["{prenoms}", "Prénoms", "Tous les prénoms du destinataire"],
  ["{nom}", "Nom", "Nom de famille du destinataire"],
  ["{nom_complet}", "Nom complet", "Nom et prénoms du destinataire"],
];

const COULEURS: Record<Genre, string> = {
  ok: "border-green-200 bg-green-50 text-green-800",
  wait: "border-amber-200 bg-amber-50 text-amber-800",
  fail: "border-red-200 bg-red-50 text-red-800",
  off: "border-zinc-300 bg-zinc-100 text-zinc-800",
  cancel: "border-zinc-200 bg-white text-zinc-500",
};

const s = (n: number, mot: string, pluriel = `${mot}s`) => `${nombre.format(n)} ${n > 1 ? pluriel : mot}`;
const duree = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}`;
const nomAffiche = (d: { nom: string; prenom: string }) => [d.prenom, d.nom].filter(Boolean).join(" ");

/** Statut d'un SMS : icône, libellé et couleur. */
function etatSms(sms: SmsDuLot): [string, string, Genre] {
  if (sms.statut === "echec") return ["🔴", "Échec d’envoi", "fail"];
  if (sms.remise === "non_remis") return ["🔴", "Échec : non remis par l’opérateur", "fail"];
  if (sms.remise === "indisponible") return ["⚫", "Téléphone éteint ou indisponible", "off"];
  if (sms.statut === "envoye") return ["🟢", sms.remise === "recu" ? "Envoyé · reçu" : "Envoyé", "ok"];
  if (sms.statut === "annule") return ["⚪", "Annulé", "cancel"];
  if (sms.statut === "suspendu") return ["🟡", "En attente · envoi suspendu", "wait"];
  if (sms.statut === "a_envoyer" && Date.parse(sms.envoi_apres) > Date.now() + 30000) {
    return ["🟡", `En attente · départ prévu à ${heure.format(new Date(sms.envoi_apres))}`, "wait"];
  }
  return ["🟡", "En attente", "wait"];
}

function Pastille({ icone, texte, genre }: { icone: string; texte: string; genre: Genre }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${COULEURS[genre]}`}>
      <span aria-hidden="true">{icone}</span>
      {texte}
    </span>
  );
}

async function api<T>(chemin: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const reponse = await fetch(new URL(chemin, window.location.origin), {
    method: init?.method ?? "GET",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = await reponse.json().catch(() => null);
  if (!reponse.ok) throw new Error(json?.erreur ?? "La requête a échoué.");
  return json as T;
}

export default function SmsAdmin() {
  const [donnees, setDonnees] = useState<DonneesSms | null>(null);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);
  const [choix, setChoix] = useState<Choix>("numero");
  const [numero, setNumero] = useState("");
  const [message, setMessage] = useState("");
  const [taille, setTaille] = useState("20");
  const [tailleAutre, setTailleAutre] = useState("25");
  const [intervalle, setIntervalle] = useState(5);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [statut, setStatut] = useState<{ texte: string; erreur: boolean } | null>(null);
  const zoneMessage = useRef<HTMLTextAreaElement>(null);
  const curseur = useRef<number | null>(null);
  // Liste de diffusion choisie et numéros cochés (toute la liste par défaut).
  const [listeId, setListeId] = useState<number | null>(null);
  const [selection, setSelection] = useState<Set<string> | null>(null);
  // Pour chaque message, numéros de la liste qui l'ont déjà reçu (ou vont le recevoir).
  const [servis, setServis] = useState<{ listeId: number; parMessage: Map<string, Set<string>> } | null>(null);
  const [versionEnvois, setVersionEnvois] = useState(0);

  const charger = useCallback(async () => {
    try {
      setDonnees(await api<DonneesSms>("/api/admin/sms"));
      setErreurChargement(null);
    } catch (err) {
      setErreurChargement(err instanceof Error ? err.message : "Chargement impossible.");
    }
  }, []);

  // État de la passerelle et historique rafraîchis toutes les 10 s, onglet visible.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- premier chargement des données de l'onglet
    void charger();
    const minuteur = window.setInterval(() => {
      if (!document.hidden) void charger();
    }, 10000);
    return () => window.clearInterval(minuteur);
  }, [charger]);

  const contacts = donnees?.contacts ?? [];
  const listes = donnees?.listes ?? [];
  const liste = listes.find((l) => l.id === listeId) ?? listes[0];
  const idListe = liste?.id;
  const numerosListe = liste ? liste.contacts.map((c) => c.numero) : [];
  // Sélection en cours limitée aux numéros encore présents dans la liste.
  const coches = new Set(selection ? numerosListe.filter((n) => selection.has(n)) : numerosListe);
  const ciblesListe: Cible[] = liste
    ? liste.contacts.flatMap((c, i) =>
        coches.has(c.numero) ? [{ numero: c.numero, ...decouperNom(c.nom), rang: i + 1 }] : []
      )
    : [];
  const dejaServis =
    (servis && servis.listeId === idListe && servis.parMessage.get(cleMessage(message))) || new Set<string>();
  const nbDestinataires = choix === "contacts" ? contacts.length : choix === "liste" ? ciblesListe.length : 1;

  useEffect(() => {
    if (choix !== "liste" || !idListe) return;
    let actif = true;
    api<{ envois: { telephone: string; message: string }[] }>(`/api/admin/sms/listes/${idListe}/envois`)
      .then(({ envois }) => {
        if (!actif) return;
        const parMessage = new Map<string, Set<string>>();
        for (const { telephone, message: texte } of envois) {
          const cle = cleMessage(texte);
          if (!parMessage.has(cle)) parMessage.set(cle, new Set());
          parMessage.get(cle)!.add(telephone);
        }
        setServis({ listeId: idListe, parMessage });
      })
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [choix, idListe, versionEnvois]);

  // Envoi progressif : blocs de N SMS, un bloc toutes les X minutes.
  const tailleBloc =
    taille === "autre" ? Math.max(1, Math.min(1000, Math.floor(Number(tailleAutre) || 0))) : Number(taille);
  const plan = (() => {
    if (!tailleBloc || nbDestinataires <= tailleBloc) return { taille: 0, intervalle: 0, texte: "Envoi en une seule fois." };
    const blocs = Math.ceil(nbDestinataires / tailleBloc);
    const dernier = nbDestinataires - (blocs - 1) * tailleBloc;
    return {
      taille: tailleBloc,
      intervalle,
      texte: `${blocs} blocs de ${tailleBloc} SMS${dernier !== tailleBloc ? ` (dernier bloc : ${dernier})` : ""}, un bloc toutes les ${duree(intervalle)} : dernier départ dans ${duree((blocs - 1) * intervalle)}.`,
    };
  })();

  // Personnalisation : aperçu du premier destinataire et décompte sur le SMS le plus long.
  const personnalise = contientVariables(message);
  const cibles: Cible[] | null =
    choix === "contacts" ? contacts.map((c, i) => ({ ...c, rang: i + 1 })) : choix === "liste" ? ciblesListe : null;
  const plusLong =
    personnalise && cibles?.length
      ? cibles.map((c) => personnaliser(message, c)).reduce((a, b) => (b.length > a.length ? b : a))
      : message;
  const sansNom = cibles ? cibles.filter((c) => !c.prenom && !c.nom) : [];

  function insererVariable(variable: string) {
    const zone = zoneMessage.current;
    if (!zone) return;
    const { selectionStart: debut, selectionEnd: fin, value } = zone;
    if (value.length - (fin - debut) + variable.length > LIMITE_SMS) return;
    curseur.current = debut + variable.length;
    setMessage(value.slice(0, debut) + variable + value.slice(fin));
  }

  // Après l'insertion d'une variable, le curseur se place juste après elle.
  useLayoutEffect(() => {
    const zone = zoneMessage.current;
    if (zone && curseur.current !== null) {
      zone.focus();
      zone.setSelectionRange(curseur.current, curseur.current);
      curseur.current = null;
    }
  }, [message]);

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const corps: Record<string, unknown> = { destinataire: choix, message };
    if (choix === "numero") corps.numero = numero;
    if (choix === "contacts" && !contacts.length) {
      setStatut({ texte: "Aucune personne n’a laissé de numéro valide.", erreur: true });
      return;
    }
    let avertissement = `\nDestinataires n° 1 à ${nbDestinataires}.`;
    if (choix === "liste") {
      if (!liste) {
        setStatut({ texte: "Créez d’abord une liste de diffusion.", erreur: true });
        return;
      }
      if (!ciblesListe.length) {
        setStatut({ texte: "Sélectionnez au moins un destinataire.", erreur: true });
        return;
      }
      Object.assign(corps, { liste: liste.id, numeros: ciblesListe.map((c) => c.numero) });
      avertissement = `\nListe « ${liste.nom} », destinataires n° ${plages(ciblesListe.map((c) => c.rang))}.`;
      const deuxFois = ciblesListe.filter((c) => dejaServis.has(c.numero));
      if (deuxFois.length) {
        avertissement += `\n\n⚠ ATTENTION : ${nombre.format(deuxFois.length)} de ces destinataires ont déjà reçu ou vont recevoir ce message (n° ${plages(deuxFois.map((c) => c.rang))}). Ils le recevront une deuxième fois.`;
      }
    }
    if (plan.taille) Object.assign(corps, { taille: plan.taille, intervalle: plan.intervalle });
    const n = nbDestinataires;
    if (
      (n > 1 || avertissement.includes("⚠")) &&
      !window.confirm(`Envoyer ce SMS à ${s(n, "numéro")} ?\n${plan.texte}${avertissement}`)
    )
      return;
    setEnvoiEnCours(true);
    setStatut({ texte: "Programmation…", erreur: false });
    try {
      const resultat = await api<{ total: number; blocs: number }>("/api/admin/sms", { method: "POST", body: corps });
      setStatut({
        texte: `${s(resultat.total, "SMS programmé", "SMS programmés")}${resultat.blocs > 1 ? ` en ${resultat.blocs} blocs` : ""}. Suivez l’envoi dans l’historique ci-dessous (mis à jour toutes les 10 s).`,
        erreur: false,
      });
      setMessage("");
      setVersionEnvois((v) => v + 1);
      void charger();
    } catch (err) {
      setStatut({ texte: err instanceof Error ? err.message : "Échec de l’envoi.", erreur: true });
    } finally {
      setEnvoiEnCours(false);
    }
  }

  const passerelle = donnees?.passerelle;

  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Envoi de SMS</h2>
          <p className="text-sm text-zinc-500">Envoyés par la carte SIM du téléphone Android qui sert de passerelle.</p>
        </div>
        {passerelle && <EtatPasserelle passerelle={passerelle} />}
      </div>
      {erreurChargement && <p className="text-sm text-red-700">{erreurChargement}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form onSubmit={envoyer} className="grid min-w-0 gap-4 rounded-lg border border-zinc-200 bg-white p-5">
          <h3 className="text-base font-semibold text-zinc-900">Nouveau SMS</h3>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium text-zinc-700">Destinataire</legend>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input type="radio" name="destinataire" checked={choix === "numero"} onChange={() => setChoix("numero")} />
              Un numéro
            </label>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input type="radio" name="destinataire" checked={choix === "liste"} onChange={() => setChoix("liste")} />
              Une liste de diffusion{donnees ? ` (${nombre.format(listes.length)})` : ""}
            </label>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input type="radio" name="destinataire" checked={choix === "contacts"} onChange={() => setChoix("contacts")} />
              Personnes ayant laissé leur numéro{donnees ? ` (${nombre.format(contacts.length)})` : ""}
            </label>
            {choix === "contacts" && (
              <p className="text-xs text-zinc-500">
                Responsables d’association et personnes inscrites (dossiers refusés exclus), chaque numéro une seule fois,
                numérotés de 1 à {nombre.format(contacts.length)} par date de dépôt.
              </p>
            )}
          </fieldset>

          {choix === "liste" && donnees && (
            <ChoixListe
              key={liste?.id ?? 0}
              listes={listes}
              liste={liste}
              choisirListe={(id) => {
                setListeId(id);
                setSelection(null);
              }}
              selection={coches}
              setSelection={setSelection}
              dejaServis={dejaServis}
              messageEcrit={Boolean(message.trim())}
            />
          )}

          {choix === "numero" && (
            <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700 sm:max-w-xs">
              Numéro
              <input
                type="tel"
                className="input"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                placeholder="034 12 345 67"
                autoComplete="off"
                required
              />
            </label>
          )}

          <div className="grid gap-2">
            <label htmlFor="sms-message" className="text-sm font-medium text-zinc-700">
              Message
            </label>
            <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
              <span>Personnaliser avec :</span>
              {VARIABLES.map(([variable, libelle, titre]) => (
                <button
                  key={variable}
                  type="button"
                  title={titre}
                  onClick={() => insererVariable(variable)}
                  className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  {libelle}
                </button>
              ))}
            </div>
            <textarea
              id="sms-message"
              ref={zoneMessage}
              className="input"
              rows={5}
              maxLength={LIMITE_SMS}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Manao ahoana {prenom}, ..."
            />
            <p className="text-xs text-zinc-500">
              {personnalise && cibles?.length ? `Le plus long : ${decompteSms(plusLong)}` : decompteSms(message)}
            </p>
            {personnalise && (
              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm">
                <p className="text-xs font-medium text-zinc-500">
                  {cibles?.length
                    ? `Aperçu pour le n° ${cibles[0].rang} · ${nomAffiche(cibles[0]) || numeroLocal(cibles[0].numero)}${
                        cibles.length > 1
                          ? ` (et ${s(cibles.length - 1, "autre")}, chacun avec son nom)`
                          : ""
                      }`
                    : "Aperçu"}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-zinc-900">{personnaliser(message, cibles?.[0])}</p>
                {!cibles && (
                  <p className="mt-2 text-xs text-amber-800">
                    Ce destinataire n’a pas de nom enregistré : les variables seront retirées du message.
                  </p>
                )}
                {cibles && sansNom.length > 0 && (
                  <p className="mt-2 text-xs text-amber-800">
                    {s(sansNom.length, "destinataire")} sans nom (n° {plages(sansNom.map((c) => c.rang))}) : les variables
                    seront retirées de leur message.
                  </p>
                )}
              </div>
            )}
          </div>

          {nbDestinataires > 1 && (
            <fieldset className="grid gap-3 rounded-md border border-zinc-200 p-4">
              <legend className="px-1 text-sm font-medium text-zinc-700">Envoi progressif</legend>
              <div className="flex flex-wrap gap-4">
                <label className="flex flex-col gap-1 text-sm text-zinc-700">
                  Taille des blocs
                  <select className="input" value={taille} onChange={(e) => setTaille(e.target.value)}>
                    <option value="0">Tout en une fois</option>
                    {TAILLES.map((t) => (
                      <option key={t} value={t}>
                        {t} SMS par bloc
                      </option>
                    ))}
                    <option value="autre">Autre…</option>
                  </select>
                </label>
                {taille === "autre" && (
                  <label className="flex flex-col gap-1 text-sm text-zinc-700">
                    SMS par bloc
                    <input
                      type="number"
                      className="input w-28"
                      min={1}
                      max={1000}
                      step={1}
                      value={tailleAutre}
                      onChange={(e) => setTailleAutre(e.target.value)}
                    />
                  </label>
                )}
                <label className="flex flex-col gap-1 text-sm text-zinc-700">
                  Intervalle entre deux blocs
                  <select className="input" value={intervalle} onChange={(e) => setIntervalle(Number(e.target.value))}>
                    {INTERVALLES.map(([valeur, libelle]) => (
                      <option key={valeur} value={valeur}>
                        {libelle}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="text-xs text-zinc-500">
                {s(nbDestinataires, "destinataire")} : {plan.texte}
              </p>
            </fieldset>
          )}

          <div>
            <button
              type="submit"
              disabled={envoiEnCours}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {envoiEnCours ? "Programmation…" : "Envoyer"}
            </button>
          </div>
          {statut && (
            <p role="status" className={`text-sm ${statut.erreur ? "text-red-700" : "text-green-700"}`}>
              {statut.texte}
            </p>
          )}
        </form>
        <ListesDiffusion listes={listes} recharger={charger} />
      </div>

      <section className="rounded-lg border border-zinc-200 bg-white p-5">
        <h3 className="text-base font-semibold text-zinc-900">Historique des envois</h3>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600">
          <span>🟢 Envoyé</span>
          <span>🟡 En attente</span>
          <span>🔴 Échec d’envoi</span>
          <span>⚫ Téléphone éteint ou indisponible (selon l’opérateur)</span>
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-500">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Destinataires</th>
                <th className="px-3 py-2">Message</th>
                <th className="px-3 py-2">État</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {donnees?.lots.map((lot) => <LigneLot key={lot.lot} lot={lot} recharger={charger} />)}
              {donnees && donnees.lots.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-8 text-center text-zinc-500">
                    Aucun SMS envoyé.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function EtatPasserelle({ passerelle }: { passerelle: Passerelle }) {
  const texte = !passerelle.configuree
    ? "Passerelle non configurée (SMS_GATEWAY_SECRET)"
    : !passerelle.dernierContact
      ? "Téléphone passerelle : aucun contact pour le moment"
      : `Téléphone passerelle ${passerelle.connectee ? "connecté" : "hors ligne"} · dernier contact ${dateHeure.format(new Date(passerelle.dernierContact))}${passerelle.version ? ` · application ${passerelle.version}` : ""}`;
  // Carte SIM d'envoi indisponible : l'application suspend les envois (sans changer de carte SIM).
  const simEnPanne = passerelle.connectee && passerelle.simOk === false;
  return (
    <div className="flex flex-col items-end gap-1">
      <p
        className={`rounded-full border px-3 py-1 text-xs font-medium ${
          simEnPanne
            ? COULEURS.fail
            : passerelle.connectee
              ? COULEURS.ok
              : passerelle.configuree
                ? COULEURS.wait
                : COULEURS.fail
        }`}
      >
        {texte}
      </p>
      {simEnPanne && (
        <p role="alert" className={`max-w-md rounded-md border px-3 py-1.5 text-xs font-semibold ${COULEURS.fail}`}>
          🔴 Envois suspendus : {passerelle.simDetail || "carte SIM d’envoi indisponible"}. Les SMS restent en
          attente et partiront dès que la carte SIM sera de nouveau disponible.
        </p>
      )}
    </div>
  );
}

function LigneLot({ lot, recharger }: { lot: LotSms; recharger: () => Promise<void> }) {
  const [ouvert, setOuvert] = useState(false);
  const restants = lot.en_attente + lot.suspendus;
  const etats: [string, string, Genre][] = [];
  if (lot.envoyes) etats.push(["🟢", s(lot.envoyes, "envoyé"), "ok"]);
  if (lot.en_attente) etats.push(["🟡", `${nombre.format(lot.en_attente)} en attente`, "wait"]);
  if (lot.suspendus) etats.push(["🟡", s(lot.suspendus, "suspendu"), "wait"]);
  if (lot.echecs) etats.push(["🔴", s(lot.echecs, "échec"), "fail"]);
  if (lot.indisponibles) etats.push(["⚫", s(lot.indisponibles, "indisponible"), "off"]);
  if (lot.annules) etats.push(["⚪", s(lot.annules, "annulé"), "cancel"]);

  return (
    <>
      <tr className="align-top">
        <td className="whitespace-nowrap px-3 py-2">{dateHeure.format(new Date(lot.cree_le))}</td>
        <td className="px-3 py-2">
          {lot.telephone ? (
            numeroLocal(lot.telephone)
          ) : (
            <>
              {nombre.format(lot.total)} destinataires (n° {lot.rangs ? plages(lot.rangs) : `${lot.premier} à ${lot.dernier}`})
              {lot.blocs > 1 ? ` · ${lot.blocs} blocs` : ""}
              {lot.liste && <small className="block text-xs text-zinc-500">Liste « {lot.liste} »</small>}
              <br />
              <small className="text-zinc-500">
                {s(lot.traites, "envoyé")} · {s(restants, "restant")}
              </small>
            </>
          )}
          <br />
          <button type="button" onClick={() => setOuvert(!ouvert)} className="text-xs font-medium text-zinc-700 underline">
            {ouvert ? "Masquer le détail" : "Détail par bloc"}
          </button>
        </td>
        <td className="max-w-md whitespace-pre-wrap px-3 py-2 text-zinc-800">
          {lot.message}
          {lot.personnalise && (
            <small className="mt-1 block text-xs text-zinc-500">personnalisé pour chaque destinataire</small>
          )}
        </td>
        <td className="px-3 py-2">
          <div className="flex flex-wrap gap-1">
            {etats.map(([icone, texte, genre]) => (
              <Pastille key={texte} icone={icone} texte={texte} genre={genre} />
            ))}
          </div>
        </td>
      </tr>
      {ouvert && (
        <tr>
          <td colSpan={4} className="bg-zinc-50 px-3 py-3">
            <DetailLot lot={lot} recharger={recharger} />
          </td>
        </tr>
      )}
    </>
  );
}

function DetailLot({ lot, recharger }: { lot: LotSms; recharger: () => Promise<void> }) {
  const [sms, setSms] = useState<SmsDuLot[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [blocsOuverts, setBlocsOuverts] = useState<Set<number>>(new Set());

  // Rechargé à chaque rafraîchissement de l'historique (toutes les 10 s).
  useEffect(() => {
    let actif = true;
    api<{ sms: SmsDuLot[] }>(`/api/admin/sms/lots/${lot.lot}`)
      .then((r) => actif && setSms(r.sms))
      .catch((err) => actif && setErreur(err instanceof Error ? err.message : "Chargement impossible."));
    return () => {
      actif = false;
    };
  }, [lot]);

  if (erreur) return <p className="text-sm text-red-700">{erreur}</p>;
  if (!sms) return <p className="text-sm text-zinc-500">Chargement…</p>;

  const blocs = new Map<number, SmsDuLot[]>();
  for (const item of sms) {
    if (!blocs.has(item.bloc)) blocs.set(item.bloc, []);
    blocs.get(item.bloc)!.push(item);
  }
  const distincts = new Set(sms.map((item) => item.telephone)).size;
  // Bilan : total, envoyés (avec leurs numéros d'ordre), restants.
  const faits = sms.filter((item) => item.statut === "envoye" || item.statut === "echec");
  const reste = sms.filter((item) => ["a_envoyer", "en_cours", "suspendu"].includes(item.statut));
  const annules = sms.length - faits.length - reste.length;
  const suspendus = sms.filter((item) => item.statut === "suspendu").length;
  const aEnvoyer = sms.some((item) => item.statut === "a_envoyer");

  async function agir(action: string, question: string) {
    if (!window.confirm(question)) return;
    await api(`/api/admin/sms/lots/${lot.lot}/${action}`, { method: "POST" }).catch(() => {});
    await recharger();
  }

  const bouton = "rounded-md border px-3 py-1 text-xs font-medium";

  return (
    <div className="grid gap-3 text-sm">
      <p className="text-xs text-zinc-600">
        {s(sms.length, "SMS créé", "SMS créés")} pour {s(distincts, "numéro distinct", "numéros distincts")} ·{" "}
        {s(blocs.size, "bloc")} · {sms.length === distincts ? "aucun doublon" : `${sms.length - distincts} doublon(s)`}
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-zinc-700">
        <span>
          <b>{nombre.format(sms.length)}</b> destinataire{sms.length > 1 ? "s" : ""}
        </span>
        <span>
          <b>{nombre.format(faits.length)}</b> déjà envoyé{faits.length > 1 ? "s" : ""}
          {faits.length > 0 && <small className="text-zinc-500"> (n° {plages(faits.map((i) => i.rang))})</small>}
        </span>
        <span>
          <b>{nombre.format(reste.length)}</b> restant{reste.length > 1 ? "s" : ""} à envoyer
          {reste.length > 0 && <small className="text-zinc-500"> (n° {plages(reste.map((i) => i.rang))})</small>}
        </span>
        {annules > 0 && (
          <span>
            <b>{nombre.format(annules)}</b> annulé{annules > 1 ? "s" : ""}
          </span>
        )}
      </div>
      {(aEnvoyer || suspendus > 0) && (
        <div className="flex flex-wrap gap-2">
          {aEnvoyer && (
            <button
              type="button"
              className={`${bouton} border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100`}
              onClick={() =>
                agir(
                  "suspendre",
                  "Suspendre les SMS qui ne sont pas encore partis ? Vous pourrez reprendre l’envoi plus tard, sans doublon ni oubli."
                )
              }
            >
              Suspendre l’envoi
            </button>
          )}
          {suspendus > 0 && (
            <button
              type="button"
              className={`${bouton} border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-700`}
              onClick={() =>
                agir(
                  "reprendre",
                  `Reprendre l’envoi des ${s(suspendus, "SMS suspendu", "SMS suspendus")} ? Le prochain bloc part tout de suite, les suivants gardent leur intervalle.`
                )
              }
            >
              Reprendre l’envoi
            </button>
          )}
          <button
            type="button"
            className={`${bouton} border-red-300 bg-white text-red-700 hover:bg-red-50`}
            onClick={() =>
              agir("annuler", "Annuler définitivement les SMS non partis ? Ils ne pourront plus être repris.")
            }
          >
            Annuler définitivement
          </button>
        </div>
      )}
      {[...blocs].map(([bloc, items]) => {
        const compte = new Map<string, number>();
        for (const item of items) {
          const [icone, , genre] = etatSms(item);
          compte.set(`${icone}|${genre}`, (compte.get(`${icone}|${genre}`) ?? 0) + 1);
        }
        const depart = items[0].envoi_apres ? ` · départ ${heure.format(new Date(items[0].envoi_apres))}` : "";
        return (
          <details
            key={bloc}
            open={blocs.size === 1 || blocsOuverts.has(bloc)}
            onToggle={(e) => {
              const ouvert = e.currentTarget.open;
              setBlocsOuverts((avant) => {
                const suivant = new Set(avant);
                if (ouvert) suivant.add(bloc);
                else suivant.delete(bloc);
                return suivant;
              });
            }}
            className="rounded-md border border-zinc-200 bg-white"
          >
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2">
              <strong>Bloc {bloc}</strong>
              <span className="text-zinc-600">
                · n° {plages(items.map((i) => i.rang))} · {items.length} SMS{depart}
              </span>
              {[...compte].map(([cle, total]) => {
                const [icone, genre] = cle.split("|") as [string, Genre];
                return <Pastille key={cle} icone={icone} texte={String(total)} genre={genre} />;
              })}
            </summary>
            <ul className="divide-y divide-zinc-100 border-t border-zinc-100">
              {items.map((item) => {
                const [icone, libelle, genre] = etatSms(item);
                const nom = nomAffiche(item);
                return (
                  <li key={item.id} className="flex flex-wrap items-start gap-3 px-3 py-2">
                    <span className="w-10 shrink-0 text-right font-mono text-xs text-zinc-500">{item.rang}</span>
                    <span className="min-w-0 flex-1">
                      {nom || numeroLocal(item.telephone)}
                      {nom && <small className="ml-2 text-zinc-500">{numeroLocal(item.telephone)}</small>}
                      {item.message && <small className="block text-xs text-zinc-500">« {item.message} »</small>}
                    </span>
                    <Pastille icone={icone} texte={libelle} genre={genre} />
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
