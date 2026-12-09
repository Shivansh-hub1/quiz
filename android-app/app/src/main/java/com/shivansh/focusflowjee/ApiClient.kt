package com.shivansh.focusflowjee

import java.net.HttpURLConnection
import java.net.URL

data class ConfigFetchResult(
    val config: RemoteAppConfig?,
    val rawJson: String?,
    val error: String?
)

object ApiClient {
    fun fetchAppConfig(serverUrl: String): ConfigFetchResult {
        val base = UrlUtils.normalizeServerUrl(serverUrl, BuildConfig.DEFAULT_SERVER_URL)
        val endpoint = "$base/api/app-config?t=${System.currentTimeMillis()}"
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty("Cache-Control", "no-cache")
            }
            val code = conn.responseCode
            if (code in 200..299) {
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val parsed = RemoteConfigParser.parse(body)
                if (parsed != null) {
                    ConfigFetchResult(parsed, body, null)
                } else {
                    ConfigFetchResult(null, null, "Malformed config JSON")
                }
            } else {
                ConfigFetchResult(null, null, "HTTP $code from /api/app-config")
            }
        } catch (e: Exception) {
            ConfigFetchResult(null, null, e.message ?: "Network error")
        } finally {
            conn?.disconnect()
        }
    }
}
