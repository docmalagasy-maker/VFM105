package com.vfm105.smsgateway

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.telephony.SmsManager
import android.telephony.SmsMessage
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Service au premier plan qui interroge périodiquement le serveur VFM 105
 * pour relever les SMS en attente et les envoie avec la carte SIM du
 * +261 38 78 727 61 (SimExpeditrice), jamais avec l'autre carte SIM.
 * Ne reçoit jamais de requête entrante : aucun visiteur du site ne peut donc
 * déclencher un envoi depuis l'extérieur.
 */
class GatewayService : Service() {

    private val portee = CoroutineScope(Dispatchers.IO + Job())
    private var boucleDemarree = false

    /** Garde le processeur éveillé, écran éteint, pour que le sondage continue toutes les 15 s. */
    private var verrouEveil: PowerManager.WakeLock? = null

    /** Raison de la suspension en cours (carte SIM d'envoi indisponible), null si les envois tournent. */
    @Volatile
    private var suspension: String? = null

    companion object {
        private const val ID_CANAL = "passerelle_sms"
        private const val ID_CANAL_ALERTE = "passerelle_sms_alerte"
        private const val ID_NOTIFICATION = 1
        private const val ID_ALERTE = 2
        private const val INTERVALLE_MS = 15_000L
        private const val ACTION_REMISE = "com.vfm105.smsgateway.SMS_REMIS"
        private const val SCHEMA_REMISE = "remise"
    }

    /** Carte SIM d'envoi devenue indisponible pendant un envoi : on s'arrête sans rien signaler au site. */
    private class SimPerdue(raison: String) : Exception(raison)

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        creerCanauxNotification()
        SmsHistorique.charger(this)
        GatewayState.definirActif(true)
        GatewayApi.version = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: ""
        } catch (erreur: Exception) {
            ""
        }
        GatewayLog.ajouter("Passerelle ${GatewayApi.version} démarrée — envois par le ${SimExpeditrice.NUMERO_AFFICHE}")
        val energie = getSystemService(PowerManager::class.java)
        GatewayLog.ajouter(
            if (energie.isIgnoringBatteryOptimizations(packageName)) "Batterie : passerelle exemptée de mise en veille."
            else "ATTENTION batterie : Android peut endormir la passerelle (Paramètres > Applications > VFM 105 – Passerelle SMS > Batterie)."
        )
        verrouEveil = energie
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "VfmGateway::sondage")
            .apply { setReferenceCounted(false); acquire() }
        ContextCompat.registerReceiver(
            this, recepteurRemise,
            IntentFilter(ACTION_REMISE).apply { addDataScheme(SCHEMA_REMISE) },
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
    }

    /**
     * Accusé de remise de l'opérateur, reçu parfois plusieurs minutes après l'envoi :
     * reçu par le destinataire, téléphone éteint ou injoignable (l'opérateur réessaie),
     * ou définitivement non remis.
     */
    private val recepteurRemise = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val reference = intent.data?.schemeSpecificPart ?: return
            val pdu = intent.getByteArrayExtra("pdu") ?: return
            @Suppress("DEPRECATION")
            val message = SmsMessage.createFromPdu(pdu, intent.getStringExtra("format") ?: "3gpp") ?: return
            // TP-Status (3GPP 23.040) : 0x00-0x1F remis, 0x20-0x3F échec temporaire, au-delà échec définitif.
            val remise = when (message.status and 0x7F) {
                in 0x00..0x1F -> "recu"
                in 0x20..0x3F -> "indisponible"
                else -> "non_remis"
            }
            GatewayLog.ajouter("Remise $reference : $remise")
            SmsHistorique.remise(context, reference, remise)
            val url = Prefs.url(context)
            val secret = Prefs.secret(context)
            portee.launch {
                try {
                    GatewayApi.signalerResultat(url, secret, reference, true, remise)
                } catch (erreur: Exception) {
                    GatewayLog.ajouter("Échec du signalement de remise $reference : ${erreur.message}")
                }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(ID_NOTIFICATION, construireNotification("En attente du premier sondage..."))
        // Contrôle toutes les 5 minutes : relance si Android a fermé la passerelle.
        BootReceiver.programmer(this)
        if (!boucleDemarree) {
            boucleDemarree = true
            demarrerBoucle()
        }
        return START_STICKY
    }

    /** Application balayée de la liste des applications récentes : relance dans 2 secondes. */
    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        if (Prefs.estActif(this)) {
            GatewayLog.ajouter("Application fermée depuis les applications récentes : relance.")
            BootReceiver.programmer(this, 2_000L)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        portee.cancel()
        unregisterReceiver(recepteurRemise)
        verrouEveil?.release()
        // Service arrêté par Android (et non par le bouton) : relance rapide.
        if (Prefs.estActif(this)) BootReceiver.programmer(this, 5_000L)
        GatewayState.definirActif(false)
        GatewayState.definirSuspension(null)
    }

    private fun demarrerBoucle() {
        val contexte = applicationContext
        portee.launch {
            while (true) {
                sonder(contexte)
                val avantPause = SystemClock.elapsedRealtime()
                delay(INTERVALLE_MS)
                // Une pause de 15 s qui dure des minutes : Android a mis la passerelle en veille.
                val pause = SystemClock.elapsedRealtime() - avantPause
                if (pause > INTERVALLE_MS + 2 * 60_000L) {
                    GatewayLog.ajouter("Passerelle endormie par Android pendant ${pause / 60_000} min.")
                }
            }
        }
    }

    private fun sonder(contexte: Context) {
        val url = Prefs.url(contexte)
        val secret = Prefs.secret(contexte)
        if (secret.isBlank()) {
            GatewayLog.ajouter("Secret non configuré, sondage ignoré.")
            return
        }
        // Carte SIM d'envoi vérifiée avant de prendre le moindre SMS : sinon les envois sont suspendus
        // (les SMS restent en attente sur le site) et rien ne part par l'autre carte SIM.
        when (val etat = SimExpeditrice.verifier(contexte)) {
            is SimExpeditrice.Etat.Indisponible -> {
                suspendre(url, secret, etat.raison)
                return
            }
            is SimExpeditrice.Etat.Disponible -> reprendre(url, secret, etat.sim)
        }
        try {
            val liste = GatewayApi.recupererEnAttente(url, secret)
            if (liste.isEmpty()) {
                majNotification("Aucun SMS en attente")
            } else {
                GatewayLog.ajouter("${liste.size} SMS à envoyer")
                var traites = 0
                for (sms in liste) {
                    try {
                        envoyerEtSignaler(contexte, url, secret, sms)
                        traites++
                    } catch (perte: SimPerdue) {
                        // Les SMS non envoyés repartiront du site après la reprise (au bout de 10 min au plus).
                        suspendre(url, secret, perte.message ?: "carte SIM d'envoi indisponible")
                        break
                    }
                }
                majNotification("$traites SMS traité(s)")
            }
        } catch (erreur: Exception) {
            GatewayLog.ajouter("Erreur de sondage : ${erreur.message}")
            majNotification("Erreur de connexion au serveur")
        }
    }

    /** Suspend les envois et le signale : journal, notification d'alerte, onglet SMS du site. */
    private fun suspendre(url: String, secret: String, raison: String) {
        val nouvelle = suspension != raison
        suspension = raison
        GatewayState.definirSuspension(raison)
        if (nouvelle) {
            GatewayLog.ajouter("ENVOIS SUSPENDUS : $raison")
            alerter(raison)
        }
        majNotification("Envois suspendus : carte SIM du ${SimExpeditrice.NUMERO_AFFICHE} indisponible")
        try {
            GatewayApi.signalerEtat(url, secret, false, raison)
        } catch (erreur: Exception) {
            if (nouvelle) GatewayLog.ajouter("Signalement au site impossible : ${erreur.message}")
        }
    }

    private fun reprendre(url: String, secret: String, sim: SimExpeditrice.Sim) {
        if (suspension == null) return
        suspension = null
        GatewayState.definirSuspension(null)
        GatewayLog.ajouter("Carte SIM d'envoi de nouveau disponible (${sim.libelle}) : reprise des envois")
        getSystemService(NotificationManager::class.java).cancel(ID_ALERTE)
        try {
            GatewayApi.signalerEtat(url, secret, true, null)
        } catch (erreur: Exception) {
            GatewayLog.ajouter("Signalement de la reprise impossible : ${erreur.message}")
        }
    }

    private fun envoyerEtSignaler(contexte: Context, url: String, secret: String, sms: SmsAEnvoyer) {
        SmsHistorique.commencer(contexte, sms.reference, sms.telephone, sms.message)
        val erreur = try {
            envoyerSms(contexte, sms.telephone, sms.message, sms.reference)
        } catch (perte: SimPerdue) {
            SmsHistorique.terminer(contexte, sms.reference, SmsHistorique.Statut.SUSPENDU, perte.message)
            throw perte
        } catch (exception: Exception) {
            exception.message ?: "erreur inconnue"
        }
        SmsHistorique.terminer(
            contexte, sms.reference,
            if (erreur == null) SmsHistorique.Statut.ENVOYE else SmsHistorique.Statut.ECHEC, erreur
        )
        if (erreur == null) GatewayLog.ajouter("SMS envoyé à ${sms.telephone} (${sms.reference})")
        else GatewayLog.ajouter("Échec d'envoi à ${sms.telephone} (${sms.reference}) : $erreur")
        try {
            GatewayApi.signalerResultat(url, secret, sms.reference, erreur == null)
        } catch (exception: Exception) {
            GatewayLog.ajouter("Échec du signalement pour ${sms.reference} : ${exception.message}")
        }
    }

    /**
     * Envoie le SMS par la carte SIM d'envoi (vérifiée juste avant) et attend le
     * compte rendu du réseau. Renvoie null si toutes les parties sont parties,
     * sinon la raison de l'échec. Lève SimPerdue si la carte SIM n'est plus
     * utilisable (absente, sans réseau) : le SMS n'est alors pas compté en échec.
     */
    private fun envoyerSms(contexte: Context, telephone: String, message: String, reference: String): String? {
        val gestionnaire = when (val etat = SimExpeditrice.verifier(contexte)) {
            is SimExpeditrice.Etat.Indisponible -> throw SimPerdue(etat.raison)
            is SimExpeditrice.Etat.Disponible -> etat.gestionnaire
        }
        val parties = gestionnaire.divideMessage(message)
        val action = "$packageName.SMS_ENVOYE.$reference"
        val restantes = CountDownLatch(parties.size)
        val codes = mutableListOf<Int>()
        val recepteur = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                synchronized(codes) { codes.add(resultCode) }
                restantes.countDown()
            }
        }
        ContextCompat.registerReceiver(this, recepteur, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
        try {
            val accuses = ArrayList(parties.indices.map { index ->
                PendingIntent.getBroadcast(
                    this, index, Intent(action).setPackage(packageName),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_ONE_SHOT
                )
            })
            // Accusé de remise demandé sur la dernière partie seulement : un compte rendu par SMS.
            // Modifiable, car Android y ajoute le rapport de l'opérateur (« pdu »).
            val remise = PendingIntent.getBroadcast(
                this, reference.hashCode(),
                Intent(ACTION_REMISE, Uri.fromParts(SCHEMA_REMISE, reference, null)).setPackage(packageName),
                PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            val remises = ArrayList(parties.indices.map { index -> if (index == parties.lastIndex) remise else null })
            if (parties.size > 1) gestionnaire.sendMultipartTextMessage(telephone, null, parties, accuses, remises)
            else gestionnaire.sendTextMessage(telephone, null, message, accuses[0], remise)
            if (!restantes.await(90, TimeUnit.SECONDS)) return "pas de réponse du réseau après 90 s"
        } finally {
            unregisterReceiver(recepteur)
        }
        val echec = synchronized(codes) { codes.firstOrNull { it != Activity.RESULT_OK } } ?: return null
        return when (echec) {
            SmsManager.RESULT_ERROR_NO_SERVICE ->
                throw SimPerdue("carte SIM du ${SimExpeditrice.NUMERO_AFFICHE} sans réseau mobile")
            SmsManager.RESULT_ERROR_RADIO_OFF ->
                throw SimPerdue("réseau mobile coupé sur la carte SIM du ${SimExpeditrice.NUMERO_AFFICHE} (mode avion ?)")
            SmsManager.RESULT_ERROR_NULL_PDU -> "message invalide"
            SmsManager.RESULT_ERROR_GENERIC_FAILURE -> "refusé par l'opérateur (crédit, forfait ou numéro ?)"
            else -> "code d'erreur $echec"
        }
    }

    private fun creerCanauxNotification() {
        val gestionnaire = getSystemService(NotificationManager::class.java)
        gestionnaire.createNotificationChannel(
            NotificationChannel(ID_CANAL, getString(R.string.notification_channel_name), NotificationManager.IMPORTANCE_LOW)
        )
        gestionnaire.createNotificationChannel(
            NotificationChannel(ID_CANAL_ALERTE, getString(R.string.notification_channel_alert), NotificationManager.IMPORTANCE_HIGH)
        )
    }

    private fun ouvrirApplication(): PendingIntent = PendingIntent.getActivity(
        this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    private fun alerter(raison: String) {
        val notification = NotificationCompat.Builder(this, ID_CANAL_ALERTE)
            .setContentTitle(getString(R.string.alert_title))
            .setContentText(raison)
            .setStyle(NotificationCompat.BigTextStyle().bigText("$raison\n${getString(R.string.alert_text)}"))
            .setSmallIcon(android.R.drawable.stat_notify_error)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(ouvrirApplication())
            .setOngoing(true)
            .build()
        getSystemService(NotificationManager::class.java).notify(ID_ALERTE, notification)
    }

    private fun construireNotification(texte: String): Notification =
        NotificationCompat.Builder(this, ID_CANAL)
            .setContentTitle(getString(R.string.notification_title))
            .setContentText(texte)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentIntent(ouvrirApplication())
            .setOngoing(true)
            .build()

    private fun majNotification(texte: String) {
        val gestionnaire = getSystemService(NotificationManager::class.java)
        gestionnaire.notify(ID_NOTIFICATION, construireNotification(texte))
    }
}
