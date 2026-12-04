/* Logique pure de l'appli (sans écran, sans Android) : testée avec Node.
   Écrite pour d'anciens navigateurs (Chrome 78) : pas de ?. ni ??, pas de replaceAll. */
(function (racine) {
  'use strict';

  // ---- Alphabet GSM 7 bits (norme 3GPP 23.038) ----
  var GSM_BASE = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
  var GSM_EXT = '^{}\\[~]|€'; // chaque caractère compte pour 2

  function estBase(c) { return GSM_BASE.indexOf(c) >= 0 && c !== '\u001b'; }
  function estExt(c) { return GSM_EXT.indexOf(c) >= 0; }

  /** Compte les SMS d'un texte. Estimation : Android fait la découpe réelle. */
  function compter(texte) {
    texte = String(texte == null ? '' : texte);
    var cars = Array.from(texte);
    var nonGsm = [];
    var gsm = true, unitesGsm = 0, i;
    for (i = 0; i < cars.length; i++) {
      var c = cars[i];
      if (estBase(c)) unitesGsm += 1;
      else if (estExt(c)) unitesGsm += 2;
      else { gsm = false; if (nonGsm.indexOf(c) < 0) nonGsm.push(c); }
    }
    var unites, seul, multi;
    if (gsm) { unites = unitesGsm; seul = 160; multi = 153; }
    else { unites = texte.length; seul = 70; multi = 67; } // UTF-16 : un emoji = 2 unités
    var morceaux = unites === 0 ? 0 : (unites <= seul ? 1 : Math.ceil(unites / multi));
    var capacite = morceaux <= 1 ? seul : morceaux * multi;
    return {
      caracteres: cars.length, unites: unites, encodage: gsm ? 'GSM' : 'UCS2',
      morceaux: morceaux, restant: capacite - unites, nonGsm: nonGsm
    };
  }

  // ---- Simplifier : retirer ce qui fait passer à 70 caractères ----
  var TYPO = [
    [/[‘’ʼ`´]/g, "'"], [/[“”«»„]/g, '"'],
    [/…/g, '...'], [/[–—−]/g, '-'], [/ | | /g, ' '], [/œ/g, 'oe'], [/Œ/g, 'OE']
  ];
  var ACCENTS = {
    'â': 'a', 'ê': 'e', 'î': 'i', 'ô': 'o', 'û': 'u', 'ë': 'e', 'ï': 'i', 'ç': 'c',
    'Â': 'A', 'Ê': 'E', 'Î': 'I', 'Ô': 'O', 'Û': 'U', 'Ë': 'E', 'Ï': 'I', 'À': 'A', 'È': 'E', 'Ù': 'U', 'ÿ': 'y'
  };
  /** Remplace la typographie (’ « » … –). Avec sansAccents : retire aussi ê, ç, â… (é, è, à, ù restent). */
  function simplifier(texte, sansAccents) {
    var t = String(texte == null ? '' : texte), i;
    for (i = 0; i < TYPO.length; i++) t = t.replace(TYPO[i][0], TYPO[i][1]);
    if (sansAccents) {
      t = Array.from(t).map(function (c) { return ACCENTS[c] !== undefined ? ACCENTS[c] : c; }).join('');
    }
    return t;
  }

  // ---- Numéros ----
  /** Met un numéro au format international. paysDefaut : indicatif sans + (France = 33). */
  function normaliser(brut, paysDefaut) {
    paysDefaut = paysDefaut || '33';
    var s = String(brut == null ? '' : brut).replace(/[\s.\-()  ]/g, '');
    if (s === '') return { n: '', valide: false, fixe: false, raison: 'Numéro vide' };
    if (s.indexOf('00') === 0) s = '+' + s.slice(2);
    if (s.charAt(0) !== '+') {
      if (s.charAt(0) === '0') s = '+' + paysDefaut + s.slice(1);
      else if (/^\d+$/.test(s)) s = '+' + s; // déjà avec indicatif, sans +
    }
    if (!/^\+\d{8,15}$/.test(s)) return { n: s, valide: false, fixe: false, raison: 'Format de numéro invalide' };
    var fixe = false, raison = '';
    if (s.indexOf('+33') === 0) {
      var r = s.slice(3);
      if (r.length !== 9) return { n: s, valide: false, fixe: false, raison: 'Numéro français : 10 chiffres attendus' };
      if (/^[1-59]/.test(r)) { fixe = true; raison = 'Numéro fixe : ne reçoit pas de SMS'; }
      else if (/^8/.test(r)) { return { n: s, valide: false, fixe: false, raison: 'Numéro spécial (08) : pas de SMS' }; }
    }
    return { n: s, valide: true, fixe: fixe, raison: raison };
  }

  // ---- Variables du message ----
  function cle(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }

  /** Valeur d'une variable pour un contact {prenom, nom (complet), famille, surnom}. */
  function valeurVariable(nom, c) {
    switch (cle(nom)) {
      case 'prenom': return c.prenom || '';
      case 'surnom': return c.surnom || '';
      case 'nom': return c.famille || '';
      case 'nom complet': return c.nom || '';
      default: return null; // pas une variable : texte libre
    }
  }

  /**
   * Remplace {Prénom}, {Surnom}, {Nom}, {Nom complet}. Plusieurs choix séparés par | :
   * {Surnom|Prénom|cher ami} prend le premier qui n'est pas vide ; un choix qui n'est pas
   * une variable est du texte libre (le secours).
   * Retourne {texte, manque} : manque = true si une variable est restée vide.
   */
  function appliquer(modele, contact) {
    var manque = false;
    var t = String(modele == null ? '' : modele).replace(/\{([^{}]+)\}/g, function (tout, corps) {
      var choix = corps.split('|'), i, v;
      for (i = 0; i < choix.length; i++) {
        v = valeurVariable(choix[i], contact);
        if (v === null) return choix[i].trim(); // texte libre = secours
        if (v) return v;
      }
      manque = true;
      return '';
    });
    t = t.replace(/[ \t]+([,.])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+|[ \t]+$/g, '');
    return { texte: t, manque: manque };
  }

  /** Accolades qui ne sont pas une variable connue (ex. faute de frappe {Prenom2}) : à signaler. */
  function variablesInconnues(modele) {
    var inconnues = [];
    String(modele || '').replace(/\{([^{}]+)\}/g, function (tout, corps) {
      var choix = corps.split('|'), i, connue = false;
      for (i = 0; i < choix.length; i++) if (valeurVariable(choix[i], {}) !== null) connue = true;
      if (!connue) inconnues.push(tout);
      return tout;
    });
    return inconnues;
  }

  // ---- Préparer la liste d'envoi ----
  /**
   * contacts : [{id, nom, prenom, famille, surnom, numero, liste}], modeles : {defaut, parListe:{nomListe:texte}}
   * Retourne les lignes avec leur texte final et leurs signalements ; doublons de numéro écartés.
   */
  function preparer(contacts, modeles, pays) {
    var vus = {}, lignes = [], i;
    for (i = 0; i < contacts.length; i++) {
      var c = contacts[i];
      var num = normaliser(c.numero, pays);
      var modele = (modeles.parListe && modeles.parListe[c.liste]) ? modeles.parListe[c.liste] : modeles.defaut;
      var r = appliquer(modele, c);
      var ligne = {
        id: c.id, nom: c.nom || c.prenom || c.numero, liste: c.liste, numero: num.n,
        texte: r.texte, manque: r.manque, valide: num.valide, fixe: num.fixe,
        doublon: false, avertissement: num.raison || ''
      };
      if (num.valide) {
        if (vus[num.n]) { ligne.doublon = true; ligne.avertissement = 'Doublon : ' + vus[num.n]; }
        else vus[num.n] = ligne.nom;
      }
      ligne.compte = compter(r.texte);
      lignes.push(ligne);
    }
    return lignes;
  }

  /** Une ligne est envoyable si le numéro est valide, pas fixe, pas en doublon et le texte non vide. */
  function envoyable(l) { return l.valide && !l.fixe && !l.doublon && l.texte.length > 0; }

  function totalMorceaux(lignes) {
    var t = 0, i;
    for (i = 0; i < lignes.length; i++) if (envoyable(lignes[i]) && !lignes[i].exclu) t += Math.max(1, lignes[i].compte.morceaux);
    return t;
  }

  function formatDuree(s) {
    s = Math.round(s);
    if (s < 60) return s + ' s';
    var m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return m + ' min' + (r >= 30 ? ' 30 s' : '');
    return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  }

  var API = {
    compter: compter, simplifier: simplifier, normaliser: normaliser, appliquer: appliquer,
    variablesInconnues: variablesInconnues, preparer: preparer, envoyable: envoyable,
    totalMorceaux: totalMorceaux, formatDuree: formatDuree
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Logique = API;
})(typeof window !== 'undefined' ? window : this);
