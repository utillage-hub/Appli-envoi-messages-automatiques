package fr.utillage.envoi;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;

public class MainActivity extends Activity {
    private static final int CODE_FICHIER = 4711;
    private static final int CODE_PIECES = 4712;
    private WebView web;
    private ValueCallback<Uri[]> choixFichier;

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
        // Import d'un fichier CSV / Excel exporté : sélecteur de fichiers d'Android (aucun accès réseau).
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> rappel, FileChooserParams p) {
                if (choixFichier != null) choixFichier.onReceiveValue(null);
                choixFichier = rappel;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel", "text/x-vcard"});
                    startActivityForResult(Intent.createChooser(i, "Choisir un fichier"), CODE_FICHIER);
                } catch (RuntimeException e) {
                    choixFichier = null;
                    rappel.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(new PontEnvoi(this), "NBEnvoi");
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onActivityResult(int code, int resultat, Intent data) {
        super.onActivityResult(code, resultat, data);
        if (code == CODE_PIECES) { recevoirPieces(resultat == RESULT_OK ? data : null); return; }
        if (code != CODE_FICHIER || choixFichier == null) return;
        Uri[] r = null;
        if (resultat == RESULT_OK && data != null && data.getData() != null) r = new Uri[]{data.getData()};
        choixFichier.onReceiveValue(r);
        choixFichier = null;
    }

    /** Pièces jointes : sélecteur d'Android, plusieurs fichiers possibles. Aucune permission de stockage nécessaire. */
    void choisirPieces() {
        try {
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            startActivityForResult(Intent.createChooser(i, "Choisir une pièce jointe"), CODE_PIECES);
        } catch (ActivityNotFoundException e) { recevoirPieces(null); }
    }

    private void recevoirPieces(Intent data) {
        final ArrayList<Uri> uris = new ArrayList<>();
        if (data != null) {
            ClipData c = data.getClipData();
            if (c != null) for (int k = 0; k < c.getItemCount(); k++) { if (c.getItemAt(k).getUri() != null) uris.add(c.getItemAt(k).getUri()); }
            else if (data.getData() != null) uris.add(data.getData());
        }
        new Thread(new Runnable() { @Override public void run() {
            final JSONObject r = new JSONObject();
            try {
                JSONArray ok = new JSONArray(), ko = new JSONArray();
                for (int k = 0; k < uris.size() && k < Pieces.NOMBRE_MAX; k++) {
                    JSONObject o = Pieces.copier(getApplicationContext(), uris.get(k));
                    if (o.has("erreur")) ko.put(o); else ok.put(o);
                }
                r.put("pieces", ok).put("erreurs", ko);
            } catch (JSONException e) { /* réponse vide */ }
            runOnUiThread(new Runnable() { @Override public void run() {
                if (web != null) web.evaluateJavascript("window.auPieces&&window.auPieces(" + r.toString().replace("\u2028", "").replace("\u2029", "") + ")", null);
            } });
        } }).start();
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
