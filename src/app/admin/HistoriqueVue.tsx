import Link from "next/link";
import {
  contactsDiffusion,
  libelleInscription,
  LIMITE_HISTORIQUE,
  lireFiltres,
  listerHistorique,
} from "@/lib/historique";
import ExportDiffusion from "./ExportDiffusion";
import { LIBELLES_STATUT } from "./libelles";

const nombre = new Intl.NumberFormat("fr-FR");

/**
 * Onglet « Historique des dossiers » : tous les dossiers (associations et
 * personnes, adhésions et conférence), du plus récent au plus ancien.
 */
export default async function HistoriqueVue({
  q,
  type,
  inscription,
  district,
}: {
  q?: string;
  type?: string;
  inscription?: string;
  district?: string;
}) {
  const filtres = lireFiltres({ q, type, inscription }, district);
  const h = await listerHistorique(filtres);
  const diffusion = await contactsDiffusion(filtres);
  const parametres = new URLSearchParams();
  if (filtres.recherche?.trim()) parametres.set("q", filtres.recherche.trim());
  if (filtres.type) parametres.set("type", filtres.type);
  if (filtres.inscription) parametres.set("inscription", filtres.inscription);

  return (
    <div className="mt-6 flex flex-col gap-4">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="vue" value="historique" />
        <label className="flex flex-col gap-1 text-sm text-zinc-700">
          Recherche
          <input
            className="input w-72 max-w-full"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Référence, nom, district, téléphone..."
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-700">
          Type
          <select className="input" name="type" defaultValue={filtres.type ?? ""}>
            <option value="">Associations et personnes</option>
            <option value="association">Associations</option>
            <option value="personne">Personnes</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-700">
          Inscription
          <select className="input" name="inscription" defaultValue={filtres.inscription ?? ""}>
            <option value="">Toutes</option>
            <option value="adhesion">Adhésions</option>
            <option value="conference">Conférence 14 novembre 2026</option>
          </select>
        </label>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Filtrer
        </button>
      </form>

      <p className="text-sm text-zinc-500">
        {nombre.format(h.total)} dossier{h.total > 1 ? "s" : ""} ({nombre.format(h.associations)} association
        {h.associations > 1 ? "s" : ""}, {nombre.format(h.personnes)} personne{h.personnes > 1 ? "s" : ""}) ·{" "}
        {nombre.format(h.participants)} participant{h.participants > 1 ? "s" : ""}
        {district && ` — district ${district}`}
        {h.total > LIMITE_HISTORIQUE && ` (${nombre.format(LIMITE_HISTORIQUE)} plus récents affichés)`}
      </p>

      <ExportDiffusion
        href={`/api/admin/historique/diffusion${parametres.size ? `?${parametres}` : ""}`}
        numeros={diffusion.contacts.length}
        sansNumero={diffusion.sansNumero}
        doublons={diffusion.doublons}
        conference={filtres.inscription === "conference"}
      />

      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-zinc-500">
            <tr>
              <th className="px-4 py-2">Référence</th>
              <th className="px-4 py-2">Date de dépôt</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Inscription</th>
              <th className="px-4 py-2">Nom</th>
              <th className="px-4 py-2">District</th>
              <th className="px-4 py-2">Commune</th>
              <th className="px-4 py-2">Téléphone</th>
              <th className="px-4 py-2">Participants</th>
              <th className="px-4 py-2">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {h.lignes.map((d) => (
              <tr key={d.reference} className="hover:bg-zinc-50">
                <td className="px-4 py-2">
                  <Link
                    href={d.type === "association" ? `/admin/${d.reference}` : `/admin/olona/${d.reference}`}
                    className="whitespace-nowrap font-medium text-zinc-900 underline"
                  >
                    {d.reference}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-4 py-2">{new Date(d.dateDepot).toLocaleString("fr-FR")}</td>
                <td className="px-4 py-2">{d.type === "association" ? "Association" : "Personne"}</td>
                <td className="px-4 py-2">{libelleInscription(d.campagne)}</td>
                <td className="px-4 py-2">{d.nom || "—"}</td>
                <td className="px-4 py-2">{d.district || "—"}</td>
                <td className="px-4 py-2">{d.commune || "—"}</td>
                <td className="whitespace-nowrap px-4 py-2">{d.telephone || "—"}</td>
                <td className="px-4 py-2 text-right">{d.participants}</td>
                <td className="px-4 py-2">{LIBELLES_STATUT[d.statut] ?? d.statut}</td>
              </tr>
            ))}
            {h.lignes.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-zinc-500">
                  Aucun dossier trouvé.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
