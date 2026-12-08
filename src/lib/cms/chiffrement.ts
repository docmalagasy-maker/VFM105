import crypto from "node:crypto";

/**
 * Clé du CMS : CMS_SECRET (conseillé, Coolify), sinon dérivée de secrets déjà
 * présents. Changer cette clé rend illisible le secret TOTP : l'application
 * d'authentification devra être reconfigurée (code par e-mail).
 */
function cle(usage: string): Buffer {
  const base =
    process.env.CMS_SECRET ||
    process.env.SESSION_SECRET ||
    `vfm-cms|${process.env.ADMIN_PASSWORD ?? ""}|${process.env.DATABASE_URL ?? ""}`;
  return crypto.createHash("sha256").update(`${usage}|${base}`).digest();
}

/** AES-256-GCM : « iv.tag.donnees » en base64url. */
export function chiffrer(texte: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", cle("chiffrement"), iv);
  const donnees = Buffer.concat([c.update(texte, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), donnees].map((b) => b.toString("base64url")).join(".");
}

export function dechiffrer(paquet: string): string | null {
  try {
    const [iv, tag, donnees] = paquet.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = crypto.createDecipheriv("aes-256-gcm", cle("chiffrement"), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(donnees), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Empreinte d'un jeton ou d'un code (HMAC) : jamais stockés en clair. */
export function empreinte(valeur: string): string {
  return crypto.createHmac("sha256", cle("empreinte")).update(valeur).digest("base64url");
}

export function jetonAleatoire(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** Code à 6 chiffres. */
export function codeAleatoire(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export function egal(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}
