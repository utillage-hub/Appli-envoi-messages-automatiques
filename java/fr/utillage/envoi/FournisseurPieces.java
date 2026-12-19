package fr.utillage.envoi;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/** Prête une pièce jointe à l'appli choisie par l'utilisateur, en lecture seule. Non exporté : droit accordé fichier par fichier. */
public class FournisseurPieces extends ContentProvider {
    @Override public boolean onCreate() { return true; }

    private File f(Uri u) {
        List<String> s = u.getPathSegments();
        if (getContext() == null || s.size() != 2) return null;
        File f = Pieces.fichier(getContext(), s.get(0));
        return f != null && f.getName().equals(s.get(1)) ? f : null;
    }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        File f = f(u);
        if (f == null || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri u) { File f = f(u); return f == null ? null : Pieces.mime(f.getName(), null); }

    @Override public Cursor query(Uri u, String[] proj, String sel, String[] args, String tri) {
        File f = f(u);
        String[] cols = proj == null ? new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : proj;
        MatrixCursor m = new MatrixCursor(cols, 1);
        if (f == null) return m;
        Object[] v = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) v[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? f.getName() : OpenableColumns.SIZE.equals(cols[i]) ? (Object) f.length() : null;
        m.addRow(v);
        return m;
    }

    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
