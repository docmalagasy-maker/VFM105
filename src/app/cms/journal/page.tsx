import Link from "next/link";
import { exigerPageCms } from "@/lib/cms/acces";
import { LIBELLES_ACTIONS, lireJournal } from "@/lib/cms/journal";
import EnteteCms from "../EnteteCms";
import { dateHeure } from "../format";

export const dynamic = "force-dynamic";

const PAR_PAGE = 100;
const ALERTES = new Set(["mot_de_passe_faux", "code_faux", "blocage", "ip_refusee", "totp_reinitialise"]);

export default async function Journal({ searchParams }: PageProps<"/cms/journal">) {
  const { ip } = await exigerPageCms();
  const parametres = await searchParams;
  const action = typeof parametres.action === "string" && parametres.action in LIBELLES_ACTIONS ? parametres.action : undefined;
  const avant = Number(parametres.avant) || undefined;
  const entrees = await lireJournal({ limite: PAR_PAGE, action, avant });
  const suite = entrees.length === PAR_PAGE ? entrees[entrees.length - 1].id : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <EnteteCms rubrique="journal" ip={ip} />

      <form className="mb-4 flex flex-wrap items-end gap-3" action="/cms/journal">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Action</span>
          <select name="action" defaultValue={action ?? ""} className="input">
            <option value="">Toutes</option>
            {Object.entries(LIBELLES_ACTIONS).map(([cle, libelle]) => (
              <option key={cle} value={cle}>
                {libelle}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white">
          Filtrer
        </button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th className="px-4">Date</th>
              <th className="px-4">Action</th>
              <th className="px-4">Objet</th>
              <th className="px-4">Par</th>
              <th className="px-4">Adresse</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {entrees.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-zinc-500">
                  Aucune entrée.
                </td>
              </tr>
            )}
            {entrees.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap px-4 py-2">{dateHeure(e.quand)}</td>
                <td className={`px-4 py-2 font-medium ${ALERTES.has(e.action) ? "text-red-700" : "text-zinc-900"}`}>
                  {LIBELLES_ACTIONS[e.action] ?? e.action}
                </td>
                <td className="px-4 py-2 text-zinc-700">
                  {e.objet}
                  {e.detail != null && (
                    <span className="block text-xs text-zinc-500">{JSON.stringify(e.detail)}</span>
                  )}
                </td>
                <td className="px-4 py-2">{e.acteur}</td>
                <td className="px-4 py-2 font-mono">{e.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {suite && (
        <p className="mt-4">
          <Link href={`/cms/journal?${new URLSearchParams({ ...(action ? { action } : {}), avant: String(suite) })}`} className="adm-link">
            Entrées plus anciennes →
          </Link>
        </p>
      )}
    </div>
  );
}
