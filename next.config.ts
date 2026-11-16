import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image Docker légère pour le déploiement sur VPS (Coolify).
  output: "standalone",
  experimental: {
    // Le proxy d'authentification (/admin, /api/admin) met le corps des
    // requêtes en mémoire, 10 Mo par défaut : relevé pour les photos (15 Mo max)
    // et les documents de l'onglet « Téléchargement » (40 Mo max).
    proxyClientMaxBodySize: "41mb",
  },
  // « Radio VFM » renommé « Podcast VFM » : la page reste /radio, /podcast y renvoie.
  async redirects() {
    return [{ source: "/podcast", destination: "/radio", permanent: false }];
  },
  images: {
    // Seules ces images locales passent par l'optimiseur (redimensionnement
    // automatique pour téléphones, tablettes et ordinateurs).
    localPatterns: [
      { pathname: "/images/**", search: "" },
      { pathname: "/galerie/photo/**", search: "" },
    ],
  },
};

export default nextConfig;
