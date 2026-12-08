import { exigerPageCms } from "@/lib/cms/acces";
import { emailSecours, ipLibre } from "@/lib/cms/config";
import { PLAGES_MADAGASCAR } from "@/lib/cms/plages-defaut";
import { masquerEmail, plagesManuelles, sessionsActives, totpActive } from "@/lib/cms/securite";
import EnteteCms from "../EnteteCms";
import { dateHeure, navigateurLisible } from "../format";
import { FermerSession, GestionPlages, ReinitialiserTotp } from "./ActionsSecurite";

export const dynamic = "force-dynamic";

export default async function Securite() {
  const { session, ip } = await exigerPageCms();
  const [totp, sessions, manuelles] = await Promise.all([totpActive(), sessionsActives(), plagesManuelles()]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <EnteteCms rubrique="securite" ip={ip} />

      <div className="grid gap-6">
        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h3>Double validation</h3>
              <p className="adm-hint">
                Application d&apos;authentification :{" "}
                <strong>{totp.active ? `active depuis le ${dateHeure(totp.depuis)}` : "non configurée"}</strong>
              </p>
              <p className="adm-hint">
                Code de secours envoyé à <strong>{masquerEmail(emailSecours())}</strong>. Après 5 échecs (mot de
                passe ou code), connexion bloquée 15 minutes.
              </p>
            </div>
            <ReinitialiserTotp />
          </div>
        </section>

        <section className="adm-card">
          <h3>Sessions ouvertes</h3>
          <p className="adm-hint">Fermées après 30 minutes sans activité, 12 heures au plus.</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-3">Appareil</th>
                  <th className="px-3">Adresse</th>
                  <th className="px-3">Ouverte le</th>
                  <th className="px-3">Dernière activité</th>
                  <th className="px-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2">{navigateurLisible(s.navigateur)}</td>
                    <td className="px-3 py-2 font-mono">{s.ip}</td>
                    <td className="px-3 py-2">{dateHeure(s.creeLe)}</td>
                    <td className="px-3 py-2">{dateHeure(s.derniereActivite)}</td>
                    <td className="px-3 py-2 text-right">
                      {s.id === session.id ? <span className="text-zinc-500">Cette session</span> : <FermerSession id={s.id} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="adm-card">
          <h3>Adresses autorisées</h3>
          {ipLibre() ? (
            <p className="adm-hint text-red-700">
              Restriction levée par <code>CMS_IP_LIBRE=true</code> (Coolify) : toutes les adresses sont acceptées.
            </p>
          ) : (
            <p className="adm-hint">
              Votre adresse actuelle : <strong className="font-mono">{ip}</strong>. Sont acceptées les{" "}
              {PLAGES_MADAGASCAR.length} plages enregistrées à Madagascar (Telma, Orange, Airtel, Gulfsat, iRENALA…) et
              les plages ajoutées ci-dessous.
            </p>
          )}
          <GestionPlages plages={manuelles.map((p) => ({ ...p, creeLe: dateHeure(p.creeLe) }))} />
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-medium text-zinc-900">
              Plages de Madagascar ({PLAGES_MADAGASCAR.length})
            </summary>
            <p className="mt-2 font-mono text-xs leading-6 text-zinc-600">{PLAGES_MADAGASCAR.join(" · ")}</p>
          </details>
        </section>
      </div>
    </div>
  );
}
