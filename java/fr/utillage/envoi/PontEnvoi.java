package fr.utillage.envoi;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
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
import java.util.HashMap;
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
            o.put("lectureSms", a(Manifest.permission.READ_SMS));
            o.put("notif", Build.VERSION.SDK_INT < 33 || a("android.permission.POST_NOTIFICATIONS"));
            o.put("telephonie", act.getPackageManager().hasSystemFeature(PackageManager.FEATURE_TELEPHONY));
            o.put("alarmesExactes", Programmation.exactAutorise(act));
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
    /** Libellés du carnet d'adresses (groupes). Les groupes de même titre (comptes différents) sont fusionnés. */
    private Map<String, String> groupes(Map<String, String> titres) {
        Map<String, String> parId = new HashMap<>(); // id de ligne du groupe -> clé du libellé
        try {
            Cursor g = act.getContentResolver().query(ContactsContract.Groups.CONTENT_URI,
                    new String[]{ContactsContract.Groups._ID, ContactsContract.Groups.TITLE, ContactsContract.Groups.SYSTEM_ID},
                    ContactsContract.Groups.DELETED + "=0", null, null);
            if (g != null) try {
                while (g.moveToNext()) {
                    String titre = g.getString(1);
                    if (titre == null || titre.trim().isEmpty() || g.getString(2) != null) continue; // groupes système ignorés
                    String cle = "g:" + titre.trim().toLowerCase(java.util.Locale.ROOT);
                    parId.put(g.getString(0), cle);
                    if (titres != null) titres.put(cle, titre.trim());
                }
            } finally { g.close(); }
        } catch (SecurityException e) { /* pas de libellés */ }
        return parId;
    }

    @JavascriptInterface public String libelles() {
        JSONArray out = new JSONArray();
        if (!a(Manifest.permission.READ_CONTACTS)) return out.toString();
        try {
            Map<String, String> titres = new LinkedHashMap<>();
            groupes(titres);
            for (Map.Entry<String, String> e : titres.entrySet()) {
                JSONObject o = new JSONObject();
                o.put("id", e.getKey()); o.put("nom", e.getValue());
                out.put(o);
            }
        } catch (JSONException e) { /* liste partielle */ }
        return out.toString();
    }

    /** Répertoire : numéros, prénom, nom, surnom, e-mails, libellés (groupes) et date d'anniversaire. */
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
                        o.put("anniv", "");
                        o.put("numeros", new JSONArray());
                        o.put("emails", new JSONArray());
                        o.put("libelles", new JSONArray());
                        par.put(id, o);
                    }
                    String num = c.getString(2);
                    JSONArray nums = o.getJSONArray("numeros");
                    boolean deja = false;
                    for (int i = 0; i < nums.length(); i++) if (num != null && num.equals(nums.getJSONObject(i).getString("n"))) deja = true;
                    if (deja || num == null) continue;
                    JSONObject n = new JSONObject();
                    n.put("n", num);
                    n.put("mobile", c.getInt(3) == ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE);
                    nums.put(n);
                }
            } finally { c.close(); }

            Map<String, String> parGroupe = groupes(null);
            // Une seule lecture de la table de données : noms, surnom, e-mails, appartenance aux groupes, anniversaires
            Cursor d = act.getContentResolver().query(ContactsContract.Data.CONTENT_URI,
                    new String[]{ContactsContract.Data.CONTACT_ID, ContactsContract.Data.MIMETYPE, ContactsContract.Data.DATA1,
                            ContactsContract.Data.DATA2, ContactsContract.Data.DATA3},
                    ContactsContract.Data.MIMETYPE + " IN (?,?,?,?,?)",
                    new String[]{ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE,
                            ContactsContract.CommonDataKinds.Nickname.CONTENT_ITEM_TYPE,
                            ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE,
                            ContactsContract.CommonDataKinds.GroupMembership.CONTENT_ITEM_TYPE,
                            ContactsContract.CommonDataKinds.Event.CONTENT_ITEM_TYPE}, null);
            if (d != null) try {
                while (d.moveToNext()) {
                    JSONObject o = par.get(d.getString(0));
                    if (o == null) continue;
                    String mime = d.getString(1), d1 = d.getString(2), d2 = d.getString(3), d3 = d.getString(4);
                    if (ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE.equals(mime)) {
                        if (d2 != null) o.put("prenom", d2);   // DATA2 = prénom
                        if (d3 != null) o.put("famille", d3);  // DATA3 = nom de famille
                    } else if (ContactsContract.CommonDataKinds.Nickname.CONTENT_ITEM_TYPE.equals(mime)) {
                        if (d1 != null) o.put("surnom", d1);
                    } else if (ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE.equals(mime)) {
                        if (d1 != null && d1.contains("@")) o.getJSONArray("emails").put(d1);
                    } else if (ContactsContract.CommonDataKinds.GroupMembership.CONTENT_ITEM_TYPE.equals(mime)) {
                        String cle = d1 == null ? null : parGroupe.get(d1);
                        if (cle != null) {
                            JSONArray l = o.getJSONArray("libelles"); boolean deja = false;
                            for (int i = 0; i < l.length(); i++) if (cle.equals(l.getString(i))) deja = true;
                            if (!deja) l.put(cle);
                        }
                    } else if (ContactsContract.CommonDataKinds.Event.CONTENT_ITEM_TYPE.equals(mime)) {
                        // DATA2 = type d'événement (3 = anniversaire), DATA1 = date « 1985-03-12 » ou « --03-12 »
                        if (d1 != null && d2 != null && Integer.parseInt(d2) == ContactsContract.CommonDataKinds.Event.TYPE_BIRTHDAY) o.put("anniv", d1);
                    }
                }
            } catch (NumberFormatException e) { /* date illisible : ignorée */ } finally { d.close(); }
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
                "SELECT l.id, l.nom, (SELECT COUNT(*) FROM membres m WHERE m.liste_id=l.id), l.type FROM listes l ORDER BY l.pos, l.id", null);
        try {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getLong(0)); o.put("nom", c.getString(1)); o.put("n", c.getInt(2)); o.put("type", c.getString(3));
                out.put(o);
            }
        } catch (JSONException e) { /* ignoré */ } finally { c.close(); }
        return out.toString();
    }

    @JavascriptInterface public String liste(long id) {
        try {
            JSONObject o = new JSONObject();
            SQLiteDatabase db = base.getReadableDatabase();
            Cursor c = db.rawQuery("SELECT nom, type FROM listes WHERE id=?", new String[]{String.valueOf(id)});
            try { if (!c.moveToFirst()) return "null"; o.put("id", id); o.put("nom", c.getString(0)); o.put("type", c.getString(1)); } finally { c.close(); }
            JSONArray m = new JSONArray();
            Cursor d = db.rawQuery("SELECT contact_id, nom, prenom, surnom, numero, famille, email, champs, anniv FROM membres WHERE liste_id=? ORDER BY pos, id",
                    new String[]{String.valueOf(id)});
            try {
                while (d.moveToNext()) {
                    JSONObject x = new JSONObject();
                    x.put("id", d.getString(0)); x.put("nom", d.getString(1)); x.put("prenom", d.getString(2));
                    x.put("surnom", d.getString(3)); x.put("numero", d.getString(4)); x.put("famille", d.getString(5));
                    x.put("email", d.getString(6) == null ? "" : d.getString(6));
                    String ch = d.getString(7);
                    x.put("champs", ch == null || ch.isEmpty() ? new JSONObject() : new JSONObject(ch));
                    x.put("anniv", d.getString(8) == null ? "" : d.getString(8));
                    m.put(x);
                }
            } finally { d.close(); }
            o.put("membres", m);
            return o.toString();
        } catch (JSONException e) { return "null"; }
    }

    /** Crée ou remplace une liste. json : {id?, nom, type, membres:[{id,nom,prenom,famille,surnom,numero,email,champs,anniv}]} */
    @JavascriptInterface public String sauverListe(String json) {
        SQLiteDatabase db = base.getWritableDatabase();
        db.beginTransaction();
        try {
            JSONObject o = new JSONObject(json);
            long id = o.optLong("id", -1);
            if (id < 0) {
                Cursor c = db.rawQuery("SELECT COALESCE(MAX(pos),0)+1 FROM listes", null);
                int pos = 0; try { if (c.moveToFirst()) pos = c.getInt(0); } finally { c.close(); }
                db.execSQL("INSERT INTO listes(nom,pos,type) VALUES(?,?,?)", new Object[]{o.getString("nom"), pos, o.optString("type", "perso")});
                Cursor r = db.rawQuery("SELECT last_insert_rowid()", null);
                try { r.moveToFirst(); id = r.getLong(0); } finally { r.close(); }
            } else {
                db.execSQL("UPDATE listes SET nom=?, type=? WHERE id=?", new Object[]{o.getString("nom"), o.optString("type", "perso"), id});
                db.execSQL("DELETE FROM membres WHERE liste_id=?", new Object[]{id});
            }
            JSONArray m = o.getJSONArray("membres");
            for (int i = 0; i < m.length(); i++) {
                JSONObject x = m.getJSONObject(i);
                JSONObject champs = x.optJSONObject("champs");
                db.execSQL("INSERT INTO membres(liste_id,contact_id,nom,prenom,famille,surnom,numero,pos,email,champs,anniv) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        new Object[]{id, x.optString("id"), x.optString("nom"), x.optString("prenom"), x.optString("famille"), x.optString("surnom"), x.optString("numero", ""), i,
                                x.optString("email"), champs == null ? "" : champs.toString(), x.optString("anniv")});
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
    /** json : {titre, sim, delai, canal, quand, rappelMin, evenement, pieces:[{id,nom,mime,taille}], envois:[{nom,numero,texte,liste,objet}]} -> identifiant de campagne. */
    @JavascriptInterface public String creerCampagne(String json) {
        SQLiteDatabase db = base.getWritableDatabase();
        db.beginTransaction();
        try {
            JSONObject o = new JSONObject(json);
            long quand = o.optLong("quand", 0);
            boolean programme = quand > System.currentTimeMillis() + 30000;
            db.execSQL("INSERT INTO campagnes(titre,cree,sim,delai,etat,canal,quand,rappel_min,evenement,pieces) VALUES(?,?,?,?,?,?,?,?,?,?)",
                    new Object[]{o.optString("titre"), System.currentTimeMillis(), o.optInt("sim", -1), Math.max(1, o.optInt("delai", 4)),
                            programme ? "programmee" : "prete", o.optString("canal", "sms"), programme ? quand : 0, o.optInt("rappelMin", 0), o.optString("evenement"),
                            o.optJSONArray("pieces") == null || o.optJSONArray("pieces").length() == 0 || "sms".equals(o.optString("canal", "sms")) ? null : o.optJSONArray("pieces").toString()});
            Cursor r = db.rawQuery("SELECT last_insert_rowid()", null);
            long id; try { r.moveToFirst(); id = r.getLong(0); } finally { r.close(); }
            JSONArray e = o.getJSONArray("envois");
            for (int i = 0; i < e.length(); i++) {
                JSONObject x = e.getJSONObject(i);
                db.execSQL("INSERT INTO envois(campagne_id,nom,numero,texte,liste,objet) VALUES(?,?,?,?,?,?)",
                        new Object[]{id, x.optString("nom"), x.optString("numero", ""), x.getString("texte"), x.optString("liste"), x.optString("objet")});
            }
            db.setTransactionSuccessful();
            return String.valueOf(id);
        } catch (JSONException e) { return "-1"; } finally { db.endTransaction(); }
    }

    @JavascriptInterface public String lancer(long id) {
        if (!"sms".equals(canalDe(id))) return "{\"ok\":false,\"raison\":\"canal\"}"; // les autres canaux sont assistés : jamais envoyés par l'appli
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
        Programmation.annulerEnvoi(act, id);
        SQLiteDatabase db = base.getWritableDatabase();
        db.execSQL("DELETE FROM envois WHERE campagne_id=?", new Object[]{id});
        db.execSQL("DELETE FROM campagnes WHERE id=?", new Object[]{id});
        Pieces.purger(act, base);
    }

    @JavascriptInterface public String campagnes() {
        JSONArray out = new JSONArray();
        // Un envoi programmé dont l'heure est largement passée sans être parti est « manqué » (téléphone éteint, alarme perdue…).
        base.getWritableDatabase().execSQL("UPDATE campagnes SET etat='manquee' WHERE etat='programmee' AND quand<?", new Object[]{System.currentTimeMillis() - 10 * 60 * 1000L});
        Cursor c = base.getReadableDatabase().rawQuery(
                "SELECT c.id, c.titre, c.cree, c.etat, (SELECT COUNT(*) FROM envois e WHERE e.campagne_id=c.id), c.canal, c.quand FROM campagnes c ORDER BY c.id DESC LIMIT 200", null);
        try {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getLong(0)); o.put("titre", c.getString(1)); o.put("cree", c.getLong(2));
                o.put("etat", c.getString(3)); o.put("n", c.getInt(4)); o.put("canal", c.getString(5)); o.put("quand", c.getLong(6));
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
            Cursor c = db.rawQuery("SELECT titre, cree, sim, delai, etat, canal, quand, pieces FROM campagnes WHERE id=?", new String[]{String.valueOf(id)});
            try {
                if (!c.moveToFirst()) return "null";
                o.put("id", id); o.put("titre", c.getString(0)); o.put("cree", c.getLong(1));
                o.put("sim", c.getInt(2)); o.put("delai", c.getInt(3)); o.put("etat", c.getString(4)); o.put("canal", c.getString(5)); o.put("quand", c.getLong(6));
                o.put("pieces", c.getString(7) == null ? new JSONArray() : new JSONArray(c.getString(7)));
            } finally { c.close(); }
            JSONObject compte = new JSONObject();
            Cursor k = db.rawQuery("SELECT etat, COUNT(*) FROM envois WHERE campagne_id=? GROUP BY etat", new String[]{String.valueOf(id)});
            try { while (k.moveToNext()) compte.put(k.getString(0), k.getInt(1)); } finally { k.close(); }
            o.put("compte", compte);
            JSONArray l = new JSONArray();
            Cursor e = db.rawQuery("SELECT id, nom, numero, texte, etat, detail, parts_total, liste, objet, retour, retour_le, tente FROM envois WHERE campagne_id=? ORDER BY id",
                    new String[]{String.valueOf(id)});
            try {
                while (e.moveToNext()) {
                    JSONObject x = new JSONObject();
                    x.put("id", e.getLong(0)); x.put("nom", e.getString(1)); x.put("numero", e.getString(2));
                    x.put("texte", e.getString(3)); x.put("etat", e.getString(4)); x.put("detail", e.getString(5));
                    x.put("morceaux", e.getInt(6)); x.put("liste", e.getString(7)); x.put("objet", e.getString(8) == null ? "" : e.getString(8));
                    x.put("retour", e.getString(9) == null ? "" : e.getString(9)); x.put("retourLe", e.getLong(10)); x.put("tente", e.getLong(11));
                    l.put(x);
                }
            } finally { e.close(); }
            o.put("envois", l);
            o.put("actif", ServiceEnvoi.campagneEnCours == id);
            o.put("pause", ServiceEnvoi.pause);
            return o.toString();
        } catch (JSONException e) { return "null"; }
    }

    // ---------------------------------------------------------------- programmation et rappels
    private String canalDe(long id) {
        Cursor c = base.getReadableDatabase().rawQuery("SELECT canal FROM campagnes WHERE id=?", new String[]{String.valueOf(id)});
        try { return c.moveToFirst() ? c.getString(0) : "sms"; } finally { c.close(); }
    }

    /** Programme l'envoi d'une campagne à l'heure `quand` (ms). Retourne {ok, exacte}. */
    @JavascriptInterface public String programmer(long id, long quand, int rappelMin) {
        if (quand <= System.currentTimeMillis()) return "{\"ok\":false,\"exacte\":false}";
        try {
            boolean exacte = Programmation.planifierEnvoi(act, id, quand, rappelMin);
            base.getWritableDatabase().execSQL("UPDATE campagnes SET etat='programmee', quand=?, rappel_min=? WHERE id=?", new Object[]{quand, rappelMin, id});
            return "{\"ok\":true,\"exacte\":" + exacte + "}";
        } catch (RuntimeException e) { return "{\"ok\":false,\"exacte\":false}"; }
    }

    /** Annule l'alarme ; la campagne redevient « prête » (on peut la lancer à la main). */
    @JavascriptInterface public void deprogrammer(long id) {
        Programmation.annulerEnvoi(act, id);
        base.getWritableDatabase().execSQL("UPDATE campagnes SET etat='prete' WHERE id=? AND etat IN ('programmee','manquee')", new Object[]{id});
    }

    /** Rappel d'un événement : notification à l'heure dite, même appli fermée. */
    @JavascriptInterface public void programmerRappel(String id, long quand, String titre, String texte) {
        base.getWritableDatabase().execSQL("INSERT OR REPLACE INTO rappels(id,quand,titre,texte) VALUES(?,?,?,?)", new Object[]{id, quand, titre, texte});
        Programmation.planifierRappel(act, id, quand, titre, texte);
    }

    @JavascriptInterface public void annulerRappel(String id) {
        base.getWritableDatabase().execSQL("DELETE FROM rappels WHERE id=?", new Object[]{id});
        Programmation.annulerRappel(act, id);
    }

    // ---------------------------------------------------------------- canaux assistés (jamais automatisés)
    /**
     * Ouvre une autre appli avec le message prêt ; l'utilisateur touche lui-même « Envoyer ».
     * canal : whatsapp | email | partage. Retourne {ok} ou {ok:false, raison:'absent'|'erreur'}.
     */
    @JavascriptInterface public String ouvrirCanal(String canal, String dest, String texte, String objet) {
        try {
            Intent i;
            if ("whatsapp".equals(canal)) {
                String chiffres = dest == null ? "" : dest.replaceAll("[^0-9]", "");
                i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + chiffres + "?text=" + Uri.encode(texte)));
                i.setPackage("com.whatsapp");
                try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); act.startActivity(i); return "{\"ok\":true}"; }
                catch (ActivityNotFoundException e) { // WhatsApp Business ?
                    i.setPackage("com.whatsapp.w4b");
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); act.startActivity(i); return "{\"ok\":true}";
                }
            } else if ("email".equals(canal)) {
                i = new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + (dest == null ? "" : dest)));
                i.putExtra(Intent.EXTRA_SUBJECT, objet == null ? "" : objet);
                i.putExtra(Intent.EXTRA_TEXT, texte);
            } else { // partage : Telegram, Signal, SMS de groupe… au choix de l'utilisateur
                i = Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texte), "Envoyer avec");
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            return "{\"ok\":true}";
        } catch (ActivityNotFoundException e) { return "{\"ok\":false,\"raison\":\"absent\"}"; }
        catch (RuntimeException e) { return "{\"ok\":false,\"raison\":\"erreur\"}"; }
    }

    // ---------------------------------------------------------------- pièces jointes (canaux assistés seulement)
    /** Ouvre le sélecteur d'Android. La réponse arrive par window.auPieces({pieces:[{id,nom,mime,taille}], erreurs:[{nom,erreur}]}). */
    @JavascriptInterface public void choisirPieces() {
        if (!(act instanceof MainActivity)) return;
        act.runOnUiThread(new Runnable() { @Override public void run() { ((MainActivity) act).choisirPieces(); } });
    }

    /** Vignette d'une image jointe (data:image/jpeg…), "" sinon. */
    @JavascriptInterface public String apercuPiece(String id) { try { return Pieces.apercu(act, id); } catch (RuntimeException | OutOfMemoryError e) { return ""; } }

    /** Efface les fichiers qui ne servent plus à aucun envoi ni au brouillon. */
    @JavascriptInterface public void purgerPieces() { Pieces.purger(act, base); }

    /**
     * Comme ouvrirCanal, avec des fichiers. ids : JSON ["id1", …].
     * Raisons d'échec : 'absent' (appli non installée), 'fichier' (pièce disparue), 'erreur'.
     */
    @JavascriptInterface public String ouvrirCanalPieces(String canal, String dest, String texte, String objet, String ids) {
        try {
            Intent i = new Intent();
            if (!Pieces.joindre(act, i, ids)) return "{\"ok\":false,\"raison\":\"fichier\"}";
            i.putExtra(Intent.EXTRA_TEXT, texte);
            if ("whatsapp".equals(canal)) {
                // « jid » amène WhatsApp droit sur la conversation. Non documenté : s'il est ignoré, l'utilisateur choisit la personne.
                String chiffres = dest == null ? "" : dest.replaceAll("[^0-9]", "");
                if (!chiffres.isEmpty()) i.putExtra("jid", chiffres + "@s.whatsapp.net");
                String[] applis = {"com.whatsapp", "com.whatsapp.w4b"};
                for (String a : applis) {
                    i.setPackage(a);
                    try { act.startActivity(i); return "{\"ok\":true}"; } catch (ActivityNotFoundException e) { /* suivante */ }
                }
                return "{\"ok\":false,\"raison\":\"absent\"}";
            }
            if ("email".equals(canal)) {
                i.putExtra(Intent.EXTRA_EMAIL, new String[]{dest == null ? "" : dest});
                i.putExtra(Intent.EXTRA_SUBJECT, objet == null ? "" : objet);
                i.setSelector(new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"))); // seulement les applis de messagerie
                act.startActivity(i);
                return "{\"ok\":true}";
            }
            Intent choix = Intent.createChooser(i, "Envoyer avec");
            choix.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            act.startActivity(choix);
            return "{\"ok\":true}";
        } catch (ActivityNotFoundException e) { return "{\"ok\":false,\"raison\":\"absent\"}"; }
        catch (JSONException | RuntimeException e) { return "{\"ok\":false,\"raison\":\"erreur\"}"; }
    }

    /** L'utilisateur confirme à la main qu'un envoi assisté est fait (envoye) ou le passe (annule). */
    @JavascriptInterface public void marquerEnvoi(long envoiId, String etat, String detail) {
        if (!"envoye".equals(etat) && !"annule".equals(etat)) return;
        base.getWritableDatabase().execSQL("UPDATE envois SET etat=?, detail=?, tente=? WHERE id=? AND etat='attente'",
                new Object[]{etat, detail == null || detail.isEmpty() ? null : detail, System.currentTimeMillis(), envoiId});
        // la campagne est terminée quand plus rien n'attend
        base.getWritableDatabase().execSQL("UPDATE campagnes SET etat='terminee' WHERE id=(SELECT campagne_id FROM envois WHERE id=?) "
                + "AND canal<>'sms' AND NOT EXISTS (SELECT 1 FROM envois e WHERE e.campagne_id=campagnes.id AND e.etat='attente')", new Object[]{envoiId});
    }

    @JavascriptInterface public void copier(final String texte) {
        act.runOnUiThread(new Runnable() { @Override public void run() {
            ClipboardManager cm = (ClipboardManager) act.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("message", texte));
        } });
    }

    // ---------------------------------------------------------------- retours : qui répond, qui ne répond pas
    /** Marque à la main si le destinataire a répondu : « oui », « non » ou « » (inconnu, la détection peut reprendre la main). */
    @JavascriptInterface public void marquerRetour(long envoiId, String valeur) {
        if (!"oui".equals(valeur) && !"non".equals(valeur) && !"".equals(valeur)) return;
        boolean vide = "".equals(valeur);
        base.getWritableDatabase().execSQL("UPDATE envois SET retour=?, retour_le=?, retour_src=? WHERE id=?",
                new Object[]{valeur, vide ? 0 : System.currentTimeMillis(), vide ? null : "main", envoiId});
    }

    /** Demande à Android l'autorisation de LIRE LES SMS REÇUS. Facultatif : sert seulement à repérer les réponses. */
    @JavascriptInterface public void demanderLectureSms() {
        if (Build.VERSION.SDK_INT < 23 || a(Manifest.permission.READ_SMS)) return;
        act.runOnUiThread(new Runnable() { @Override public void run() {
            act.requestPermissions(new String[]{Manifest.permission.READ_SMS}, 8);
        } });
    }

    private static String cle9(String numero) {
        String d = numero == null ? "" : numero.replaceAll("[^0-9]", "");
        return d.length() > 9 ? d.substring(d.length() - 9) : d;
    }

    /**
     * Cherche dans les SMS reçus une réponse de chaque destinataire, postérieure à l'envoi. On ne lit QUE l'expéditeur et la date,
     * jamais le texte. « oui » dès qu'une réponse existe ; « non » (détecté) au bout de 72 h sans réponse, révisable si une réponse tardive arrive.
     * Ne touche jamais à un retour marqué à la main. Retourne {ok, oui, non} ou {ok:false, raison:"permission"}.
     */
    @JavascriptInterface public String verifierRetours() {
        if (!a(Manifest.permission.READ_SMS)) return "{\"ok\":false,\"raison\":\"permission\"}";
        SQLiteDatabase db = base.getWritableDatabase();
        List<long[]> idsTente = new ArrayList<>(); List<String> cles = new ArrayList<>(); List<String> etats = new ArrayList<>();
        Cursor c = db.rawQuery("SELECT e.id, e.numero, e.tente, e.retour FROM envois e JOIN campagnes g ON g.id=e.campagne_id "
                + "WHERE g.canal='sms' AND e.etat IN ('envoye','livre') AND e.tente IS NOT NULL AND e.tente>0 "
                + "AND (e.retour IS NULL OR e.retour='' OR (e.retour='non' AND e.retour_src='auto')) ORDER BY e.tente LIMIT 5000", null);
        try {
            while (c.moveToNext()) { idsTente.add(new long[]{c.getLong(0), c.getLong(2)}); cles.add(cle9(c.getString(1))); etats.add(c.getString(3)); }
        } finally { c.close(); }
        int oui = 0, non = 0;
        if (idsTente.isEmpty()) return "{\"ok\":true,\"oui\":0,\"non\":0}";
        Map<String, List<Long>> recus = new HashMap<>();
        try {
            Cursor r = act.getContentResolver().query(android.provider.Telephony.Sms.Inbox.CONTENT_URI,
                    new String[]{"address", "date"}, "date>?", new String[]{String.valueOf(idsTente.get(0)[1])}, "date ASC");
            if (r != null) try {
                while (r.moveToNext()) {
                    String k = cle9(r.getString(0));
                    if (k.length() < 6) continue; // numéro court ou nom d'expéditeur : pas un contact
                    List<Long> l = recus.get(k);
                    if (l == null) { l = new ArrayList<>(); recus.put(k, l); }
                    l.add(r.getLong(1));
                }
            } finally { if (r != null) r.close(); }
        } catch (SecurityException e) { return "{\"ok\":false,\"raison\":\"permission\"}"; }
        long maintenant = System.currentTimeMillis();
        for (int i = 0; i < idsTente.size(); i++) {
            long id = idsTente.get(i)[0], tente = idsTente.get(i)[1], trouve = 0;
            List<Long> l = recus.get(cles.get(i));
            if (l != null) for (Long d : l) if (d > tente) { trouve = d; break; }
            if (trouve > 0) {
                db.execSQL("UPDATE envois SET retour='oui', retour_le=?, retour_src='auto' WHERE id=?", new Object[]{trouve, id}); oui++;
            } else if ((etats.get(i) == null || etats.get(i).isEmpty()) && maintenant - tente > 72L * 3600 * 1000) {
                db.execSQL("UPDATE envois SET retour='non', retour_le=?, retour_src='auto' WHERE id=?", new Object[]{maintenant, id}); non++;
            }
        }
        return "{\"ok\":true,\"oui\":" + oui + ",\"non\":" + non + "}";
    }

    // ---------------------------------------------------------------- petits réglages
    @JavascriptInterface public String reglage(String cle) { String v = base.reglage(cle); return v == null ? "" : v; }
    @JavascriptInterface public void regler(String cle, String valeur) { base.regler(cle, valeur); }
}
