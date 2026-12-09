package com.shivansh.focusflowjee

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoteConfigAndUpdateTest {

    @Test
    fun parseAppConfigExtractsRemoteControlsAndUpdateInfo() {
        val raw = """
            {
              "success": true,
              "db_mode": "supabase",
              "pin_required": true,
              "config": {
                "target_score": 225,
                "target_percentile": 99.5,
                "maintenance_mode": true,
                "maintenance_message": "Updating question bank",
                "announcement_banner": "Jan Mock Test 3 is live!",
                "negative_marking": false,
                "feature_flags": {
                  "daily": true,
                  "mock": false
                },
                "android_update": {
                  "latest_version_code": 3,
                  "latest_version_name": "1.2.0",
                  "min_supported_version_code": 2,
                  "force_update": false,
                  "apk_download_url": "https://github.com/Shivansh-hub1/quiz/releases/latest/download/focusflow-jee-2027.apk",
                  "release_notes": "Spaced repetition + percentile bands"
                }
              }
            }
        """.trimIndent()

        val cfg = RemoteConfigParser.parse(raw)
        assertNotNull(cfg)
        cfg!!
        assertEquals(225, cfg.targetScore)
        assertEquals(99.5, cfg.targetPercentile, 0.001)
        assertTrue(cfg.maintenanceMode)
        assertEquals("Jan Mock Test 3 is live!", cfg.announcementBanner)
        assertFalse(cfg.negativeMarking)
        assertTrue(cfg.featureFlags.daily)
        assertFalse(cfg.featureFlags.mock)
        assertEquals(3, cfg.androidUpdate.latestVersionCode)
        assertEquals("1.2.0", cfg.androidUpdate.latestVersionName)
        assertEquals("supabase", cfg.dbMode)
        assertTrue(cfg.pinRequired)
    }

    @Test
    fun updatePolicyHandlesOptionalSkippedAndForcedUpdates() {
        val info = AndroidUpdateInfo(
            latestVersionCode = 4,
            latestVersionName = "1.3.0",
            minSupportedVersionCode = 2,
            forceUpdate = false,
            apkDownloadUrl = "https://example.com/app.apk",
            releaseNotes = "Fixes"
        )

        assertEquals(UpdateDecision.NONE, UpdatePolicy.evaluate(4, 0, info, manualCheck = false))
        assertEquals(UpdateDecision.OPTIONAL, UpdatePolicy.evaluate(3, 0, info, manualCheck = false))
        assertEquals(UpdateDecision.NONE, UpdatePolicy.evaluate(3, 4, info, manualCheck = false))
        assertEquals(UpdateDecision.OPTIONAL, UpdatePolicy.evaluate(3, 4, info, manualCheck = true))
        assertEquals(UpdateDecision.REQUIRED, UpdatePolicy.evaluate(1, 4, info, manualCheck = false))

        val forced = info.copy(forceUpdate = true, minSupportedVersionCode = 1)
        assertEquals(UpdateDecision.REQUIRED, UpdatePolicy.evaluate(3, 4, forced, manualCheck = false))
    }

    @Test
    fun normalizeServerUrlPreservesSchemeAndStripsTrailingSlash() {
        assertEquals("https://quiz.vercel.app", UrlUtils.normalizeServerUrl("quiz.vercel.app/", "https://fallback"))
        assertEquals("http://192.168.1.5:3000", UrlUtils.normalizeServerUrl("http://192.168.1.5:3000/", "https://fallback"))
        assertEquals("https://fallback", UrlUtils.normalizeServerUrl("   ", "https://fallback/"))
    }

    @Test
    fun offlineAssetUtilsMapsPathsAndMimeTypesSafely() {
        assertEquals("web/index.html", OfflineAssetUtils.resolveAssetPath("/"))
        assertEquals("web/index.html", OfflineAssetUtils.resolveAssetPath(""))
        assertEquals("web/offline-bank.json", OfflineAssetUtils.resolveAssetPath("/offline-bank.json?v=1"))
        assertEquals("web/assets/index.js", OfflineAssetUtils.resolveAssetPath("/assets/index.js"))
        assertEquals(null, OfflineAssetUtils.resolveAssetPath("/api/chapters"))
        assertEquals(null, OfflineAssetUtils.resolveAssetPath("/../secret"))
        assertEquals("application/javascript", OfflineAssetUtils.guessMimeType("web/assets/app.js"))
        assertEquals("text/css", OfflineAssetUtils.guessMimeType("web/assets/app.css"))
        assertEquals("application/json", OfflineAssetUtils.guessMimeType("web/offline-bank.json"))
    }
}
