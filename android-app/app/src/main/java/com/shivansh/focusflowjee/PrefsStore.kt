package com.shivansh.focusflowjee

import android.content.Context

class PrefsStore(context: Context) {
    private val prefs = context.getSharedPreferences("focusflow_android_prefs", Context.MODE_PRIVATE)

    var serverUrl: String
        get() = UrlUtils.normalizeServerUrl(
            prefs.getString(KEY_SERVER_URL, BuildConfig.DEFAULT_SERVER_URL) ?: BuildConfig.DEFAULT_SERVER_URL,
            BuildConfig.DEFAULT_SERVER_URL
        )
        set(value) {
            prefs.edit().putString(KEY_SERVER_URL, UrlUtils.normalizeServerUrl(value, BuildConfig.DEFAULT_SERVER_URL)).apply()
        }

    var keepScreenOn: Boolean
        get() = prefs.getBoolean(KEY_KEEP_SCREEN_ON, true)
        set(value) = prefs.edit().putBoolean(KEY_KEEP_SCREEN_ON, value).apply()

    var fullscreenMode: Boolean
        get() = prefs.getBoolean(KEY_FULLSCREEN_MODE, false)
        set(value) = prefs.edit().putBoolean(KEY_FULLSCREEN_MODE, value).apply()

    var autoCheckUpdates: Boolean
        get() = prefs.getBoolean(KEY_AUTO_CHECK_UPDATES, true)
        set(value) = prefs.edit().putBoolean(KEY_AUTO_CHECK_UPDATES, value).apply()

    var textZoom: Int
        get() = prefs.getInt(KEY_TEXT_ZOOM, 100).coerceIn(85, 125)
        set(value) = prefs.edit().putInt(KEY_TEXT_ZOOM, value.coerceIn(85, 125)).apply()

    var skippedVersionCode: Int
        get() = prefs.getInt(KEY_SKIPPED_VERSION, 0)
        set(value) = prefs.edit().putInt(KEY_SKIPPED_VERSION, value).apply()

    var cachedConfigJson: String?
        get() = prefs.getString(KEY_CACHED_CONFIG, null)
        set(value) = prefs.edit().putString(KEY_CACHED_CONFIG, value).apply()

    companion object {
        private const val KEY_SERVER_URL = "server_url"
        private const val KEY_KEEP_SCREEN_ON = "keep_screen_on"
        private const val KEY_FULLSCREEN_MODE = "fullscreen_mode"
        private const val KEY_AUTO_CHECK_UPDATES = "auto_check_updates"
        private const val KEY_TEXT_ZOOM = "text_zoom"
        private const val KEY_SKIPPED_VERSION = "skipped_version_code"
        private const val KEY_CACHED_CONFIG = "cached_config_json"
    }
}
