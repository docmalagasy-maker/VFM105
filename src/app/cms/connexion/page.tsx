import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_CMS } from "@/lib/cms/config";
import { ipVisiteur } from "@/lib/cms/ip";
import { ipAutorisee, lireSession } from "@/lib/cms/securite";
import FormulaireConnexionCms from "./FormulaireConnexionCms";

export const metadata: Metadata = { title: "Connexion — CMS VFM 105" };

export default async function ConnexionCms() {
  const ip = ipVisiteur(await headers());
  if (!(await ipAutorisee(ip))) redirect("/cms/refuse");
  if (await lireSession((await cookies()).get(COOKIE_CMS)?.value, false)) redirect("/cms");

  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 py-10">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-zinc-900">CMS VFM 105</h1>
        <p className="mt-1 text-sm text-zinc-500">Gestion des contenus du site — accès réservé.</p>
        <FormulaireConnexionCms />
      </div>
    </div>
  );
}
