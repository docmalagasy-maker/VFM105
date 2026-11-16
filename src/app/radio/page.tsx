import type { Metadata } from "next";
import PublicShell from "@/components/PublicShell";
import LecteurRadio from "./LecteurRadio";

// Lot S3 (novembre 2026) : « Radio VFM » devient « Podcast VFM » ; l'adresse /radio
// et le lecteur du direct ne changent pas (/podcast y renvoie, voir next.config.ts).
export const metadata: Metadata = {
  title: "Podcast — VFM 105",
  description: "Henoy mivantana ny Podcast VFM 105.",
};

export default function RadioPage() {
  return (
    <PublicShell cardClassName="max-w-lg">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-vfm-marine sm:text-3xl">Podcast VFM 105</h1>
        <p className="mt-2 text-sm text-zinc-600 sm:text-base">Henoy mivantana ny Podcast VFM 105.</p>
      </div>

      <LecteurRadio />
    </PublicShell>
  );
}
