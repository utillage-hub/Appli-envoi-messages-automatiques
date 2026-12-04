/* Faux pont Android pour la version démonstration (artefact) : contacts fictifs, aucun SMS envoyé. */
(function () {
  var db = { listes: [], membres: {}, camp: {}, envois: {}, reg: {}, seq: 1, perm: { sms: true, contacts: true, telephone: true, notif: true, telephonie: true } };
  var contacts = [
    { id: '1', nom: 'Marie Dupont', prenom: 'Marie', famille: 'Dupont', surnom: 'Mimi', numeros: [{ n: '06 12 34 56 78', mobile: true }] },
    { id: '2', nom: 'Jean Martin', prenom: 'Jean', famille: 'Martin', surnom: '', numeros: [{ n: '07 98 76 54 32', mobile: true }, { n: '01 23 45 67 89', mobile: false }] },
    { id: '3', nom: 'Papa', prenom: '', famille: '', surnom: '', numeros: [{ n: '06 55 44 33 22', mobile: true }] },
    { id: '4', nom: 'Mairie (standard)', prenom: '', famille: '', surnom: '', numeros: [{ n: '01 40 00 00 00', mobile: false }] },
    { id: '5', nom: 'Sophie Bernard', prenom: 'Sophie', famille: 'Bernard', surnom: '', numeros: [{ n: '+33 6 12 34 56 78', mobile: true }] },
    { id: '6', nom: 'Élodie Fête', prenom: 'Élodie', famille: 'Fête', surnom: '', numeros: [{ n: '+32 470 12 34 56', mobile: true }] },
    { id: '7', nom: 'Lucas Moreau', prenom: 'Lucas', famille: 'Moreau', surnom: 'Luc', numeros: [{ n: '06 21 22 23 24', mobile: true }] },
    { id: '8', nom: 'Camille Roux', prenom: 'Camille', famille: 'Roux', surnom: '', numeros: [{ n: '07 31 32 33 34', mobile: true }] },
    { id: '9', nom: 'Atelier Garnier', prenom: '', famille: 'Garnier', surnom: '', numeros: [{ n: '06 41 42 43 44', mobile: true }] },
    { id: '10', nom: 'Nadia Benali', prenom: 'Nadia', famille: 'Benali', surnom: '', numeros: [{ n: '06 51 52 53 54', mobile: true }] },
    { id: '11', nom: 'Tonton Pierre', prenom: 'Pierre', famille: 'Leroy', surnom: 'Tonton', numeros: [{ n: '07 61 62 63 64', mobile: true }] },
    { id: '12', nom: 'Inès Lambert', prenom: 'Inès', famille: 'Lambert', surnom: '', numeros: [{ n: '06 71 72 73 74', mobile: true }] }
  ];
  function jj(o) { return JSON.stringify(o); }
  window.__mock = db;
  window.NBEnvoi = {
    etat: function () { return jj({ version: '0.1.0', sdk: 35, sms: db.perm.sms, contacts: db.perm.contacts, telephone: true, notif: true, telephonie: true, enCours: db.actif == null ? -1 : db.actif }); },
    demander: function () { }, ouvrirReglages: function () { },
    contacts: function () { return jj(contacts); },
    sims: function () { return jj([{ id: 1, nom: 'Orange (carte 1)' }, { id: 2, nom: 'Free (carte 2)' }]); },
    listes: function () { return jj(db.listes.map(function (l) { return { id: l.id, nom: l.nom, n: db.membres[l.id].length }; })); },
    liste: function (id) { var l = db.listes.filter(function (x) { return x.id == id; })[0]; return l ? jj({ id: l.id, nom: l.nom, membres: db.membres[l.id] }) : 'null'; },
    sauverListe: function (s) { var o = JSON.parse(s), id = o.id; if (id < 0) { id = db.seq++; db.listes.push({ id: id, nom: o.nom }); } else db.listes.filter(function (x) { return x.id == id; })[0].nom = o.nom; db.membres[id] = o.membres; return String(id); },
    supprimerListe: function (id) { db.listes = db.listes.filter(function (x) { return x.id != id; }); },
    ordreListes: function (s) { var o = JSON.parse(s); db.listes.sort(function (a, b) { return o.indexOf(a.id) - o.indexOf(b.id); }); },
    creerCampagne: function (s) { var o = JSON.parse(s), id = db.seq++; db.camp[id] = { id: id, titre: o.titre, cree: Date.now(), sim: o.sim, delai: o.delai, etat: 'prete' };
      db.envois[id] = o.envois.map(function (e, i) { return { id: id * 1000 + i, nom: e.nom, numero: e.numero, texte: e.texte, liste: e.liste, etat: 'attente', detail: null, morceaux: 1 }; }); return String(id); },
    lancer: function (id) { var c = db.camp[id]; c.etat = 'en_cours'; db.actif = id; db.pause = false; clearInterval(db.t);
      db.t = setInterval(function () { if (db.pause) { c.etat = 'pause'; return; } c.etat = 'en_cours'; var e = db.envois[id].filter(function (x) { return x.etat === 'attente'; })[0];
        if (!e) { c.etat = 'terminee'; db.actif = null; clearInterval(db.t); return; }
        e.etat = e.numero.indexOf('+3247') === 0 ? 'echec' : 'envoye'; if (e.etat === 'echec') e.detail = 'Pas de réseau'; }, 900); return '{"ok":true}'; },
    pause: function (b) { db.pause = b; }, arreter: function () { var id = db.actif; clearInterval(db.t); db.actif = null; if (id != null) { db.camp[id].etat = 'arretee'; db.envois[id].forEach(function (e) { if (e.etat === 'attente') e.etat = 'annule'; }); } },
    relancerEchecs: function (id) { var n = 0; db.envois[id].forEach(function (e) { if (e.etat === 'echec' || e.etat === 'annule') { e.etat = 'attente'; e.detail = null; n++; } }); return n; },
    trancherIncertain: function () { }, supprimerCampagne: function (id) { delete db.camp[id]; delete db.envois[id]; },
    campagnes: function () { return jj(Object.keys(db.camp).reverse().map(function (k) { var c = db.camp[k]; return { id: c.id, titre: c.titre, cree: c.cree, etat: c.etat, n: db.envois[k].length }; })); },
    campagne: function (id) { var c = db.camp[id]; if (!c) return 'null'; var compte = {}; db.envois[id].forEach(function (e) { compte[e.etat] = (compte[e.etat] || 0) + 1; });
      return jj({ id: id, titre: c.titre, cree: c.cree, sim: c.sim, delai: c.delai, etat: c.etat, compte: compte, envois: db.envois[id], actif: db.actif == id, pause: !!db.pause }); },
    reglage: function (k) { return db.reg[k] || ''; }, regler: function (k, v) { db.reg[k] = v; }
  };
})();
