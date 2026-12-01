/**
 * Personnalisation des SMS de l'onglet admin « SMS » : {prenom}, {prenoms},
 * {nom} et {nom_complet} remplacés par la fiche du destinataire.
 * Partagé par le serveur (programmation) et la page d'administration (aperçu).
 */

export interface FicheSms {
  nom: string;
  prenom: string;
}

const VARIABLES = /\{\s*(pr[ée]noms?|nom_complet|nom)\s*\}/giu;

export const LIMITE_SMS = 640;

export function contientVariables(modele: string): boolean {
  return new RegExp(VARIABLES.source, "iu").test(modele);
}

const propre = (texte: string | undefined) => String(texte ?? "").replace(/\s+/g, " ").trim();

export function personnaliser(modele: string, fiche?: FicheSms | null): string {
  if (!contientVariables(modele)) return modele;
  const nom = propre(fiche?.nom);
  const prenoms = propre(fiche?.prenom);
  const valeur = (variable: string) => {
    const cle = variable.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    if (cle === "nom_complet") return [nom, prenoms].filter(Boolean).join(" ");
    if (cle === "nom") return nom;
    if (cle === "prenoms") return prenoms;
    return prenoms.split(" ")[0] ?? "";
  };
  // Fiche sans nom : la variable disparaît avec l'espace qui la précède (« Bonjour {prenom}, » devient « Bonjour, »).
  return modele
    .replace(new RegExp(`([ \\t]*)${VARIABLES.source}`, "giu"), (_, espace: string, variable: string) => {
      const texte = valeur(variable);
      return texte ? espace + texte : "";
    })
    .replace(/^[ \t]+/gm, "");
}

// Au-delà de l'alphabet GSM, un SMS ne contient plus que 70 caractères.
const GSM = /^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/;

export function decompteSms(texte: string): string {
  const simple = GSM.test(texte);
  const seul = simple ? 160 : 70;
  const multi = simple ? 153 : 67;
  const parties = texte.length <= seul ? 1 : Math.ceil(texte.length / multi);
  return `${texte.length} caractère${texte.length > 1 ? "s" : ""} · ${texte.length ? parties : 0} SMS${
    simple ? "" : " (accents ou symboles spéciaux : 70 caractères par SMS)"
  }`;
}

/** Numéros d'ordre regroupés en plages : « 1 à 20, 23, 25 à 40 ». */
export function plages(rangs: number[]): string {
  const tries = [...new Set(rangs)].sort((a, b) => a - b);
  const sortie: string[] = [];
  for (let i = 0; i < tries.length; i++) {
    let j = i;
    while (j + 1 < tries.length && tries[j + 1] === tries[j] + 1) j++;
    sortie.push(j > i ? `${tries[i]} à ${tries[j]}` : String(tries[i]));
    i = j;
  }
  return sortie.join(", ");
}

/** Affichage au format local : +261341234567 → 034 12 345 67. */
export const numeroLocal = (telephone: string) =>
  telephone.replace(/^\+261(\d{2})(\d{2})(\d{3})(\d{2})$/, "0$1 $2 $3 $4");

/**
 * Nom d'une fiche de liste de diffusion (« RAKOTO Jean Pierre » ou « Jean
 * Rakoto ») découpé en nom et prénoms, comme sur le site Rado Milijaona :
 * les mots en capitales du début forment le nom ; sinon, le premier mot est
 * le prénom et le reste le nom.
 */
export function decouperNom(nomComplet: string): FicheSms {
  const mots = propre(nomComplet).split(" ").filter(Boolean);
  const capitales = (mot: string) => /\p{L}/u.test(mot) && mot === mot.toLocaleUpperCase("fr");
  let n = 0;
  while (n < mots.length && capitales(mots[n])) n++;
  if (n === mots.length && n > 1) n = 1;
  if (n === 0 && mots.length > 1) return { nom: mots.slice(1).join(" "), prenom: mots[0] };
  return { nom: mots.slice(0, n).join(" "), prenom: mots.slice(n).join(" ") };
}

/**
 * Numéros mobiles malgaches trouvés dans un texte (03x xx xxx xx, +261 3x…,
 * ou 3x… quand Excel a retiré le zéro), au format +261XXXXXXXXX.
 */
export function mobilesDans(texte: string): string[] {
  const motif = /(?<!\d)(?:(?:\+|00)\s*261[\s.-]?|0)?(3[2-9])((?:[\s.-]?\d){7})(?!\d)/g;
  return [...String(texte ?? "").matchAll(motif)].map((m) => `+261${m[1]}${m[2].replace(/\D/g, "")}`);
}
