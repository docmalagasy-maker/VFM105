import { Inter, Montserrat } from "next/font/google";
import "./admin.css";

// Habillage de l'administration repris du site Rado Milijaona : Montserrat pour
// les titres et boutons, Inter pour le texte, aux couleurs de VFM.
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700", "800"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <div className={`adm ${montserrat.variable} ${inter.variable}`}>{children}</div>;
}
