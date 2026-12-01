import { LIMITE_DIFFUSION } from "@/lib/historique";

const nombre = new Intl.NumberFormat("fr-FR");
const pluriel = (n: number, mot: string) => `${nombre.format(n)} ${mot}${n > 1 ? "s" : ""}`;

/**
 * Bouton d'export des dossiers en liste de diffusion SMS (fichier CSV au
 * format des listes du site Rado Milijaona : Numéro ; Nom ; Regroupement).
 */
export default function ExportDiffusion({
  href,
  numeros,
  sansNumero,
  doublons,
  conference,
}: {
  href: string;
  numeros: number;
  sansNumero: number;
  doublons: number;
  conference?: boolean;
}) {
  const ecartes = [
    sansNumero > 0 && `${pluriel(sansNumero, "dossier")} sans numéro mobile valide`,
    doublons > 0 && `${pluriel(doublons, "numéro")} en double`,
  ].filter(Boolean);
  return (
    <section className="adm-card adm-diffusion" aria-labelledby="titre-diffusion">
      <div className="adm-card-head">
        <div>
          <h3 id="titre-diffusion">
            Liste de diffusion SMS{conference ? " — conférence du 14 novembre" : ""}
          </h3>
          <p className="adm-hint">
            <strong>{pluriel(numeros, "numéro")}</strong> pour les dossiers affichés : responsable de chaque
            association et chaque personne inscrite, dossiers refusés exclus
            {ecartes.length > 0 && <> ({ecartes.join(", ")}, écartés)</>}.
          </p>
        </div>
        {numeros > 0 ? (
          <a href={href} className="adm-btn adm-btn-red" download>
            Exporter en liste de diffusion
          </a>
        ) : (
          <span className="adm-btn adm-btn-red" aria-disabled="true">
            Aucun numéro à exporter
          </span>
        )}
      </div>
      <p className="adm-hint adm-hint-petit">
        Fichier CSV, un numéro par ligne, du plus ancien dépôt au plus récent : colonnes Numéro, Nom
        (« NOM Prénoms », pour les variables {"{prenom}"}, {"{nom}"} et {"{nom_complet}"}), Regroupement
        (responsable d&apos;association ou personne inscrite), District, Association et Référence. Il
        s&apos;importe tel quel comme liste de diffusion (colonnes reconnues automatiquement).
        {numeros > LIMITE_DIFFUSION &&
          ` Seuls les ${nombre.format(LIMITE_DIFFUSION)} premiers numéros sont exportés (taille maximale d'une liste) : affinez les filtres.`}
      </p>
    </section>
  );
}
