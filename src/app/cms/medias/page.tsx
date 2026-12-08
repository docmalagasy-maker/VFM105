import { exigerPageCms } from "@/lib/cms/acces";
import { listerMedias } from "@/lib/cms/medias";
import EnteteCms from "../EnteteCms";
import { dateHeure, tailleLisible } from "../format";
import Mediatheque from "./Mediatheque";

export const dynamic = "force-dynamic";

export default async function Medias() {
  const { ip } = await exigerPageCms();
  const medias = await listerMedias();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10">
      <EnteteCms rubrique="medias" ip={ip} />
      <Mediatheque
        medias={medias.map((m) => ({ ...m, creeLe: dateHeure(m.creeLe), tailleTexte: tailleLisible(m.taille) }))}
      />
    </div>
  );
}
