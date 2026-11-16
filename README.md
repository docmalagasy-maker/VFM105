# VFM — dépôt de dossiers des associations

Plateforme nationale, en malgache, permettant aux associations des
120 districts de Madagascar de déposer en ligne leur dossier auprès du VFM
(Vovonan'ny Fihavaozan'i Madagasikara).

- Site en ligne : **https://vfm.0550.site**
- Administration : **https://vfm.0550.site/admin**
- Cahier des charges d'origine : [`LOCALSEND/VFM%20105.md`](LOCALSEND/VFM%20105.md)
  (certains points ont depuis évolué, voir [`Modif.md`](Modif.md))
- Journal de toutes les modifications du site : [`Modif.md`](Modif.md)
- Serveur, Coolify, DNS, e-mails, incidents : [`serveur.md`](serveur.md)

## Fonctionnement

### Côté public (en malgache)

Le bouton vert de l'accueil propose deux dossiers : **Fikambanana**
(association, parcours ci-dessous) ou **Olona tsirairay** (personne physique :
`/deposer/olona`, référence `VFM-P-AAAA-NNNN`, CV facultatif ; consultation
dans l'onglet admin « Personnes »).

Parcours : **Formulaire → Récapitulatif → Modification éventuelle →
Validation définitive → Enregistrement → Référence `VFM-AAAA-NNNN` →
e-mail de confirmation (si une adresse a été donnée).**

- **Formulaire** (`/deposer`) : association, adresse, **District →
  Kaominina → Fokontany** (listes liées, avec saisie libre « Hafa »),
  responsables, activité, membres, coordonnées, projet, pièces jointes.
  Brouillon conservé dans le navigateur.
- **Remerciement** personnalisé avec le district choisi.
- **E-mail de confirmation** en malgache, avec la référence, envoyé depuis
  `noreply@0550.site` si le déposant a renseigné son adresse
  (`src/lib/confirmation.ts`).
- **SMS de confirmation : désactivé** depuis le 15 octobre 2026. Le code
  est conservé dans `src/lib/sms.ts` (passerelle Android) ; réactivation
  par la variable `SMS_ACTIF=true` dans Coolify.
- Style « Écharpe » (règles dans [`DESIGN.md`](DESIGN.md), feuille
  `src/app/echarpe.css`).
- Menus visibles sur toutes les pages, toujours dans le même ordre (le
  bouton de la page en cours est grisé et inactif) : **Dossier** (accueil),
  **Birao** (`/birao`, Bureau national ; membres dans `src/data/birao.ts`),
  **Sary** (`/galerie`, galerie de photos), **Podcast** (`/radio`, lecteur
  du direct du Podcast VFM, https://radio.0550.site ; indicateur « LIVE »
  quand la station diffuse ; `/podcast` y renvoie), **Manehoa hevitra**
  (`/sondages`, sondages ouverts au public), **Téléchargement**
  (`/telechargement`, PDF, PPT et PPTX publiés depuis l'admin),
  **Resaho izahay** (adresse e-mail de contact, en pied de page).
- **Sondages** : un vote par sondage et par navigateur ; le participant
  indique son sexe et son district, sans autre donnée personnelle.

### Côté administration (en français)

| Rôle | Connexion | Accès |
|---|---|---|
| Super-administrateur | `ADMIN_USER` / `ADMIN_PASSWORD` (Coolify) | Tous les districts, toutes les actions, gestion des administrateurs |
| Administrateur de district | Compte demandé sur `/admin/inscription`, validé par le super-administrateur (lien reçu par e-mail ou onglet Administrateurs) | Son district uniquement, en lecture ; statistiques, exports, carte, galerie |

Onglets : **Liste des dossiers**, **Consultation fiche par fiche**,
**Statistiques** (exports CSV), **Carte** (districts et communes),
**Galerie photos**, **Sondages** (30 thématiques au plus ; création et
gestion par le super-administrateur, résultats filtrables, comparaisons,
graphiques et exports CSV ; résultats du seul district pour un
administrateur de district), **Téléchargements** (documents publics,
super-administrateur), **Conférence 14 novembre** (archive des inscriptions
aux Tafa & Dinika et des demandes de programme), **Administrateurs**
(super-administrateur). Une fiche
de dossier permet de changer son statut ou de supprimer le dossier
(super-administrateur), et indique si l'e-mail de confirmation est parti.

## Données géographiques

| Fichier | Contenu | Source |
|---|---|---|
| `src/lib/districts.ts` | 24 régions, 120 districts | Projet ONN Board |
| `src/data/referentiel-geo.json` | Communes et fokontany par district | BNGRC via OCHA/HDX (licence CC BY-IGO), complété par 114 communes d'ONN Board (code `ONN-…`, sans fokontany) |
| `public/carte/` | Contours simplifiés des districts et des communes | BNGRC via OCHA/HDX |

Le détail de la construction (correspondance des noms, filtrage des
doublons) est dans [`Modif.md`](Modif.md), lots D2.1 à D2.4.

## Stack

- [Next.js 16](https://nextjs.org/) (App Router) + React 19 + Tailwind CSS 4
- PostgreSQL (`DATABASE_URL`) : dossiers, compteur de références,
  administrateurs. Les migrations (`migrations/`) sont appliquées
  automatiquement au démarrage (`src/lib/schema.ts`).
- Pièces jointes et photos envoyées depuis l'admin : disque du serveur
  (`UPLOAD_DIR`, volume persistant)
- Carte : `d3-geo` ; e-mails : `nodemailer` (boîte LWS)
- Hébergement : VPS avec **Coolify** (image Docker, voir
  [`Dockerfile`](Dockerfile))
- Passerelle SMS Android séparée (désactivée, voir `SMS_ACTIF`) :
  [`android-sms-gateway/README.md`](android-sms-gateway/README.md)

## Développement local

```bash
npm install
cp .env.example .env.local   # puis renseigner les variables
npm run dev
```

Sans `DATABASE_URL`, les pages s'affichent mais l'enregistrement d'un
dossier et l'administration échouent proprement. Pour tester complètement,
pointer `DATABASE_URL` vers une base Postgres de test et appliquer
`migrations/001_init.sql` (les migrations suivantes s'appliquent toutes
seules).

Vérifications avant toute mise en ligne :

```bash
npx tsc --noEmit
npm run build
```

## Variables d'environnement

Voir [`.env.example`](.env.example). À définir dans Coolify (application →
*Environment Variables*), jamais dans un fichier du dépôt :

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Base Postgres interne Coolify |
| `DATABASE_SSL` | `true` seulement pour une base externe exigeant SSL |
| `UPLOAD_DIR` | Dossier des fichiers (fixé à `/app/data/uploads` par le `Dockerfile`) |
| `SMS_GATEWAY_SECRET` | Secret partagé avec l'application Android |
| `SMS_ACTIF` | `true` pour réactiver l'envoi de SMS (désactivé par défaut) |
| `ADMIN_USER` / `ADMIN_PASSWORD` | Super-administrateur |
| `SESSION_SECRET` | Clé des sessions admin (facultative, conseillée) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Envoi des e-mails de validation des administrateurs |
| `SUPER_ADMIN_EMAIL` | Destinataire des demandes d'accès (par défaut doc.malagasy@gmail.com) |
| `SITE_URL` | Adresse publique utilisée dans les liens des e-mails |

## Mettre en ligne une nouvelle version

1. Modifier le code, tester localement (`npm run dev`, puis `npm run build`).
2. Consigner la modification dans [`Modif.md`](Modif.md).
3. GitHub Desktop : *Commit to master*, puis *Push origin*.
4. Coolify reconstruit automatiquement le site (2 à 3 minutes) ; suivi dans
   Coolify → application → *Deployments*. En cas d'échec, voir
   [`serveur.md`](serveur.md) §4.

## Galerie photos

- **Dossier `GALERIE/`** : ajouter, renommer ou supprimer des photos, puis
  Commit et Push. Ordre alphabétique (préfixe `01-`, `02-`… non affiché),
  légende tirée du nom du fichier.
- **Admin → Galerie photos** : envoi immédiat, sans redéploiement (photos
  stockées sur le serveur).
