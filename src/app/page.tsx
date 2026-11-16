import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import PublicShell from "@/components/PublicShell";

/** Délai et décalage d'une entrée de la chorégraphie d'ouverture (DESIGN.md, « Mouvement »). */
const entree = (d: number, y: number) => ({ "--d": `${d}ms`, "--y": `${y}px` }) as CSSProperties;

const Fleche = () => (
  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M6.5 3.5 12 9l-5.5 5.5" />
  </svg>
);

/** Rubriques, en grandes lignes d'index (jamais en cartes identiques). */
const RUBRIQUES = [
  { href: "/birao", nom: "Birao Nasionaly" },
  { href: "/galerie", nom: "Sary" },
  { href: "/radio", nom: "Podcast VFM" },
  { href: "/sondages", nom: "Manehoa hevitra" },
  { href: "/telechargement", nom: "Téléchargement", precision: "PDF · PPT · PPTX" },
];

/**
 * Accueil du VFM 105 (adhésion des associations et des personnes), textes du
 * lot I (16 octobre 2026) dans le style « Écharpe » : l'écharpe tricolore des
 * élus VFM traverse la page et découpe la photo.
 */
export default function Accueil() {
  return (
    <PublicShell sansCarte>
      <section className="ech-une">
        <div className="ech-panneau">
          <p className="ech-badge ech-fondu">
            <i aria-hidden="true">
              <b />
              <b />
              <b />
            </i>
            Fametrahana Dosie
          </p>
          {/* Trait d'union insécable : jamais « Dosie- / nao » */}
          <h1 className="ech-titre ech-entree" style={entree(90, 20)}>
            Apetraho ny Dosie&#8209;nao eo amin&apos;ny VFM.
          </h1>
          <p className="ech-chapo ech-entree" style={entree(200, 12)}>
            Misokatra ho an&apos;ny fikambanana rehetra manerana ireo distrika 120 eto Madagasikara.
          </p>
          <div className="ech-choix ech-entree" style={entree(280, 8)}>
            <h2>Iza no ametrahana ny dosie ?</h2>
            <Link className="ech-option" href="/deposer">
              <span>
                <span className="ech-t">Fikambanana</span>
                <span className="ech-s">Dosien&apos;ny fikambanana iray</span>
              </span>
              <span className="ech-rond" aria-hidden="true">
                <Fleche />
              </span>
            </Link>
            <Link className="ech-option" href="/deposer/olona">
              <span>
                <span className="ech-t">Olona tsirairay</span>
                <span className="ech-s">Dosie manokana ho an&apos;ny olona iray</span>
              </span>
              <span className="ech-rond" aria-hidden="true">
                <Fleche />
              </span>
            </Link>
          </div>
        </div>
        <figure className="ech-photo">
          <div className="ech-photo-inner">
            <Image
              src="/images/accueil-plein-air.jpg"
              alt=""
              fill
              priority
              sizes="(max-width: 820px) 100vw, 55vw"
            />
          </div>
        </figure>
        <div className="ech-echarpe" aria-hidden="true" />
      </section>

      <section className="ech-chiffres" aria-label="VFM 105 eto Madagasikara">
        <p>
          <b>120</b>
          <span>Distrika</span>
        </p>
        <p>
          <b>24</b>
          <span>Faritra</span>
        </p>
      </section>

      <nav className="ech-index" aria-label="Rubriques">
        <ul>
          {RUBRIQUES.map((r) => (
            <li key={r.href}>
              <Link href={r.href}>
                <span className="ech-n">{r.nom}</span>
                {r.precision && <span className="ech-m">{r.precision}</span>}
              </Link>
            </li>
          ))}
        </ul>
        <figure className="ech-biais">
          <Image src="/images/accueil-rassemblement.jpg" alt="" fill sizes="(max-width: 820px) 100vw, 40vw" />
        </figure>
      </nav>
    </PublicShell>
  );
}
