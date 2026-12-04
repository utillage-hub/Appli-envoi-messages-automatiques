package fr.utillage.envoi;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.telephony.SmsManager;

import java.util.ArrayList;

/**
 * Service de premier plan qui envoie une campagne, un SMS à la fois, à cadence réglable.
 * Règle d'or : un envoi dont le résultat est inconnu n'est JAMAIS renvoyé tout seul.
 */
public class ServiceEnvoi extends Service {
    public static final String ACTION_LANCER = "fr.utillage.envoi.LANCER";
    public static final String ACTION_ARRETER = "fr.utillage.envoi.ARRETER";
    public static final String EXTRA_CAMPAGNE = "campagne_id";
    private static final String CANAL = "envoi";
    private static final int NOTIF_ID = 41;
    private static final long ATTENTE_RESULTAT_MS = 90_000;

    // État partagé avec l'interface (un seul envoi à la fois)
    static volatile long campagneEnCours = -1;
    static volatile boolean pause = false;
    static volatile boolean arret = false;

    private Thread fil;
    private PowerManager.WakeLock verrou;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent it, int flags, int startId) {
        if (it != null && ACTION_ARRETER.equals(it.getAction())) {
            arret = true;
            return START_NOT_STICKY;
        }
        final long id = it == null ? -1 : it.getLongExtra(EXTRA_CAMPAGNE, -1);
        if (id < 0 || campagneEnCours >= 0) { // rien à faire, ou un envoi tourne déjà
            if (campagneEnCours < 0) stopSelf();
            return START_NOT_STICKY;
        }
        campagneEnCours = id;
        pause = false;
        arret = false;
        creerCanal();
        try {
            startForeground(NOTIF_ID, notif("Préparation de l'envoi…", 0, 0));
        } catch (RuntimeException e) { // Android 14+ : démarrage refusé
            Base.get(this).getWritableDatabase().execSQL(
                    "UPDATE campagnes SET etat='prete' WHERE id=?", new Object[]{id});
            campagneEnCours = -1;
            stopSelf();
            return START_NOT_STICKY;
        }
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        verrou = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "envoi:sms");
        verrou.acquire(3 * 60 * 60 * 1000L);
        fil = new Thread(new Runnable() { @Override public void run() { boucle(id); } }, "envoi-sms");
        fil.start();
        return START_NOT_STICKY;
    }

    private void boucle(long campagne) {
        Base base = Base.get(this);
        SQLiteDatabase db = base.getWritableDatabase();
        try {
            // Un envoi resté « en cours » vient d'une coupure : résultat inconnu, on ne le renvoie pas.
            db.execSQL("UPDATE envois SET etat='incertain', detail='Interrompu : résultat inconnu' "
                    + "WHERE campagne_id=? AND etat='en_cours'", new Object[]{campagne});
            db.execSQL("UPDATE campagnes SET etat='en_cours' WHERE id=?", new Object[]{campagne});

            int sim = -1, delai = 4;
            Cursor c = db.rawQuery("SELECT sim, delai FROM campagnes WHERE id=?", new String[]{String.valueOf(campagne)});
            try { if (c.moveToFirst()) { sim = c.getInt(0); delai = Math.max(1, c.getInt(1)); } } finally { c.close(); }

            SmsManager sms = gestionnaire(this, sim);
            while (!arret) {
                if (pause) { db.execSQL("UPDATE campagnes SET etat='pause' WHERE id=?", new Object[]{campagne}); dormir(500); continue; }
                db.execSQL("UPDATE campagnes SET etat='en_cours' WHERE id=? AND etat='pause'", new Object[]{campagne});

                long envoiId = -1; String numero = null, texte = null;
                Cursor n = db.rawQuery("SELECT id, numero, texte FROM envois WHERE campagne_id=? AND etat='attente' ORDER BY id LIMIT 1",
                        new String[]{String.valueOf(campagne)});
                try { if (n.moveToFirst()) { envoiId = n.getLong(0); numero = n.getString(1); texte = n.getString(2); } } finally { n.close(); }
                if (envoiId < 0) break; // terminé

                int morceaux = envoyer(sms, db, envoiId, numero, texte);
                majNotif(db, campagne);
                if (arret) break;

                // Attendre le résultat (ou un délai) avant de passer au suivant
                long fin = System.currentTimeMillis() + ATTENTE_RESULTAT_MS;
                while (!arret && System.currentTimeMillis() < fin && !resultatConnu(db, envoiId)) dormir(250);
                if (!resultatConnu(db, envoiId)) {
                    db.execSQL("UPDATE envois SET etat='incertain', detail='Pas de réponse d''Android (confirmation en attente ?)' "
                            + "WHERE id=? AND etat='en_cours'", new Object[]{envoiId});
                }
                // Cadence : `delai` secondes par morceau
                long finPause = System.currentTimeMillis() + (long) delai * Math.max(1, morceaux) * 1000L;
                while (!arret && System.currentTimeMillis() < finPause) dormir(250);
            }

            if (arret) {
                db.execSQL("UPDATE envois SET etat='annule' WHERE campagne_id=? AND etat='attente'", new Object[]{campagne});
                db.execSQL("UPDATE campagnes SET etat='arretee' WHERE id=?", new Object[]{campagne});
            } else {
                db.execSQL("UPDATE campagnes SET etat='terminee' WHERE id=?", new Object[]{campagne});
            }
        } catch (RuntimeException e) {
            db.execSQL("UPDATE campagnes SET etat='arretee' WHERE id=?", new Object[]{campagne});
        } finally {
            // Laisser un instant aux derniers résultats d'arriver avant de couper.
            for (int i = 0; i < 20 && !arret; i++) dormir(250);
            campagneEnCours = -1;
            if (verrou != null && verrou.isHeld()) verrou.release();
            stopForeground(true);
            stopSelf();
        }
    }

    /** Remet un message à Android. Retourne le nombre de morceaux. */
    private int envoyer(SmsManager sms, SQLiteDatabase db, long envoiId, String numero, String texte) {
        try {
            ArrayList<String> parties = sms.divideMessage(texte);
            int total = parties.size();
            if (total > 10) { // garde-fou : message beaucoup trop long
                db.execSQL("UPDATE envois SET etat='echec', detail='Message trop long (plus de 10 SMS)' WHERE id=?", new Object[]{envoiId});
                return 1;
            }
            // Écrire AVANT d'envoyer : si l'appli est coupée en route, l'envoi est marqué « en cours » et ne sera pas renvoyé.
            ContentValues v = new ContentValues();
            v.put("etat", "en_cours");
            v.put("parts_total", total);
            v.put("tente", System.currentTimeMillis());
            db.update("envois", v, "id=?", new String[]{String.valueOf(envoiId)});

            ArrayList<PendingIntent> envoyes = new ArrayList<>();
            ArrayList<PendingIntent> livres = new ArrayList<>();
            for (int i = 0; i < total; i++) {
                envoyes.add(intention(RecuEnvoi.ACTION_ENVOYE, envoiId, i));
                livres.add(intention(RecuEnvoi.ACTION_LIVRE, envoiId, i));
            }
            if (total == 1) sms.sendTextMessage(numero, null, texte, envoyes.get(0), livres.get(0));
            else sms.sendMultipartTextMessage(numero, null, parties, envoyes, livres);
            return total;
        } catch (SecurityException e) {
            db.execSQL("UPDATE envois SET etat='echec', detail=? WHERE id=?", new Object[]{"Permission SMS refusée par Android", envoiId});
        } catch (RuntimeException e) {
            // Exception AVANT la remise à Android : on sait que rien n'est parti.
            db.execSQL("UPDATE envois SET etat='echec', detail=? WHERE id=?", new Object[]{"Refusé : " + e.getMessage(), envoiId});
        }
        return 1;
    }

    private boolean resultatConnu(SQLiteDatabase db, long envoiId) {
        Cursor c = db.rawQuery("SELECT etat FROM envois WHERE id=?", new String[]{String.valueOf(envoiId)});
        try { return c.moveToFirst() && !"en_cours".equals(c.getString(0)); } finally { c.close(); }
    }

    private PendingIntent intention(String action, long envoiId, int morceau) {
        Intent i = new Intent(this, RecuEnvoi.class);
        i.setAction(action);
        i.setData(Uri.parse("envoi://" + envoiId + "/" + morceau)); // rend chaque intention unique
        i.putExtra(RecuEnvoi.EXTRA_ENVOI, envoiId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE; // Android doit y ajouter le code de résultat
        return PendingIntent.getBroadcast(this, 0, i, flags);
    }

    static SmsManager gestionnaire(Context c, int sim) {
        if (Build.VERSION.SDK_INT >= 31) {
            SmsManager m = c.getSystemService(SmsManager.class);
            return sim < 0 ? m : m.createForSubscriptionId(sim);
        }
        return sim < 0 ? SmsManager.getDefault() : SmsManager.getSmsManagerForSubscriptionId(sim);
    }

    private static void dormir(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    // ---- notification ----
    private void creerCanal() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CANAL, "Envoi de messages", NotificationManager.IMPORTANCE_LOW);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
    }

    private void majNotif(SQLiteDatabase db, long campagne) {
        int fait = 0, total = 0;
        Cursor c = db.rawQuery("SELECT SUM(CASE WHEN etat IN ('envoye','livre','echec','incertain','en_cours') THEN 1 ELSE 0 END), COUNT(*) "
                + "FROM envois WHERE campagne_id=?", new String[]{String.valueOf(campagne)});
        try { if (c.moveToFirst()) { fait = c.getInt(0); total = c.getInt(1); } } finally { c.close(); }
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIF_ID,
                notif(fait + " sur " + total + " traités", fait, total));
    }

    private Notification notif(String texte, int fait, int total) {
        Intent ouvrir = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent po = PendingIntent.getActivity(this, 1, ouvrir, flags);
        Intent stop = new Intent(this, ServiceEnvoi.class).setAction(ACTION_ARRETER);
        PendingIntent ps = PendingIntent.getService(this, 2, stop, flags);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
        b.setContentTitle("Envoi de messages")
                .setContentText(texte)
                .setSmallIcon(android.R.drawable.ic_dialog_email)
                .setContentIntent(po)
                .setOngoing(true)
                .addAction(new Notification.Action.Builder(null, "Arrêter", ps).build());
        if (total > 0) b.setProgress(total, fait, false);
        return b.build();
    }
}
