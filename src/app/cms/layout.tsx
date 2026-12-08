import type { Metadata } from "next";
import { Inter, Montserrat } from "next/font/google";
import "../admin/admin.css";

// Même habillage que l'administration (src/app/admin/admin.css).
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700", "800"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CMS — VFM 105",
  robots: { index: false, follow: false },
};

export default function CmsLayout({ children }: LayoutProps<"/cms">) {
  return <div className={`adm ${montserrat.variable} ${inter.variable}`}>{children}</div>;
}
