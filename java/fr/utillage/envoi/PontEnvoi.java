package fr.utillage.envoi;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Build;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.telephony.SubscriptionInfo;
import android.telephony.SubscriptionManager;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Pont JavaScript, exposé sous le nom « NBEnvoi ». Toutes les méthodes renvoient du JSON (texte).
 * Contrat stable : le casser = version majeure.
 */
public class PontEnvoi {
    private final Activity act;
    private final Base base;

    public PontEnvoi(Activity a) { act = a; base = Base.get(a); }

    private boolean a(String perm) {
        return Build.VERSION.SDK_INT < 23 || act.checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    // ---------------------------------------------------------------- permissions
    @JavascriptInterface public String etat() {
        try {
            JSONObject o = new JSONObject();
            o.put("version", BuildConfigVersion.nom(act));
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("sms", a(Manifest.permission.SEND_SMS));
            o.put("contacts", a(Manifest.permission.READ_CONTACTS));
            o.put("telephone", a(Manifest.permission.READ_PHONE_STATE));
            o.put("notif", Build.VERSION.SDK_INT < 33 || a("android.permission.POST_NOTIFICATIONS"));
            o.put("telephonie", act.getPackageManager().hasSystemFeature(PackageManager.FEATURE_TELEPHONY));
            o.put("enCours", ServiceEnvoi.campagneEnCours);
            return o.toString();
        } catch (JSONException e) { return "{}"; }
    }

    @JavascriptInterface public void demander() {
        if (Build.VERSION.SDK_INT < 23) return;
        final List<String> l = new ArrayList<>();
        String[] voulues = {Manifest.permission.SEND_SMS, Manifest.permission.READ_CONTACTS, Manifest.permission.READ_PHONE_STATE,
                "android.permission.POST_NOTIFICATIONS"};
        for (String p : voulues) {
            if (p.equals("android.permission.POST_NOTIFICATIONS") && Build.VERSION.SDK_INT < 33) continue;
            if (!a(p)) l.add(p);
        }
        if (l.isEmpty()) return;
        act.runOnUiThread(new Runnable() { @Override public void run() {
            act.requestPermissions(l.toArray(new String[0]), 7);
        } });
    }

    /** Ouvre la fiche de l'appli dans les réglages (pour « Autoriser les paramètres restreints »). */
    @JavascriptInterface public void ouvrirReglages() {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        act.startActivity(i);
    }

    // ---------------------------------------------------------------- contacts et cartes SIM
    @JavascriptInterface public String contacts() {
        JSONArray out = new JSONArray();
        if (!a(Manifest.permission.READ_CONTACTS)) return out.toString();
        try {
            Map<String, JSONObject> par = new LinkedHashMap<>();
            Cursor c = act.getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{ContactsContract.CommonDataKinds.Phone.CONTACT_ID, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                            ContactsContract.CommonDataKinds.Phone.NUMBER, ContactsContract.CommonDataKinds.Phone.TYPE},
                    null, null, ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE LOCALIZED ASC");
            if (c != null) try {
                while (c.moveToNext()) {
                    String id = c.getString(0);
                    JSONObject o = par.get(id);
                    if (o == null) {
                        o = new JSONObject();
                        o.put("id", id);
                        o.put("nom", c.getString(1));
                        o.put("prenom", "");
                        o.put("famille", "");
                        o.put("surnom", "");
                        o.put("numeros", new JSONArray());
                        par.put(id, o);
                    }
                    JSONObject n = new JSONObject();
                    n.put("n", c.getString(2));
                    n.put("mobile", c.getInt(3) == ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE);
                    o.getJSONArray("numeros").put(n);
                }
            } finally { c.close(); }

            // Prénom, nom de famille et surnom
            Cursor d = act.getContentResolver().query(ContactsContract.Data.CONTENT_URI,
                    new String[]{ContactsContract.Data.CONTACT_ID, ContactsContract.Data.MIMETYPE,
                            ContactsContract.CommonDataKinds.StructuredName.GIVEN_NAME,
                            ContactsContract.CommonDataKinds.StructuredName.FAMILY_NAME,
                            ContactsContract.CommonDataKinds.Nickname.NAME},
                    ContactsContract.Data.MIMETYPE + " IN (?,?)",
                    new String[]{ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE,
                            ContactsContract.CommonDataKinds.Nickname.CONTENT_ITEM_TYPE}, null);
            if (d != null) try {
                while (d.moveToNext()) {
                    JSONObject o = par.get(d.getString(0));
                    if (o == null) continue;
                    if (ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE.equals(d.getString(1))) {
                        String g = d.getString(2), f = d.getString(3);
                        if (g != null) o.put("prenom", g);
                        if (f != null) o.put("famille", f);
                    } else {
                        String s = d.getString(4);
                        if (s != null) o.put("surnom", s);
                    }
                }
            } finally { d.close(); }
            for (JSONObject o : par.values()) out.put(o);
        } catch (JSONException | SecurityException e) { /* liste partielle */ }
        return out.toString();
    }

    @JavascriptInterface public String sims() {
        JSONArray out = new JSONArray();
        if (!a(Manifest.permission.READ_PHONE_STATE)) return out.toString();
        try {
            SubscriptionManager sm = (SubscriptionManager) act.getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
            List<SubscriptionInfo> l = sm == null ? null : sm.getActiveSubscriptionInfoList();
            if (l != null) for (SubscriptionInfo s : l) {
                JSONObject o = new JSONObject();
                o.put("id", s.getSubscriptionId());
                CharSequence nom = s.getDisplayName();
                o.put("nom", (nom == null ? "SIM" : nom.toString()) + " (carte " + (s.getSimSlotIndex() + 1) + ")");
                out.put(o);
            }
        } catch (JSONException | SecurityException e) { /* pas de liste */ }
        return out.toString();
    }

    // ---------------------------------------------------------------- listes
    @JavascriptInterface public String listes() {
        JSONArray out = new JSONArray();
        Cursor c = base.getReadableDatabase().rawQuery(
                "SELECT l.id, l.nom, (SELECT COUNT(*) FROM membres m WHERE m.liste_id=l.id) FROM listes l ORDER BY l.pos, l.id", null);
        try {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getLong(0)); o.put("nom", c.getString(1)); o.put("n", c.getInt(2));
                out.put(o);
            }
        } catch (JSONException e) { /* ignoré */ } finally { c.close(); }
        return out.toString();
    }

    @JavascriptInterface public String liste(long id) {
        try {
            JSONObject o = new JSONObject();
            SQLiteDatabase db = base.getReadableDatabase();
            Cursor c = db.rawQuery("SELECT nom FROM listes WHERE id=?", new String[]{String.valueOf(id)});
            try { if (!c.moveToFirst()) return "null"; o.put("id", id); o.put("nom", c.getString(0)); } finally { c.close(); }
            JSONArray m = new JSONArray();
            Cursor d = db.rawQuery("SELECT contact_id, nom, prenom, surnom, numero, famille FROM membres WHERE liste_id=? ORDER BY pos, id",
                    new String[]{String.valueOf(id)});
            try {
                while (d.moveToNext()) {
                    JSONObject x = new JSONObject();
                    x.put("id", d.getString(0)); x.put("nom", d.getString(1)); x.put("prenom", d.getString(2));
                    x.put("surnom", d.getString(3)); x.put("numero", d.getString(4)); x.put("famille", d.getString(5));
                    m.put(x);
                }
            } finally { d.close(); }
            o.put("membres", m);
            return o.toString();
        } catch (JSONException e) { return "null"; }
    }

    /** Crée ou remplace une liste. json : {id?, nom, membres:[{id,nom,prenom,surnom,numero}]} */
    @JavascriptInterface public String sauverListe(String json) {
        SQLiteDatabase db = base.getWritableDatabase();
        db.beginTransaction();
        try {
            JSONObject o = new JSONObject(json);
            long id = o.optLong("id", -1);
            if (id < 0) {
                Cursor c = db.rawQuery("SELECT COALESCE(MAX(pos),0)+1 FROM listes", null);
                int pos = 0; try { if (c.moveToFirst()) pos = c.getInt(0); } finally { c.close(); }
                db.execSQL("INSERT INTO listes(nom,pos) VALUES(?,?)", new Object[]{o.getString("nom"), pos});
                Cursor r = db.rawQuery("SELECT last_insert_rowid()", null);
                try { r.moveToFirst(); id = r.getLong(0); } finally { r.close(); }
            } else {
                db.execSQL("UPDATE listes SET nom=? WHERE id=?", new Object[]{o.getString("nom"), id});
                db.execSQL("DELETE FROM membres WHERE liste_id=?", new Object[]{id});
            }
            JSONArray m = o.getJSONArray("membres");
            for (int i = 0; i < m.length(); i++) {
                JSONObject x = m.getJSONObject(i);
                db.execSQL("INSERT INTO membres(liste_id,contact_id,nom,prenom,famille,surnom,numero,pos) VALUES(?,?,?,?,?,?,?,?)",
                        new Object[]{id, x.optString("id"), x.optString("nom"), x.optString("prenom"), x.optString("famille"), x.optString("surnom"), x.getString("numero"), i});
            }
            db.setTransactionSuccessful();
            return String.valueOf(id);
        } catch (JSONException e) { return "-1"; } finally { db.endTransaction(); }
    }

    @JavascriptInterface public void supprimerListe(long id) {
        SQLiteDatabase db = base.getWritableDatabase();
        db.execSQL("DELETE FROM membres WHERE liste_id=?", new Object[]{id});
        db.execSQL("DELETE FROM listes WHERE id=?", new Object[]{id});
    }

    /** Ordre des listes (après un appui long) : tableau d'identifiants. */
    @JavascriptInterface public void ordreListes(String jsonIds) {
        try {
            JSONArray a = new JSONArray(jsonIds);
            SQLiteDatabase db = base.getWritableDatabase();
            for (int i = 0; i < a.length(); i++) db.execSQL("UPDATE listes SET pos=? WHERE id=?", new Object[]{i, a.getLong(i)});
        } catch (JSONException e) { /* ignoré */ }
    }

    // ---------------------------------------------------------------- campagnes
    /** json : {titre, sim, delai, envois:[{nom,numero,texte,liste}]} -> identifiant de campagne. */
    @JavascriptInterface public String creerCampagne(String json) {
        SQLiteDatabase db = base.getWritableDatabase();
        db.beginTransaction();
        try {
            JSONObject o = new JSONObject(json);
            db.execSQL("INSERT INTO campagnes(titre,cree,sim,delai,etat) VALUES(?,?,?,?, 'prete')",
                    new Object[]{o.optString("titre"), System.currentTimeMillis(), o.optInt("sim", -1), Math.max(1, o.optInt("delai", 4))});
            Cursor r = db.rawQuery("SELECT last_insert_rowid()", null);
            long id; try { r.moveToFirst(); id = r.getLong(0); } finally { r.close(); }
            JSONArray e = o.getJSONArray("envois");
            for (int i = 0; i < e.length(); i++) {
                JSONObject x = e.getJSONObject(i);
                db.execSQL("INSERT INTO envois(campagne_id,nom,numero,texte,liste) VALUES(?,?,?,?,?)",
                        new Object[]{id, x.optString("nom"), x.getString("numero"), x.getString("texte"), x.optString("liste")});
            }
            db.setTransactionSuccessful();
            return String.valueOf(id);
        } catch (JSONException e) { return "-1"; } finally { db.endTransaction(); }
    }

    @JavascriptInterface public String lancer(long id) {
        if (!a(Manifest.permission.SEND_SMS)) return "{\"ok\":false,\"raison\":\"permission\"}";
        if (ServiceEnvoi.campagneEnCours >= 0 && ServiceEnvoi.campagneEnCours != id)
            return "{\"ok\":false,\"raison\":\"occupe\"}";
        Intent i = new Intent(act, ServiceEnvoi.class).setAction(ServiceEnvoi.ACTION_LANCER).putExtra(ServiceEnvoi.EXTRA_CAMPAGNE, id);
        try {
            if (Build.VERSION.SDK_INT >= 26) act.startForegroundService(i); else act.startService(i);
        } catch (RuntimeException e) { return "{\"ok\":false,\"raison\":\"service\"}"; }
        return "{\"ok\":true}";
    }

    @JavascriptInterface public void pause(boolean oui) { ServiceEnvoi.pause = oui; }

    @JavascriptInterface public void arreter() {
        ServiceEnvoi.arret = true;
        if (ServiceEnvoi.campagneEnCours < 0) return; // rien ne tourne
    }

    /** Remet en attente les envois en échec ou annulés (et seulement eux). Les « incertain » ne sont jamais relancés. */
    @JavascriptInterface public int relancerEchecs(long id) {
        SQLiteDatabase db = base.getWritableDatabase();
        db.execSQL("UPDATE envois SET etat='attente', detail=NULL, parts_total=0, parts_ok=0, parts_ko=0, parts_livrees=0 "
                + "WHERE campagne_id=? AND etat IN ('echec','annule')", new Object[]{id});
        Cursor c = db.rawQuery("SELECT COUNT(*) FROM envois WHERE campagne_id=? AND etat='attente'", new String[]{String.valueOf(id)});
        try { return c.moveToFirst() ? c.getInt(0) : 0; } finally { c.close(); }
    }

    /** Fait passer à la main un envoi incertain en « envoyé » (l'utilisateur a vérifié dans Messages) ou en attente. */
    @JavascriptInterface public void trancherIncertain(long envoiId, boolean renvoyer) {
        base.getWritableDatabase().execSQL(
                renvoyer ? "UPDATE envois SET etat='attente', detail=NULL, parts_total=0, parts_ok=0, parts_ko=0, parts_livrees=0 WHERE id=? AND etat='incertain'"
                         : "UPDATE envois SET etat='envoye', detail='Confirmé à la main' WHERE id=? AND etat='incertain'",
                new Object[]{envoiId});
    }

    @JavascriptInterface public void supprimerCampagne(long id) {
        if (ServiceEnvoi.campagneEnCours == id) return;
        SQLiteDatabase db = base.getWritableDatabase();
        db.execSQL("DELETE FROM envois WHERE campagne_id=?", new Object[]{id});
        db.execSQL("DELETE FROM campagnes WHERE id=?", new Object[]{id});
    }

    @JavascriptInterface public String campagnes() {
        JSONArray out = new JSONArray();
        Cursor c = base.getReadableDatabase().rawQuery(
                "SELECT c.id, c.titre, c.cree, c.etat, (SELECT COUNT(*) FROM envois e WHERE e.campagne_id=c.id) FROM campagnes c ORDER BY c.id DESC LIMIT 50", null);
        try {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getLong(0)); o.put("titre", c.getString(1)); o.put("cree", c.getLong(2));
                o.put("etat", c.getString(3)); o.put("n", c.getInt(4));
                out.put(o);
            }
        } catch (JSONException e) { /* ignoré */ } finally { c.close(); }
        return out.toString();
    }

    /** Détail d'une campagne : état, compte par état, et la liste des envois. */
    @JavascriptInterface public String campagne(long id) {
        try {
            SQLiteDatabase db = base.getReadableDatabase();
            JSONObject o = new JSONObject();
            Cursor c = db.rawQuery("SELECT titre, cree, sim, delai, etat FROM campagnes WHERE id=?", new String[]{String.valueOf(id)});
            try {
                if (!c.moveToFirst()) return "null";
                o.put("id", id); o.put("titre", c.getString(0)); o.put("cree", c.getLong(1));
                o.put("sim", c.getInt(2)); o.put("delai", c.getInt(3)); o.put("etat", c.getString(4));
            } finally { c.close(); }
            JSONObject compte = new JSONObject();
            Cursor k = db.rawQuery("SELECT etat, COUNT(*) FROM envois WHERE campagne_id=? GROUP BY etat", new String[]{String.valueOf(id)});
            try { while (k.moveToNext()) compte.put(k.getString(0), k.getInt(1)); } finally { k.close(); }
            o.put("compte", compte);
            JSONArray l = new JSONArray();
            Cursor e = db.rawQuery("SELECT id, nom, numero, texte, etat, detail, parts_total, liste FROM envois WHERE campagne_id=? ORDER BY id",
                    new String[]{String.valueOf(id)});
            try {
                while (e.moveToNext()) {
                    JSONObject x = new JSONObject();
                    x.put("id", e.getLong(0)); x.put("nom", e.getString(1)); x.put("numero", e.getString(2));
                    x.put("texte", e.getString(3)); x.put("etat", e.getString(4)); x.put("detail", e.getString(5));
                    x.put("morceaux", e.getInt(6)); x.put("liste", e.getString(7));
                    l.put(x);
                }
            } finally { e.close(); }
            o.put("envois", l);
            o.put("actif", ServiceEnvoi.campagneEnCours == id);
            o.put("pause", ServiceEnvoi.pause);
            return o.toString();
        } catch (JSONException e) { return "null"; }
    }

    // ---------------------------------------------------------------- petits réglages
    @JavascriptInterface public String reglage(String cle) { String v = base.reglage(cle); return v == null ? "" : v; }
    @JavascriptInterface public void regler(String cle, String valeur) { base.regler(cle, valeur); }
}
