# Clé de signature

Android n'accepte une mise à jour que si elle est signée avec **la même clé** que l'appli installée.
Clé perdue = désinstaller l'appli (listes et historique perdus) pour installer la version suivante.
La clé ne va **jamais** dans ce dépôt, qui est public, ni dans une conversation.

## Créer la clé (une seule fois, sur un ordinateur Windows avec Java)
Dans PowerShell, depuis un dossier à soi :

```powershell
keytool -genkeypair -keystore envoi-messages.keystore -storetype PKCS12 -alias envoi-messages -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Envoi de messages"
```

`keytool` demande le mot de passe deux fois. Garder l'alias `envoi-messages` tel quel.
Si `keytool` est inconnu, il est dans le dossier `bin` de Java (ou `jbr\bin` d'Android Studio).

## La sauvegarder
Le fichier `envoi-messages.keystore` **et** son mot de passe, à deux endroits (gestionnaire de mots de
passe, clé USB). GitHub ne permet pas de relire un secret : il ne sert pas de sauvegarde.

## La donner à GitHub
1. Copier la clé en texte dans le presse-papiers :
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\envoi-messages.keystore")) | Set-Clipboard
   ```
2. Dépôt GitHub › Settings › Secrets and variables › Actions › New repository secret :
   - `CLE_SIGNATURE_BASE64` : coller le texte ;
   - `CLE_SIGNATURE_MDP` : le mot de passe.

## Fabriquer un APK
Actions › « APK Android » › Run workflow, **sur accord de l'utilisateur**. L'APK sort en pièce jointe de
l'exécution. Sans la clé, la compilation s'arrête. Augmenter `VERSION` et `versionCode` à chaque version.
