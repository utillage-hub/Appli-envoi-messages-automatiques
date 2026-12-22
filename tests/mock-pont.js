/* Faux pont Android : sert aux essais de l'écran dans un navigateur ET à la version démonstration (artefact).
   Contacts fictifs, aucun SMS n'est envoyé : l'envoi est simulé. Jamais embarqué dans l'APK. */
(function () {
  var db = { listes: [], membres: {}, types: {}, camp: {}, envois: {}, reg: {}, seq: 1, rappels: {}, perm: { sms: true, contacts: true, telephone: true, notif: true, telephonie: true, lectureSms: false } };
  function jj(o) { return JSON.stringify(o); }
  function jourDans(n) { var d = new Date(); d.setDate(d.getDate() + n); return '--' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  var G = { fam: 'g-famille', amis: 'g-amis', pro: 'g-travail', clients: 'g-clients' };
  var libelles = [{ id: G.fam, nom: 'Famille' }, { id: G.amis, nom: 'Amis' }, { id: G.pro, nom: 'Travail' }, { id: G.clients, nom: 'Clients' }];
  function c(id, prenom, famille, surnom, numeros, libs, anniv, emails) {
    return { id: String(id), nom: (prenom + ' ' + famille).trim(), prenom: prenom, famille: famille, surnom: surnom || '', numeros: numeros, libelles: libs || [], anniv: anniv || '', emails: emails || [] };
  }
  var contacts = [
    c(1, 'Marie', 'Dupont', 'Mimi', [{ n: '06 12 34 56 78', mobile: true }], [G.fam], '1985-' + jourDans(3).slice(2), ['marie@exemple.fr']),
    c(2, 'Jean', 'Martin', '', [{ n: '07 98 76 54 32', mobile: true }, { n: '01 23 45 67 89', mobile: false }, { n: '06 98 76 54 33', mobile: true }], [G.pro, G.amis], jourDans(40)),
    c(3, 'Papa', '', '', [{ n: '06 55 44 33 22', mobile: true }], [G.fam], jourDans(0)),
    c(4, 'Mairie (standard)', '', '', [{ n: '01 40 00 00 00', mobile: false }], []),
    c(5, 'Sophie', 'Bernard', '', [{ n: '+33 6 12 34 56 78', mobile: true }], [G.amis]),
    c(6, 'Élodie', 'Fête', '', [{ n: '+32 470 12 34 56', mobile: true }], [G.amis]),
    c(7, 'Lucas', 'Moreau', 'Luc', [{ n: '06 21 22 23 24', mobile: true }], [G.pro], jourDans(1)),
    c(8, 'Juliette', 'Roux', '', [{ n: '07 31 32 33 34', mobile: true }], [G.amis, G.fam], jourDans(20)),
    c(9, 'Atelier', 'Garnier', '', [{ n: '06 41 42 43 44', mobile: true }], [G.clients]),
    c(10, 'Nadia', 'Benali', '', [{ n: '06 51 52 53 54', mobile: true }], [G.pro]),
    c(11, 'Tonton', 'Pierre', 'Tonton', [{ n: '07 61 62 63 64', mobile: true }], [G.fam]),
    c(12, 'Inès', 'Lambert', '', [{ n: '06 71 72 73 74', mobile: true }], [G.clients, G.pro])
  ];
  // beaucoup de contacts pour essayer l'affichage progressif
  var prenoms = ['Alice', 'Bruno', 'Chloé', 'David', 'Emma', 'Félix', 'Gaëlle', 'Hugo', 'Isabelle', 'Jules', 'Karine', 'Léa', 'Mehdi', 'Noémie', 'Olivier', 'Pauline'];
  var noms = ['Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent'];
  for (var i = 0; i < 90; i++) {
    var n = 100 + i, lib = [[G.clients], [G.amis], [G.fam], [G.pro], []][i % 5];
    contacts.push(c(n, prenoms[i % prenoms.length], noms[(i * 7) % noms.length], '', [{ n: '06 ' + (10 + i % 80) + ' ' + (20 + i % 70) + ' ' + (30 + (i * 3) % 60) + ' ' + (40 + (i * 7) % 50), mobile: true }], lib));
  }
  window.__mock = db; window.__contacts = contacts; window.__copie = '';

  window.NBEnvoi = {
    etat: function () { return jj({ version: '0.4.0', sdk: 35, sms: db.perm.sms, contacts: db.perm.contacts, telephone: true, lectureSms: !!db.perm.lectureSms, notif: true, telephonie: true, enCours: db.actif == null ? -1 : db.actif }); },
    demander: function () { }, ouvrirReglages: function () { },
    contacts: function () { return jj(contacts); },
    libelles: function () { return jj(libelles); },
    sims: function () { return jj([{ id: 1, nom: 'Orange (carte 1)' }, { id: 2, nom: 'Free (carte 2)' }]); },
    listes: function () { return jj(db.listes.map(function (l) { return { id: l.id, nom: l.nom, type: db.types[l.id] || 'perso', n: db.membres[l.id].length }; })); },
    liste: function (id) { var l = db.listes.filter(function (x) { return x.id == id; })[0]; return l ? jj({ id: l.id, nom: l.nom, type: db.types[l.id] || 'perso', membres: db.membres[l.id] }) : 'null'; },
    sauverListe: function (s) {
      var o = JSON.parse(s), id = o.id;
      if (id < 0) { id = db.seq++; db.listes.push({ id: id, nom: o.nom }); } else db.listes.filter(function (x) { return x.id == id; })[0].nom = o.nom;
      db.membres[id] = o.membres; db.types[id] = o.type || 'perso'; return String(id);
    },
    supprimerListe: function (id) { db.listes = db.listes.filter(function (x) { return x.id != id; }); },
    ordreListes: function (s) { var o = JSON.parse(s); db.listes.sort(function (a, b) { return o.indexOf(a.id) - o.indexOf(b.id); }); },
    creerCampagne: function (s) {
      var o = JSON.parse(s), id = db.seq++, prog = o.quand && o.quand > Date.now() + 30000;
      db.camp[id] = { id: id, titre: o.titre, cree: Date.now(), sim: o.sim, delai: o.delai, canal: o.canal || 'sms', quand: o.quand || 0, rappelMin: o.rappelMin || 0, pieces: o.pieces || [], etat: prog ? 'programmee' : 'prete' };
      db.envois[id] = o.envois.map(function (e, i) { return { id: id * 1000 + i, nom: e.nom, numero: e.numero, texte: e.texte, objet: e.objet || '', liste: e.liste, etat: 'attente', detail: null, morceaux: 1, retour: '' }; });
      return String(id);
    },
    programmer: function (id, quand) { db.camp[id].quand = quand; db.camp[id].etat = 'programmee'; return '{"ok":true,"exacte":true}'; },
    deprogrammer: function (id) { if (db.camp[id] && db.camp[id].etat === 'programmee') db.camp[id].etat = 'prete'; },
    programmerRappel: function (id, quand) { db.rappels[id] = quand; }, annulerRappel: function (id) { delete db.rappels[id]; },
    lancer: function (id) {
      var c = db.camp[id]; c.etat = 'en_cours'; db.actif = id; db.pause = false; clearInterval(db.t);
      db.t = setInterval(function () {
        if (db.pause) { c.etat = 'pause'; return; } c.etat = 'en_cours';
        var e = db.envois[id].filter(function (x) { return x.etat === 'attente'; })[0];
        if (!e) { c.etat = 'terminee'; db.actif = null; clearInterval(db.t); return; }
        e.etat = e.numero.indexOf('+3247') === 0 ? 'echec' : 'envoye'; if (e.etat === 'echec') e.detail = 'Pas de réseau';
      }, window.__VITESSE || 600);
      return '{"ok":true}';
    },
    pause: function (b) { db.pause = b; },
    arreter: function () { var id = db.actif; clearInterval(db.t); db.actif = null; if (id != null) { db.camp[id].etat = 'arretee'; db.envois[id].forEach(function (e) { if (e.etat === 'attente') e.etat = 'annule'; }); } },
    relancerEchecs: function (id) { var n = 0; db.envois[id].forEach(function (e) { if (e.etat === 'echec' || e.etat === 'annule') { e.etat = 'attente'; e.detail = null; n++; } }); return n; },
    trancherIncertain: function () { }, supprimerCampagne: function (id) { delete db.camp[id]; delete db.envois[id]; },
    ouvrirCanal: function (canal, dest, texte) { window.__dernierCanal = { canal: canal, dest: dest, texte: texte }; return '{"ok":true}'; },
    // pièces jointes : le faux sélecteur rend une affiche puis un PDF, fictifs
    choisirPieces: function () {
      db.np = (db.np || 0) + 1;
      var p = window.__pieces || (db.np % 2 ? { pieces: [{ id: 'affiche' + db.np, nom: 'Affiche fête de quartier.jpg', mime: 'image/jpeg', taille: 1843200 }], erreurs: [] } : { pieces: [{ id: 'programme' + db.np, nom: 'Programme de la journée portes ouvertes version définitive.pdf', mime: 'application/pdf', taille: 412000 }], erreurs: [] });
      setTimeout(function () { if (window.auPieces) window.auPieces(p); }, 30);
    },
    apercuPiece: function (id) { return String(id).indexOf('affiche') === 0 ? 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" fill="#f3b562"/><circle cx="30" cy="24" r="12" fill="#d1495b"/><rect x="12" y="42" width="36" height="5" fill="#3b2f2f"/></svg>') : ''; },
    purgerPieces: function () { },
    ouvrirCanalPieces: function (canal, dest, texte, objet, ids) { window.__dernierCanal = { canal: canal, dest: dest, texte: texte, objet: objet, pieces: JSON.parse(ids) }; return '{"ok":true}'; },
    marquerEnvoi: function (id, etat, detail) { Object.keys(db.envois).forEach(function (k) { db.envois[k].forEach(function (e) { if (e.id == id) { e.etat = etat; e.detail = detail || null; } }); }); },
    copier: function (t) { window.__copie = t; },
    campagnes: function () {
      return jj(Object.keys(db.camp).reverse().map(function (k) { var c = db.camp[k]; return { id: c.id, titre: c.titre, cree: c.cree, etat: c.etat, canal: c.canal, quand: c.quand, n: db.envois[k].length }; }));
    },
    campagne: function (id) {
      var c = db.camp[id]; if (!c) return 'null'; var compte = {};
      db.envois[id].forEach(function (e) { compte[e.etat] = (compte[e.etat] || 0) + 1; });
      return jj({ id: id, titre: c.titre, cree: c.cree, sim: c.sim, delai: c.delai, canal: c.canal, quand: c.quand, pieces: c.pieces || [], etat: c.etat, compte: compte, envois: db.envois[id], actif: db.actif == id, pause: !!db.pause });
    },
    // retours : qui a répondu (oui / non / vide = inconnu)
    marquerRetour: function (id, v) { Object.keys(db.envois).forEach(function (k) { db.envois[k].forEach(function (e) { if (e.id == id) e.retour = v; }); }); },
    demanderLectureSms: function () { db.perm.lectureSms = true; if (window.auPermissions) window.auPermissions(); },
    // Simulation : trouve « une réponse » pour les deux premiers messages sans retour renseigné.
    verifierRetours: function () {
      if (!db.perm.lectureSms) return '{"ok":false,"raison":"permission"}';
      var n = 0;
      Object.keys(db.envois).forEach(function (k) { db.envois[k].forEach(function (e) { if (n < 2 && (e.etat === 'envoye' || e.etat === 'livre') && !e.retour) { e.retour = 'oui'; n++; } }); });
      return jj({ ok: true, oui: n, non: 0 });
    },
    reglage: function (k) { return db.reg[k] || ''; }, regler: function (k, v) { db.reg[k] = v; }
  };
  // Historique fictif pour la version démonstration : trois envois passés, avec des retours variés.
  window.NBEnvoiMock = {
    amorcerHistorique: function () {
      var motifs = [['oui', 'oui', 'oui'], ['non', 'non', 'non'], ['oui', 'non', 'oui'], ['non', '', 'non'], ['', '', ''], ['oui', 'oui', 'non']];
      [[2, 'Bonne année 2027', 3], [9, 'Réunion de quartier', 2], [20, 'Invitation anniversaire', 1]].forEach(function (d, k) {
        var id = db.seq++, liste = ['Famille', 'Amis', 'Clients'][k];
        db.camp[id] = { id: id, titre: d[1], cree: Date.now() - d[0] * 86400000, sim: -1, delai: 4, canal: 'sms', quand: 0, rappelMin: 0, etat: 'terminee' };
        db.envois[id] = contacts.slice(k * 4, k * 4 + 6).map(function (ct, i) {
          return { id: id * 1000 + i, nom: ct.nom, numero: ct.numeros[0].n, texte: d[1], objet: '', liste: liste, etat: i === 5 && k === 0 ? 'echec' : (i % 2 ? 'livre' : 'envoye'), detail: null, morceaux: 1, retour: motifs[i % motifs.length][k] };
        });
      });
    }
  };
})();
