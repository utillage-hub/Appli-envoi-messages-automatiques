package fr.utillage.envoi;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.telephony.SmsManager;

/**
 * Reçoit, de la part d'Android, le résultat de chaque morceau de SMS :
 * ACTION_ENVOYE (parti ou refusé) et ACTION_LIVRE (accusé de réception de l'opérateur).
 * Déclaré dans le manifeste : fonctionne même si l'appli ou le service a été fermé.
 */
public class RecuEnvoi extends BroadcastReceiver {
    public static final String ACTION_ENVOYE = "fr.utillage.envoi.ENVOYE";
    public static final String ACTION_LIVRE = "fr.utillage.envoi.LIVRE";
    public static final String EXTRA_ENVOI = "envoi_id";

    @Override public void onReceive(Context ctx, Intent it) {
        long id = it.getLongExtra(EXTRA_ENVOI, -1);
        if (id < 0 || it.getAction() == null) return;
        Base base = Base.get(ctx);
        if (ACTION_ENVOYE.equals(it.getAction())) {
            int code = getResultCode();
            if (code == Activity.RESULT_OK) base.resultatEnvoi(id, true, null);
            else base.resultatEnvoi(id, false, raison(code));
        } else if (ACTION_LIVRE.equals(it.getAction())) {
            if (getResultCode() == Activity.RESULT_OK) base.accuseEnvoi(id);
        }
    }

    static String raison(int code) {
        switch (code) {
            case SmsManager.RESULT_ERROR_GENERIC_FAILURE: return "Refus général de l'opérateur ou du téléphone";
            case SmsManager.RESULT_ERROR_RADIO_OFF: return "Mode avion ou radio coupée";
            case SmsManager.RESULT_ERROR_NULL_PDU: return "Message vide ou invalide";
            case SmsManager.RESULT_ERROR_NO_SERVICE: return "Pas de réseau";
            case 5: return "Limite d'envoi d'Android atteinte (refusée)";
            case 6: return "Numéro refusé (liste restreinte de la carte SIM)";
            case 7: return "Numéro court non autorisé";
            case 8: return "Numéro court jamais autorisé";
            default: return "Échec (code " + code + ")";
        }
    }
}
