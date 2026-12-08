import Link from "next/link";
import { exigerPageCms } from "@/lib/cms/acces";
import { ipLibre } from "@/lib/cms/config";
import { LIBELLES_ACTIONS, lireJournal } from "@/lib/cms/journal";
import { listerMedias } from "@/lib/cms/medias";
import { sessionsActives, totpActive } from "@/lib/cms/securite";
import { compterContenus, programmations, publierEcheances } from "@/lib/cms/versions";
import EnteteCms from "./EnteteCms";
import { dateHeure } from "./format";

export const dynamic = "force-dynamic";

export default async function TableauDeBord() {
  const { session, ip } = await exigerPageCms();
  await publierEcheances();
  const [totp, sessions, compte, aVenir, medias, journal] = await Promise.all([
    totpActive(),
    sessionsActives(),
    compterContenus(),
    programmations(),
    listerMedias(),
    lireJournal({ limite: 8 }),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <EnteteCms rubrique="accueil" ip={ip} />

      {ipLibre() && (
        <p role="alert" className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          Restriction IP levée (<code>CMS_IP_LIBRE=true</code> dans Coolify). Retirez cette variable dès que possible.
        </p>
      )}

      <div className="adm-kpis grid grid-cols-2 gap-4 md:grid-cols-4">
        <Indicateur titre="Contenus gérés" valeur={compte.contenus} note="Édition des pages au lot 2" />
        <Indicateur titre="En attente" valeur={compte.enAttente} note="Visibles en aperçu" />
        <Indicateur titre="Programmés" valeur={compte.programmes} note="Publication à date" />
        <Indicateur titre="Fichiers" valeur={medias.length} note="Photos et documents" />
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h3>Sécurité</h3>
              <p className="adm-hint">
                Application d&apos;authentification :{" "}
                <strong>{totp.active ? `active depuis le ${dateHeure(totp.depuis)}` : "non configurée"}</strong>
              </p>
              <p className="adm-hint">
                Sessions ouvertes : <strong>{sessions.length}</strong> · session en cours ouverte le{" "}
                {dateHeure(session.creeLe)}
              </p>
              <p className="adm-hint">Fermeture automatique après 30 minutes sans activité.</p>
            </div>
            <Link href="/cms/securite" className="adm-btn border border-zinc-300">
              Gérer
            </Link>
          </div>
        </section>

        <section className="adm-card">
          <h3>Publications programmées</h3>
          {aVenir.length === 0 ? (
            <p className="adm-hint">Aucune publication programmée.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {aVenir.map((v) => (
                <li key={v.id} className="flex justify-between gap-4">
                  <code className="text-zinc-900">{v.cle}</code>
                  <span className="text-zinc-500">{dateHeure(v.programmeePour)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="adm-card mt-6">
        <div className="adm-card-head">
          <div>
            <h3>Dernières actions</h3>
          </div>
          <Link href="/cms/journal" className="adm-link">
            Tout le journal
          </Link>
        </div>
        <ul className="mt-3 divide-y divide-zinc-100 text-sm">
          {journal.map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
              <span>
                <strong className="text-zinc-900">{LIBELLES_ACTIONS[e.action] ?? e.action}</strong>
                {e.objet && <span className="text-zinc-600"> · {e.objet}</span>}
              </span>
              <span className="text-zinc-500">
                {dateHeure(e.quand)}
                {e.ip && ` · ${e.ip}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Indicateur({ titre, valeur, note }: { titre: string; valeur: number; note: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <p className="text-sm text-zinc-500">{titre}</p>
      <p className="mt-1 text-2xl font-semibold text-zinc-900">{valeur.toLocaleString("fr-FR")}</p>
      <p className="mt-1 text-xs text-zinc-500">{note}</p>
    </div>
  );
}
