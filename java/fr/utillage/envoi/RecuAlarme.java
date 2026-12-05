package fr.utillage.envoi;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Build;

/**
 * Reçoit les alarmes : heure d'un envoi programmé, avertissement avant l'envoi, rappel d'événement, annulation depuis la notification.
 * Un SMS programmé ne part que si la campagne est encore « programmee » : l'annuler dans l'appli suffit à l'empêcher.
 */
public class RecuAlarme extends BroadcastReceiver {

    @Override public void onReceive(Context ctx, Intent it) {
        String action = it.getAction();
        if (action == null) return;
        long campagne = it.getLongExtra(Programmation.EXTRA_CAMPAGNE, -1);
        if (Programmation.ACTION_ENVOI.equals(action)) heureEnvoi(ctx, campagne);
        else if (Programmation.ACTION_AVANT_ENVOI.equals(action)) avertir(ctx, campagne);
        else if (Programmation.ACTION_ANNULER.equals(action)) annuler(ctx, campagne);
        else if (Programmation.ACTION_RAPPEL.equals(action)) {
            Programmation.notifier(ctx, ("r" + it.getStringExtra(Programmation.EXTRA_ID)).hashCode(),
                    it.getStringExtra(Programmation.EXTRA_TITRE) == null ? "Rappel" : it.getStringExtra(Programmation.EXTRA_TITRE),
                    it.getStringExtra(Programmation.EXTRA_TEXTE) == null ? "" : it.getStringExtra(Programmation.EXTRA_TEXTE), null);
            Base.get(ctx).getWritableDatabase().execSQL("DELETE FROM rappels WHERE id=?", new Object[]{it.getStringExtra(Programmation.EXTRA_ID)});
        }
    }

    private static String[] campagne(Context ctx, long id) {
        Cursor c = Base.get(ctx).getReadableDatabase().rawQuery("SELECT etat, canal, titre FROM campagnes WHERE id=?", new String[]{String.valueOf(id)});
        try { return c.moveToFirst() ? new String[]{c.getString(0), c.getString(1), c.getString(2)} : null; } finally { c.close(); }
    }

    private void heureEnvoi(Context ctx, long id) {
        String[] c = campagne(ctx, id);
        if (c == null || !"programmee".equals(c[0])) return; // annulée entre-temps : rien ne part
        if (!"sms".equals(c[1])) { // WhatsApp, e-mail, partage : l'appli ne peut pas envoyer seule, elle prévient
            Programmation.notifier(ctx, Programmation.notifId(id), "C'est l'heure d'envoyer", (c[2] == null ? "Votre message" : c[2]) + " : ouvrez l'appli pour lancer l'envoi assisté.", null);
            Base.get(ctx).getWritableDatabase().execSQL("UPDATE campagnes SET etat='prete' WHERE id=?", new Object[]{id});
            return;
        }
        boolean permission = Build.VERSION.SDK_INT < 23 || ctx.checkSelfPermission(android.Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
        if (!permission || ServiceEnvoi.campagneEnCours >= 0) {
            Programmation.marquerManquee(ctx, id, c[2]);
            return;
        }
        Intent i = new Intent(ctx, ServiceEnvoi.class).setAction(ServiceEnvoi.ACTION_LANCER).putExtra(ServiceEnvoi.EXTRA_CAMPAGNE, id);
        try {
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
        } catch (RuntimeException e) { // Android a refusé de démarrer le service depuis l'arrière-plan
            Programmation.marquerManquee(ctx, id, c[2]);
        }
    }

    private void avertir(Context ctx, long id) {
        String[] c = campagne(ctx, id);
        if (c == null || !"programmee".equals(c[0])) return;
        Intent a = new Intent(ctx, RecuAlarme.class).setAction(Programmation.ACTION_ANNULER).putExtra(Programmation.EXTRA_CAMPAGNE, id);
        a.setData(android.net.Uri.parse("annuler://" + id));
        PendingIntent pa = PendingIntent.getBroadcast(ctx, 0, a, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Notification.Action action = new Notification.Action.Builder(null, "Annuler l'envoi", pa).build();
        Programmation.notifier(ctx, Programmation.notifId(id), "Envoi bientôt", (c[2] == null ? "Un message" : c[2]) + " va partir. Touchez « Annuler l'envoi » pour l'arrêter.", action);
    }

    private void annuler(Context ctx, long id) {
        SQLiteDatabase db = Base.get(ctx).getWritableDatabase();
        db.execSQL("UPDATE campagnes SET etat='prete' WHERE id=? AND etat='programmee'", new Object[]{id});
        Programmation.annulerEnvoi(ctx, id);
    }
}
