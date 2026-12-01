# Passerelle SMS Android — VFM 105

Application Android qui tourne sur le téléphone du responsable du projet et
envoie les SMS de confirmation avec sa carte SIM (§13.2 et §22.2 du cahier
des charges).

Projet Android Studio complet dans ce dossier — ouvrir `android-sms-gateway/`
directement dans Android Studio, ou compiler en ligne de commande :

```bash
./gradlew assembleDebug
```

L'APK compilé se trouve ensuite dans `app/build/outputs/apk/debug/app-debug.apk`.

## Fonctionnement (sondage, pas de serveur sur le téléphone)

Le téléphone n'accepte **aucune connexion entrante** — il n'expose rien sur
Internet, pas besoin de tunnel ni d'adresse fixe. À la place, l'application :

1. interroge le site toutes les 15 secondes (`GET /api/sms-gateway/pending`,
   authentifié par un secret partagé) pour savoir si des SMS sont en attente ;
2. envoie chaque SMS avec `SmsManager`, par la carte SIM du +261 38 78 727 61 uniquement ;
3. confirme le résultat au site (`POST /api/sms-gateway/report`).

Un dossier reste enregistré même si le téléphone est éteint ou hors ligne —
le SMS repart automatiquement dès que la passerelle se reconnecte (voir
§23 du cahier des charges : un échec de SMS ne fait jamais perdre le dossier).

## Configuration

Au premier lancement, dans l'application :

- **Adresse du site** : `https://vfm.0550.site`.
- **Secret partagé** : doit être **identique** à la variable d'environnement
  `SMS_GATEWAY_SECRET` configurée dans Coolify (variables d'environnement de l'application). À générer une seule fois
  (chaîne aléatoire longue, ex. `openssl rand -hex 32`) et reporter la même
  valeur des deux côtés.

L'application demande ensuite l'autorisation d'envoyer des SMS (et
d'afficher une notification permanente, obligatoire pour qu'Android laisse
la passerelle tourner en arrière-plan) puis démarre.

## Contrat HTTP avec le serveur

### `GET /api/sms-gateway/pending`

En-tête `X-Gateway-Secret: <secret>`. Réponse :

```json
{ "sms": [{ "reference": "VFM-105-2026-0001", "telephone": "+261340000000", "message": "VFM 105 : ..." }] }
```

### `POST /api/sms-gateway/report`

En-tête `X-Gateway-Secret: <secret>`, corps :

```json
{ "reference": "VFM-105-2026-0001", "succes": true }
```

Les deux routes répondent `401` si le secret est absent ou incorrect, et
`503` si `SMS_GATEWAY_SECRET` n'est pas configuré côté serveur.

## Fiabilité

- **Redémarrage automatique** : si le téléphone redémarre alors que la
  passerelle était active, elle se relance seule (`BootReceiver`).
- **Notification permanente** : requise par Android pour les services de
  fond de longue durée ; affiche l'état du dernier sondage.
- **Téléphone double SIM (version 1.1)** : tous les SMS partent par la carte
  SIM du **+261 38 78 727 61**, quel que soit le réglage « SIM par défaut »
  du téléphone. Elle est choisie une fois (bouton « Choisir la carte SIM » ;
  reconnue d'office si le téléphone lit son numéro, sinon confirmation
  manuelle) et mémorisée. Avant chaque sondage et chaque SMS, l'application
  vérifie qu'elle est présente, prête, au bon numéro et en service. Sinon,
  elle **suspend les envois** (les SMS restent en attente sur le site),
  affiche une alerte (écran et notification) et le signale au site
  (`POST /api/sms-gateway/status`, visible dans l'onglet admin « SMS ») :
  elle ne bascule **jamais** sur l'autre carte SIM. Reprise automatique dès
  que la carte SIM revient.

- **Toujours en surveillance (version 1.2)** : service au premier plan
  relancé par Android (`START_STICKY`), non lié à la liste des applications
  récentes (`stopWithTask=false`), processeur maintenu éveillé (verrou
  partiel), contrôle toutes les 5 minutes par une alarme autorisée en
  veille qui relance la passerelle si Android l'a fermée, relance après
  redémarrage du téléphone et après mise à jour, demande d'exemption de
  l'optimisation de la batterie au démarrage. Le journal signale toute mise
  en veille de plus de 2 minutes.
- **Réglages du téléphone (Huawei)** : Paramètres > Applications >
  Lancement d'application > « VFM 105 – Passerelle SMS » : gestion
  manuelle avec lancement automatique, lancement secondaire et exécution en
  arrière-plan activés ; carte verrouillée dans les applications récentes
  (glisser la carte vers le bas) ; exemption batterie
  (`adb shell dumpsys deviceidle whitelist +com.vfm105.smsgateway`).

## Sécurité

Le secret (`SMS_GATEWAY_SECRET`) est la seule protection empêchant un tiers
d'interroger ces routes et de savoir quels numéros reçoivent des SMS —
à traiter comme un mot de passe : générer une valeur longue et aléatoire,
ne jamais la commiter en clair, et la changer si elle a pu fuiter.
