package com.shivansh.focusflowjee

import android.webkit.JavascriptInterface
import org.json.JSONObject

class WebAppBridge(
    private val onQuizRunningChanged: (Boolean) -> Unit,
    private val onOpenSettings: () -> Unit,
    private val onSyncConfig: () -> Unit,
    private val onCheckUpdates: () -> Unit
) {
    @JavascriptInterface
    fun onQuizStateChanged(isRunning: Boolean) {
        onQuizRunningChanged(isRunning)
    }

    @JavascriptInterface
    fun openNativeSettings() {
        onOpenSettings()
    }

    @JavascriptInterface
    fun syncRemoteConfig() {
        onSyncConfig()
    }

    @JavascriptInterface
    fun checkForUpdatesNow() {
        onCheckUpdates()
    }

    @JavascriptInterface
    fun getAppVersionInfo(): String {
        return JSONObject().apply {
            put("platform", "android")
            put("versionCode", BuildConfig.VERSION_CODE)
            put("versionName", BuildConfig.VERSION_NAME)
        }.toString()
    }
}
