import Link from "next/link";
import {
  aujourdhuiMadagascar,
  periodePrecedente,
  tableauFrequentation,
  type Periode,
  type TableauFrequentation,
} from "@/lib/frequentation";

const nombre = new Intl.NumberFormat("fr-FR");
const dateLongue = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const moisCourt = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });

const PERIODES: { cle: string; libelle: string }[] = [
  { cle: "aujourdhui", libelle: "Aujourd'hui" },
  { cle: "hier", libelle: "Hier" },
  { cle: "7j", libelle: "7 derniers jours" },
  { cle: "30j", libelle: "30 derniers jours" },
  { cle: "mois", libelle: "Mois en cours" },
  { cle: "mois-precedent", libelle: "Mois précédent" },
  { cle: "annee", libelle: "Année en cours" },
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const decaler = (date: string, n: number) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);

/** Période choisie : prédéfinie (`periode`) ou personnalisée (`du`, `au`). 30 derniers jours par défaut. */
function choisirPeriode(cle?: string, du?: string, au?: string): { periode: Periode; cle: string } {
  const auj = aujourdhuiMadagascar();
  if (du && au && DATE.test(du) && DATE.test(au) && !isNaN(Date.parse(du)) && !isNaN(Date.parse(au))) {
    const [debut, fin] = du <= au ? [du, au] : [au, du];
    // Au plus 5 ans d'un coup.
    return { periode: { du: debut < decaler(fin, -1830) ? decaler(fin, -1830) : debut, au: fin }, cle: "perso" };
  }
  switch (cle) {
    case "aujourdhui":
      return { periode: { du: auj, au: auj }, cle };
    case "hier":
      return { periode: { du: decaler(auj, -1), au: decaler(auj, -1) }, cle };
    case "7j":
      return { periode: { du: decaler(auj, -6), au: auj }, cle };
    case "mois":
      return { periode: { du: `${auj.slice(0, 7)}-01`, au: auj }, cle };
    case "mois-precedent": {
      const fin = decaler(`${auj.slice(0, 7)}-01`, -1);
      return { periode: { du: `${fin.slice(0, 7)}-01`, au: fin }, cle };
    }
    case "annee":
      return { periode: { du: `${auj.slice(0, 4)}-01-01`, au: auj }, cle };
    default:
      return { periode: { du: decaler(auj, -29), au: auj }, cle: "30j" };
  }
}

const libelleDate = (d: string) => dateLongue.format(new Date(`${d}T00:00:00Z`));

export default async function VisiteursVue({ periode: cle, du, au }: { periode?: string; du?: string; au?: string }) {
  const choix = choisirPeriode(cle, du, au);
  const p = choix.periode;
  const t = await tableauFrequentation(p);
  const prec = periodePrecedente(p);

  return (
    <div className="mt-6 flex flex-col gap-6">
      {/* Filtres : périodes prédéfinies, puis période personnalisée */}
      <div className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4">
        <div className="flex flex-wrap gap-2">
          {PERIODES.map((x) => (
            <Link
              key={x.cle}
              href={`/admin?vue=visiteurs&periode=${x.cle}`}
              aria-current={choix.cle === x.cle ? "true" : undefined}
              className={`rounded-full border px-3 py-1 text-sm font-medium ${
                choix.cle === x.cle
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {x.libelle}
            </Link>
          ))}
        </div>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="vue" value="visiteurs" />
          <label className="flex flex-col gap-1 text-sm text-zinc-700">
            Du
            <input className="input" type="date" name="du" defaultValue={p.du} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-zinc-700">
            Au
            <input className="input" type="date" name="au" defaultValue={p.au} required />
          </label>
          <button
            type="submit"
            className={`rounded-md px-4 py-2 text-sm font-medium ${
              choix.cle === "perso" ? "bg-zinc-900 text-white" : "border border-zinc-300 text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            Période personnalisée
          </button>
        </form>
        <p className="text-sm text-zinc-500">
          {p.du === p.au ? `Le ${libelleDate(p.du)}` : `Du ${libelleDate(p.du)} au ${libelleDate(p.au)}`} (heure de
          Madagascar) · comparé à{" "}
          {prec.du === prec.au ? `la veille (${libelleDate(prec.du)})` : `la période précédente (${libelleDate(prec.du)} – ${libelleDate(prec.au)})`}
        </p>
      </div>

      {/* Chiffres clés */}
      <div className="adm-kpis grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tuile titre="Visites" aide="Arrivées sur le site (une par session de navigateur)" valeur={t.totaux.visites} avant={t.precedent.visites} />
        <Tuile titre="Pages vues" aide="Pages publiques affichées" valeur={t.totaux.pages} avant={t.precedent.pages} />
        <Tuile titre="Clics" aide="Liens et boutons cliqués" valeur={t.totaux.clics} avant={t.precedent.clics} />
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-sm text-zinc-500">Pages vues par visite</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-zinc-900">
            {t.totaux.visites ? (t.totaux.pages / t.totaux.visites).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "—"}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Moyenne sur la période</p>
        </div>
      </div>

      {/* Évolution : un graphique par mesure, chacun sa propre échelle */}
      <section className="rounded-lg border border-zinc-200 bg-white p-5">
        <h2 className="text-base font-semibold text-zinc-900">Évolution {t.parMois ? "par mois" : "par jour"}</h2>
        {t.evolution.length === 1 ? (
          <p className="mt-2 text-sm text-zinc-500">Une seule journée : voir les chiffres clés et le détail par page.</p>
        ) : (
          <div className="mt-4 grid gap-6">
            <Barres titre="Visites" donnees={t.evolution} mesure="visites" parMois={t.parMois} />
            <Barres titre="Pages vues" donnees={t.evolution} mesure="pages" parMois={t.parMois} />
            <Barres titre="Clics" donnees={t.evolution} mesure="clics" parMois={t.parMois} />
          </div>
        )}
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-zinc-700 underline">Voir les données en tableau</summary>
          <div className="mt-2 max-h-80 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-zinc-50 text-zinc-500">
                <tr>
                  <th className="px-3 py-1.5">{t.parMois ? "Mois" : "Jour"}</th>
                  <th className="px-3 py-1.5 text-right">Visites</th>
                  <th className="px-3 py-1.5 text-right">Pages vues</th>
                  <th className="px-3 py-1.5 text-right">Clics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 tabular-nums">
                {t.evolution.map((l) => (
                  <tr key={l.date}>
                    <td className="px-3 py-1.5">{etiquette(l.date, t.parMois, true)}</td>
                    <td className="px-3 py-1.5 text-right">{nombre.format(l.visites)}</td>
                    <td className="px-3 py-1.5 text-right">{nombre.format(l.pages)}</td>
                    <td className="px-3 py-1.5 text-right">{nombre.format(l.clics)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <ParPage t={t} />
      <Cibles t={t} />
    </div>
  );
}

function etiquette(date: string, parMois: boolean, longue = false): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (parMois) return longue ? new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(d) : moisCourt.format(d);
  return longue ? dateLongue.format(d) : jourCourt.format(d);
}

function Tuile({ titre, aide, valeur, avant }: { titre: string; aide: string; valeur: number; avant: number }) {
  const ecart = avant ? Math.round(((valeur - avant) / avant) * 100) : null;
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <p className="text-sm text-zinc-500" title={aide}>
        {titre}
      </p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-zinc-900">{nombre.format(valeur)}</p>
      <p className="mt-1 text-xs text-zinc-500">
        {ecart === null
          ? avant === 0 && valeur > 0
            ? "Aucune sur la période précédente"
            : `Période précédente : ${nombre.format(avant)}`
          : `${ecart > 0 ? "▲ +" : ecart < 0 ? "▼ " : ""}${ecart} % (avant : ${nombre.format(avant)})`}
      </p>
    </div>
  );
}

/** Histogramme d'une mesure ; info-bulle native au survol de chaque barre. */
function Barres({
  titre,
  donnees,
  mesure,
  parMois,
}: {
  titre: string;
  donnees: TableauFrequentation["evolution"];
  mesure: "visites" | "pages" | "clics";
  parMois: boolean;
}) {
  const largeur = 720;
  const hauteur = 140;
  const gauche = 36;
  const bas = 22;
  const zone = largeur - gauche;
  const max = Math.max(1, ...donnees.map((d) => d[mesure]));
  // Graduation ronde : 1, 2 ou 5 × 10^n.
  const brut = max / 3;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 5, 10].map((m) => m * puissance).find((v) => v >= brut) ?? brut;
  const haut = Math.max(pas * Math.ceil(max / pas), 1);
  const graduations = Array.from({ length: Math.floor(haut / pas) + 1 }, (_, i) => i * pas).filter((v) => Number.isInteger(v));
  const largeurBarre = zone / donnees.length;
  const barre = Math.max(1, Math.min(28, largeurBarre - 2));
  const marge = 10;
  const y = (v: number) => marge + (hauteur - bas - marge) * (1 - v / haut);
  // Étiquettes de l'axe : au plus ~8.
  const tousLes = Math.ceil(donnees.length / 8);
  const total = donnees.reduce((s, d) => s + d[mesure], 0);

  return (
    <figure>
      <figcaption className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-medium text-zinc-800">{titre}</span>
        <span className="text-xs text-zinc-500">Total : {nombre.format(total)}</span>
      </figcaption>
      <svg viewBox={`0 0 ${largeur} ${hauteur}`} className="h-auto w-full" role="img" aria-label={`${titre} ${parMois ? "par mois" : "par jour"}`}>
        {graduations.map((v) => (
          <g key={v}>
            <line x1={gauche} x2={largeur} y1={y(v)} y2={y(v)} stroke="#e4e4e7" strokeWidth={1} />
            <text x={gauche - 6} y={y(v) + 4} textAnchor="end" fontSize={10} fill="#71717a">
              {nombre.format(v)}
            </text>
          </g>
        ))}
        {donnees.map((d, i) => {
          const v = d[mesure];
          const x = gauche + i * largeurBarre + (largeurBarre - barre) / 2;
          const h = (hauteur - bas) - y(v);
          const r = Math.min(4, barre / 2, h);
          return (
            <g key={d.date}>
              {/* Zone de survol plus large que la barre */}
              <rect x={gauche + i * largeurBarre} y={0} width={largeurBarre} height={hauteur - bas} fill="transparent">
                <title>{`${etiquette(d.date, parMois, true)} : ${nombre.format(v)}`}</title>
              </rect>
              {v > 0 && (
                <path
                  d={`M${x},${hauteur - bas} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + barre - r} Q${x + barre},${y(v)} ${x + barre},${y(v) + r} V${hauteur - bas} Z`}
                  fill="#142b47"
                  pointerEvents="none"
                />
              )}
              {i % tousLes === 0 && (
                <text x={gauche + i * largeurBarre + largeurBarre / 2} y={hauteur - 6} textAnchor="middle" fontSize={10} fill="#71717a">
                  {etiquette(d.date, parMois)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={gauche} x2={largeur} y1={hauteur - bas} y2={hauteur - bas} stroke="#a1a1aa" strokeWidth={1} />
      </svg>
    </figure>
  );
}

function ParPage({ t }: { t: TableauFrequentation }) {
  const totalPages = t.parPage.reduce((s, l) => s + l.pages, 0);
  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-5">
      <h2 className="text-base font-semibold text-zinc-900">Par page</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-zinc-500">
            <tr>
              <th className="px-3 py-2">Page</th>
              <th className="px-3 py-2 text-right">Pages vues</th>
              <th className="px-3 py-2">Part</th>
              <th className="px-3 py-2 text-right">Clics</th>
              <th className="px-3 py-2 text-right" title="Visites commencées sur cette page">
                Entrées
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 tabular-nums">
            {t.parPage.map((l) => {
              const part = totalPages ? l.pages / totalPages : 0;
              return (
                <tr key={l.page}>
                  <td className="px-3 py-2">
                    <span className="text-zinc-900">{l.libelle}</span>
                    <small className="ml-2 text-zinc-500">{l.page}</small>
                  </td>
                  <td className="px-3 py-2 text-right">{nombre.format(l.pages)}</td>
                  <td className="w-40 px-3 py-2">
                    <span className="flex items-center gap-2">
                      <span className="h-2 flex-1 rounded-full bg-zinc-100">
                        <span className="block h-2 rounded-full bg-[#142b47]" style={{ width: `${part * 100}%` }} />
                      </span>
                      <span className="w-10 text-right text-xs text-zinc-600">{Math.round(part * 100)} %</span>
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">{nombre.format(l.clics)}</td>
                  <td className="px-3 py-2 text-right">{nombre.format(l.visites)}</td>
                </tr>
              );
            })}
            {t.parPage.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-zinc-500">
                  Aucune visite sur cette période.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Cibles({ t }: { t: TableauFrequentation }) {
  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-5">
      <h2 className="text-base font-semibold text-zinc-900">Éléments les plus cliqués</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-zinc-500">
            <tr>
              <th className="px-3 py-2">Élément cliqué</th>
              <th className="px-3 py-2">Page</th>
              <th className="px-3 py-2 text-right">Clics</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 tabular-nums">
            {t.cibles.map((l) => (
              <tr key={`${l.page}|${l.cible}`}>
                <td className="px-3 py-2 text-zinc-900">{l.cible}</td>
                <td className="px-3 py-2 text-zinc-600">{l.libelle}</td>
                <td className="px-3 py-2 text-right">{nombre.format(l.clics)}</td>
              </tr>
            ))}
            {t.cibles.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-zinc-500">
                  Aucun clic sur cette période.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
