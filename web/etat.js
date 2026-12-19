/* État commun de l'écran : données chargées depuis le pont, brouillon d'envoi, réglages.
   Tous les modules d'écran passent par window.App. */
(function (racine) {
  'use strict';
  var UI = racine.UI, L = racine.Logique, j = UI.j;
  var App = { P: racine.NBEnvoi, L: L, M: racine.Modeles, UI: UI, PAYS: '33', modules: {} };

  App.E = {
    perm: {}, aDemande: false,
    contacts: [], libelles: [], listes: [], sims: [], campagnes: [],
    onglet: 'listes',
    brouillon: {
      listes: [], defaut: '', modele: '', parListe: {}, exclus: {}, commun: {}, canal: 'sms',
      quand: 'maintenant', date: 0, rappelMin: 0, essai: '', delai: 4, sim: -1, titre: '', contactsDirects: [], pieces: []
    }
  };
  var E = App.E;

  // ------------------------------------------------------------ brouillon
  App.sauverBrouillon = function () { UI.reglerJson('brouillon', E.brouillon); };
  App.chargerBrouillon = function () {
    var b = UI.reglageJson('brouillon', null);
    if (b && typeof b === 'object') for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) E.brouillon[k] = b[k];
    if (!Array.isArray(E.brouillon.contactsDirects)) E.brouillon.contactsDirects = [];
    if (!Array.isArray(E.brouillon.pieces)) E.brouillon.pieces = [];
  };
  App.viderBrouillon = function () {
    var b = E.brouillon;
    b.listes = []; b.defaut = ''; b.modele = ''; b.parListe = {}; b.exclus = {}; b.commun = {}; b.quand = 'maintenant'; b.date = 0; b.rappelMin = 0; b.titre = ''; b.contactsDirects = []; b.pieces = [];
    App.sauverBrouillon();
  };

  // ------------------------------------------------------------ réglages simples
  var DEFAUTS = { mentionStop: L.MENTION_STOP, anniversairesAuto: true, rappelAnniversaire: 7, pays: '33' };
  App.regl = function () {
    var r = UI.reglageJson('options', {}), o = {}, k;
    for (k in DEFAUTS) if (Object.prototype.hasOwnProperty.call(DEFAUTS, k)) o[k] = r[k] !== undefined ? r[k] : DEFAUTS[k];
    return o;
  };
  App.reglerOption = function (cle, v) { var r = UI.reglageJson('options', {}); r[cle] = v; UI.reglerJson('options', r); };
  App.desinscrits = function () { return UI.reglageJson('desinscrits', {}); };
  App.sauverDesinscrits = function (d) { UI.reglerJson('desinscrits', d); };

  // ------------------------------------------------------------ données
  App.majPermissions = function () { E.perm = j(App.P.etat(), {}); };
  App.chargerListes = function () { E.listes = j(App.P.listes(), []); };
  App.chargerSims = function () { E.sims = j(App.P.sims(), []); };
  App.importes = function () { return UI.reglageJson('importes', { contacts: [], libelles: [] }); };
  App.sauverImportes = function (x) { UI.reglerJson('importes', x); };

  /** Répertoire du téléphone + contacts importés (CSV), avec une clé de recherche sans accents. */
  App.chargerContacts = function () {
    var tel = [], libs = [], imp = App.importes();
    if (E.perm.contacts) { tel = j(App.P.contacts(), []); try { libs = j(App.P.libelles(), []); } catch (e) { libs = []; } }
    tel.forEach(function (c) { c.source = 'tel'; if (!c.libelles) c.libelles = []; if (!c.emails) c.emails = []; if (!c.champs) c.champs = {}; if (!c.anniv) c.anniv = ''; });
    var tous = tel.concat(imp.contacts || []);
    tous.forEach(function (c) { c._k = L.cle((c.nom || '') + ' ' + (c.surnom || '')); if (!c.numeros) c.numeros = []; if (!c.emails) c.emails = []; });
    var parId = {}; libs.concat(imp.libelles || []).forEach(function (l) { if (!parId[l.id]) parId[l.id] = { id: l.id, nom: l.nom, n: 0, source: String(l.id).indexOf('imp:') === 0 ? 'import' : 'tel' }; });
    tous.forEach(function (c) { c.libelles.forEach(function (id) { if (parId[id]) parId[id].n++; }); });
    E.contacts = tous;
    E.libelles = Object.keys(parId).map(function (k) { return parId[k]; }).filter(function (l) { return l.n > 0; })
      .sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); });
    App.indexContacts();
  };
  App.indexContacts = function () { App._parId = {}; E.contacts.forEach(function (c) { App._parId[c.id] = c; }); };
  App.contactParId = function (id) { return App._parId ? App._parId[id] : null; };
  App.nomLibelle = function (id) { var r = ''; E.libelles.forEach(function (l) { if (l.id === id) r = l.nom; }); return r; };

  App.nomListe = function (id) { var r = ''; E.listes.forEach(function (l) { if (String(l.id) === String(id)) r = l.nom; }); return r; };
  App.typeListe = function (id) { var r = 'perso'; E.listes.forEach(function (l) { if (String(l.id) === String(id)) r = l.type || 'perso'; }); return r; };

  /** Contacts (avec un champ numero / email) prêts pour Logique.preparer, à partir des listes du brouillon et des contacts directs. */
  App.contactsDuBrouillon = function () {
    var res = [], b = E.brouillon;
    b.listes.map(String).forEach(function (id) {
      var l = j(App.P.liste(Number(id)), null); if (!l) return;
      l.membres.forEach(function (m) {
        res.push({ id: m.id, nom: m.nom, prenom: m.prenom, famille: m.famille || '', surnom: m.surnom || '', numero: m.numero, email: m.email || '', champs: m.champs || {}, anniv: m.anniv || '', liste: String(id) });
      });
    });
    (b.contactsDirects || []).forEach(function (m) {
      res.push({ id: m.id, nom: m.nom, prenom: m.prenom || '', famille: m.famille || '', surnom: m.surnom || '', numero: m.numero, email: m.email || '', champs: m.champs || {}, anniv: m.anniv || '', liste: 'direct' });
    });
    return res;
  };
  App.typesListes = function () { var t = {}; E.listes.forEach(function (l) { t[String(l.id)] = l.type || 'perso'; }); return t; };

  /** Options de préparation du brouillon (mêmes pour l'aperçu, l'envoi et l'agenda). */
  App.optionsPreparation = function (b) {
    b = b || E.brouillon;
    var o = App.regl();
    return { defaut: b.defaut, parListe: b.parListe, commun: b.commun, typesListe: App.typesListes(), desinscrits: App.desinscrits(), mention: o.mentionStop, canal: b.canal, date: new Date() };
  };

  /** Un contact du carnet devient un destinataire direct. */
  App.membreDepuisContact = function (c, numero) {
    return { id: c.id, nom: c.nom, prenom: c.prenom || '', famille: c.famille || '', surnom: c.surnom || '', numero: numero || '', email: (c.emails && c.emails[0]) || '', champs: c.champs || {}, anniv: c.anniv || '' };
  };
  App.numeroParDefaut = function (c) {
    var i; for (i = 0; i < c.numeros.length; i++) if (c.numeros[i].mobile) return c.numeros[i].n;
    return c.numeros.length ? c.numeros[0].n : '';
  };

  racine.App = App;
})(window);
