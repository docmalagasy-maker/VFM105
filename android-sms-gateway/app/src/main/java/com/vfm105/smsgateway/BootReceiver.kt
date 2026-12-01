package com.vfm105.smsgateway

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import androidx.core.content.ContextCompat

/**
 * Garde la passerelle en vie : la redémarre après un redémarrage du téléphone
 * ou une mise à jour de l'application, et la contrôle toutes les 5 minutes
 * (alarme autorisée même en veille) pour la relancer si Android l'a fermée.
 */
class BootReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_RELANCE = "com.vfm105.smsgateway.RELANCE"
        private const val DELAI_MS = 5 * 60 * 1000L

        /** Programme le prochain contrôle (dans `delai` ms) ; appelé à chaque démarrage du service et à chaque contrôle. */
        fun programmer(context: Context, delai: Long = DELAI_MS) {
            val intent = PendingIntent.getBroadcast(
                context, 0,
                Intent(context, BootReceiver::class.java).setAction(ACTION_RELANCE),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            context.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(
                AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime() + delai,
                intent
            )
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        val demarrage = action == Intent.ACTION_BOOT_COMPLETED ||
            action == "android.intent.action.QUICKBOOT_POWERON" ||
            action == "com.htc.intent.action.QUICKBOOT_POWERON" ||
            action == Intent.ACTION_MY_PACKAGE_REPLACED
        if (!demarrage && action != ACTION_RELANCE) return
        // Passerelle arrêtée volontairement avec le bouton : on ne la relance pas.
        if (!Prefs.estActif(context)) return
        if (action == ACTION_RELANCE && GatewayState.actif.value) {
            programmer(context)
            return
        }
        try {
            ContextCompat.startForegroundService(context, Intent(context, GatewayService::class.java))
            GatewayLog.ajouter(
                when (action) {
                    ACTION_RELANCE -> "Passerelle fermée par Android : relancée automatiquement."
                    Intent.ACTION_MY_PACKAGE_REPLACED -> "Application mise à jour : passerelle relancée."
                    else -> "Téléphone redémarré : passerelle relancée."
                }
            )
        } catch (erreur: Exception) {
            GatewayLog.ajouter("Relance impossible : ${erreur.message}")
            programmer(context)
        }
    }
}
