package fr.utillage.envoi;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Après un redémarrage (ou une mise à jour de l'appli), Android a oublié les alarmes : on les repose depuis la base. */
public class RecuDemarrage extends BroadcastReceiver {
    @Override public void onReceive(Context ctx, Intent it) {
        String a = it.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) Programmation.reposer(ctx);
    }
}
