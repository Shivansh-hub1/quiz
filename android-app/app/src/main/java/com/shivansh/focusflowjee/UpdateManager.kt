package com.shivansh.focusflowjee

import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import java.io.File

object UpdateManager {
    private var activeDownloadId: Long = -1L
    private var activeReceiver: BroadcastReceiver? = null

    fun showUpdateDialogIfNeeded(
        activity: Activity,
        prefs: PrefsStore,
        info: AndroidUpdateInfo,
        manualCheck: Boolean
    ) {
        val decision = UpdatePolicy.evaluate(
            installedVersionCode = BuildConfig.VERSION_CODE,
            skippedVersionCode = prefs.skippedVersionCode,
            info = info,
            manualCheck = manualCheck
        )
        if (decision == UpdateDecision.NONE) {
            if (manualCheck) {
                Toast.makeText(
                    activity,
                    "You are on the latest version (v${BuildConfig.VERSION_NAME})",
                    Toast.LENGTH_SHORT
                ).show()
            }
            return
        }

        val mandatory = decision == UpdateDecision.REQUIRED
        val title = if (mandatory) {
            "Required Update: v${info.latestVersionName}"
        } else {
            "Update Available: v${info.latestVersionName}"
        }
        val notes = info.releaseNotes.ifBlank { "A newer FocusFlow JEE 2027 build is ready to install." }
        val message = "Current: v${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})\n" +
            "Latest: v${info.latestVersionName} (${info.latestVersionCode})\n\n$notes"

        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(title)
            .setMessage(message)
            .setCancelable(!mandatory)
            .setPositiveButton("Download & Install") { _, _ ->
                downloadAndInstallApk(activity, info)
            }

        if (!mandatory) {
            builder.setNegativeButton("Skip Version") { _, _ ->
                prefs.skippedVersionCode = info.latestVersionCode
            }
            builder.setNeutralButton("Later", null)
        }
        builder.show()
    }

    fun downloadAndInstallApk(activity: Activity, info: AndroidUpdateInfo) {
        val url = info.apkDownloadUrl.trim()
        if (url.isEmpty()) return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !activity.packageManager.canRequestPackageInstalls()
        ) {
            MaterialAlertDialogBuilder(activity)
                .setTitle("Allow APK Installs")
                .setMessage("Enable 'Install unknown apps' for FocusFlow JEE 2027, then tap Download & Install again.")
                .setPositiveButton("Open Permission") { _, _ ->
                    val intent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${activity.packageName}")
                    )
                    activity.startActivity(intent)
                }
                .setNegativeButton("Open in Browser") { _, _ ->
                    openExternalUrl(activity, url)
                }
                .show()
            return
        }

        try {
            val fileName = "focusflow-jee-${info.latestVersionCode}.apk"
            val destFile = File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), fileName)
            if (destFile.exists()) destFile.delete()

            val request = DownloadManager.Request(Uri.parse(url))
                .setTitle("FocusFlow JEE 2027 v${info.latestVersionName}")
                .setDescription("Downloading pushed app update...")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationUri(Uri.fromFile(destFile))
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(true)

            val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            unregisterReceiver(activity)
            val receiver = object : BroadcastReceiver() {
                override fun onReceive(context: Context?, intent: Intent?) {
                    val doneId = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) ?: -1L
                    if (doneId != activeDownloadId) return
                    unregisterReceiver(activity)
                    launchInstaller(activity, destFile, url)
                }
            }
            activeReceiver = receiver
            ContextCompat.registerReceiver(
                activity,
                receiver,
                IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                ContextCompat.RECEIVER_EXPORTED
            )
            activeDownloadId = dm.enqueue(request)
            Toast.makeText(activity, "Downloading update in background...", Toast.LENGTH_LONG).show()
        } catch (_: Exception) {
            openExternalUrl(activity, url)
        }
    }

    private fun launchInstaller(activity: Activity, apkFile: File, fallbackUrl: String) {
        if (!apkFile.exists()) {
            openExternalUrl(activity, fallbackUrl)
            return
        }
        try {
            val uri = FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.fileprovider",
                apkFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        } catch (_: Exception) {
            openExternalUrl(activity, fallbackUrl)
        }
    }

    fun unregisterReceiver(context: Context) {
        activeReceiver?.let {
            try {
                context.unregisterReceiver(it)
            } catch (_: Exception) {
            }
            activeReceiver = null
        }
    }

    private fun openExternalUrl(context: Context, url: String) {
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: Exception) {
        }
    }
}
