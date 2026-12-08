# Cahier des charges — CMS du site VFM 105

Version 1 — 8 décembre 2026. Établi à partir des deux questionnaires de
cadrage. À valider avant le début du lot 1.

---

## 1. Objectif

Gérer tous les contenus du site public sans toucher au code, de deux façons :

| Accès | Adresse | Usage |
|---|---|---|
| En ligne | **https://cms.vfm105.com** | Modifier directement le site en production |
| En local | **http://localhost:3000/cms** (ce PC seulement) | Préparer les modifications, puis les envoyer en ligne par deux boutons : « Publier les contenus » et « Déployer le code » |

Le CMS est développé **sur mesure dans le code actuel** (Next.js, même base
Postgres, même serveur Coolify). Aucun service supplémentaire sur le VPS.

---

## 2. Contenus gérés

| Rubrique | Ce qui devient modifiable |
|---|---|
| Accueil | Tous les textes, photos, chiffres, lignes d'index des rubriques |
| Menu | Libellés, ordre, rubriques masquées, nouvelles rubriques |
| Birao | Membres (nom, fonction, photo, ordre) |
| Podcast | Textes de la page (le lecteur et l'indicateur LIVE restent automatiques) |
| Pied de page | Devise, adresse de contact, textes |
| E-mails et SMS automatiques | Textes des confirmations de dépôt et des e-mails d'administration, avec variables (`{reference}`, `{nom}`…) |
| Formulaires de dépôt | **Textes seulement** (titres, libellés, aides, messages d'erreur). Champs et règles de contrôle restent dans le code |
| Galerie | Photos, légendes, ordre. Le dossier `GALERIE/` du dépôt est **importé une fois dans le CMS**, puis n'est plus utilisé |
| Sondages, Téléchargements | Déplacés dans le CMS (fonctionnement actuel conservé) |
| **Pages nouvelles** | Créées à partir de modèles : page simple, rubrique, actualité |
| **Actualités** (nouveau) | Liste d'articles (titre, date, photo, texte), page publique `/vaovao` |

Les dossiers, la carte, les statistiques, les SMS, les visiteurs et les
administrateurs de district restent dans `/admin`, inchangés.

### Textes malgaches

Les textes actuels sont repris **tels quels**. Tout nouveau texte malgache
est rédigé par le responsable ; rien n'est inventé.

---

## 3. Mise en page : blocs libres, style « Écharpe » imposé

Chaque page est une suite de blocs que l'on ajoute, déplace, duplique ou
supprime librement. Chaque bloc applique automatiquement les règles de
`DESIGN.md` (couleurs VFM, police Archivo, écharpe, ombres, animations) :
impossible de choisir une autre couleur ou une autre police.

Blocs prévus :

- Une (texte sur marine + photo découpée par l'écharpe)
- Titre et texte
- Texte et photo (photo en parallélogramme)
- Grands chiffres (type « 120 Distrika »)
- Lignes d'index (liens vers des rubriques)
- Choix en lignes pleine largeur (type « Fikambanana / Olona tsirairay »)
- Photo seule, galerie
- Liste de documents à télécharger
- Lecteur du Podcast
- Liste des dernières actualités
- Citation
- Bouton (style « balayage »)

Pas de cartes identiques, pas de mosaïque, pas de dégradés (règles de
`DESIGN.md`).

### Éditeur de texte

**Markdown** (gras, italique, liens, listes, intertitres), avec aperçu
immédiat à côté du champ.

---

## 4. Langues

- Chaque texte a une version **malgache** (obligatoire) et une version
  **française** (facultative).
- Bouton **MG / FR** dans l'en-tête du site public ; choix mémorisé dans le
  navigateur.
- Si un texte n'a pas de version française, le texte malgache s'affiche.
- Les formulaires de dépôt restent en malgache.

---

## 5. Publication

- Chaque modification est d'abord **en attente** : visible seulement dans
  l'**aperçu** (page réelle du site, bandeau « Aperçu »).
- Puis **Publier maintenant** ou **Programmer** (date et heure de
  Madagascar). Les publications programmées partent automatiquement.
- **Versions** : chaque publication est conservée ; **Restaurer** remet une
  ancienne version en un clic (elle repasse par la publication).
- **Journal du CMS** : qui, quoi, quand, avant / après. `Modif.md` n'est
  mis à jour que pour les déploiements de code.

---

## 6. Stockage

- Contenus, pages, actualités, versions, journal : **base Postgres** actuelle
  (nouvelles tables créées automatiquement au démarrage, comme aujourd'hui).
  Une modification publiée est en ligne **aussitôt**, sans reconstruction.
- Photos et fichiers : volume persistant actuel
  (`/app/data/uploads/cms/`), **40 Mo** par fichier.

---

## 7. Accès en ligne : https://cms.vfm105.com

### Utilisateur

Super-administrateur seul (identifiant `ADMIN_USER` actuel).

### Sécurité

| Protection | Détail |
|---|---|
| HTTPS | Certificat Let's Encrypt (Coolify) |
| Sous-domaine réservé | Le CMS ne répond que sur `cms.vfm105.com` ; `/cms` est refusé sur `vfm105.com` et `vfm.0550.site` |
| Restriction IP | Seules les **plages d'adresses des opérateurs malgaches** (Telma/Yas, Orange, Airtel, et autres opérateurs à confirmer) sont acceptées ; liste modifiable dans le CMS |
| Mot de passe | Celui du super-administrateur |
| Double validation | Code **TOTP** (Google Authenticator ou équivalent) ; **code par e-mail** en secours |
| Blocage | **5 échecs = 15 minutes** de blocage |
| Session | Fermée après **30 minutes** d'inactivité |
| Journal | Connexions et échecs enregistrés |
| Secours | Variable Coolify `CMS_IP_LIBRE=true` pour lever la restriction IP en cas d'urgence (voyage, nouvel opérateur) |

### DNS

Enregistrement `A  cms  31.207.34.137` dans la zone `vfm105.com` chez LWS,
créé par Claude dans le navigateur, sous les yeux du responsable, puis
domaine ajouté dans Coolify.

---

## 8. Accès local : http://localhost:3000/cms

- Lancement : `npm run cms` (base **PGlite** dans `data/cms-local/`,
  ignorée par Git).
- Pas de mot de passe, mais **refus de toute connexion qui ne vient pas de
  ce PC**.
- Même interface que la version en ligne.

### Données copiées en local

Bouton **« Récupérer depuis la production »** : copie les contenus, médias
**et les données personnelles** (dossiers, personnes, téléphones), **en
clair** (choix du responsable).

### Bouton « Publier les contenus »

1. Récapitulatif des changements (contenus, médias, dossiers modifiés).
2. Confirmation : vaut **GO**.
3. Envoi au site en ligne par une route protégée par une **clé secrète
   dédiée** (`CMS_SYNC_CLE`, dans Coolify et `.env.local`, jamais dans Git).
4. **Conflit** : si un élément a changé en ligne depuis la dernière
   récupération, l'envoi est **bloqué** et les différences sont affichées.
   Les dossiers déposés en ligne entre-temps ne sont jamais écrasés.

Les modifications de dossiers faites en local **repartent en ligne** avec
ce bouton (choix du responsable), avec le même contrôle des conflits.

### Bouton « Déployer le code »

1. Contrôles : `tsc`, `lint`, `npm run build`.
2. Récapitulatif des fichiers changés et message de commit ; entrée
   ajoutée à `Modif.md`.
3. Confirmation : vaut **GO**.
4. Commit et push sur `master` ; Coolify reconstruit le site ; suivi de
   l'état jusqu'à la nouvelle version en ligne.

---

## 9. Découpage en lots

Chaque lot : aperçu local, GO du responsable, mise en ligne, entrée dans
`Modif.md`.

| Lot | Contenu |
|---|---|
| **1 — Socle** | Tables, stockage, sous-domaine et DNS, connexion (TOTP, e-mail, IP, blocage, session), journal, versions |
| **2 — Édition** | Reprise de tous les contenus existants dans le CMS, blocs Écharpe, Markdown, aperçu, publication programmée, MG / FR, import de `GALERIE/`, sondages et téléchargements déplacés |
| **3 — Local et Deploy** | `npm run cms`, PGlite, récupération, « Publier les contenus » (avec conflits), « Déployer le code » |
| **4 — Nouvelles pages** | Modèles de pages, menu modifiable, Actualités |

---

## 10. Points de vigilance acceptés par le responsable

- **Données personnelles en clair sur le PC** : en cas de perte, de vol ou de
  piratage du PC, les noms et téléphones des déposants sont lisibles.
  Conseillé : BitLocker sur le disque `D:` et dossier `data/` hors de toute
  synchronisation cloud.
- **Restriction IP par opérateurs** : impossible de se connecter depuis
  l'étranger ou depuis un opérateur non listé (Starlink, Wi-Fi
  d'entreprise…) sans `CMS_IP_LIBRE`.
- **Dossiers modifiés en local renvoyés en ligne** : à utiliser avec
  prudence ; la vérification des conflits est la seule protection contre
  l'écrasement d'une modification faite en ligne entre-temps.
