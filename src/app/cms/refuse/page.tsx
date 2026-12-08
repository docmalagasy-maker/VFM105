import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ipVisiteur } from "@/lib/cms/ip";
import { ipAutorisee } from "@/lib/cms/securite";

export const metadata: Metadata = { title: "Accès refusé — CMS VFM 105" };

export default async function AccesRefuse() {
  const ip = ipVisiteur(await headers());
  if (await ipAutorisee(ip)) redirect("/cms/connexion");
  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-zinc-900">Accès refusé</h1>
        <p className="mt-3 text-sm text-zinc-700">
          Le CMS n&apos;est accessible que depuis une connexion Internet malgache ou une adresse autorisée.
        </p>
        <p className="mt-3 text-sm text-zinc-700">
          Votre adresse : <code className="font-mono text-zinc-900">{ip}</code>
        </p>
        <p className="mt-3 text-sm text-zinc-500">
          En cas d&apos;urgence (voyage, autre opérateur), le responsable peut lever la restriction dans Coolify :
          variable <code className="font-mono">CMS_IP_LIBRE=true</code>, puis redéploiement.
        </p>
      </div>
    </div>
  );
}
