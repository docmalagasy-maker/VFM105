package com.vfm105.smsgateway

import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.vfm105.smsgateway.databinding.ActivityParametresBinding

/**
 * Rubrique « Paramètres » (menu ⋮ de l'écran principal) : adresse du site et
 * clé secrète partagée, retirées de l'écran principal.
 */
class ParametresActivity : AppCompatActivity() {

    private lateinit var binding: ActivityParametresBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityParametresBinding.inflate(layoutInflater)
        setContentView(binding.root)
        binding.barre.setNavigationOnClickListener { finish() }

        binding.champUrl.setText(Prefs.url(this))
        binding.champSecret.setText(Prefs.secret(this))

        binding.boutonEnregistrer.setOnClickListener {
            val url = binding.champUrl.text.toString().trim().trimEnd('/')
            val secret = binding.champSecret.text.toString().trim()
            if (!url.startsWith("https://") && !url.startsWith("http://")) {
                binding.champUrl.error = "Adresse complète attendue, par exemple https://vfm105.com"
                return@setOnClickListener
            }
            if (secret.isBlank()) {
                binding.champSecret.error = "Clé secrète obligatoire"
                return@setOnClickListener
            }
            Prefs.sauvegarder(this, url, secret)
            GatewayLog.ajouter("Paramètres enregistrés — $url")
            Toast.makeText(this, getString(R.string.settings_saved), Toast.LENGTH_SHORT).show()
            finish()
        }
    }
}
