"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Etape =
  | { nom: "mdp" }
  | { nom: "code"; methode: "totp" | "email"; email?: string }
  | { nom: "inscription"; email?: string }
  | { nom: "totp_nouveau"; secret: string; qr: string };

async function appeler(url: string, corps?: unknown) {
  const reponse = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  const json = await reponse.json().catch(() => null);
  return { ok: reponse.ok, statut: reponse.status, json };
}

const champCode = {
  inputMode: "numeric" as const,
  autoComplete: "one-time-code",
  pattern: "[0-9 ]{6,7}",
  maxLength: 7,
  placeholder: "123456",
};

export default function FormulaireConnexionCms() {
  const router = useRouter();
  const [etape, setEtape] = useState<Etape>({ nom: "mdp" });
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  function recommencer(message?: string) {
    setEtape({ nom: "mdp" });
    setMotDePasse("");
    setCode("");
    setInfo(null);
    setErreur(message ?? null);
  }

  async function executer(travail: () => Promise<void>) {
    setEnCours(true);
    setErreur(null);
    try {
      await travail();
    } catch {
      setErreur("Connexion impossible (problème de réseau).");
    } finally {
      setEnCours(false);
    }
  }

  const envoyerMotDePasse = (e: React.FormEvent) => {
    e.preventDefault();
    void executer(async () => {
      const r = await appeler("/api/cms/connexion", { identifiant, motDePasse });
      if (!r.ok) return setErreur(r.json?.erreur ?? "Connexion impossible.");
      setMotDePasse("");
      setCode("");
      if (r.json.etape === "inscription") {
        setEtape({ nom: "inscription", email: r.json.email });
        setInfo(`Première connexion : un code a été envoyé à ${r.json.email}.`);
      } else {
        setEtape({ nom: "code", methode: "totp" });
        setInfo(null);
      }
    });
  };

  const envoyerCode = (e: React.FormEvent) => {
    e.preventDefault();
    const methode = etape.nom === "code" ? etape.methode : etape.nom === "inscription" ? "email" : "totp";
    void executer(async () => {
      const r = await appeler("/api/cms/connexion/verifier", { code, methode });
      if (r.statut === 401 && /expirée/.test(r.json?.erreur ?? "")) return recommencer(r.json.erreur);
      if (!r.ok) return setErreur(r.json?.erreur ?? "Code refusé.");
      setCode("");
      if (r.json?.etape === "totp_nouveau") {
        setEtape({ nom: "totp_nouveau", secret: r.json.secret, qr: r.json.qr });
        setInfo(null);
        return;
      }
      router.push("/cms");
      router.refresh();
    });
  };

  const demanderCodeEmail = () =>
    void executer(async () => {
      const r = await appeler("/api/cms/connexion/code-email");
      if (r.statut === 401) return recommencer(r.json?.erreur);
      if (!r.ok) return setErreur(r.json?.erreur ?? "Envoi impossible.");
      setCode("");
      if (etape.nom === "code") setEtape({ nom: "code", methode: "email", email: r.json.email });
      setInfo(`Code envoyé à ${r.json.email} (valable 10 minutes).`);
    });

  const messages = (
    <>
      {info && <p className="rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-900">{info}</p>}
      {erreur && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {erreur}
        </p>
      )}
    </>
  );

  const bouton = (texte: string) => (
    <button
      type="submit"
      disabled={enCours}
      className="rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
    >
      {enCours ? "Vérification..." : texte}
    </button>
  );

  if (etape.nom === "mdp") {
    return (
      <form onSubmit={envoyerMotDePasse} className="mt-5 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-700">Identifiant</span>
          <input className="input" autoComplete="username" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-700">Mot de passe</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            required
          />
        </label>
        {messages}
        {bouton("Continuer")}
      </form>
    );
  }

  if (etape.nom === "totp_nouveau") {
    return (
      <form onSubmit={envoyerCode} className="mt-5 flex flex-col gap-4">
        <div className="text-sm text-zinc-700">
          <p className="font-medium text-zinc-900">Configurer l&apos;application d&apos;authentification</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Ouvrez Google Authenticator (ou Microsoft Authenticator, Aegis…) sur votre téléphone.</li>
            <li>Ajoutez un compte en scannant ce QR code.</li>
            <li>Saisissez le code à 6 chiffres affiché par l&apos;application.</li>
          </ol>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- image générée (data URL) */}
        <img src={etape.qr} alt="QR code de configuration" width={220} height={220} className="mx-auto rounded-lg" />
        <p className="text-center text-xs text-zinc-500">
          Sans appareil photo, saisissez la clé :<br />
          <code className="select-all font-mono text-sm text-zinc-900">{etape.secret}</code>
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-700">Code de l&apos;application</span>
          <input className="input text-center tracking-[0.3em]" {...champCode} value={code} onChange={(e) => setCode(e.target.value)} required autoFocus />
        </label>
        {messages}
        {bouton("Activer et se connecter")}
      </form>
    );
  }

  const parEmail = etape.nom === "inscription" || etape.methode === "email";
  return (
    <form onSubmit={envoyerCode} className="mt-5 flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-700">
          {parEmail ? "Code reçu par e-mail" : "Code de l'application d'authentification"}
        </span>
        <input
          key={parEmail ? "email" : "totp"}
          className="input text-center tracking-[0.3em]"
          {...champCode}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
          autoFocus
        />
      </label>
      {messages}
      {bouton(etape.nom === "inscription" ? "Continuer" : "Se connecter")}
      <div className="flex flex-col gap-2 border-t border-zinc-100 pt-4 text-sm">
        {etape.nom === "code" && etape.methode === "email" ? (
          <button type="button" className="text-left font-medium text-zinc-900 underline" onClick={() => setEtape({ nom: "code", methode: "totp" })}>
            Utiliser l&apos;application d&apos;authentification
          </button>
        ) : null}
        <button type="button" disabled={enCours} className="text-left font-medium text-zinc-900 underline disabled:opacity-50" onClick={demanderCodeEmail}>
          {parEmail ? "Renvoyer un code par e-mail" : "Pas de téléphone ? Recevoir un code par e-mail"}
        </button>
        <button type="button" className="text-left text-zinc-500 underline" onClick={() => recommencer()}>
          Recommencer
        </button>
      </div>
    </form>
  );
}
