package com.vfm105.smsgateway

import android.content.Context
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject

/**
 * Historique des SMS envoyés par la passerelle, affiché sur l'écran principal
 * (comme la rubrique « Historique des envois » de l'onglet SMS du site).
 * Conservé dans un fichier de l'application : 300 SMS au plus, du plus récent
 * au plus ancien.
 */
object SmsHistorique {

    enum class Statut { EN_COURS, ENVOYE, ECHEC, SUSPENDU }

    data class Entree(
        val reference: String,
        val telephone: String,
        val message: String,
        val date: Long,
        val statut: Statut,
        /** Raison d'un échec ou d'une suspension. */
        val detail: String? = null,
        /** Accusé de l'opérateur : recu, indisponible, non_remis. */
        val remise: String? = null
    )

    private const val FICHIER = "historique_sms.json"
    private const val MAXIMUM = 300

    private val _entrees = MutableStateFlow<List<Entree>>(emptyList())
    val entrees: StateFlow<List<Entree>> = _entrees
    private var charge = false

    @Synchronized
    fun charger(context: Context) {
        if (charge) return
        charge = true
        _entrees.value = try {
            val tableau = JSONArray(File(context.filesDir, FICHIER).readText())
            (0 until tableau.length()).map { i ->
                val o = tableau.getJSONObject(i)
                Entree(
                    reference = o.getString("reference"),
                    telephone = o.getString("telephone"),
                    message = o.getString("message"),
                    date = o.getLong("date"),
                    statut = Statut.valueOf(o.getString("statut")),
                    detail = o.optString("detail").ifEmpty { null },
                    remise = o.optString("remise").ifEmpty { null }
                )
            }
        } catch (erreur: Exception) {
            emptyList()
        }
    }

    /** Nouvel envoi (ou nouvel essai d'un SMS déjà connu, remis par le site). */
    fun commencer(context: Context, reference: String, telephone: String, message: String) =
        modifier(context) { liste ->
            listOf(Entree(reference, telephone, message, System.currentTimeMillis(), Statut.EN_COURS)) +
                liste.filter { it.reference != reference }
        }

    fun terminer(context: Context, reference: String, statut: Statut, detail: String? = null) =
        modifier(context) { liste ->
            liste.map { if (it.reference == reference) it.copy(statut = statut, detail = detail) else it }
        }

    fun remise(context: Context, reference: String, remise: String) =
        modifier(context) { liste -> liste.map { if (it.reference == reference) it.copy(remise = remise) else it } }

    fun effacer(context: Context) = modifier(context) { emptyList() }

    @Synchronized
    private fun modifier(context: Context, transformation: (List<Entree>) -> List<Entree>) {
        charger(context)
        val liste = transformation(_entrees.value).take(MAXIMUM)
        _entrees.value = liste
        try {
            val tableau = JSONArray()
            liste.forEach { e ->
                tableau.put(JSONObject().apply {
                    put("reference", e.reference)
                    put("telephone", e.telephone)
                    put("message", e.message)
                    put("date", e.date)
                    put("statut", e.statut.name)
                    if (e.detail != null) put("detail", e.detail)
                    if (e.remise != null) put("remise", e.remise)
                })
            }
            File(context.filesDir, FICHIER).writeText(tableau.toString())
        } catch (erreur: Exception) {
            GatewayLog.ajouter("Historique non enregistré : ${erreur.message}")
        }
    }
}
