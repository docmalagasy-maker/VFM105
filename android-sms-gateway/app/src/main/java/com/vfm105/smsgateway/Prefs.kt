package com.vfm105.smsgateway

import android.content.Context
import android.telephony.SubscriptionManager

/** Paramètres persistés localement (adresse du site, secret, état voulu, carte SIM d'envoi). */
object Prefs {
    private const val FICHIER = "vfm105_gateway_prefs"
    private const val CLE_URL = "server_url"
    private const val CLE_SECRET = "secret"
    private const val CLE_ACTIF = "actif"
    private const val CLE_SIM_ID = "sim_id"
    private const val CLE_SIM_LIBELLE = "sim_libelle"
    private const val URL_PAR_DEFAUT = "https://vfm.0550.site"

    fun sauvegarder(context: Context, url: String, secret: String) {
        prefs(context).edit()
            .putString(CLE_URL, url)
            .putString(CLE_SECRET, secret)
            .apply()
    }

    fun url(context: Context): String =
        prefs(context).getString(CLE_URL, URL_PAR_DEFAUT) ?: URL_PAR_DEFAUT

    fun secret(context: Context): String =
        prefs(context).getString(CLE_SECRET, "") ?: ""

    fun definirActif(context: Context, actif: Boolean) {
        prefs(context).edit().putBoolean(CLE_ACTIF, actif).apply()
    }

    fun estActif(context: Context): Boolean = prefs(context).getBoolean(CLE_ACTIF, false)

    /** Carte SIM d'envoi mémorisée : identifiant d'abonnement Android et description lisible. */
    fun memoriserSim(context: Context, sim: SimExpeditrice.Sim) {
        prefs(context).edit()
            .putInt(CLE_SIM_ID, sim.id)
            .putString(CLE_SIM_LIBELLE, sim.libelle)
            .apply()
    }

    fun simId(context: Context): Int =
        prefs(context).getInt(CLE_SIM_ID, SubscriptionManager.INVALID_SUBSCRIPTION_ID)

    fun simLibelle(context: Context): String =
        prefs(context).getString(CLE_SIM_LIBELLE, "") ?: ""

    private fun prefs(context: Context) =
        context.getSharedPreferences(FICHIER, Context.MODE_PRIVATE)
}
