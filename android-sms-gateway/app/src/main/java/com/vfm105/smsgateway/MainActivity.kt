package com.vfm105.smsgateway

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.vfm105.smsgateway.databinding.ActivityMainBinding
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding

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

        binding.editServerUrl.setText(Prefs.url(this))
        binding.editSecret.setText(Prefs.secret(this))
        afficherSim()

        binding.buttonToggle.setOnClickListener {
            if (GatewayState.actif.value) {
                arreterPasserelle()
            } else {
                enregistrerParametresEtDemarrer()
            }
        }
        binding.buttonChooseSim.setOnClickListener {
            if (SimExpeditrice.peutLireLesSim(this)) choisirSim(demarrerEnsuite = false)
            else demandePermissionsSim.launch(SimExpeditrice.permissions)
        }

        lifecycleScope.launch {
            GatewayState.actif.collect { actif -> mettreAJourEtat(actif) }
        }
        lifecycleScope.launch {
            GatewayState.suspension.collect { raison ->
                binding.textSuspension.visibility = if (raison == null) View.GONE else View.VISIBLE
                binding.textSuspension.text = raison?.let { "Envois suspendus : $it" } ?: ""
                afficherSim()
            }
        }
        lifecycleScope.launch {
            GatewayLog.lignes.collect { lignes -> binding.textLog.text = lignes.joinToString("\n") }
        }
    }

    override fun onResume() {
        super.onResume()
        afficherSim()
    }

    private fun enregistrerParametresEtDemarrer() {
        val url = binding.editServerUrl.text.toString().trim()
        val secret = binding.editSecret.text.toString().trim()
        if (url.isBlank() || secret.isBlank()) {
            Toast.makeText(this, "Renseigne l'adresse du site et le secret.", Toast.LENGTH_LONG).show()
            return
        }
        Prefs.sauvegarder(this, url, secret)

        val permissionsNecessaires = mutableListOf(Manifest.permission.SEND_SMS)
        permissionsNecessaires.addAll(SimExpeditrice.permissions)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissionsNecessaires.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        demandePermissions.launch(permissionsNecessaires.toTypedArray())
    }

    /**
     * Démarre la passerelle une fois la carte SIM d'envoi connue : déjà
     * mémorisée, reconnue par son numéro, ou choisie maintenant.
     */
    private fun demarrerAvecSim() {
        if (Prefs.simId(this) == android.telephony.SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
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
        if (!::binding.isInitialized) return
        val id = Prefs.simId(this)
        binding.textSim.text = when {
            id == android.telephony.SubscriptionManager.INVALID_SUBSCRIPTION_ID -> getString(R.string.sim_none)
            !SimExpeditrice.peutLireLesSim(this) -> "Choisie : ${Prefs.simLibelle(this)}"
            else -> when (val etat = SimExpeditrice.verifier(this)) {
                is SimExpeditrice.Etat.Disponible -> "Choisie et disponible : ${etat.sim.libelle}"
                is SimExpeditrice.Etat.Indisponible -> "Choisie : ${Prefs.simLibelle(this)}\nIndisponible : ${etat.raison}"
            }
        }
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

    private fun mettreAJourEtat(actif: Boolean) {
        binding.textStatus.text = getString(if (actif) R.string.status_running else R.string.status_stopped)
        binding.buttonToggle.text = getString(if (actif) R.string.button_stop else R.string.button_start)
    }
}
