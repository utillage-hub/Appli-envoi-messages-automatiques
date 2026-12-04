package fr.utillage.envoi;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

/**
 * Base de données locale (SQLite). Tout reste sur le téléphone.
 *
 * États d'un envoi :
 *   attente   : pas encore tenté
 *   en_cours  : remis à Android, résultat pas encore connu
 *   envoye    : tous les morceaux ont quitté le téléphone
 *   livre     : l'opérateur a confirmé la remise (s'il le fait)
 *   echec     : refusé, on SAIT que rien n'est parti (on peut relancer)
 *   incertain : résultat inconnu (coupure, délai dépassé) -> JAMAIS relancé tout seul
 *   annule    : arrêté avant d'être tenté
 */
public class Base extends SQLiteOpenHelper {
    private static Base instance;

    public static synchronized Base get(Context c) {
        if (instance == null) instance = new Base(c.getApplicationContext());
        return instance;
    }

    private Base(Context c) { super(c, "envoi.db", null, 1); }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE listes (id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0)");
        db.execSQL("CREATE TABLE membres (id INTEGER PRIMARY KEY AUTOINCREMENT, liste_id INTEGER NOT NULL, "
                + "contact_id TEXT, nom TEXT, prenom TEXT, famille TEXT, surnom TEXT, numero TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0)");
        db.execSQL("CREATE TABLE campagnes (id INTEGER PRIMARY KEY AUTOINCREMENT, titre TEXT, cree INTEGER, "
                + "sim INTEGER NOT NULL DEFAULT -1, delai INTEGER NOT NULL DEFAULT 4, etat TEXT NOT NULL DEFAULT 'prete')");
        db.execSQL("CREATE TABLE envois (id INTEGER PRIMARY KEY AUTOINCREMENT, campagne_id INTEGER NOT NULL, "
                + "nom TEXT, numero TEXT NOT NULL, texte TEXT NOT NULL, liste TEXT, "
                + "etat TEXT NOT NULL DEFAULT 'attente', detail TEXT, parts_total INTEGER NOT NULL DEFAULT 0, "
                + "parts_ok INTEGER NOT NULL DEFAULT 0, parts_ko INTEGER NOT NULL DEFAULT 0, parts_livrees INTEGER NOT NULL DEFAULT 0, "
                + "tente INTEGER)");
        db.execSQL("CREATE INDEX idx_envois_camp ON envois(campagne_id, etat)");
        db.execSQL("CREATE TABLE reglages (cle TEXT PRIMARY KEY, valeur TEXT)");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int a, int b) { }

    // ---- réglages ----
    public String reglage(String cle) {
        Cursor c = getReadableDatabase().rawQuery("SELECT valeur FROM reglages WHERE cle=?", new String[]{cle});
        try { return c.moveToFirst() ? c.getString(0) : null; } finally { c.close(); }
    }

    public void regler(String cle, String valeur) {
        ContentValues v = new ContentValues();
        v.put("cle", cle);
        v.put("valeur", valeur);
        getWritableDatabase().insertWithOnConflict("reglages", null, v, SQLiteDatabase.CONFLICT_REPLACE);
    }

    // ---- résultat d'un morceau de SMS (appelé par RecuEnvoi) ----

    /** Un morceau est parti (ok) ou a échoué (code d'erreur Android). */
    public synchronized void resultatEnvoi(long envoiId, boolean ok, String raison) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            if (ok) db.execSQL("UPDATE envois SET parts_ok=parts_ok+1 WHERE id=?", new Object[]{envoiId});
            else db.execSQL("UPDATE envois SET parts_ko=parts_ko+1, detail=? WHERE id=?", new Object[]{raison, envoiId});
            Cursor c = db.rawQuery("SELECT parts_total, parts_ok, parts_ko, etat FROM envois WHERE id=?", new String[]{String.valueOf(envoiId)});
            try {
                if (c.moveToFirst()) {
                    int total = c.getInt(0), pok = c.getInt(1), pko = c.getInt(2);
                    String etat = c.getString(3);
                    String nouveau = null;
                    if (pko > 0) nouveau = "echec";
                    else if (total > 0 && pok >= total && !"livre".equals(etat)) nouveau = "envoye";
                    if (nouveau != null) db.execSQL("UPDATE envois SET etat=? WHERE id=?", new Object[]{nouveau, envoiId});
                }
            } finally { c.close(); }
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }

    /** Un morceau a été remis au destinataire (accusé de réception). */
    public synchronized void accuseEnvoi(long envoiId) {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.execSQL("UPDATE envois SET parts_livrees=parts_livrees+1 WHERE id=?", new Object[]{envoiId});
            db.execSQL("UPDATE envois SET etat='livre' WHERE id=? AND parts_total>0 AND parts_livrees>=parts_total AND parts_ko=0", new Object[]{envoiId});
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }
}
