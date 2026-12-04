package fr.utillage.envoi;

import android.content.Context;
import android.content.pm.PackageManager;

/** Numéro de version de l'appli (lu dans le manifeste, lui-même issu du fichier VERSION). */
final class BuildConfigVersion {
    private BuildConfigVersion() { }

    static String nom(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; }
        catch (PackageManager.NameNotFoundException e) { return "?"; }
    }
}
