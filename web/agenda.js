/* Onglet « Agenda » : anniversaires (avec propositions de messages), envois programmés, événements avec rappels
   (pop-up pour soi, SMS programmé pour les participants). Chrome 78. */
(function (racine) {
  'use strict';
  var App = racine.App, UI = App.UI, L = App.L, M = App.M, E = App.E, P = App.P;
  var el = UI.el, vider = UI.vider, pluriel = UI.pluriel, j = UI.j;

  var RAPPELS_MOI = [[0, 'Aucun'], [15, '15 minutes avant'], [30, '30 minutes avant'], [60, '1 heure avant'], [180, '3 heures avant'], [1440, 'La veille']];
  var RAPPELS_EQUIPE = [[60, '1 heure avant'], [180, '3 heures avant'], [1440, 'La veille'], [2880, '2 jours avant'], [10080, '1 semaine avant']];
  var MODELES_EQUIPE = [['rappel-invitation/a', 'Rappel d\'invitation'], ['rdv/a', 'Rappel de rendez-vous'], ['reunion/a', 'Rappel de réunion'], ['planning/a', 'Information planning']];

  function evenements() { return UI.reglageJson('evenements', []); }
  function sauverEvenements(l) { UI.reglerJson('evenements', l); }

  // ------------------------------------------------------------ anniversaires
  function anniversaires(jours) { return L.anniversairesProches(E.contacts, jours, new Date()); }
  function texteJours(n) { return n === 0 ? 'aujourd\'hui' : (n === 1 ? 'demain' : 'dans ' + n + ' jours'); }

  /** Feuille « Souhaiter » : propose les variantes d'anniversaire déjà mises en forme pour la personne. */
  function souhaiter(contact, jours, dateAnniv, age) {
    var modeles = M.tous(App.modules.Modeles.etat()).filter(function (m) { return m.evenement === 'anniversaire'; });
    var membre = App.membreDepuisContact(contact, App.numeroParDefaut(contact));
    var choisi = modeles[0], quand = jours > 0 ? 'jour' : 'maintenant';
    UI.feuille('Souhaiter un anniversaire', function (corps, pied, f) {
      corps.appendChild(el('div', { class: 'carte' }, [el('div', { class: 'nom', texte: '🎂 ' + contact.nom }),
        el('div', { class: 'sous', texte: texteJours(jours) + ' · ' + UI.dateLongue(dateAnniv) + (age ? ' · ' + pluriel(age, 'an', 'ans') : '') })]));
      var zone = el('div'); corps.appendChild(zone);
      function dessiner() {
        vider(zone);
        zone.appendChild(el('h3', { texte: 'Choisir un message' }));
        modeles.forEach(function (m) {
          var texte = L.appliquer(m.texte, { prenom: contact.prenom || contact.nom, famille: contact.famille, nom: contact.nom, surnom: contact.surnom }, {}, new Date()).texte;
          var r = el('input', { type: 'radio', name: 'modele-anniv', class: 'coche', 'aria-label': (M.STYLES[m.style] || m.style) }); r.checked = m === choisi;
          r.addEventListener('change', function () { choisi = m; dessiner(); });
          zone.appendChild(el('label', { class: 'carte-choix' + (m === choisi ? ' actif' : '') }, [r, el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: M.STYLES[m.style] || m.style }),
            el('div', { class: 'apercu-texte', texte: texte }), el('div', { class: 'sous', texte: App.modules.Modeles.compteurTexte(texte) })])]));
        });
        zone.appendChild(el('h3', { texte: 'Quand ?' }));
        var seg = el('div', { class: 'segments', role: 'group', 'aria-label': 'Moment' });
        [['maintenant', 'Maintenant']].concat(jours > 0 ? [['jour', 'Le jour J à 8 h']] : []).forEach(function (o) {
          seg.appendChild(el('button', { class: 'segment', 'aria-pressed': quand === o[0] ? 'true' : 'false', texte: o[1], onclick: function () { quand = o[0]; dessiner(); } }));
        });
        zone.appendChild(seg);
        if (!membre.numero) zone.appendChild(el('p', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ Ce contact n\'a pas de numéro : choisissez un autre canal à l\'étape suivante, ou ajoutez-en un.' }));
      }
      dessiner();
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Continuer vers l\'envoi →', 'principal grandit', function () {
        var b = E.brouillon;
        b.listes = []; b.contactsDirects = [membre]; b.defaut = choisi.texte; b.modele = choisi.cle; b.parListe = {}; b.exclus = {}; b.canal = 'sms';
        if (quand === 'jour') { var d = new Date(dateAnniv.getFullYear(), dateAnniv.getMonth(), dateAnniv.getDate(), 8, 0, 0); b.quand = 'programmer'; b.date = d.getTime(); }
        else { b.quand = 'maintenant'; b.date = 0; }
        App.sauverBrouillon(); f.fermer(); App.aller('envoyer');
      })]));
    });
  }

  function ligneAnniv(a) {
    var c = a.contact;
    return el('div', { class: 'ligne' }, [el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: '🎂 ' + c.nom }),
      el('div', { class: 'sous', texte: texteJours(a.jours) + ' · ' + UI.dateLongue(a.date) + (a.age ? ' · ' + pluriel(a.age, 'an', 'ans') : '') })]),
      UI.bouton('Souhaiter', a.jours === 0 ? 'principal' : '', function () { souhaiter(c, a.jours, a.date, a.age); })]);
  }

  // ------------------------------------------------------------ événements
  function editerEvenement(evt, apres) {
    var nouveau = !evt;
    var e = evt ? JSON.parse(JSON.stringify(evt)) : { id: 'ev' + Date.now().toString(36), titre: '', quand: UI.creneauProche() + 86400000, lieu: '', note: '', rappelMin: 30, equipe: null, vu: false };
    var titre = el('input', { type: 'text', value: e.titre, placeholder: 'Ex. Réunion de chantier', autocomplete: 'off' });
    var lieu = el('input', { type: 'text', value: e.lieu || '', placeholder: 'Facultatif', autocomplete: 'off' });
    var date = el('input', { type: 'datetime-local', 'aria-label': 'Date et heure' }); date.value = UI.versChampDate(e.quand);
    var rapMoi = el('select', { 'aria-label': 'Me rappeler' });
    RAPPELS_MOI.forEach(function (r) { rapMoi.appendChild(el('option', { value: r[0], texte: r[1] })); }); rapMoi.value = String(e.rappelMin);
    UI.feuille(nouveau ? 'Nouvel événement' : 'Modifier l\'événement', function (corps, pied, f) {
      corps.appendChild(el('label', { class: 'champ' }, ['Titre', titre]));
      corps.appendChild(el('label', { class: 'champ' }, ['Date et heure', date]));
      corps.appendChild(el('label', { class: 'champ' }, ['Lieu', lieu]));
      corps.appendChild(el('label', { class: 'champ' }, ['Me rappeler (pop-up et notification)', rapMoi]));
      corps.appendChild(el('h3', { texte: 'Prévenir les participants' }));
      var zoneEquipe = el('div');
      var equipe = e.equipe ? JSON.parse(JSON.stringify(e.equipe)) : null;
      function dessinerEquipe() {
        vider(zoneEquipe);
        var coche = UI.coche('Envoyer un rappel par SMS aux participants', !!equipe, function (oui) {
          equipe = oui ? (equipe || { liste: E.listes.length ? String(E.listes[0].id) : '', avantMin: 1440, modele: 'rdv/a' }) : null; dessinerEquipe();
        });
        zoneEquipe.appendChild(el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [coche]), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: 'Rappel aux participants' }),
          el('div', { class: 'sous', texte: 'Un SMS est programmé pour toute une liste, avant l\'événement.' })])]));
        if (!equipe) return;
        if (!E.listes.length) { zoneEquipe.appendChild(el('p', { class: 'petit', style: 'color: var(--alerte)', texte: 'Créez d\'abord une liste de participants dans l\'onglet Listes.' })); return; }
        var sl = el('select', { 'aria-label': 'Liste des participants' });
        E.listes.forEach(function (l) { sl.appendChild(el('option', { value: l.id, texte: l.nom + ' (' + l.n + ')' })); }); sl.value = String(equipe.liste);
        sl.addEventListener('change', function () { equipe.liste = sl.value; });
        var sa = el('select', { 'aria-label': 'Délai du rappel' });
        RAPPELS_EQUIPE.forEach(function (r) { sa.appendChild(el('option', { value: r[0], texte: r[1] })); }); sa.value = String(equipe.avantMin);
        sa.addEventListener('change', function () { equipe.avantMin = Number(sa.value); });
        var sm = el('select', { 'aria-label': 'Modèle du rappel' });
        MODELES_EQUIPE.forEach(function (r) { sm.appendChild(el('option', { value: r[0], texte: r[1] })); }); sm.value = equipe.modele;
        sm.addEventListener('change', function () { equipe.modele = sm.value; });
        zoneEquipe.appendChild(el('label', { class: 'champ' }, ['Liste', sl])); zoneEquipe.appendChild(el('label', { class: 'champ' }, ['Quand prévenir', sa])); zoneEquipe.appendChild(el('label', { class: 'champ' }, ['Modèle', sm]));
        if (e.campagneId) zoneEquipe.appendChild(el('p', { class: 'doux petit', texte: 'Un rappel est déjà programmé : l\'enregistrement le remplace.' }));
      }
      dessinerEquipe(); corps.appendChild(zoneEquipe);
      pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Enregistrer', 'principal grandit', function () {
        var ms = UI.depuisChampDate(date.value), t = titre.value.trim();
        if (!t) { UI.info('Titre manquant', 'Donnez un titre à l\'événement.'); return; }
        if (!ms) { UI.info('Date à corriger', 'Choisissez la date et l\'heure.'); return; }
        e.titre = t; e.quand = ms; e.lieu = lieu.value.trim(); e.rappelMin = Number(rapMoi.value); e.vu = false; e.snooze = 0; e.equipe = equipe;
        if (e.campagneId) { try { P.deprogrammer(e.campagneId); P.supprimerCampagne(e.campagneId); } catch (x) { /* ignoré */ } e.campagneId = null; }
        if (equipe && !programmerEquipe(e)) return;
        var l = evenements().filter(function (x) { return x.id !== e.id; }); l.push(e); l.sort(function (a, b) { return a.quand - b.quand; }); sauverEvenements(l);
        planifierRappel(e);
        f.fermer(); if (apres) apres(); UI.toast('Événement enregistré.');
      })]));
      if (!nouveau) pied.appendChild(el('div', { class: 'rang' }, [UI.bouton('Supprimer l\'événement', 'danger grandit', function () { supprimerEvenement(evt, function () { f.fermer(); if (apres) apres(); }); })]));
    });
  }

  function planifierRappel(e) {
    try {
      if (e.rappelMin > 0 && e.quand - e.rappelMin * 60000 > Date.now()) P.programmerRappel(e.id, e.quand - e.rappelMin * 60000, e.titre, UI.quand(e.quand) + (e.lieu ? ' · ' + e.lieu : ''));
      else P.annulerRappel(e.id);
    } catch (x) { /* le pop-up dans l'appli reste actif */ }
  }

  /** Programme le SMS de rappel aux participants. Retourne false si impossible (message affiché). */
  function programmerEquipe(e) {
    var q = e.quand - e.equipe.avantMin * 60000;
    if (q < Date.now() + 120000) { UI.info('Trop tard pour ce délai', 'Le rappel aurait dû partir ' + UI.quand(q) + '. Choisissez un délai plus court, ou envoyez le message maintenant depuis l\'onglet Envoyer.'); return false; }
    var liste = j(P.liste(Number(e.equipe.liste)), null);
    if (!liste) { UI.info('Liste introuvable', 'La liste des participants n\'existe plus.'); return false; }
    var d = new Date(e.quand);
    var modele = M.tous(App.modules.Modeles.etat()).filter(function (m) { return m.cle === e.equipe.modele; })[0];
    var texte = modele ? modele.texte : 'Rappel : {Date} à {Heure}, {Lieu}.';
    var commun = { Date: UI.dateLongue(d), Heure: UI.heure(d), Lieu: e.lieu || 'sur place', Produit: e.titre };
    var brutes = liste.membres.map(function (m) { return { id: m.id, nom: m.nom, prenom: m.prenom, famille: m.famille || '', surnom: m.surnom || '', numero: m.numero, email: '', champs: m.champs || {}, liste: String(e.equipe.liste) }; });
    var opts = { defaut: texte, commun: commun, typesListe: App.typesListes(), desinscrits: App.desinscrits(), mention: App.regl().mentionStop, canal: 'sms', date: new Date() };
    var envois = L.preparer(brutes, opts, App.PAYS).filter(L.envoyable).map(function (l) { return { nom: l.nom, numero: l.numero, texte: l.texte, liste: liste.nom }; });
    if (!envois.length) { UI.info('Personne à prévenir', 'Aucun numéro valide dans cette liste.'); return false; }
    var id = racine.App.modules.Envoyer.creerEtLancer({ titre: 'Rappel : ' + e.titre, canal: 'sms', quand: q, rappelMin: 0, envois: envois, evenement: 'evt:' + e.id });
    if (!id) return false;
    e.campagneId = id;
    return true;
  }

  function supprimerEvenement(e, apres) {
    UI.confirmer('Supprimer l\'événement ?', '« ' + e.titre + ' » sera supprimé' + (e.campagneId ? ', ainsi que le SMS de rappel programmé aux participants.' : '.'), 'Supprimer', function () {
      if (e.campagneId) { try { P.deprogrammer(e.campagneId); P.supprimerCampagne(e.campagneId); } catch (x) { /* ignoré */ } }
      try { P.annulerRappel(e.id); } catch (x2) { /* ignoré */ }
      sauverEvenements(evenements().filter(function (x) { return x.id !== e.id; }));
      if (apres) apres();
    }, true);
  }

  // ------------------------------------------------------------ envois programmés
  function menuProgramme(c) {
    return function () {
      return [
        { ico: '👁', texte: 'Voir le détail', action: function () { App.modules.Suivi.ouvrir(c.id); } },
        { ico: '▶', texte: 'Lancer maintenant', action: function () {
          UI.confirmer('Lancer maintenant ?', 'L\'envoi prévu ' + UI.quand(c.quand) + ' part tout de suite.', 'Lancer', function () {
            try { P.deprogrammer(c.id); } catch (x) { /* ignoré */ }
            if ((c.canal || 'sms') !== 'sms') { App.modules.Suivi.assiste(c.id); return; }
            var r = j(P.lancer(c.id), { ok: false }); if (!r.ok) UI.info('Envoi non lancé', 'Impossible de démarrer l\'envoi.'); else App.modules.Suivi.ouvrir(c.id);
          });
        } },
        { separateur: true },
        { ico: '🗑', texte: 'Annuler l\'envoi programmé', danger: true, action: function () {
          UI.confirmer('Annuler cet envoi ?', 'Aucun message ne partira. L\'envoi est supprimé de l\'historique.', 'Annuler l\'envoi', function () {
            try { P.deprogrammer(c.id); } catch (x) { /* ignoré */ } P.supprimerCampagne(c.id); App.chargerCampagnes(); App.vue();
          }, true);
        } }
      ];
    };
  }

  // ------------------------------------------------------------ vue
  function vue(z) {
    App.chargerCampagnes();
    var regl = App.regl(), maintenant = Date.now();
    z.appendChild(el('div', { class: 'rang' }, [UI.bouton('+ Nouvel événement', 'principal', function () { editerEvenement(null, function () { App.vue(); }); })]));

    // manqués
    var manques = E.campagnes.filter(function (c) { return c.etat === 'manquee'; });
    manques.forEach(function (c) {
      z.appendChild(el('div', { class: 'carte attention' }, [el('strong', { texte: '⚠ Envoi manqué : ' + (c.titre || '') }),
        el('p', { class: 'petit', texte: 'Prévu ' + UI.quand(c.quand) + '. Le téléphone était peut-être éteint ou sans réseau. Rien n\'est parti.' }),
        el('div', { class: 'rang' }, [UI.bouton('Lancer maintenant', 'principal', function () { if ((c.canal || 'sms') !== 'sms') App.modules.Suivi.assiste(c.id); else { P.lancer(c.id); App.modules.Suivi.ouvrir(c.id); } }),
          UI.bouton('Supprimer', 'danger', function () { P.supprimerCampagne(c.id); App.chargerCampagnes(); App.vue(); })])]));
    });

    // aujourd'hui
    var aujourdhui = anniversaires(0);
    if (aujourdhui.length) {
      z.appendChild(el('h2', { texte: 'Aujourd\'hui' }));
      var c0 = el('div', { class: 'carte' }); aujourdhui.forEach(function (a) { c0.appendChild(ligneAnniv(a)); }); z.appendChild(c0);
    }

    // envois programmés
    var prog = E.campagnes.filter(function (c) { return c.etat === 'programmee'; }).sort(function (a, b) { return a.quand - b.quand; });
    z.appendChild(el('h2', { texte: 'Envois programmés' }));
    if (!prog.length) z.appendChild(el('p', { class: 'doux', texte: 'Aucun envoi programmé. Dans l\'onglet Envoyer, choisissez « Programmer ».' }));
    prog.forEach(function (c) {
      z.appendChild(el('div', { class: 'carte' }, [el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: c.titre || 'Envoi' }),
        el('div', { class: 'sous', texte: '🕒 ' + UI.quand(c.quand) + ' · ' + pluriel(c.n, 'message', 'messages') + ' · ' + ({ sms: 'SMS', whatsapp: 'WhatsApp', email: 'E-mail', partage: 'Partage' }[c.canal || 'sms'])
          + ((c.canal || 'sms') === 'sms' ? '' : ' (rappel à l\'heure prévue)') })]), UI.boutonMenu('Actions pour ' + (c.titre || 'cet envoi'), menuProgramme(c))])]));
    });

    // événements
    var evts = evenements().filter(function (e) { return e.quand > maintenant - 3600000; });
    z.appendChild(el('h2', { texte: 'Événements' }));
    if (!evts.length) z.appendChild(el('p', { class: 'doux', texte: 'Aucun événement. Ajoutez une réunion ou un rendez-vous : rappel pour vous et, si vous voulez, SMS à toute une équipe.' }));
    evts.forEach(function (e) {
      var tete = el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: e.titre }),
        el('div', { class: 'sous', texte: '📅 ' + UI.quand(e.quand) + (e.lieu ? ' · ' + e.lieu : '') }),
        el('div', { class: 'sous', texte: (e.rappelMin ? '🔔 Rappel ' + RAPPELS_MOI.filter(function (r) { return r[0] === e.rappelMin; }).map(function (r) { return r[1].toLowerCase(); })[0] : 'Pas de rappel pour moi') +
          (e.equipe ? ' · 💬 Participants prévenus (' + (RAPPELS_EQUIPE.filter(function (r) { return r[0] === e.equipe.avantMin; })[0] || ['', ''])[1].toLowerCase() + ')' : '') })]),
        UI.boutonMenu('Actions pour ' + e.titre, function () { return [{ ico: '✎', texte: 'Modifier', action: function () { editerEvenement(e, function () { App.vue(); }); } }, { separateur: true },
          { ico: '🗑', texte: 'Supprimer', danger: true, action: function () { supprimerEvenement(e, function () { App.vue(); }); } }]; })]);
      z.appendChild(el('div', { class: 'carte' }, [tete]));
    });

    // anniversaires
    z.appendChild(el('h2', { texte: 'Anniversaires à venir' }));
    var proches = anniversaires(30).filter(function (a) { return a.jours > 0; });
    var tout = E.contacts.filter(function (c) { return c.anniv; }).length;
    if (!tout) z.appendChild(UI.vide('🎂', 'Aucun anniversaire connu', 'Ils viennent du répertoire (si les dates y figurent) ou d\'un fichier importé avec une colonne « Anniversaire ». Vous pouvez aussi les saisir sur la fiche d\'un contact (✎).'));
    else if (!proches.length && !aujourdhui.length) z.appendChild(el('p', { class: 'doux', texte: 'Aucun anniversaire dans les 30 prochains jours (' + pluriel(tout, 'date connue', 'dates connues') + ').' }));
    else { var c1 = el('div', { class: 'carte' }); proches.slice(0, 15).forEach(function (a) { c1.appendChild(ligneAnniv(a)); }); z.appendChild(c1); }
    var coche = UI.coche('Me proposer un message le jour des anniversaires', regl.anniversairesAuto, function (oui) { App.reglerOption('anniversairesAuto', oui); });
    z.appendChild(el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [coche]), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: 'Propositions automatiques' }),
      el('div', { class: 'sous', texte: 'Une fenêtre s\'ouvre à l\'ouverture de l\'appli quand un anniversaire approche, avec un message déjà prêt.' })])]));
    var sa = el('select', { 'aria-label': 'Prévenir à l\'avance' });
    [[0, 'Le jour même'], [1, 'La veille'], [3, '3 jours avant'], [7, '7 jours avant']].forEach(function (o) { sa.appendChild(el('option', { value: o[0], texte: o[1] })); }); sa.value = String(regl.rappelAnniversaire);
    sa.addEventListener('change', function () { App.reglerOption('rappelAnniversaire', Number(sa.value)); });
    z.appendChild(el('label', { class: 'champ' }, ['Me prévenir', sa]));
  }

  // ------------------------------------------------------------ pop-up de rappels (à l'ouverture, puis toutes les 30 s)
  var enAffichage = false;
  function verifierRappels() {
    if (enAffichage || !App.P || UI.fenetresOuvertes()) return; // jamais par-dessus une fenêtre ouverte : on réessaie plus tard
    var maintenant = Date.now(), liste = evenements(), regl = App.regl(), dues = [];
    liste.forEach(function (e) {
      if (!e.rappelMin || e.vu) return;
      var du = e.quand - e.rappelMin * 60000;
      if (maintenant >= du && maintenant < e.quand + 3600000 && maintenant >= (e.snooze || 0)) dues.push(e);
    });
    if (dues.length) {
      var e = dues[0]; enAffichage = true;
      UI.dialogue('🔔 ' + e.titre, UI.quand(e.quand) + (e.lieu ? ' · ' + e.lieu : '') + (e.note ? '\n' + e.note : ''), [
        { texte: 'Dans 10 min', action: function () { e.snooze = Date.now() + 600000; sauverEvenements(liste); enAffichage = false; } },
        { texte: 'OK', style: 'principal', action: function () { e.vu = true; sauverEvenements(liste); enAffichage = false; } }], { ferme: function () { enAffichage = false; } });
      return;
    }
    // anniversaires : une proposition par jour
    if (regl.anniversairesAuto && App.E.contacts.length) {
      var cleJour = new Date().toISOString().slice(0, 10);
      if (UI.reglage('anniv-popup') === cleJour) return;
      var proches = anniversaires(regl.rappelAnniversaire);
      if (!proches.length) return;
      UI.regler('anniv-popup', cleJour);
      enAffichage = true;
      var noms = proches.slice(0, 3).map(function (a) { return a.contact.nom + ' (' + texteJours(a.jours) + ')'; }).join('\n') + (proches.length > 3 ? '\n… et ' + (proches.length - 3) + ' autres' : '');
      UI.dialogue('🎂 ' + (proches.length > 1 ? 'Anniversaires' : 'Anniversaire'), noms, [
        { texte: 'Plus tard', action: function () { enAffichage = false; } },
        { texte: 'Voir', style: 'principal', action: function () { enAffichage = false; App.aller('agenda'); } }], { ferme: function () { enAffichage = false; } });
    }
  }

  App.modules.Agenda = { vue: vue, verifierRappels: verifierRappels, souhaiter: souhaiter, editerEvenement: editerEvenement };
})(window);
