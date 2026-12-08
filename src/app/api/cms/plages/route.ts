import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { exigerApiCms, reponseErreur } from "@/lib/cms/acces";
import { journaliser } from "@/lib/cms/journal";
import { UTILISATEUR, plageValide } from "@/lib/cms/securite";

/** Ajoute une plage IP autorisée (ex. 203.0.113.0/24 ou une adresse seule). */
export async function POST(request: NextRequest) {
  try {
    const { ip } = await exigerApiCms(request);
    const corps = await request.json().catch(() => null);
    const plage = plageValide(String(corps?.plage ?? ""));
    const libelle = String(corps?.libelle ?? "").trim().slice(0, 80);
    if (!plage) {
      return NextResponse.json(
        { erreur: "Plage invalide (ex. 203.0.113.0/24, ou une adresse seule ; pas plus large que /8)." },
        { status: 400 }
      );
    }
    const r = await getPool().query(
      `INSERT INTO cms_plages_ip (plage, libelle) VALUES ($1, $2) ON CONFLICT (plage) DO NOTHING RETURNING id`,
      [plage, libelle]
    );
    if (!r.rowCount) return NextResponse.json({ erreur: "Cette plage est déjà enregistrée." }, { status: 409 });
    await journaliser({ acteur: UTILISATEUR, action: "plage_ajoutee", objet: plage, detail: { libelle }, ip });
    return NextResponse.json({ ok: true, plage }, { status: 201 });
  } catch (err) {
    return reponseErreur(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { ip } = await exigerApiCms(request);
    const id = Number(request.nextUrl.searchParams.get("id"));
    const r = await getPool().query<{ plage: string }>(`DELETE FROM cms_plages_ip WHERE id = $1 RETURNING plage`, [id]);
    if (!r.rows[0]) return NextResponse.json({ erreur: "Plage introuvable." }, { status: 404 });
    await journaliser({ acteur: UTILISATEUR, action: "plage_retiree", objet: r.rows[0].plage, ip });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return reponseErreur(err);
  }
}
