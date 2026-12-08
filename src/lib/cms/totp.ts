import crypto from "node:crypto";

/**
 * Codes TOTP (RFC 6238 : 6 chiffres, 30 secondes, SHA-1), compatibles avec
 * Google Authenticator, Microsoft Authenticator, Aegis, etc.
 */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(octets: Buffer): string {
  let bits = 0;
  let valeur = 0;
  let sortie = "";
  for (const o of octets) {
    valeur = (valeur << 8) | o;
    bits += 8;
    while (bits >= 5) {
      sortie += BASE32[(valeur >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) sortie += BASE32[(valeur << (5 - bits)) & 31];
  return sortie;
}

export function depuisBase32(texte: string): Buffer {
  const propre = texte.replace(/[\s=]/g, "").toUpperCase();
  let bits = 0;
  let valeur = 0;
  const octets: number[] = [];
  for (const c of propre) {
    const i = BASE32.indexOf(c);
    if (i < 0) throw new Error("Secret TOTP invalide");
    valeur = (valeur << 5) | i;
    bits += 5;
    if (bits >= 8) {
      octets.push((valeur >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(octets);
}

export const nouveauSecret = () => base32(crypto.randomBytes(20));

export const pasActuel = (maintenant = Date.now()) => Math.floor(maintenant / 30_000);

export function codePourPas(secret: string, pas: number): string {
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(pas));
  const h = crypto.createHmac("sha1", depuisBase32(secret)).update(compteur).digest();
  const decalage = h[h.length - 1] & 15;
  const nombre = (h.readUInt32BE(decalage) & 0x7fffffff) % 1_000_000;
  return String(nombre).padStart(6, "0");
}

/**
 * Vérifie un code (décalage d'horloge toléré : ±30 secondes). Renvoie le pas
 * utilisé, pour refuser qu'un même code serve deux fois, ou null.
 */
export function verifierCode(secret: string, code: string, dernierPasUtilise = -1): number | null {
  const propre = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(propre)) return null;
  const actuel = pasActuel();
  for (const pas of [actuel - 1, actuel, actuel + 1]) {
    if (pas <= dernierPasUtilise) continue;
    const attendu = codePourPas(secret, pas);
    if (crypto.timingSafeEqual(Buffer.from(attendu), Buffer.from(propre))) return pas;
  }
  return null;
}

export function uriOtpauth(secret: string, compte: string): string {
  const emetteur = "VFM 105 CMS";
  return `otpauth://totp/${encodeURIComponent(`${emetteur}:${compte}`)}?secret=${secret}&issuer=${encodeURIComponent(emetteur)}&algorithm=SHA1&digits=6&period=30`;
}
