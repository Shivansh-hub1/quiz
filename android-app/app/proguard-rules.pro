# Keep JS bridge methods exposed to WebView
-keepclassmembers class com.shivansh.focusflowjee.WebAppBridge {
    @android.webkit.JavascriptInterface <methods>;
}
