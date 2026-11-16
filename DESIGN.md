# DESIGN.md — style « Écharpe » du site VFM 105

Règles de design du site public VFM 105. À lire avant de créer ou de modifier une interface.
Référence visuelle : `public/maquettes-styles-v3/echarpe.html` (maquette locale, non commitée).
Les « Pourquoi » marqués *déduit* n'ont pas été formulés par l'utilisateur : ils restent à confirmer.

<!-- 2026-11-16 : l'utilisateur a choisi la direction 1 « Écharpe » parmi Écharpe / Carte 120 / Chemises (réponse : « Écharpe »). -->

## À ne jamais refaire

- **Jamais de mise en page de modèle : hero générique (titre + sous-titre + bouton sur photo assombrie), grille de cartes identiques, bento, badges en pilule arrondie, dégradés décoratifs.**
  Pourquoi : l'utilisateur a refusé deux séries pour cette raison, la seconde jugée « trop basique IA ».
  <!-- 2026-11-16 : séries v1 (public/maquettes-styles/) et v2 (public/maquettes-styles-v2/ : Fidirana mazava, Mozaika, Gazety, Afisy) refusées ; v2 « trop basique IA ». -->
- **Jamais de thème générique : chaque écran garde une idée graphique propre au VFM et à Madagascar (ici l'écharpe tricolore portée par les élus VFM).**
  Pourquoi : demande de l'utilisateur, « une vraie idée graphique propre au VFM et à Madagascar, pas un thème générique ».
- **Les rubriques ne sont jamais présentées en cartes identiques : elles sont listées en grandes lignes d'index (nom à gauche, précision à droite, trait fin dessous).**
  Pourquoi : *déduit* — la grille de cartes identiques fait partie de ce qui a été refusé.

## Couleurs

- **Seulement les couleurs de l'identité VFM :** vert `#0a9a4a`, vert foncé `#087a3b` (texte vert sur blanc), marine `#142b47`, marine nuit `#0e2036` (pied de page), rouge `#d81f26`, bleu `#0b4ea2`, blanc `#ffffff`, gris texte `#55677b`.
  Pourquoi : identité du VFM fixée par l'utilisateur.
- **Les grandes zones d'accroche (en-tête, une, pied) sont en marine ; le contenu courant est sur blanc.**
  Pourquoi : *déduit* — c'est la répartition de la maquette choisie.
- **Pas de dégradé décoratif.** Les seuls dégradés autorisés sont à arrêts nets (les trois bandes de l'écharpe) ou de très légères ombres internes.
  Pourquoi : « dégradés convenus » cités parmi ce qui fait « IA basique ».
- **Jamais de vert `#0a9a4a` pour du petit texte sur blanc : utiliser `#087a3b`.**
  Pourquoi : *déduit* — `#0a9a4a` manque de contraste pour un texte courant.

## L'écharpe tricolore (motif signature)

- **Bande à trois couleurs égales, dans l'ordre blanc `#fff` / rouge `#d81f26` / vert `#0a9a4a`, en arrêts nets (`linear-gradient(90deg,#fff 0 33.4%,#d81f26 0 66.7%,#0a9a4a 0)`).**
  Pourquoi : reprend l'écharpe portée par les responsables VFM sur les photos de la `GALERIE/`.
- **Sur ordinateur : bande verticale inclinée par `skewX(11deg)` (origine en haut à gauche), largeur `clamp(40px, 4.4vw, 68px)`, placée à la jonction texte / photo. La photo est inclinée du même angle pour que son bord gauche suive exactement l'écharpe.**
- **Sur téléphone (≤ 820 px) : bande horizontale de 46 px, inclinée à `rotate(-6deg)`, posée à la jonction entre la photo (en haut) et le texte (en dessous).**
- **Rappels du motif autorisés en petit :** trois barrettes de 4 × 16 px devant l'étiquette « Fametrahana Dosie », filet tricolore de 9 px en haut du pied de page, photo secondaire coupée en parallélogramme (`clip-path: polygon(14% 0,100% 0,86% 100%,0 100%)`).
- **L'écharpe ne recouvre jamais du texte ni un bouton.**
  Pourquoi : *déduit* — défaut vu et corrigé pendant la vérification de la maquette.

## Typographie

- **Une seule famille : Archivo (Google Fonts, axe de largeur `wdth` 62–125 et graisse 300–900).** La personnalité vient de la largeur (`font-stretch`), pas d'une deuxième police.
  Pourquoi : *déduit* — choix de la maquette retenue.
- **Titre principal :** graisse 800, `font-stretch: 70%`, taille `clamp(2.7rem, 5.6vw, 5.9rem)`, interligne 0,93, approche −0,012em, `text-wrap: balance`, largeur max 11ch.
- **Grands chiffres (120 Distrika, 24 Faritra) :** graisse 900, `font-stretch: 62%`, taille `clamp(5.4rem, 13vw, 11.5rem)`, interligne 0,8, `tabular-nums`. 120 en marine, 24 en vert foncé ; l'intitulé est à côté, en gris, graisse 600.
- **Lignes d'index des rubriques :** graisse 700, `font-stretch: 78%`, taille `clamp(1.7rem, 3.6vw, 3.1rem)`.
- **Texte courant :** largeur normale, interligne 1,5 à 1,55, lignes de 40 à 44 caractères maximum dans la une.
- **Pas de majuscules partout pour les étiquettes, pas de mot isolé mis en couleur ou en italique dans un titre.**
  Pourquoi : *déduit* — tics de mise en page « générée ».
- **Le trait d'union de « Dosie-nao » est insécable (`&#8209;`)** pour que le titre ne se coupe jamais en « Dosie- / nao ».

## Surfaces, rayons, ombres

- **Séparer par des ombres semi-transparentes ou des traits internes fins, jamais par des bordures pleines.** Traits : `box-shadow: inset 0 -1px 0 rgba(20,43,71,.13)` sur blanc, `rgba(255,255,255,.14)` sur marine.
  Pourquoi : demande de l'utilisateur (« ombres semi-transparentes plutôt que bordures pleines »).
- **Rayons cohérents et peu nombreux :** 12 px pour le sceau du logo, 8 px pour les liens du menu, cercle pour les boutons ronds de choix (46 px), 0 pour la photo et l'écharpe.
- **Ombres :** écharpe `18px 0 40px rgba(0,0,0,.28)` ; bouton rond vert `0 6px 18px rgba(10,154,74,.32)` ; sceau du logo `0 6px 16px rgba(0,0,0,.25)`.
- **Le logo `logo-vfm-detoure.png` posé sur fond marine est toujours dans un carré blanc (52 px, rayon 12 px).**
  Pourquoi : *déduit* — le texte gris du logo est illisible sur marine.

## Espacements et mise en page

- **Marge latérale :** `clamp(16px, 4.2vw, 64px)`, jamais moins de 16 px.
- **Une sur ordinateur :** deux colonnes égales (texte sur marine à gauche, photo à droite), hauteur `min(820px, 100svh − 80px)`.
- **Rythme vertical des sections :** `clamp(48px, 7vw, 104px)` avant les chiffres, `clamp(56px, 8vw, 112px)` après l'index.
- **Choix « Iza no ametrahana ny dosie ? » :** deux lignes pleine largeur (titre + précision à gauche, bouton rond à droite), séparées par des traits fins ; Fikambanana a le rond vert, Olona tsirairay le rond blanc.
- **Jamais de défilement horizontal de la page**, à 375 px comme sur grand écran. Seule la barre de menu peut défiler horizontalement sur téléphone.

## Mouvement

- **Une seule entrée orchestrée au chargement, puis plus rien qui bouge seul.** Ordre : l'écharpe se déroule (`clip-path`, 1 100 ms) ; le titre monte de 20 px à 90 ms ; le texte d'accroche monte de 12 px à 200 ms ; le bloc des choix monte de 8 px à 280 ms ; l'étiquette apparaît en fondu seul. Durées des montées : 680 ms.
  Pourquoi : demande de l'utilisateur (« entrées chorégraphiées », « mouvement juste et sobre »).
- **Courbe unique `cubic-bezier(.23, 1, .32, 1)` pour les entrées et les réactions ; jamais `ease-in`.**
- **Réactions au toucher :** lignes de choix `scale(.985)` à l'appui (160 ms) ; bouton rond qui glisse de 5 px au survol (200 ms) ; nom de rubrique qui glisse de 10 px au survol, 4 px à l'appui (220 ms) ; soulignement de l'adresse de contact qui se trace de gauche à droite (240 ms).
- **Mouvement réduit (`prefers-reduced-motion: reduce`) : plus aucun déplacement, seulement des fondus de 300 ms.**
- **N'animer que `transform`, `opacity` et `clip-path`.**

## Téléphone

- **En-tête :** sous 1 180 px, le nom passe au-dessus et le menu devient une bande qui défile horizontalement (accroche par `scroll-snap`, fondu du bord droit, pas de barre de défilement visible).
- **Une :** sous 820 px, la photo passe en haut (`44svh`, minimum 260 px), l'écharpe devient horizontale, le texte suit sur marine.
- **Base obligatoire :** `viewport-fit=cover` et marges `env(safe-area-inset-*)` ; `-webkit-tap-highlight-color: transparent` ; `touch-action: manipulation` sur les liens ; `user-select: none` sur les contrôles seulement ; tous les effets de survol dans `@media (hover: hover) and (pointer: fine)` ; cibles tactiles d'au moins 44 px ; `theme-color` marine `#142b47`.
- **Textes longs :** `overflow-wrap: anywhere` sur l'adresse de contact et les noms de rubrique ; une photo absente laisse un fond marine, jamais une icône d'image cassée.

## Contenu et méthode

- **N'inventer aucun texte malgache.** Utiliser seulement les textes validés (accueil du 16 octobre 2026, lot I).
  Pourquoi : demande de l'utilisateur.
- **Toute modification du site se montre d'abord en aperçu local ; rien n'est poussé sur `master` avant le « GO » de l'utilisateur, et chaque modification est consignée dans `Modif.md`.**
  Pourquoi : un push sur `master` met le site en ligne (Coolify).
