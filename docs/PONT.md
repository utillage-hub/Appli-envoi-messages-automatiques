# Pont Android « NBEnvoi »

Toutes les méthodes renvoient du JSON (texte). Le casser = version majeure.

| Méthode | Rôle |
|---|---|
| `etat()` | version, permissions (sms, contacts, telephone, notif), `enCours` (id de campagne ou -1) |
| `demander()` / `ouvrirReglages()` | demande des permissions / fiche de l'appli |
| `contacts()` / `sims()` | répertoire (id, nom, prenom, famille, surnom, numeros[]) / cartes SIM |
| `listes()` `liste(id)` `sauverListe(json)` `supprimerListe(id)` `ordreListes(json)` | listes |
| `creerCampagne(json)` `lancer(id)` `pause(bool)` `arreter()` | envoi |
| `campagnes()` `campagne(id)` `supprimerCampagne(id)` | suivi |
| `relancerEchecs(id)` `trancherIncertain(envoiId, renvoyer)` | reprises |
| `reglage(cle)` `regler(cle, valeur)` | petits réglages |

États d'un envoi : `attente`, `en_cours`, `envoye`, `livre`, `echec`, `incertain`, `annule`.
Côté page : `window.auPermissions()`, `window.auRetourAppli()`, `window.auRetour()` (renvoie true si le Retour est consommé).
