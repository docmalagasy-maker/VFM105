import { NextRequest, NextResponse } from "next/server";
import { exigerSession, reponseAccesRefuse } from "@/lib/auth";
import { enregistrerListe, ErreurListe, preparerContacts } from "@/lib/sms-listes";

/**
 * Crée ou remplace une liste de diffusion (super-administrateur) :
 * `contacts` (fiches de l'import d'un fichier) ou `numeros` (lignes
 * « numéro ; nom ; regroupement » saisies à la main).
 */
export async function POST(request: NextRequest) {
  try {
    await exigerSession(true);
  } catch (err) {
    return reponseAccesRefuse(err);
  }
  const data = await request.json().catch(() => null);
  const nom = typeof data?.nom === "string" ? data.nom.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  if (!nom) return NextResponse.json({ erreur: "Donnez un nom à la liste." }, { status: 400 });
  const entrees = Array.isArray(data?.contacts)
    ? data.contacts
    : String(data?.numeros ?? "")
        .split("\n")
        .map((ligne) => {
          const [numero = "", nomContact = "", groupe = ""] = ligne.split(/[;\t]/);
          return { numero, nom: nomContact, groupe };
        });
  try {
    const contacts = preparerContacts(entrees);
    const id = Number.isInteger(Number(data?.id)) && Number(data?.id) > 0 ? Number(data.id) : null;
    await enregistrerListe(id, nom, contacts);
    return NextResponse.json({ ok: true, total: contacts.length });
  } catch (err) {
    if (err instanceof ErreurListe) return NextResponse.json({ erreur: err.message }, { status: err.statut });
    throw err;
  }
}
