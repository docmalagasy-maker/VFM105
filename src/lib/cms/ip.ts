/**
 * Adresses IP : lecture de l'adresse du visiteur et appartenance à une plage
 * (notation CIDR, IPv4 et IPv6).
 */

/** Adresse en entier (IPv4 sur 32 bits, IPv6 sur 128 bits), ou null si invalide. */
export function ipEnNombre(ip: string): { v: 4 | 6; n: bigint } | null {
  let s = ip.trim();
  // IPv4 écrite en IPv6 (« ::ffff:1.2.3.4 »)
  const mappee = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(s);
  if (mappee) s = mappee[1];

  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) {
    const octets = s.split(".").map(Number);
    if (octets.some((o) => o > 255)) return null;
    return { v: 4, n: octets.reduce((acc, o) => (acc << BigInt(8)) + BigInt(o), BigInt(0)) };
  }

  if (!s.includes(":") || !/^[0-9a-f:]+$/i.test(s)) return null;
  const morceaux = s.split("::");
  if (morceaux.length > 2) return null;
  const gauche = morceaux[0] ? morceaux[0].split(":") : [];
  const droite = morceaux.length === 2 && morceaux[1] ? morceaux[1].split(":") : [];
  const manquants = 8 - gauche.length - droite.length;
  if (morceaux.length === 1 ? manquants !== 0 : manquants < 1) return null;
  const groupes = [...gauche, ...Array(morceaux.length === 2 ? manquants : 0).fill("0"), ...droite];
  if (groupes.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return { v: 6, n: groupes.reduce((acc, g) => (acc << BigInt(16)) + BigInt(parseInt(g, 16)), BigInt(0)) };
}

export interface Plage {
  v: 4 | 6;
  debut: bigint;
  fin: bigint;
}

/** « 102.16.0.0/14 » → bornes de la plage, ou null si la notation est invalide. */
export function lirePlage(cidr: string): Plage | null {
  const [adresse, longueurTexte] = cidr.trim().split("/");
  const ip = ipEnNombre(adresse ?? "");
  if (!ip) return null;
  const bits = ip.v === 4 ? 32 : 128;
  const longueur = longueurTexte === undefined ? bits : Number(longueurTexte);
  if (!Number.isInteger(longueur) || longueur < 0 || longueur > bits) return null;
  const hote = BigInt(bits - longueur);
  const debut = (ip.n >> hote) << hote;
  return { v: ip.v, debut, fin: debut + (BigInt(1) << hote) - BigInt(1) };
}

export function ipDansPlages(ip: string, plages: string[]): boolean {
  const adresse = ipEnNombre(ip);
  if (!adresse) return false;
  return plages.some((cidr) => {
    const p = lirePlage(cidr);
    return !!p && p.v === adresse.v && adresse.n >= p.debut && adresse.n <= p.fin;
  });
}

export function estBoucleLocale(ip: string): boolean {
  return ipDansPlages(ip, ["127.0.0.0/8", "::1/128"]);
}

/**
 * Adresse du visiteur. Derrière Traefik (Coolify), la dernière adresse de
 * X-Forwarded-For est celle ajoutée par Traefik lui-même : une adresse
 * inventée par le visiteur ne peut se trouver que devant.
 */
export function ipVisiteur(headers: Headers): string {
  const transmis = headers.get("x-forwarded-for");
  if (transmis) {
    const liste = transmis.split(",").map((s) => s.trim()).filter(Boolean);
    if (liste.length) return liste[liste.length - 1];
  }
  return headers.get("x-real-ip")?.trim() || "127.0.0.1";
}
