package fr.utillage.envoi;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private WebView web;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(false);
        s.setBlockNetworkLoads(true); // rien ne sort : l'appli n'a d'ailleurs pas la permission Internet
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new PontEnvoi(this), "NBEnvoi");
        web.loadUrl("file:///android_asset/index.html");
    }

    /** Android a répondu à la demande de permissions : prévenir l'écran. */
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        super.onRequestPermissionsResult(code, p, r);
        if (web != null) web.evaluateJavascript("window.auPermissions&&window.auPermissions()", null);
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.auRetourAppli&&window.auRetourAppli()", null);
    }

    /** Le bouton Retour est d'abord offert à l'écran (fermer une fenêtre, revenir à l'onglet). */
    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(window.auRetour?window.auRetour():false)", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                if (!"true".equals(v)) MainActivity.super.onBackPressed();
            }
        });
    }

    @Override protected void onDestroy() {
        if (web != null) { web.removeJavascriptInterface("NBEnvoi"); web.destroy(); }
        super.onDestroy();
    }
}
