import { NextRequest, NextResponse } from "next/server";
import { districtAutorise, exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { csv } from "@/lib/csv";
import { contactsDiffusion, LIMITE_DIFFUSION, lireFiltres } from "@/lib/historique";
import { numeroLocal } from "@/lib/sms-personnaliser";

/**
 * Liste de diffusion SMS des dossiers de l'historique (mêmes filtres que
 * l'onglet), au format des listes du site Rado Milijaona : une ligne par
 * numéro, colonnes « Numéro ; Nom ; Regroupement », puis district, association
 * et référence. Le nom est écrit « NOM Prénoms » pour que {prenom}, {nom} et
 * {nom_complet} soient bien remplis à l'envoi.
 */
export async function GET(request: NextRequest) {
  let district: string | undefined;
  try {
    // Administrateur de district : liste limitée à son district
    district = districtAutorise(await exigerSession());
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const p = request.nextUrl.searchParams;
  const filtres = lireFiltres({ q: p.get("q"), type: p.get("type"), inscription: p.get("inscription") }, district);
  const { contacts } = await contactsDiffusion(filtres);

  const contenu = csv(
    ["Numéro", "Nom", "Regroupement", "District", "Association", "Référence"],
    contacts.slice(0, LIMITE_DIFFUSION).map((c) => [
      numeroLocal(c.numero),
      [c.nom.toLocaleUpperCase("fr"), c.prenom].filter(Boolean).join(" "),
      c.type === "association" ? "Responsable d'association" : "Personne inscrite",
      c.district,
      c.association,
      c.reference,
    ])
  );

  const date = new Date().toISOString().slice(0, 10);
  const parties = [
    "vfm-diffusion-sms",
    district?.replace(/[^\w-]+/g, "_"),
    filtres.inscription,
    filtres.type,
    date,
  ].filter(Boolean);
  return new NextResponse(contenu, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${parties.join("-")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
