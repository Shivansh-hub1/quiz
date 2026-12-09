package com.shivansh.focusflowjee

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.isVisible
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.shivansh.focusflowjee.databinding.ActivityMainBinding
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var prefs: PrefsStore
    private val ioExecutor = Executors.newSingleThreadExecutor()

    private var latestConfig: RemoteAppConfig? = null
    private var isQuizActive = false
    private var adminBypassMaintenance = false
    private var useBundledOffline = false
    private var loadedServerUrl = ""

    private val settingsLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        applyNativeSettings()
        val nextUrl = prefs.serverUrl
        if (nextUrl != loadedServerUrl) {
            loadedServerUrl = nextUrl
            loadQuizUrl(nextUrl)
        }
        syncRemoteConfig(manualUpdateCheck = false)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)
        prefs = PrefsStore(this)

        setupWebView()
        setupControls()
        setupBackNavigation()

        prefs.cachedConfigJson?.let { cached ->
            RemoteConfigParser.parse(cached)?.let { applyRemoteConfig(it, promptUpdate = false, manualCheck = false) }
        }

        applyNativeSettings()
        loadedServerUrl = prefs.serverUrl
        loadQuizUrl(loadedServerUrl)
        syncRemoteConfig(manualUpdateCheck = false)
    }

    override fun onResume() {
        super.onResume()
        syncRemoteConfig(manualUpdateCheck = false)
    }

    override fun onDestroy() {
        UpdateManager.unregisterReceiver(this)
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val ws = binding.webView.settings
        ws.javaScriptEnabled = true
        ws.domStorageEnabled = true
        ws.databaseEnabled = true
        ws.loadsImagesAutomatically = true
        ws.useWideViewPort = true
        ws.loadWithOverviewMode = true
        ws.cacheMode = WebSettings.LOAD_DEFAULT
        ws.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE

        val bridge = WebAppBridge(
            onQuizRunningChanged = { running ->
                runOnUiThread {
                    isQuizActive = running
                    updateKeepScreenOn()
                    binding.swipeRefresh.isEnabled = !running && binding.webView.scrollY == 0
                }
            },
            onOpenSettings = {
                runOnUiThread { openSettingsScreen() }
            },
            onSyncConfig = {
                runOnUiThread { syncRemoteConfig(manualUpdateCheck = false) }
            },
            onCheckUpdates = {
                runOnUiThread { syncRemoteConfig(manualUpdateCheck = true) }
            }
        )
        binding.webView.addJavascriptInterface(bridge, "FocusFlowAndroid")

        binding.webView.setOnScrollChangeListener { _, _, scrollY, _, _ ->
            binding.swipeRefresh.isEnabled = !isQuizActive && scrollY == 0
        }

        binding.webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                binding.progressBar.isVisible = newProgress in 1..99
                binding.progressBar.progress = newProgress
            }
        }

        binding.webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                binding.errorOverlay.visibility = View.GONE
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                binding.swipeRefresh.isRefreshing = false
                binding.progressBar.visibility = View.GONE
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val targetUri = request?.url ?: return false
                val configuredHost = Uri.parse(prefs.serverUrl).host
                val targetHost = targetUri.host
                if (configuredHost != null && targetHost == configuredHost) {
                    return false
                }
                if (targetUri.scheme == "http" || targetUri.scheme == "https") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, targetUri))
                    } catch (_: Exception) {
                    }
                    return true
                }
                return false
            }

            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val targetUri = request?.url ?: return null
                val configuredHost = Uri.parse(prefs.serverUrl).host
                if (configuredHost != null && targetUri.host != configuredHost) return null
                if (!useBundledOffline && isNetworkOnline()) return null

                val assetPath = OfflineAssetUtils.resolveAssetPath(targetUri.path) ?: return null
                return openBundledAssetResponse(assetPath)
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    binding.swipeRefresh.isRefreshing = false
                    if (!useBundledOffline && hasBundledAsset("web/index.html")) {
                        useBundledOffline = true
                        binding.errorOverlay.visibility = View.GONE
                        binding.tvTargetChip.text = "Offline Ready"
                        binding.webView.reload()
                        return
                    }
                    binding.tvErrorMsg.text = "${prefs.serverUrl}\n(${error?.description ?: "Network unavailable"})"
                    binding.errorOverlay.visibility = View.VISIBLE
                }
            }
        }
    }

    private fun setupControls() {
        binding.swipeRefresh.setOnRefreshListener {
            useBundledOffline = false
            binding.webView.reload()
            syncRemoteConfig(manualUpdateCheck = false)
        }
        binding.btnRefresh.setOnClickListener {
            useBundledOffline = false
            binding.errorOverlay.visibility = View.GONE
            binding.webView.reload()
            syncRemoteConfig(manualUpdateCheck = false)
        }
        binding.btnSettings.setOnClickListener { openSettingsScreen() }
        binding.btnErrorSettings.setOnClickListener { openSettingsScreen() }
        binding.btnRetry.setOnClickListener {
            useBundledOffline = false
            binding.errorOverlay.visibility = View.GONE
            loadQuizUrl(prefs.serverUrl)
            syncRemoteConfig(manualUpdateCheck = false)
        }
        binding.btnUpdate.setOnClickListener {
            latestConfig?.androidUpdate?.let { info ->
                UpdateManager.showUpdateDialogIfNeeded(this, prefs, info, manualCheck = true)
            }
        }
        binding.btnMaintenanceSync.setOnClickListener {
            syncRemoteConfig(manualUpdateCheck = false)
        }
        binding.btnMaintenanceBypass.setOnClickListener {
            adminBypassMaintenance = true
            binding.maintenanceOverlay.visibility = View.GONE
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (isQuizActive) {
                    MaterialAlertDialogBuilder(this@MainActivity)
                        .setTitle("Test in Progress")
                        .setMessage("Pause or submit the active test before closing the app?")
                        .setPositiveButton("Stay in Test", null)
                        .setNegativeButton("Exit App") { _, _ -> finish() }
                        .show()
                } else if (binding.webView.canGoBack()) {
                    binding.webView.goBack()
                } else {
                    finish()
                }
            }
        })
    }

    private fun applyNativeSettings() {
        val showBar = !prefs.fullscreenMode
        binding.topBar.isVisible = showBar
        binding.topBarDivider.isVisible = showBar
        binding.webView.settings.textZoom = prefs.textZoom
        updateKeepScreenOn()
    }

    private fun updateKeepScreenOn() {
        if (prefs.keepScreenOn && isQuizActive) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    private fun loadQuizUrl(url: String) {
        useBundledOffline = !isNetworkOnline() && hasBundledAsset("web/index.html")
        binding.errorOverlay.visibility = View.GONE
        binding.webView.loadUrl(url)
    }

    private fun isNetworkOnline(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    private fun hasBundledAsset(assetPath: String): Boolean {
        return try {
            assets.open(assetPath).use { true }
        } catch (_: Exception) {
            false
        }
    }

    private fun openBundledAssetResponse(assetPath: String): WebResourceResponse? {
        return try {
            val stream = assets.open(assetPath)
            val mime = OfflineAssetUtils.guessMimeType(assetPath)
            WebResourceResponse(
                mime,
                "UTF-8",
                200,
                "OK",
                mapOf("Access-Control-Allow-Origin" to "*"),
                stream
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun openSettingsScreen() {
        settingsLauncher.launch(Intent(this, SettingsActivity::class.java))
    }

    private fun syncRemoteConfig(manualUpdateCheck: Boolean) {
        val server = prefs.serverUrl
        ioExecutor.execute {
            val result = ApiClient.fetchAppConfig(server)
            runOnUiThread {
                if (result.config != null && result.rawJson != null) {
                    prefs.cachedConfigJson = result.rawJson
                    applyRemoteConfig(
                        result.config,
                        promptUpdate = prefs.autoCheckUpdates || manualUpdateCheck,
                        manualCheck = manualUpdateCheck
                    )
                } else if (manualUpdateCheck) {
                    latestConfig?.androidUpdate?.let {
                        UpdateManager.showUpdateDialogIfNeeded(this, prefs, it, manualCheck = true)
                    }
                }
            }
        }
    }

    private fun applyRemoteConfig(
        cfg: RemoteAppConfig,
        promptUpdate: Boolean,
        manualCheck: Boolean
    ) {
        latestConfig = cfg
        binding.tvTargetChip.text = "Target ${cfg.targetScore}"

        val banner = cfg.announcementBanner.trim()
        binding.tvBanner.text = banner
        binding.tvBanner.isVisible = banner.isNotEmpty()

        if (cfg.maintenanceMode && !adminBypassMaintenance) {
            binding.tvMaintenanceMsg.text = cfg.maintenanceMessage.ifBlank { "Scheduled maintenance in progress." }
            binding.maintenanceOverlay.visibility = View.VISIBLE
        } else {
            if (!cfg.maintenanceMode) adminBypassMaintenance = false
            binding.maintenanceOverlay.visibility = View.GONE
        }

        val hasUpdate = UpdatePolicy.evaluate(
            installedVersionCode = BuildConfig.VERSION_CODE,
            skippedVersionCode = prefs.skippedVersionCode,
            info = cfg.androidUpdate,
            manualCheck = true
        ) != UpdateDecision.NONE
        binding.btnUpdate.isVisible = hasUpdate

        if (promptUpdate) {
            UpdateManager.showUpdateDialogIfNeeded(this, prefs, cfg.androidUpdate, manualCheck = manualCheck)
        }
    }
}
