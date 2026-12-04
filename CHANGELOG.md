# Historique

## 0.1.0 — 04/12/2026 (non testée sur téléphone)
Première version, SMS seuls.
- Listes de contacts (lues dans le répertoire, sans limite de taille), déplaçables par appui long.
- Message avec variables `{Prénom}`, `{Surnom|Prénom}`, `{Nom}`, `{Nom complet}` et texte de secours `{Prénom|cher ami}` ; texte propre à une liste (tu / vous).
- Compteur de SMS en direct, alerte « 70 caractères » avec le détail des caractères en cause, bouton « Simplifier ».
- Aperçu contact par contact : numéros invalides, fixes, doublons et variables vides signalés ; exclusion à la main ; « M'envoyer un essai ».
- Envoi par un service de premier plan, cadence réglable (4 s par SMS par défaut), choix de la carte SIM, Pause / Arrêter.
- Suivi : en attente, en cours, envoyé, remis, échec, résultat inconnu, annulé. Un résultat inconnu n'est **jamais** renvoyé tout seul.
- Aucune permission Internet.

Pas encore fait : variante par contact, import CSV, envoi programmé, WhatsApp et autres messageries (mode assisté), outil de débogage commun.

## Démonstration (artefact) — 04/12/2026
`python3 demo/artefact/construire.py` fabrique `demo/artefact/build/index.html` : même écran que l'appli, avec un faux pont (12 contacts fictifs, envoi simulé). Publié comme artefact « Envoi de messages (démo) ».
