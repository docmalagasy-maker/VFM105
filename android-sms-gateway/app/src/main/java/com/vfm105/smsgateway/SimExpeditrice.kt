package com.vfm105.smsgateway

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.SmsManager
import android.telephony.SubscriptionInfo
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat

/**
 * Carte SIM d'envoi des SMS : celle du +261 38 78 727 61, dans un téléphone
 * double SIM. Elle est choisie une fois dans l'application et mémorisée
 * (identifiant d'abonnement Android, stable tant que la même carte reste dans
 * le téléphone). Tous les SMS partent par elle, quel que soit le réglage
 * « SIM par défaut pour les SMS » du téléphone ; si elle est absente,
 * désactivée ou sans réseau, la passerelle suspend les envois et ne passe
 * jamais sur l'autre carte SIM.
 */
object SimExpeditrice {

    const val NUMERO = "+261387872761"
    const val NUMERO_AFFICHE = "+261 38 78 727 61"

    /** Carte SIM présente dans le téléphone. */
    data class Sim(
        val id: Int,
        /** Emplacement 1 ou 2. */
        val emplacement: Int,
        val operateur: String,
        /** Numéro lu sur la carte SIM (format +261…), souvent absent selon l'opérateur. */
        val numero: String?
    ) {
        val libelle: String
            get() = "SIM $emplacement · $operateur · " + (numero?.let { afficher(it) } ?: "numéro non lu par le téléphone")
    }

    /** Résultat du contrôle fait avant chaque sondage et avant chaque SMS. */
    sealed class Etat {
        data class Disponible(val sim: Sim, val gestionnaire: SmsManager) : Etat()
        data class Indisponible(val raison: String) : Etat()
    }

    val permissions: Array<String>
        get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            arrayOf(Manifest.permission.READ_PHONE_STATE, Manifest.permission.READ_PHONE_NUMBERS)
        } else {
            arrayOf(Manifest.permission.READ_PHONE_STATE)
        }

    private fun autorise(context: Context, permission: String) =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    fun peutLireLesSim(context: Context) = autorise(context, Manifest.permission.READ_PHONE_STATE)

    /** Numéro au format +261XXXXXXXXX (0XX…, 261…, +261…), ou null. */
    fun normaliser(numero: String?): String? {
        val chiffres = numero?.filter { it.isDigit() || it == '+' } ?: return null
        val n = when {
            chiffres.startsWith("+") -> chiffres
            chiffres.startsWith("00") -> "+" + chiffres.drop(2)
            chiffres.startsWith("261") -> "+$chiffres"
            chiffres.startsWith("0") && chiffres.length == 10 -> "+261" + chiffres.drop(1)
            chiffres.length == 9 -> "+261$chiffres"
            else -> return null
        }
        return n.takeIf { it.length >= 8 }
    }

    fun afficher(numero: String): String =
        Regex("""^\+261(\d{2})(\d{2})(\d{3})(\d{2})$""").replace(numero, "+261 $1 $2 $3 $4")

    /** Cartes SIM actives du téléphone (vide sans l'autorisation « Téléphone »). */
    @Suppress("MissingPermission")
    fun lister(context: Context): List<Sim> {
        if (!peutLireLesSim(context)) return emptyList()
        val gestionnaire = context.getSystemService(SubscriptionManager::class.java) ?: return emptyList()
        val infos: List<SubscriptionInfo> = try {
            gestionnaire.activeSubscriptionInfoList ?: emptyList()
        } catch (erreur: SecurityException) {
            emptyList()
        }
        return infos.sortedBy { it.simSlotIndex }.map { info ->
            Sim(
                id = info.subscriptionId,
                emplacement = info.simSlotIndex + 1,
                operateur = (info.carrierName ?: info.displayName ?: "").toString().ifBlank { "opérateur inconnu" },
                numero = numeroDe(context, gestionnaire, info)
            )
        }
    }

    @Suppress("MissingPermission", "DEPRECATION")
    private fun numeroDe(context: Context, gestionnaire: SubscriptionManager, info: SubscriptionInfo): String? =
        try {
            val brut = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (autorise(context, Manifest.permission.READ_PHONE_NUMBERS)) gestionnaire.getPhoneNumber(info.subscriptionId) else null
            } else {
                info.number
            }
            normaliser(brut?.takeIf { it.isNotBlank() })
        } catch (erreur: SecurityException) {
            null
        }

    /** Carte SIM dont le numéro lu est le +261 38 78 727 61, s'il y en a une. */
    fun detecter(context: Context): Sim? = lister(context).firstOrNull { it.numero == NUMERO }

    /**
     * Vérifie la carte SIM mémorisée : choisie, présente, prête, au bon numéro
     * (quand le téléphone sait le lire) et en service.
     */
    fun verifier(context: Context): Etat {
        val id = Prefs.simId(context)
        if (id == SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
            return Etat.Indisponible("carte SIM du $NUMERO_AFFICHE non choisie dans l'application")
        }
        if (!peutLireLesSim(context)) {
            return Etat.Indisponible("autorisation « Téléphone » refusée : impossible de vérifier la carte SIM")
        }
        val sim = lister(context).firstOrNull { it.id == id }
            ?: return Etat.Indisponible("carte SIM du $NUMERO_AFFICHE absente ou désactivée (${Prefs.simLibelle(context)})")
        if (sim.numero != null && sim.numero != NUMERO) {
            return Etat.Indisponible("la carte SIM ${sim.emplacement} porte le numéro ${afficher(sim.numero)}, pas le $NUMERO_AFFICHE")
        }
        val telephonie = context.getSystemService(TelephonyManager::class.java)?.createForSubscriptionId(id)
        if (telephonie != null && telephonie.simState != TelephonyManager.SIM_STATE_READY) {
            return Etat.Indisponible("carte SIM du $NUMERO_AFFICHE pas prête (code PIN, carte bloquée ou en cours d'activation)")
        }
        val gestionnaire = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(SmsManager::class.java).createForSubscriptionId(id)
        } else {
            @Suppress("DEPRECATION")
            SmsManager.getSmsManagerForSubscriptionId(id)
        }
        return Etat.Disponible(sim, gestionnaire)
    }
}
