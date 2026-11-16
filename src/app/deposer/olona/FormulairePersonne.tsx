"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Champ, Ligne, Section } from "@/components/DepotWizard";
import { IconDoc, IconGear, IconLock, IconMail, IconPaperclip, IconPhone, IconSend, IconUpload } from "@/components/icons";
import PublicShell from "@/components/PublicShell";
import { DISTRICTS_PAR_REGION } from "@/lib/districts";
import { dateNaissanceValide } from "@/lib/personnes-modele";
import type { PieceJointe } from "@/lib/types";
import { validateTelephoneMadagascar } from "@/lib/validation";

interface Formulaire {
  nom: string;
  prenom: string;
  dateNaissance: string;
  district: string;
  activite: string;
  descriptionActivite: string;
  projet: string;
  telephone: string;
  email: string;
  cv: PieceJointe | null;
}

const VIDE: Formulaire = {
  nom: "",
  prenom: "",
  dateNaissance: "",
  district: "",
  activite: "",
  descriptionActivite: "",
  projet: "",
  telephone: "",
  email: "",
  cv: null,
};

// Brouillon séparé de celui des associations (vfm105-brouillon).
const CLE_BROUILLON = "vfm-brouillon-olona";

function chargerBrouillon(): Formulaire {
  try {
    const brut = window.localStorage.getItem(CLE_BROUILLON);
    return brut ? { ...VIDE, ...JSON.parse(brut) } : VIDE;
  } catch {
    return VIDE;
  }
}

const dateLisible = (iso: string) => {
  const [a, m, j] = iso.split("-");
  return a && m && j ? `${j}/${m}/${a}` : iso;
};

/** Formulaire des personnes physiques : saisie → famintinana → fandefasana farany. */
export default function FormulairePersonne() {
  const router = useRouter();
  const [etape, setEtape] = useState<"formulaire" | "famintinana">("formulaire");
  // Rendu uniquement dans le navigateur (ChargeurFormulaire) : brouillon lu dès l'initialisation.
  const [form, setForm] = useState<Formulaire>(chargerBrouillon);
  const [erreurs, setErreurs] = useState<string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [envoiCv, setEnvoiCv] = useState(false);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);
  const cle = useRef<string | null>(null);

  // Brouillon enregistré à chaque saisie.
  useEffect(() => {
    try {
      window.localStorage.setItem(CLE_BROUILLON, JSON.stringify(form));
    } catch {
      /* stockage indisponible (navigation privée) : pas de brouillon */
    }
  }, [form]);

  const maj = <K extends keyof Formulaire>(champ: K, valeur: Formulaire[K]) => setForm((f) => ({ ...f, [champ]: valeur }));

  async function envoyerCv(fichier: File | undefined) {
    if (!fichier) return;
    setEnvoiCv(true);
    const donnees = new FormData();
    donnees.append("fichier", fichier);
    try {
      const reponse = await fetch("/api/upload", { method: "POST", body: donnees });
      const json = await reponse.json();
      if (!reponse.ok) setErreurs([json.erreur ?? `Tsy tafiditra ny rakitra ${fichier.name}.`]);
      else maj("cv", json.piece);
    } catch {
      setErreurs([`Tsy tafiditra ny rakitra ${fichier.name}.`]);
    } finally {
      setEnvoiCv(false);
    }
  }

  function verifier(): boolean {
    const p: string[] = [];
    if (!form.nom.trim()) p.push("Soraty ny anaranao.");
    if (!form.prenom.trim()) p.push("Soraty ny fanampin'anaranao.");
    if (!dateNaissanceValide(form.dateNaissance)) p.push("Toa diso ny daty nahaterahana.");
    if (!form.district) p.push("Safidio ny distrika misy anao.");
    if (!form.activite.trim()) p.push("Soraty ny asanao ankehitriny.");
    if (!form.descriptionActivite.trim()) p.push("Hazavao ny asanao.");
    if (!form.projet.trim()) p.push("Hazavao ny tetikasanao manokana.");
    if (!validateTelephoneMadagascar(form.telephone).valide) p.push("Toa diso ny laharana finday.");
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) p.push("Toa diso ny adiresy mailaka.");
    setErreurs(p);
    if (p.length) window.scrollTo({ top: 0, behavior: "smooth" });
    return p.length === 0;
  }

  async function envoyerDefinitivement() {
    if (envoi) return;
    cle.current ??= crypto.randomUUID();
    setEnvoi(true);
    setErreurEnvoi(null);
    try {
      const reponse = await fetch("/api/personnes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: cle.current,
          nom: form.nom.trim(),
          prenom: form.prenom.trim(),
          dateNaissance: form.dateNaissance,
          district: form.district,
          activite: form.activite.trim(),
          descriptionActivite: form.descriptionActivite.trim(),
          projet: form.projet.trim(),
          telephone: form.telephone.trim(),
          email: form.email.trim() || undefined,
          cv: form.cv ?? undefined,
        }),
      });
      const json = await reponse.json();
      if (!reponse.ok) {
        setErreurEnvoi(json.erreur ?? "Tsy lasa ny dosie-nao. Andramo indray azafady.");
        setEnvoi(false);
        return;
      }
      window.localStorage.removeItem(CLE_BROUILLON);
      // Le code secret dans l'adresse réserve le nom et l'e-mail au seul déposant.
      router.push(`/confirmation/olona/${json.dossier.reference}?c=${encodeURIComponent(json.dossier.qrJeton)}`);
    } catch {
      setErreurEnvoi("Tsy lasa ny dosie-nao. Andramo indray azafady.");
      setEnvoi(false);
    }
  }

  if (etape === "famintinana") {
    return (
      <PublicShell cardClassName="max-w-2xl">
        <h1 className="text-xl font-bold text-vfm-marine sm:text-2xl">Famintinana ny dosie-nao</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Hamarino tsara ireo mombamomba ireo alohan&apos;ny handefasana azy farany.
        </p>
        <dl className="mt-6 divide-y divide-vfm-beige-bord rounded-2xl border border-vfm-beige-bord bg-vfm-beige-clair">
          <Ligne label="Anarana">{form.nom}</Ligne>
          <Ligne label="Fanampin'anarana">{form.prenom}</Ligne>
          <Ligne label="Daty nahaterahana">{dateLisible(form.dateNaissance)}</Ligne>
          <Ligne label="Distrika">{form.district}</Ligne>
          <Ligne label="Asa ankehitriny">{form.activite}</Ligne>
          <Ligne label="Fanazavana momba ny asa">
            <span className="whitespace-pre-wrap">{form.descriptionActivite}</span>
          </Ligne>
          <Ligne label="Tetikasa manokana">
            <span className="whitespace-pre-wrap">{form.projet}</span>
          </Ligne>
          <Ligne label="Finday">{form.telephone}</Ligne>
          {form.email && <Ligne label="Mailaka">{form.email}</Ligne>}
          <Ligne label="CV">{form.cv ? form.cv.nom : "Tsy misy"}</Ligne>
        </dl>

        {erreurEnvoi && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{erreurEnvoi}</p>}

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => setEtape("formulaire")}
            disabled={envoi}
            className="flex-1 rounded-2xl border border-vfm-beige-bord px-4 py-3.5 text-sm font-medium text-zinc-700 hover:bg-vfm-beige-clair disabled:opacity-50"
          >
            Hanova ny mombamomba
          </button>
          <button
            type="button"
            onClick={envoyerDefinitivement}
            disabled={envoi}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-vfm-vert px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-vfm-vert/25 hover:bg-vfm-vert-dark disabled:opacity-50"
          >
            <IconSend className="h-4 w-4" />
            {envoi ? "Eo am-pandefasana..." : "Handefa farany ny dosie-ko"}
          </button>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell cardClassName="max-w-5xl">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="rounded-full bg-vfm-vert/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-vfm-vert-dark">
          Fametrahana Dosie — Olona tsirairay
        </span>
        <h1 className="text-2xl font-bold text-vfm-marine sm:text-3xl">VFM 105</h1>
        <p className="max-w-xl text-sm text-zinc-600 sm:text-base">
          Apetraho ny Dosie-nao manokana eo amin&apos;ny VFM. Tsy maintsy fenoina ireo saha misy marika{" "}
          <span className="text-vfm-rouge">*</span>.
        </p>
      </div>

      {erreurs.length > 0 && (
        <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          <p className="mb-1 font-semibold">Azafady, ahitsio ireto manaraka ireto :</p>
          <ul className="list-inside list-disc space-y-0.5">
            {erreurs.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (verifier()) {
            setEtape("famintinana");
            window.scrollTo({ top: 0 });
          }
        }}
      >
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-6">
            <Section
              numero={1}
              titre="Mombamomba anao"
              sousTitre="Anarana, daty nahaterahana ary distrika"
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5" aria-hidden>
                  <circle cx="12" cy="8" r="4" />
                  <path strokeLinecap="round" d="M4 20v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
                </svg>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Champ label="Anarana" obligatoire>
                  <input className="input" placeholder="Ohatra : RAKOTO" value={form.nom} onChange={(e) => maj("nom", e.target.value)} />
                </Champ>
                <Champ label="Fanampin'anarana" obligatoire>
                  <input className="input" placeholder="Ohatra : Jean" value={form.prenom} onChange={(e) => maj("prenom", e.target.value)} />
                </Champ>
              </div>
              <Champ label="Daty nahaterahana" obligatoire>
                <input
                  className="input"
                  type="date"
                  min="1900-01-01"
                  max={new Date().toISOString().slice(0, 10)}
                  value={form.dateNaissance}
                  onChange={(e) => maj("dateNaissance", e.target.value)}
                />
              </Champ>
              <Champ label="Distrika" obligatoire>
                <select className="input" value={form.district} onChange={(e) => maj("district", e.target.value)}>
                  <option value="" disabled>
                    Safidio ny distrika
                  </option>
                  {DISTRICTS_PAR_REGION.map((r) => (
                    <optgroup key={r.region} label={`Faritra ${r.region}`}>
                      {r.districts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Champ>
            </Section>

            <Section
              numero={2}
              titre="Ny asanao"
              sousTitre="Ny asa ataonao amin'izao fotoana izao"
              icon={<IconGear className="h-5 w-5" />}
            >
              <Champ label="Asa ankehitriny" obligatoire>
                <input
                  className="input"
                  placeholder="Ohatra : Mpamboly, mpampianatra, mpianatra..."
                  value={form.activite}
                  onChange={(e) => maj("activite", e.target.value)}
                />
              </Champ>
              <Champ label="Fanazavana momba ny asanao" obligatoire>
                <textarea
                  className="input"
                  rows={4}
                  placeholder="Hazavao ny asa ataonao, ny toerana, ny traikefanao..."
                  value={form.descriptionActivite}
                  onChange={(e) => maj("descriptionActivite", e.target.value)}
                />
              </Champ>
            </Section>
          </div>

          <div className="flex flex-col gap-6">
            <Section
              numero={3}
              titre="Ny tetikasanao manokana"
              sousTitre="Ny zavatra tianao ho tanterahina"
              icon={<IconDoc className="h-5 w-5" />}
            >
              <Champ label="Tetikasa manokana" obligatoire>
                <textarea
                  className="input"
                  rows={6}
                  placeholder="Soraty eto ny tetikasanao, ny tanjonao ary ny filanao..."
                  value={form.projet}
                  onChange={(e) => maj("projet", e.target.value)}
                />
              </Champ>
            </Section>

            <Section
              numero={4}
              titre="Fifandraisana"
              sousTitre="Raha manome mailaka ianao dia handray mailaka fanamarinana"
              icon={<IconPhone className="h-5 w-5" />}
            >
              <Champ label="Laharana finday" obligatoire>
                <div className="relative">
                  <IconPhone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-vfm-vert" />
                  <input
                    className="input pl-10"
                    inputMode="tel"
                    placeholder="034 00 000 00"
                    value={form.telephone}
                    onChange={(e) => maj("telephone", e.target.value)}
                  />
                </div>
              </Champ>
              <Champ label="Adiresy mailaka">
                <div className="relative">
                  <IconMail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-vfm-vert" />
                  <input
                    className="input pl-10"
                    type="email"
                    placeholder="ohatra@email.com"
                    value={form.email}
                    onChange={(e) => maj("email", e.target.value)}
                  />
                </div>
              </Champ>
            </Section>

            <Section
              numero={5}
              titre="CV"
              sousTitre="Ny momba ny fianaranao sy ny traikefanao (tsy voatery)"
              icon={<IconPaperclip className="h-5 w-5" />}
            >
              {form.cv ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-vfm-beige-bord bg-white px-3 py-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <IconPaperclip className="h-4 w-4 shrink-0 text-vfm-vert" />
                    <span className="truncate">{form.cv.nom}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => maj("cv", null)}
                    className="shrink-0 text-xs font-medium text-zinc-500 hover:text-vfm-rouge"
                  >
                    Esory
                  </button>
                </div>
              ) : (
                <label className="group flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-vfm-beige-bord bg-white px-4 py-7 text-center transition-colors hover:border-vfm-vert hover:bg-vfm-vert/5">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-vfm-vert/10 text-vfm-vert transition-transform group-hover:scale-110">
                    <IconUpload className="h-6 w-6" />
                  </span>
                  <span className="text-sm font-medium text-zinc-700">
                    {envoiCv ? "Eo am-pampidirana..." : "Tsindrio eto raha hisafidy ny CV-nao"}
                  </span>
                  <span className="text-xs text-zinc-500">10 Mo farafahabetsany — PDF, Word, JPEG, PNG, WebP.</span>
                  <input
                    type="file"
                    disabled={envoiCv}
                    onChange={(e) => {
                      envoyerCv(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                </label>
              )}
            </Section>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-md">
          <button
            type="submit"
            disabled={envoiCv}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-vfm-vert px-6 py-4 text-base font-semibold text-white shadow-lg shadow-vfm-vert/25 transition-all hover:-translate-y-0.5 hover:bg-vfm-vert-dark hover:shadow-xl disabled:opacity-50"
          >
            <IconSend className="h-5 w-5" />
            Hamarino ny dosie-ko
          </button>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-zinc-500">
            <IconLock className="h-3.5 w-3.5" />
            Voaaro tsara ary tazonina ho tsiambaratelo ny mombamomba anao.
          </p>
        </div>
      </form>
    </PublicShell>
  );
}
