package com.shivansh.focusflowjee

import org.json.JSONObject

data class FeatureFlags(
    val daily: Boolean = true,
    val chapter: Boolean = true,
    val weekly: Boolean = true,
    val mock: Boolean = true,
    val mistakes: Boolean = true,
    val progress: Boolean = true,
    val analytics: Boolean = true
)

data class AndroidUpdateInfo(
    val latestVersionCode: Int = 1,
    val latestVersionName: String = "1.0.0",
    val minSupportedVersionCode: Int = 1,
    val forceUpdate: Boolean = false,
    val apkDownloadUrl: String = "",
    val releaseNotes: String = ""
)

data class RemoteAppConfig(
    val targetScore: Int = 200,
    val targetPercentile: Double = 99.0,
    val examDate: String = "2027-01-22",
    val maintenanceMode: Boolean = false,
    val maintenanceMessage: String = "Scheduled maintenance in progress.",
    val announcementBanner: String = "",
    val negativeMarking: Boolean = true,
    val featureFlags: FeatureFlags = FeatureFlags(),
    val androidUpdate: AndroidUpdateInfo = AndroidUpdateInfo(),
    val dbMode: String = "unknown",
    val pinRequired: Boolean = false,
    val updatedAt: String = ""
)

enum class UpdateDecision {
    NONE,
    OPTIONAL,
    REQUIRED
}

object RemoteConfigParser {
    fun parse(rawJson: String): RemoteAppConfig? {
        return try {
            val root = JSONObject(rawJson)
            val cfg = if (root.has("config") && !root.isNull("config")) {
                root.getJSONObject("config")
            } else {
                root
            }
            val flagsObj = cfg.optJSONObject("feature_flags")
            val flags = FeatureFlags(
                daily = flagsObj?.optBoolean("daily", true) ?: true,
                chapter = flagsObj?.optBoolean("chapter", true) ?: true,
                weekly = flagsObj?.optBoolean("weekly", true) ?: true,
                mock = flagsObj?.optBoolean("mock", true) ?: true,
                mistakes = flagsObj?.optBoolean("mistakes", true) ?: true,
                progress = flagsObj?.optBoolean("progress", true) ?: true,
                analytics = flagsObj?.optBoolean("analytics", true) ?: true
            )
            val updObj = cfg.optJSONObject("android_update")
            val update = AndroidUpdateInfo(
                latestVersionCode = updObj?.optInt("latest_version_code", 1) ?: 1,
                latestVersionName = updObj?.optString("latest_version_name", "1.0.0") ?: "1.0.0",
                minSupportedVersionCode = updObj?.optInt("min_supported_version_code", 1) ?: 1,
                forceUpdate = updObj?.optBoolean("force_update", false) ?: false,
                apkDownloadUrl = updObj?.optString("apk_download_url", "") ?: "",
                releaseNotes = updObj?.optString("release_notes", "") ?: ""
            )
            RemoteAppConfig(
                targetScore = cfg.optInt("target_score", 200),
                targetPercentile = cfg.optDouble("target_percentile", 99.0),
                examDate = cfg.optString("exam_date", "2027-01-22"),
                maintenanceMode = cfg.optBoolean("maintenance_mode", false),
                maintenanceMessage = cfg.optString("maintenance_message", "Scheduled maintenance in progress."),
                announcementBanner = cfg.optString("announcement_banner", ""),
                negativeMarking = cfg.optBoolean("negative_marking", true),
                featureFlags = flags,
                androidUpdate = update,
                dbMode = root.optString("db_mode", "unknown"),
                pinRequired = root.optBoolean("pin_required", false),
                updatedAt = cfg.optString("updated_at", "")
            )
        } catch (_: Exception) {
            null
        }
    }
}

object UpdatePolicy {
    fun evaluate(
        installedVersionCode: Int,
        skippedVersionCode: Int,
        info: AndroidUpdateInfo,
        manualCheck: Boolean
    ): UpdateDecision {
        if (info.apkDownloadUrl.isBlank()) return UpdateDecision.NONE
        val isMandatory = installedVersionCode < info.minSupportedVersionCode ||
            (info.forceUpdate && installedVersionCode < info.latestVersionCode)
        if (isMandatory) return UpdateDecision.REQUIRED
        if (info.latestVersionCode > installedVersionCode) {
            if (!manualCheck && skippedVersionCode >= info.latestVersionCode) {
                return UpdateDecision.NONE
            }
            return UpdateDecision.OPTIONAL
        }
        return UpdateDecision.NONE
    }
}

object UrlUtils {
    fun normalizeServerUrl(raw: String, fallback: String): String {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isEmpty()) return fallback.trimEnd('/')
        return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            trimmed
        } else {
            "https://$trimmed"
        }
    }
}

object OfflineAssetUtils {
    fun resolveAssetPath(urlPath: String?): String? {
        val clean = (urlPath ?: "/").substringBefore('?').trim()
        if (clean == "" || clean == "/") return "web/index.html"
        if (clean.startsWith("/api/") || clean == "/api") return null
        val rel = clean.trimStart('/')
        if (rel.contains("..")) return null
        return "web/$rel"
    }

    fun guessMimeType(path: String): String {
        val lower = path.lowercase()
        return when {
            lower.endsWith(".html") -> "text/html"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".webmanifest") -> "application/manifest+json"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            else -> "application/octet-stream"
        }
    }
}
