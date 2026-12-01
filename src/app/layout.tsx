import type { Metadata, Viewport } from "next";
import { Archivo, Geist, Geist_Mono } from "next/font/google";
import SuiviVisites from "@/components/SuiviVisites";
import "./globals.css";
import "./echarpe.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Style « Écharpe » (DESIGN.md) : une seule famille, Archivo, avec son axe de largeur.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  title: "VFM 105",
  description: "Fametrahana Dosie ho an'ny fikambanana eo amin'ny VFM 105 — Madagasikara.",
};

export const viewport: Viewport = {
  themeColor: "#142b47",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="mg"
      className={`${geistSans.variable} ${geistMono.variable} ${archivo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <SuiviVisites />
      </body>
    </html>
  );
}
