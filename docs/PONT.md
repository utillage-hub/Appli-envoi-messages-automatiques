# Pont Android « NBEnvoi » — version 0.4

Toutes les méthodes renvoient du JSON (texte). Le casser = version majeure. Le faux pont `tests/mock-pont.js` implémente la même interface (essais et démo).

| Méthode | Rôle |
|---|---|
| `etat()` | version, permissions (sms, contacts, telephone, notif), `alarmesExactes`, `enCours` (id de campagne ou -1) |
| `demander()` / `ouvrirReglages()` | demande des permissions / fiche de l'appli |
| `contacts()` | répertoire : id, nom, prenom, famille, surnom, numeros[{n, mobile}], emails[], libelles[] (ids `g:<titre>`), anniv (`AAAA-MM-JJ` ou `--MM-JJ`) |
| `libelles()` | libellés du carnet d'adresses : [{id, nom}] (groupes système ignorés) |
| `sims()` | cartes SIM |
| `listes()` `liste(id)` `sauverListe(json)` `supprimerListe(id)` `ordreListes(json)` | listes ; `type` (`perso`, `commerce`…), membres avec `email`, `champs`, `anniv` |
| `creerCampagne(json)` | `{titre, sim, delai, canal, quand, rappelMin, evenement, envois:[{nom, numero, texte, liste, objet}]}` ; état `programmee` si `quand` est à plus de 30 s |
| `lancer(id)` `pause(bool)` `arreter()` | envoi **SMS seulement** (`{ok:false, raison:"canal"}` sinon) |
| `programmer(id, quand, rappelMin)` | alarme exacte → `{ok, exacte}` ; `deprogrammer(id)` |
| `programmerRappel(id, quand, titre, texte)` `annulerRappel(id)` | notification de rappel, appli fermée |
| `campagnes()` `campagne(id)` `supprimerCampagne(id)` | suivi (avec `canal`, `quand`) ; une campagne programmée en retard de plus de 10 min devient `manquee` |
| `relancerEchecs(id)` `trancherIncertain(envoiId, renvoyer)` | reprises |
| `ouvrirCanal(canal, dest, texte, objet)` | mode assisté : `whatsapp` (wa.me, WhatsApp ou Business), `email` (mailto), `partage` (feuille de partage) → `{ok}` ou `{ok:false, raison:"absent"|"erreur"}`. L'utilisateur touche lui-même « Envoyer ». |
| `marquerEnvoi(envoiId, etat, detail)` | confirmation à la main d'un envoi assisté (`envoye` ou `annule`) |
| `copier(texte)` | presse-papiers |
| `marquerRetour(envoiId, valeur)` | qui a répondu : `oui`, `non` ou `` (inconnu) ; `campagne(id)` renvoie `retour`, `retourLe`, `tente` par envoi |
| `demanderLectureSms()` `verifierRetours()` | **facultatif** (permission `READ_SMS`, `etat().lectureSms`) : repère les réponses reçues en lisant l'expéditeur et la date seulement, jamais le texte. `oui` dès qu'un SMS arrive après l'envoi ; `non` (détecté) après 72 h sans réponse, révisable ; ne touche jamais à un retour noté à la main. → `{ok, oui, non}` ou `{ok:false, raison:"permission"}` |
| `reglage(cle)` `regler(cle, valeur)` | petits réglages (sert aussi de stockage à l'outil de débogage) |

États d'un envoi : `attente`, `en_cours`, `envoye`, `livre`, `echec`, `incertain`, `annule`.
États d'une campagne : `prete`, `en_cours`, `pause`, `terminee`, `arretee`, `programmee`, `manquee`.
Côté page : `window.auPermissions()`, `window.auRetourAppli()`, `window.auRetour()` (renvoie true si le Retour est consommé).
Base de données : version 3 (types de liste, champs personnalisés, canaux, programmation, table `rappels`, retours : `retour`, `retour_le`, `retour_src` sur `envois`).

## Pièces jointes (0.4)

| Méthode | Rôle |
|---|---|
| `choisirPieces()` | sélecteur d'Android ; réponse par `window.auPieces({pieces:[{id,nom,mime,taille}], erreurs:[{nom,erreur}]})` ; erreurs : `taille`, `vide`, `lecture`, `ecriture` |
| `apercuPiece(id)` | vignette `data:image/jpeg…`, ou `""` |
| `purgerPieces()` | efface les fichiers sans envoi ni brouillon |
| `ouvrirCanalPieces(canal, dest, texte, objet, ids)` | comme `ouvrirCanal`, avec les fichiers ; échec : `absent`, `fichier`, `erreur` |

`creerCampagne` accepte `pieces` (ignoré pour le canal `sms`), `campagne(id)` les renvoie.
