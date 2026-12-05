package fr.utillage.envoi;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Build;

/**
 * Alarmes d'Android pour les envois programmés et les rappels.
 * Les alarmes disparaissent quand le téléphone redémarre : RecuDemarrage les repose à partir de la base.
 * L'heure exacte n'est garantie que si Android autorise les alarmes exactes ; sinon l'envoi peut avoir quelques minutes de retard.
 */
final class Programmation {
    static final String ACTION_ENVOI = "fr.utillage.envoi.ALARME_ENVOI";
    static final String ACTION_AVANT_ENVOI = "fr.utillage.envoi.ALARME_AVANT_ENVOI";
    static final String ACTION_RAPPEL = "fr.utillage.envoi.ALARME_RAPPEL";
    static final String ACTION_ANNULER = "fr.utillage.envoi.ANNULER_PROGRAMME";
    static final String EXTRA_CAMPAGNE = "campagne_id";
    static final String EXTRA_ID = "rappel_id";
    static final String EXTRA_TITRE = "titre";
    static final String EXTRA_TEXTE = "texte";
    static final String CANAL_RAPPELS = "rappels";
    private static final long GRACE_MS = 10 * 60 * 1000L; // au-delà, un envoi programmé non parti est « manqué »

    private Programmation() { }

    private static int flags() { return PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0); }

    static boolean exactAutorise(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    private static PendingIntent intention(Context c, String action, int code, String uri) {
        Intent i = new Intent(c, RecuAlarme.class).setAction(action);
        i.setData(Uri.parse(uri)); // une intention distincte par alarme
        return PendingIntent.getBroadcast(c, code, i, flags());
    }

    private static PendingIntent intentionAvecExtras(Context c, String action, String uri, Intent modele) {
        modele.setClass(c, RecuAlarme.class).setAction(action).setData(Uri.parse(uri));
        return PendingIntent.getBroadcast(c, 0, modele, flags());
    }

    /** Pose l'alarme. Retourne true si l'heure est exacte, false si Android peut la retarder. */
    private static boolean poser(Context c, long quand, PendingIntent pi) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        boolean exacte = exactAutorise(c);
        try {
            if (exacte && Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quand, pi);
            else if (Build.VERSION.SDK_INT >= 23) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quand, pi); exacte = false; }
            else am.set(AlarmManager.RTC_WAKEUP, quand, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quand, pi);
            exacte = false;
        }
        return exacte;
    }

    private static void retirer(Context c, PendingIntent pi) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(pi);
        pi.cancel();
    }

    // ---------------------------------------------------------------- envois programmés
    static boolean planifierEnvoi(Context c, long campagne, long quand, int rappelMin) {
        boolean exacte = poser(c, quand, intentionEnvoi(c, ACTION_ENVOI, campagne));
        if (rappelMin > 0 && quand - rappelMin * 60000L > System.currentTimeMillis())
            poser(c, quand - rappelMin * 60000L, intentionEnvoi(c, ACTION_AVANT_ENVOI, campagne));
        return exacte;
    }

    static void annulerEnvoi(Context c, long campagne) {
        retirer(c, intentionEnvoi(c, ACTION_ENVOI, campagne));
        retirer(c, intentionEnvoi(c, ACTION_AVANT_ENVOI, campagne));
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(notifId(campagne));
    }

    private static PendingIntent intentionEnvoi(Context c, String action, long campagne) {
        Intent i = new Intent().putExtra(EXTRA_CAMPAGNE, campagne);
        return intentionAvecExtras(c, action, "envoi-programme://" + action + "/" + campagne, i);
    }

    static int notifId(long campagne) { return 1000 + (int) (campagne % 100000); }

    // ---------------------------------------------------------------- rappels (événements)
    static void planifierRappel(Context c, String id, long quand, String titre, String texte) {
        Intent i = new Intent().putExtra(EXTRA_ID, id).putExtra(EXTRA_TITRE, titre).putExtra(EXTRA_TEXTE, texte);
        poser(c, quand, intentionAvecExtras(c, ACTION_RAPPEL, "rappel://" + id, i));
    }

    static void annulerRappel(Context c, String id) {
        retirer(c, intentionAvecExtras(c, ACTION_RAPPEL, "rappel://" + id, new Intent()));
    }

    // ---------------------------------------------------------------- redémarrage du téléphone
    /** Repose les alarmes encore à venir ; marque « manqué » ce dont l'heure est passée. Retourne le nombre d'envois manqués. */
    static int reposer(Context c) {
        SQLiteDatabase db = Base.get(c).getWritableDatabase();
        long maintenant = System.currentTimeMillis();
        int manques = 0;
        Cursor k = db.rawQuery("SELECT id, quand, rappel_min, titre FROM campagnes WHERE etat='programmee'", null);
        try {
            while (k.moveToNext()) {
                long id = k.getLong(0), quand = k.getLong(1);
                if (quand > maintenant) planifierEnvoi(c, id, quand, k.getInt(2));
                else if (maintenant - quand > GRACE_MS) { marquerManquee(c, id, k.getString(3)); manques++; }
                else planifierEnvoi(c, id, maintenant + 5000, 0); // à peine passée : on la lance dans quelques secondes
            }
        } finally { k.close(); }
        Cursor r = db.rawQuery("SELECT id, quand, titre, texte FROM rappels", null);
        try {
            while (r.moveToNext()) {
                if (r.getLong(1) > maintenant) planifierRappel(c, r.getString(0), r.getLong(1), r.getString(2), r.getString(3));
                else db.execSQL("DELETE FROM rappels WHERE id=?", new Object[]{r.getString(0)});
            }
        } finally { r.close(); }
        return manques;
    }

    static void marquerManquee(Context c, long campagne, String titre) {
        Base.get(c).getWritableDatabase().execSQL("UPDATE campagnes SET etat='manquee' WHERE id=? AND etat='programmee'", new Object[]{campagne});
        notifier(c, notifId(campagne), "Envoi manqué", (titre == null ? "Un envoi programmé" : titre) + " n'est pas parti à l'heure prévue. Ouvrez l'appli pour le lancer.", null);
    }

    // ---------------------------------------------------------------- notifications
    static void creerCanalRappels(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CANAL_RAPPELS, "Rappels et envois programmés", NotificationManager.IMPORTANCE_HIGH);
            ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
    }

    /** Affiche une notification qui ouvre l'appli. action : bouton facultatif (ex. « Annuler l'envoi »). */
    static void notifier(Context c, int id, String titre, String texte, android.app.Notification.Action action) {
        creerCanalRappels(c);
        PendingIntent po = PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class), flags());
        android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, CANAL_RAPPELS) : new android.app.Notification.Builder(c);
        b.setContentTitle(titre).setContentText(texte).setStyle(new android.app.Notification.BigTextStyle().bigText(texte))
                .setSmallIcon(android.R.drawable.ic_dialog_email).setContentIntent(po).setAutoCancel(true);
        if (action != null) b.addAction(action);
        try { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(id, b.build()); } catch (RuntimeException e) { /* notifications refusées */ }
    }
}
