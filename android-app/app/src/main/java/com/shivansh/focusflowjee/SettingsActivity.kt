package com.shivansh.focusflowjee

import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebStorage
import android.webkit.WebView
import android.widget.SeekBar
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.shivansh.focusflowjee.databinding.ActivitySettingsBinding
import java.util.concurrent.Executors

class SettingsActivity : AppCompatActivity() {

    private lateinit var binding: ActivitySettingsBinding
    private lateinit var prefs: PrefsStore
    private val ioExecutor = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivitySettingsBinding.inflate(layoutInflater)
        setContentView(binding.root)
        prefs = PrefsStore(this)

        bindCurrentValues()
        wireActions()
        refreshSyncStatus(manualUpdate = false)
    }

    override fun onDestroy() {
        UpdateManager.unregisterReceiver(this)
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun bindCurrentValues() {
        binding.etServerUrl.setText(prefs.serverUrl)
        binding.swKeepScreenOn.isChecked = prefs.keepScreenOn
        binding.swFullscreen.isChecked = prefs.fullscreenMode
        binding.swAutoUpdate.isChecked = prefs.autoCheckUpdates

        val zoomProgress = (prefs.textZoom - 85).coerceIn(0, 40)
        binding.sbTextZoom.progress = zoomProgress
        binding.tvZoomLabel.text = "Question Font Zoom: ${prefs.textZoom}%"
    }

    private fun wireActions() {
        binding.btnBack.setOnClickListener {
            setResult(RESULT_OK)
            finish()
        }

        binding.btnUseProd.setOnClickListener {
            binding.etServerUrl.setText(BuildConfig.DEFAULT_SERVER_URL)
        }

        binding.btnSaveUrl.setOnClickListener {
            prefs.serverUrl = binding.etServerUrl.text.toString()
            binding.etServerUrl.setText(prefs.serverUrl)
            Toast.makeText(this, "Saved server URL & syncing...", Toast.LENGTH_SHORT).show()
            refreshSyncStatus(manualUpdate = false)
        }

        binding.swKeepScreenOn.setOnCheckedChangeListener { _, isChecked ->
            prefs.keepScreenOn = isChecked
        }
        binding.swFullscreen.setOnCheckedChangeListener { _, isChecked ->
            prefs.fullscreenMode = isChecked
        }
        binding.swAutoUpdate.setOnCheckedChangeListener { _, isChecked ->
            prefs.autoCheckUpdates = isChecked
        }

        binding.sbTextZoom.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                val zoom = 85 + progress
                prefs.textZoom = zoom
                binding.tvZoomLabel.text = "Question Font Zoom: ${zoom}%"
            }

            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })

        binding.btnCheckUpdate.setOnClickListener {
            refreshSyncStatus(manualUpdate = true)
        }

        binding.btnClearCache.setOnClickListener {
            WebView(this).apply {
                clearCache(true)
                clearHistory()
                destroy()
            }
            CookieManager.getInstance().removeAllCookies(null)
            WebStorage.getInstance().deleteAllData()
            Toast.makeText(this, "Cleared Android WebView cache", Toast.LENGTH_SHORT).show()
        }
    }

    private fun refreshSyncStatus(manualUpdate: Boolean) {
        val url = prefs.serverUrl
        binding.tvSyncStatus.text = "Syncing with $url..."
        ioExecutor.execute {
            val res = ApiClient.fetchAppConfig(url)
            runOnUiThread {
                val cfg = res.config ?: prefs.cachedConfigJson?.let { RemoteConfigParser.parse(it) }
                if (cfg != null) {
                    if (res.rawJson != null) prefs.cachedConfigJson = res.rawJson
                    binding.tvSyncStatus.text = buildString {
                        appendLine("Installed App: v${BuildConfig.VERSION_NAME} (code ${BuildConfig.VERSION_CODE})")
                        appendLine("Latest Pushed: v${cfg.androidUpdate.latestVersionName} (code ${cfg.androidUpdate.latestVersionCode})")
                        appendLine("Target Score: ${cfg.targetScore}/300 (${cfg.targetPercentile}%ile)")
                        appendLine("Negative Marking: ${if (cfg.negativeMarking) "-1 Enabled" else "Disabled"}")
                        appendLine("Maintenance: ${if (cfg.maintenanceMode) "ON" else "OFF"} • DB: ${cfg.dbMode}")
                        if (res.error != null) append("Cached offline (${res.error})")
                    }
                    if (manualUpdate) {
                        UpdateManager.showUpdateDialogIfNeeded(this, prefs, cfg.androidUpdate, manualCheck = true)
                    }
                } else {
                    binding.tvSyncStatus.text = "Installed App: v${BuildConfig.VERSION_NAME} (code ${BuildConfig.VERSION_CODE})\n" +
                        "Sync failed: ${res.error ?: "Unable to connect"}"
                }
            }
        }
    }
}
