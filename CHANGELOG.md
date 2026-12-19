# Historique

## 0.4.0 — 19/12/2026
- **Pièces jointes** (images, PDF, tout fichier) pour WhatsApp, e-mail et Partager : cinq fichiers au plus, 64 Mo chacun, vignettes, alerte quand c'est lourd pour le canal. Les fichiers sont copiés dans l'appli, prêtés en lecture seule à l'appli choisie, et effacés quand plus aucun envoi ne s'en sert. Aucune permission de stockage.
- L'envoi reste assisté : tu touches Envoyer pour chaque personne. Le texte est aussi copié, au cas où l'appli n'afficherait que le fichier.
- Un SMS ne transporte que du texte : l'écran le dit et n'y joint rien.
- Base version 4 (colonne `pieces` des campagnes) ; pont : `choisirPieces`, `apercuPiece`, `purgerPieces`, `ouvrirCanalPieces`.
- **Pas vérifié sur téléphone** : ouverture directe de la bonne conversation WhatsApp avec un fichier (donnée « jid » non documentée), légende des documents, sélecteur de fichiers.
- Outil de débogage 1.3.0 : la bulle se pose n'importe où sur l'écran et y reste.
- Compilation de l'APK par GitHub, lancée à la main, signée avec la clé privée des secrets (`docs/signature.md`). Elle s'arrête si la clé manque.

## 0.3.0 — 16/12/2026 (non testée sur téléphone, compilée seulement)
- Statistique « Qui répond ? » (Suivi › Statistiques) : taux de réponse, ceux qui répondent, répondent parfois, **ne répondent pas**, taux par liste. Regroupé par numéro, tous envois confondus.
- Retours notés à la main (« A répondu » / « Pas de réponse ») dans le détail d'un envoi ou via « Renseigner qui a répondu » ; marche pour tous les canaux (SMS, WhatsApp, e-mail, partage).
- Un retour non renseigné reste « inconnu » : il ne compte jamais comme un silence.
- Détection automatique des réponses SMS, **facultative** : demande la permission « SMS » (lecture), ne lit que l'expéditeur et la date, jamais le texte. Pas de STOP reconnu : la liste « Désinscrits » reste manuelle.
- Base de données version 3 (migration automatique depuis la 2).

## 0.2.0 — 05/12/2026 (non testée sur téléphone, compilée seulement)
- Bibliothèque de 33 modèles par événement (fêtes, proches, vie, équipe, commerce), sans « tu » ni « vous » ; variantes tu / vous par liste ; modifiables, dupliquables, favoris (menu ⋮) ; compteur de caractères et de SMS.
- Contacts : répertoire du téléphone (libellés, tri, filtre), import CSV / Google Contacts / Excel exporté ; contact à plusieurs numéros déplié avec cases par numéro et « tout cocher » ; revue « un par un » (droite = garder, gauche = passer, haut ou toucher = modifier).
- Champs personnalisés (`{Date}`, `{Lieu}`, `{Produit}`, `{Code}`…) par contact ou communs.
- Envoi programmé (alarmes exactes, reposées au redémarrage), rappels en notification et pop-up, anniversaires avec message proposé, événements avec rappel pour une équipe.
- Canaux : SMS automatique ; WhatsApp, e-mail, partage (Telegram, Signal…) en mode assisté seulement.
- STOP : mention ajoutée sur les listes commerciales, liste « Désinscrits » tenue à la main (les réponses ne sont pas lues : pas de permission de lecture des SMS).
- Statistiques ; sauvegarde / restauration ; outil de débogage commun v1.2.0 (stockage via le pont).
- Pièces jointes : pas encore (l'écran l'annonce « Bientôt »). « Un mot de plus » : pas traité à part (demande à préciser).

## 0.1.0 — 04/12/2026 (non testée sur téléphone)
Première version, SMS seuls.
- Listes de contacts (lues dans le répertoire, sans limite de taille), déplaçables par appui long.
- Message avec variables `{Prénom}`, `{Surnom|Prénom}`, `{Nom}`, `{Nom complet}` et texte de secours `{Prénom|cher ami}` ; texte propre à une liste (tu / vous).
- Compteur de SMS en direct, alerte « 70 caractères » avec le détail des caractères en cause, bouton « Simplifier ».
- Aperçu contact par contact : numéros invalides, fixes, doublons et variables vides signalés ; exclusion à la main ; « M'envoyer un essai ».
- Envoi par un service de premier plan, cadence réglable (4 s par SMS par défaut), choix de la carte SIM, Pause / Arrêter.
- Suivi : en attente, en cours, envoyé, remis, échec, résultat inconnu, annulé. Un résultat inconnu n'est **jamais** renvoyé tout seul.
- Aucune permission Internet.

Fait ensuite en 0.2.0 : import CSV, envoi programmé, canaux assistés, outil de débogage.

## Démonstration (artefact) — 04/12/2026
`python3 demo/artefact/construire.py` fabrique `demo/artefact/build/index.html` : même écran que l'appli, avec le faux pont `tests/mock-pont.js` (contacts fictifs, envoi simulé). Publié comme artefact « Envoi de messages (démo) ».
