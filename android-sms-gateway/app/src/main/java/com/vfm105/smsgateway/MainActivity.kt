package com.vfm105.smsgateway

import android.Manifest
import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.telephony.SubscriptionManager
import android.view.LayoutInflater
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.vfm105.smsgateway.databinding.ActivityMainBinding
import com.vfm105.smsgateway.databinding.EntetePrincipalBinding
import com.vfm105.smsgateway.databinding.LigneSmsBinding
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/**
 * Écran principal : état de la passerelle avec son bouton Démarrer / Arrêter,
 * carte SIM d'envoi et historique des SMS (présentation inspirée de
 * l'historique de l'onglet SMS du site). Adresse du site et clé secrète :
 * menu ⋮ > Paramètres.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var entete: EntetePrincipalBinding
    private val adaptateur = AdaptateurSms()
    private var pulsation: AnimatorSet? = null

    /** Démarrage : autorisations SMS, téléphone (cartes SIM) et notifications. */
    private val demandePermissions = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { resultats ->
        when {
            resultats[Manifest.permission.SEND_SMS] != true ->
                Toast.makeText(this, getString(R.string.permission_required), Toast.LENGTH_LONG).show()
            !SimExpeditrice.peutLireLesSim(this) ->
                Toast.makeText(this, getString(R.string.permission_phone_required), Toast.LENGTH_LONG).show()
            else -> demarrerAvecSim()
        }
    }

    /** Choix de la carte SIM : autorisation « Téléphone » d'abord. */
    private val demandePermissionsSim = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        if (SimExpeditrice.peutLireLesSim(this)) choisirSim(demarrerEnsuite = false)
        else Toast.makeText(this, getString(R.string.permission_phone_required), Toast.LENGTH_LONG).show()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        setSupportActionBar(binding.barre)

        // Le gestionnaire de disposition d'abord : l'en-tête est créé avec la liste pour parent.
        binding.listeSms.layoutManager = LinearLayoutManager(this)
        entete = EntetePrincipalBinding.inflate(layoutInflater, binding.listeSms, false)
        binding.listeSms.adapter = adaptateur
        SmsHistorique.charger(this)

        entete.boutonEtat.setOnClickListener {
            if (GatewayState.actif.value) confirmerArret() else enregistrerParametresEtDemarrer()
        }
        entete.carteSim.setOnClickListener { ouvrirChoixSim() }

        lifecycleScope.launch {
            GatewayState.actif.combine(GatewayState.suspension) { actif, raison -> actif to raison }
                .collect { (actif, raison) -> afficherEtat(actif, raison) }
        }
        lifecycleScope.launch {
            SmsHistorique.entrees.collect { liste ->
                adaptateur.submitList(liste)
                afficherBilan(liste)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        afficherSim()
    }

    override fun onDestroy() {
        pulsation?.cancel()
        super.onDestroy()
    }

    // ---------- Menu ⋮ ----------

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menuInflater.inflate(R.menu.menu_principal, menu)
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean = when (item.itemId) {
        R.id.menu_parametres -> {
            startActivity(Intent(this, ParametresActivity::class.java)); true
        }
        R.id.menu_sim -> {
            ouvrirChoixSim(); true
        }
        R.id.menu_journal -> {
            afficherJournal(); true
        }
        R.id.menu_effacer -> {
            AlertDialog.Builder(this)
                .setTitle(R.string.menu_clear)
                .setMessage("Effacer l'historique des SMS affiché sur ce téléphone ? L'historique du site n'est pas touché.")
                .setPositiveButton("Effacer") { _, _ -> SmsHistorique.effacer(this) }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            true
        }
        else -> super.onOptionsItemSelected(item)
    }

    private fun afficherJournal() {
        val texte = TextView(this).apply {
            text = GatewayLog.lignes.value.joinToString("\n").ifEmpty { "Journal vide." }
            typeface = Typeface.MONOSPACE
            textSize = 12f
            setTextIsSelectable(true)
            val marge = (20 * resources.displayMetrics.density).toInt()
            setPadding(marge, marge / 2, marge, 0)
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.menu_log)
            .setView(ScrollView(this).apply { addView(texte) })
            .setPositiveButton(android.R.string.ok, null)
            .show()
    }

    // ---------- État de la passerelle ----------

    /** Active (vert), envois suspendus (rouge) ou arrêtée (gris) : couleurs, textes, bouton. */
    private fun afficherEtat(actif: Boolean, suspension: String?) {
        val c = { id: Int -> ContextCompat.getColor(this, id) }
        val (fond, bord, point, titre) = when {
            actif && suspension != null -> listOf(c(R.color.echec_fond), c(R.color.rouge), c(R.color.rouge), c(R.color.echec_texte))
            actif -> listOf(c(R.color.ok_fond), c(R.color.vert), c(R.color.vert), c(R.color.ok_texte))
            else -> listOf(c(R.color.blanc), c(R.color.ligne), c(R.color.off_bord), c(R.color.navy))
        }
        entete.carteEtat.setCardBackgroundColor(fond)
        entete.carteEtat.strokeColor = bord
        teinter(entete.point, point)
        teinter(entete.halo, point)
        entete.texteEtat.setTextColor(titre)
        entete.texteEtat.text = getString(
            when {
                actif && suspension != null -> R.string.status_suspended
                actif -> R.string.status_running
                else -> R.string.status_stopped
            }
        )
        entete.detailEtat.text = getString(if (actif) R.string.status_running_detail else R.string.status_stopped_detail)
        entete.texteSuspension.visibility = if (actif && suspension != null) View.VISIBLE else View.GONE
        if (suspension != null) {
            entete.texteSuspension.text = "⚠ $suspension. Aucun SMS ne part par l'autre carte SIM."
            pastille(entete.texteSuspension, R.color.echec_fond, R.color.echec_bord, R.color.echec_texte)
        }

        // Bouton : grand bouton vert « Démarrer » quand la passerelle est arrêtée,
        // bouton blanc à contour rouge « Arrêter » quand elle tourne.
        val bouton = entete.boutonEtat
        if (actif) {
            bouton.text = getString(R.string.button_stop)
            bouton.setIconResource(R.drawable.ic_arret)
            bouton.backgroundTintList = ColorStateList.valueOf(c(R.color.blanc))
            bouton.strokeColor = ColorStateList.valueOf(c(R.color.rouge))
            bouton.strokeWidth = (2 * resources.displayMetrics.density).toInt()
            bouton.setTextColor(c(R.color.rouge))
            bouton.iconTint = ColorStateList.valueOf(c(R.color.rouge))
        } else {
            bouton.text = getString(R.string.button_start)
            bouton.setIconResource(R.drawable.ic_lecture)
            bouton.backgroundTintList = ColorStateList.valueOf(c(R.color.vert))
            bouton.strokeWidth = 0
            bouton.setTextColor(c(R.color.blanc))
            bouton.iconTint = ColorStateList.valueOf(c(R.color.blanc))
        }
        animerPoint(actif)
        supportActionBar?.subtitle = if (actif) "VFM 105 · en surveillance" else "VFM 105 · arrêtée"
        afficherSim()
    }

    /** Point d'état qui « respire » tant que la passerelle tourne. */
    private fun animerPoint(actif: Boolean) {
        pulsation?.cancel()
        pulsation = null
        entete.halo.alpha = 0f
        if (!actif) return
        val halo = entete.halo
        pulsation = AnimatorSet().apply {
            playTogether(
                ObjectAnimator.ofFloat(halo, View.ALPHA, 0.45f, 0f).apply { repeatCount = ValueAnimator.INFINITE },
                ObjectAnimator.ofFloat(halo, View.SCALE_X, 0.5f, 1f).apply { repeatCount = ValueAnimator.INFINITE },
                ObjectAnimator.ofFloat(halo, View.SCALE_Y, 0.5f, 1f).apply { repeatCount = ValueAnimator.INFINITE }
            )
            duration = 1600
            start()
        }
    }

    private fun teinter(vue: View, couleur: Int) {
        val fond = vue.background.mutate() as GradientDrawable
        fond.setColor(couleur)
    }

    private fun confirmerArret() {
        AlertDialog.Builder(this)
            .setTitle(R.string.button_stop)
            .setMessage("Plus aucun SMS ne sera envoyé tant que la passerelle restera arrêtée, et elle ne redémarrera pas seule.")
            .setPositiveButton("Arrêter") { _, _ -> arreterPasserelle() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun enregistrerParametresEtDemarrer() {
        if (Prefs.secret(this).isBlank()) {
            Toast.makeText(this, getString(R.string.settings_missing), Toast.LENGTH_LONG).show()
            startActivity(Intent(this, ParametresActivity::class.java))
            return
        }
        val permissionsNecessaires = mutableListOf(Manifest.permission.SEND_SMS)
        permissionsNecessaires.addAll(SimExpeditrice.permissions)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissionsNecessaires.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        demandePermissions.launch(permissionsNecessaires.toTypedArray())
    }

    // ---------- Carte SIM d'envoi ----------

    private fun ouvrirChoixSim() {
        if (SimExpeditrice.peutLireLesSim(this)) choisirSim(demarrerEnsuite = false)
        else demandePermissionsSim.launch(SimExpeditrice.permissions)
    }

    /**
     * Démarre la passerelle une fois la carte SIM d'envoi connue : déjà
     * mémorisée, reconnue par son numéro, ou choisie maintenant.
     */
    private fun demarrerAvecSim() {
        if (Prefs.simId(this) == SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
            val reconnue = SimExpeditrice.detecter(this)
            if (reconnue == null) {
                choisirSim(demarrerEnsuite = true)
                return
            }
            Prefs.memoriserSim(this, reconnue)
            GatewayLog.ajouter("Carte SIM d'envoi reconnue par son numéro : ${reconnue.libelle}")
            afficherSim()
        }
        demarrerPasserelle()
    }

    /** Liste des cartes SIM du téléphone ; celle du +261 38 78 727 61 est signalée si le téléphone lit son numéro. */
    private fun choisirSim(demarrerEnsuite: Boolean) {
        val sims = SimExpeditrice.lister(this)
        if (sims.isEmpty()) {
            AlertDialog.Builder(this)
                .setTitle(R.string.button_choose_sim)
                .setMessage("Aucune carte SIM active n'est détectée dans le téléphone.")
                .setPositiveButton(android.R.string.ok, null)
                .show()
            return
        }
        val memorisee = Prefs.simId(this)
        val libelles = sims.map { sim ->
            buildString {
                append(sim.libelle)
                if (sim.numero == SimExpeditrice.NUMERO) append("  ✓ numéro reconnu")
                if (sim.id == memorisee) append("  (choisie)")
            }
        }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Carte SIM du ${SimExpeditrice.NUMERO_AFFICHE}")
            .setItems(libelles) { _, index -> confirmerSim(sims[index], demarrerEnsuite) }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun confirmerSim(sim: SimExpeditrice.Sim, demarrerEnsuite: Boolean) {
        if (sim.numero != null && sim.numero != SimExpeditrice.NUMERO) {
            AlertDialog.Builder(this)
                .setTitle("Mauvaise carte SIM")
                .setMessage(
                    "La carte SIM ${sim.emplacement} porte le numéro ${SimExpeditrice.afficher(sim.numero)}. " +
                        "Les SMS doivent partir du ${SimExpeditrice.NUMERO_AFFICHE} : choisissez l'autre carte SIM."
                )
                .setPositiveButton(android.R.string.ok, null)
                .show()
            return
        }
        val memoriser = {
            Prefs.memoriserSim(this, sim)
            GatewayLog.ajouter("Carte SIM d'envoi choisie : ${sim.libelle}")
            afficherSim()
            if (demarrerEnsuite) demarrerPasserelle()
        }
        if (sim.numero == SimExpeditrice.NUMERO) {
            memoriser()
            return
        }
        // Numéro illisible (fréquent selon l'opérateur) : confirmation explicite.
        AlertDialog.Builder(this)
            .setTitle("Confirmer la carte SIM")
            .setMessage(
                "Le téléphone ne lit pas le numéro de la carte SIM ${sim.emplacement} (${sim.operateur}).\n\n" +
                    "Confirmez qu'il s'agit bien de la carte SIM du ${SimExpeditrice.NUMERO_AFFICHE}. " +
                    "Tous les SMS partiront par elle, et seulement par elle."
            )
            .setPositiveButton("C'est bien elle") { _, _ -> memoriser() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun afficherSim() {
        if (!::entete.isInitialized) return
        val id = Prefs.simId(this)
        val (texte, couleur) = when {
            id == SubscriptionManager.INVALID_SUBSCRIPTION_ID -> getString(R.string.sim_none) to R.color.rouge
            !SimExpeditrice.peutLireLesSim(this) -> Prefs.simLibelle(this) to R.color.gris
            else -> when (val etat = SimExpeditrice.verifier(this)) {
                is SimExpeditrice.Etat.Disponible -> "✓ ${etat.sim.libelle}" to R.color.ok_texte
                is SimExpeditrice.Etat.Indisponible -> "Indisponible : ${etat.raison}" to R.color.rouge
            }
        }
        entete.texteSim.text = texte
        entete.texteSim.setTextColor(ContextCompat.getColor(this, couleur))
    }

    private fun demarrerPasserelle() {
        Prefs.definirActif(this, true)
        ContextCompat.startForegroundService(this, Intent(this, GatewayService::class.java))
        demanderExemptionBatterie()
    }

    /** Demande une fois à Android de ne jamais mettre la passerelle en veille. */
    @SuppressLint("BatteryLife")
    private fun demanderExemptionBatterie() {
        val energie = getSystemService(PowerManager::class.java)
        if (energie.isIgnoringBatteryOptimizations(packageName)) return
        try {
            startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
        } catch (erreur: Exception) {
            GatewayLog.ajouter("Exemption batterie à régler à la main : ${erreur.message}")
        }
    }

    private fun arreterPasserelle() {
        Prefs.definirActif(this, false)
        stopService(Intent(this, GatewayService::class.java))
        GatewayLog.ajouter("Passerelle arrêtée")
    }

    // ---------- Historique des SMS ----------

    private fun afficherBilan(liste: List<SmsHistorique.Entree>) {
        val debut = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val jour = liste.filter { it.date >= debut }
        val envoyes = jour.count { it.statut == SmsHistorique.Statut.ENVOYE }
        val echecs = jour.count { it.statut == SmsHistorique.Statut.ECHEC || it.remise == "non_remis" }
        val attente = jour.count { it.statut == SmsHistorique.Statut.EN_COURS || it.statut == SmsHistorique.Statut.SUSPENDU }
        entete.bilan.text = "Aujourd'hui : $envoyes envoyé${if (envoyes > 1) "s" else ""} · " +
            "$echecs échec${if (echecs > 1) "s" else ""} · $attente en attente"
        entete.historiqueVide.visibility = if (liste.isEmpty()) View.VISIBLE else View.GONE
    }

    private fun pastille(vue: TextView, fond: Int, bord: Int, texte: Int) {
        val forme = vue.background.mutate() as GradientDrawable
        val d = resources.displayMetrics.density
        forme.setColor(ContextCompat.getColor(this, fond))
        forme.setStroke(d.toInt().coerceAtLeast(1), ContextCompat.getColor(this, bord))
        forme.cornerRadius = if (vue === entete.texteSuspension) 12 * d else 999 * d
        vue.setTextColor(ContextCompat.getColor(this, texte))
    }

    private val formatHeure = SimpleDateFormat("HH:mm", Locale.FRANCE)
    private val formatDate = SimpleDateFormat("d MMM · HH:mm", Locale.FRANCE)

    private fun quand(date: Long): String {
        val aujourdhui = Calendar.getInstance()
        val c = Calendar.getInstance().apply { timeInMillis = date }
        val memeJour = c.get(Calendar.YEAR) == aujourdhui.get(Calendar.YEAR) &&
            c.get(Calendar.DAY_OF_YEAR) == aujourdhui.get(Calendar.DAY_OF_YEAR)
        return if (memeJour) "Aujourd'hui · ${formatHeure.format(date)}" else formatDate.format(date)
    }

    /** Pastille d'un SMS : libellé et couleurs (fond, bord, texte), comme sur le site. */
    private fun etat(e: SmsHistorique.Entree): Pair<String, Triple<Int, Int, Int>> {
        val ok = Triple(R.color.ok_fond, R.color.ok_bord, R.color.ok_texte)
        val attente = Triple(R.color.attente_fond, R.color.attente_bord, R.color.attente_texte)
        val echec = Triple(R.color.echec_fond, R.color.echec_bord, R.color.echec_texte)
        val off = Triple(R.color.off_fond, R.color.off_bord, R.color.off_texte)
        return when {
            e.statut == SmsHistorique.Statut.ECHEC -> "🔴 Échec d'envoi" to echec
            e.remise == "non_remis" -> "🔴 Non remis par l'opérateur" to echec
            e.remise == "indisponible" -> "⚫ Téléphone éteint ou indisponible" to off
            e.statut == SmsHistorique.Statut.ENVOYE && e.remise == "recu" -> "🟢 Envoyé · reçu" to ok
            e.statut == SmsHistorique.Statut.ENVOYE -> "🟢 Envoyé" to ok
            e.statut == SmsHistorique.Statut.SUSPENDU -> "🟡 En attente · carte SIM indisponible" to attente
            else -> "🟡 Envoi en cours" to attente
        }
    }

    /** Liste de l'écran principal : l'en-tête (état, carte SIM, titre) puis un SMS par ligne. */
    private inner class AdaptateurSms : RecyclerView.Adapter<RecyclerView.ViewHolder>() {
        private val ENTETE = 0
        private val LIGNE = 1
        private val ouverts = mutableSetOf<String>()
        private var entrees: List<SmsHistorique.Entree> = emptyList()

        @SuppressLint("NotifyDataSetChanged")
        fun submitList(liste: List<SmsHistorique.Entree>) {
            entrees = liste
            notifyDataSetChanged()
        }

        override fun getItemCount() = entrees.size + 1
        override fun getItemViewType(position: Int) = if (position == 0) ENTETE else LIGNE

        override fun onCreateViewHolder(parent: ViewGroup, type: Int): RecyclerView.ViewHolder =
            if (type == ENTETE) object : RecyclerView.ViewHolder(entete.root) {}
            else Ligne(LigneSmsBinding.inflate(LayoutInflater.from(parent.context), parent, false))

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
            if (holder is Ligne) holder.lier(entrees[position - 1])
        }

        inner class Ligne(private val b: LigneSmsBinding) : RecyclerView.ViewHolder(b.root) {
            fun lier(e: SmsHistorique.Entree) {
                b.numero.text = SimExpeditrice.normaliser(e.telephone)?.let { numeroLocal(it) } ?: e.telephone
                b.heure.text = quand(e.date)
                b.message.text = e.message
                b.message.maxLines = if (e.reference in ouverts) Int.MAX_VALUE else 2
                val (libelle, couleurs) = etat(e)
                b.etat.text = libelle
                pastille(b.etat, couleurs.first, couleurs.second, couleurs.third)
                val detail = when {
                    e.statut == SmsHistorique.Statut.ECHEC || e.statut == SmsHistorique.Statut.SUSPENDU -> e.detail
                    else -> null
                }
                b.detail.visibility = if (detail.isNullOrBlank()) View.GONE else View.VISIBLE
                b.detail.text = detail?.replaceFirstChar { it.uppercase() }
                b.root.setOnClickListener {
                    if (!ouverts.add(e.reference)) ouverts.remove(e.reference)
                    b.message.maxLines = if (e.reference in ouverts) Int.MAX_VALUE else 2
                }
            }
        }
    }

    private fun numeroLocal(numero: String): String =
        Regex("""^\+261(\d{2})(\d{2})(\d{3})(\d{2})$""").replace(numero, "0$1 $2 $3 $4")
}
