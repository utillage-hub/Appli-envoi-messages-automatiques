# Consignes pour ce dépôt

Application **Envoi de messages** : un même message envoyé à toute une liste de contacts, un SMS par contact.
Brief complet dans le projet Claude « Application Android » : `claude/envoi-messages-brief.md`.

## Règles
- **Demander à l'utilisateur avant de créer un APK.** Compiler pour vérifier (`gradle :app:compileDebugJavaWithJavac`) est permis.
- **Aucune clé de signature dans ce dépôt** (`.jks` et `.keystore` sont ignorés). La clé privée vient des secrets GitHub : `docs/signature.md`. La compilation `.github/workflows/apk.yml` se lance à la main, sur accord.
- **Un envoi dont le résultat est inconnu n'est jamais renvoyé tout seul** (état `incertain`). Ne pas contourner.
- L'état « en cours » est écrit en base **avant** de remettre le SMS à Android.
- Pas de permission Internet. Rien ne sort du téléphone.
- Retours (qui répond) : un retour non renseigné reste « inconnu », jamais compté comme un silence. `READ_SMS` est facultative (demandée seulement si l'utilisateur active la détection) ; ne lire que l'expéditeur et la date, jamais le texte.
- WhatsApp : pas d'automatisation de l'appli (interdit par ses conditions). Mode assisté seulement.
- Écran : tient à 320 px, cibles de 44 px, sens jamais porté par la seule couleur, appui long pour déplacer, compatible Chrome 78 (pas de `?.`, `??`, `inset`, `gap` en flex).
- Outil de débogage commun (`utillage-hub/outil-debogage`) : intégré (`web/debogage.js`, copie de `dist/`, v1.3.0 ; ne jamais le modifier ici, le mettre à jour depuis le dépôt commun). Stockage via le pont : `web/debogage-pont.js`.

## Organisation
- `java/` : code Android. `web/` : écran. `app/` : projet Gradle. `tests/` : essais.
- Essais : `node tests/logique.test.js` et `node tests/modeles.test.js` ; écran : `tests/essai-ecran.js` (Playwright, faux pont `tests/mock-pont.js`, aussi utilisé par la démo `demo/artefact/construire.py`) ; `tests/essai-debogage.js` ; `tests/essai-retours.js` ; `tests/essai-pieces.js`.
- Compilation de contrôle : `ANDROID_HOME=… gradle :app:compileDebugJavaWithJavac` (SDK platform 35, Java 17+).
