package fr.utillage.envoi;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.MimeTypeMap;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Pièces jointes. Le fichier choisi est COPIÉ dans le dossier privé de l'appli (files/pieces/<id>/<nom>) :
 * l'envoi assisté dure parfois plusieurs jours, et l'original peut être déplacé ou l'autorisation retirée.
 * Les autres applis ne le lisent que par FournisseurPieces, une autorisation à la fois.
 */
final class Pieces {
    static final long TAILLE_MAX = 64L * 1024 * 1024;
    static final int NOMBRE_MAX = 5;
    static final String AUTORITE = "fr.utillage.envoi.pieces";

    private Pieces() { }

    static File dossier(Context c) { return new File(c.getFilesDir(), "pieces"); }

    /** Identifiant fabriqué par nous : lettres et chiffres seulement, jamais un chemin. */
    static boolean idValide(String id) { return id != null && id.matches("[a-z0-9]{6,24}"); }

    static File fichier(Context c, String id) {
        if (!idValide(id)) return null;
        File[] f = new File(dossier(c), id).listFiles();
        return f == null || f.length == 0 ? null : f[0];
    }

    static String nomSain(String nom) {
        String n = nom == null ? "" : nom.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        while (n.startsWith(".")) n = n.substring(1);
        if (n.isEmpty()) n = "piece";
        if (n.length() > 100) { int p = n.lastIndexOf('.'); String ext = p > 0 && n.length() - p <= 8 ? n.substring(p) : ""; n = n.substring(0, 100 - ext.length()) + ext; }
        return n;
    }

    static String mime(String nom, String annonce) {
        if (annonce != null && annonce.contains("/") && !annonce.startsWith("application/octet")) return annonce;
        int p = nom.lastIndexOf('.');
        String m = p < 0 ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(nom.substring(p + 1).toLowerCase(Locale.ROOT));
        return m == null ? "application/octet-stream" : m;
    }

    /** Copie un fichier choisi. Renvoie {id, nom, mime, taille} ou {erreur}. À appeler hors du fil d'affichage. */
    static JSONObject copier(Context c, Uri u) throws JSONException {
        String nom = null;
        try {
            Cursor q = c.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (q != null) try { if (q.moveToFirst()) nom = q.getString(0); } finally { q.close(); }
        } catch (RuntimeException e) { /* nom inconnu */ }
        if (nom == null) nom = u.getLastPathSegment();
        nom = nomSain(nom);
        String id = Long.toString(System.currentTimeMillis(), 36) + Integer.toString(1296 + (int) (Math.random() * 45000), 36);
        File d = new File(dossier(c), id), f = new File(d, nom);
        boolean ok = false;
        try {
            if (!d.mkdirs()) return new JSONObject().put("erreur", "ecriture").put("nom", nom);
            InputStream in = c.getContentResolver().openInputStream(u);
            if (in == null) return new JSONObject().put("erreur", "lecture").put("nom", nom);
            long total = 0;
            try {
                OutputStream out = new FileOutputStream(f);
                try {
                    byte[] t = new byte[65536]; int n;
                    while ((n = in.read(t)) > 0) {
                        total += n;
                        if (total > TAILLE_MAX) return new JSONObject().put("erreur", "taille").put("nom", nom);
                        out.write(t, 0, n);
                    }
                } finally { out.close(); }
            } finally { in.close(); }
            if (total == 0) return new JSONObject().put("erreur", "vide").put("nom", nom);
            ok = true;
            return new JSONObject().put("id", id).put("nom", nom).put("mime", mime(nom, c.getContentResolver().getType(u))).put("taille", total);
        } catch (IOException e) { return new JSONObject().put("erreur", "lecture").put("nom", nom); }
        catch (SecurityException e) { return new JSONObject().put("erreur", "lecture").put("nom", nom); }
        finally { if (!ok) effacer(d); }
    }

    static void effacer(File d) {
        File[] l = d.listFiles();
        if (l != null) for (File x : l) { if (x.isDirectory()) effacer(x); else x.delete(); }
        d.delete();
    }

    /** Vignette en JPEG (data:), ou "" si ce n'est pas une image lisible. */
    static String apercu(Context c, String id) {
        File f = fichier(c, id);
        if (f == null) return "";
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getPath(), o);
        if (o.outWidth <= 0) return "";
        int e = 1;
        while (Math.max(o.outWidth, o.outHeight) / (e * 2) >= 240) e *= 2;
        o.inJustDecodeBounds = false; o.inSampleSize = e;
        Bitmap b = BitmapFactory.decodeFile(f.getPath(), o);
        if (b == null) return "";
        ByteArrayOutputStream s = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, 80, s);
        b.recycle();
        return "data:image/jpeg;base64," + Base64.encodeToString(s.toByteArray(), Base64.NO_WRAP);
    }

    /** Supprime les fichiers que plus aucun envoi ni le brouillon n'utilise. */
    static void purger(Context c, Base base) {
        Set<String> garde = new HashSet<>();
        StringBuilder t = new StringBuilder();
        String brouillon = base.reglage("brouillon");
        if (brouillon != null) t.append(brouillon);
        Cursor q = base.getReadableDatabase().rawQuery("SELECT pieces FROM campagnes WHERE pieces IS NOT NULL", null);
        try { while (q.moveToNext()) t.append(q.getString(0)); } finally { q.close(); }
        File[] l = dossier(c).listFiles();
        if (l == null) return;
        String tout = t.toString();
        for (File d : l) if (tout.contains("\"" + d.getName() + "\"")) garde.add(d.getName());
        long recent = System.currentTimeMillis() - 60 * 60 * 1000L; // un choix tout juste fait n'est pas encore enregistré
        for (File d : l) if (!garde.contains(d.getName()) && d.lastModified() < recent) effacer(d);
    }

    /** Ajoute les fichiers à une intention d'envoi, avec le droit de lecture. Renvoie false si l'un d'eux a disparu. */
    static boolean joindre(Context c, Intent i, String idsJson) throws JSONException {
        JSONArray ids = new JSONArray(idsJson);
        ArrayList<Uri> uris = new ArrayList<>();
        String type = null;
        ClipData clip = null;
        for (int k = 0; k < ids.length(); k++) {
            File f = fichier(c, ids.getString(k));
            if (f == null) return false;
            Uri u = new Uri.Builder().scheme("content").authority(AUTORITE).appendPath(ids.getString(k)).appendPath(f.getName()).build();
            uris.add(u);
            if (clip == null) clip = ClipData.newRawUri("", u); else clip.addItem(new ClipData.Item(u));
            String m = mime(f.getName(), null);
            type = type == null ? m : type.equals(m) ? m : type.split("/")[0].equals(m.split("/")[0]) ? m.split("/")[0] + "/*" : "*/*";
        }
        if (uris.isEmpty()) return false;
        if (uris.size() == 1) { i.setAction(Intent.ACTION_SEND); i.putExtra(Intent.EXTRA_STREAM, uris.get(0)); }
        else { i.setAction(Intent.ACTION_SEND_MULTIPLE); i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris); }
        i.setType(type);
        i.setClipData(clip);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return true;
    }
}
