/* Onglet « Suivi » : historique, statistiques, suivi en direct d'un envoi, file d'envoi assisté (WhatsApp, e-mail, partage). Chrome 78. */
(function (racine) {
  'use strict';
  var App = racine.App, UI = App.UI, L = App.L, E = App.E, P = App.P;
  var el = UI.el, vider = UI.vider, pluriel = UI.pluriel, j = UI.j;

  var ETATS = {
    attente: ['neutre', '…', 'En attente'], en_cours: ['alerte', '⏳', 'En cours'], envoye: ['ok', '✔', 'Envoyé'], livre: ['ok', '✔✔', 'Remis'],
    echec: ['erreur', '✖', 'Échec'], incertain: ['alerte', '?', 'Résultat inconnu'], annule: ['neutre', '–', 'Annulé']
  };
  var ETATS_CAMPAGNE = { prete: 'Prête', en_cours: 'En cours', pause: 'En pause', terminee: 'Terminée', arretee: 'Arrêtée', interrompue: 'Interrompue', programmee: 'Programmée', manquee: 'Manquée' };
  var NOMS_CANAL = { sms: 'SMS', whatsapp: 'WhatsApp', email: 'E-mail', partage: 'Partage' };
  var sousOnglet = 'envois', periode = 30;
  var minuteur = null;

  App.chargerCampagnes = function () { E.campagnes = j(P.campagnes(), []); };

  // ------------------------------------------------------------ vue de l'onglet
  function vue(z) {
    var seg = el('div', { class: 'segments', role: 'group', 'aria-label': 'Affichage' });
    [['envois', 'Envois'], ['stats', 'Statistiques']].forEach(function (o) {
      seg.appendChild(el('button', { class: 'segment', 'aria-pressed': sousOnglet === o[0] ? 'true' : 'false', texte: o[1], onclick: function () { sousOnglet = o[0]; App.vue(); } }));
    });
    z.appendChild(seg);
    if (sousOnglet === 'stats') vueStats(z); else vueEnvois(z);
  }

  function vueEnvois(z) {
    App.chargerCampagnes();
    var l = E.campagnes.filter(function (c) { return c.etat !== 'programmee'; });
    if (!l.length) { z.appendChild(UI.vide('📋', 'Aucun envoi pour l\'instant', 'Les envois terminés, en cours ou arrêtés apparaissent ici. Les envois programmés sont dans l\'Agenda.')); return; }
    l.forEach(function (c) {
      var ouvrirCe = function () { if (c.canal && c.canal !== 'sms' && c.etat !== 'terminee') assiste(c.id); else ouvrir(c.id); };
      z.appendChild(el('div', { class: 'carte cliquable', role: 'button', tabindex: '0', onclick: ouvrirCe,
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrirCe(); } } },
        [el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: c.titre || 'Envoi' }),
          el('div', { class: 'doux petit', texte: pluriel(c.n, 'message', 'messages') + ' · ' + (NOMS_CANAL[c.canal || 'sms']) + ' · ' + ETATS_CAMPAGNE[c.etat] + (c.cree ? ' · ' + UI.quand(c.cree) : '') })]),
          el('span', { 'aria-hidden': 'true', texte: '›' })])]));
    });
  }

  // ------------------------------------------------------------ statistiques
  function vueStats(z) {
    App.chargerCampagnes();
    var sel = el('select', { 'aria-label': 'Période' });
    [[7, '7 derniers jours'], [30, '30 derniers jours'], [365, 'Un an'], [0, 'Depuis toujours']].forEach(function (o) { sel.appendChild(el('option', { value: o[0], texte: o[1] })); });
    sel.value = String(periode); sel.addEventListener('change', function () { periode = Number(sel.value); App.vue(); });
    z.appendChild(el('label', { class: 'champ' }, ['Période', sel]));
    var limite = periode ? Date.now() - periode * 86400000 : 0;
    var camps = E.campagnes.filter(function (c) { return c.etat !== 'programmee' && (!limite || c.cree >= limite) && c.titre !== 'Essai'; }).slice(0, 80);
    var detail = camps.map(function (c) { var d = j(P.campagne(c.id), null); return d ? { id: c.id, titre: d.titre, cree: d.cree, etat: d.etat, canal: c.canal || 'sms', envois: d.envois } : null; }).filter(function (x) { return x; });
    var s = L.statistiques(detail);
    if (!s.totaux.total) { z.appendChild(UI.vide('📊', 'Pas encore de statistiques', 'Elles apparaissent dès le premier envoi sur cette période.')); return; }
    var t = s.totaux;
    z.appendChild(el('h2', { texte: s.taux === null ? 'Aucun message n\'est encore parti' : s.taux + ' % des messages sont partis' }));
    z.appendChild(el('div', { class: 'kpis' }, [UI.kpi('Envoyés', String(s.reussis), '', 'sur ' + s.tentes + ' tentés'), UI.kpi('Échecs', String(t.echec || 0), '', 'à relancer'), UI.kpi('Incertains', String(t.incertain || 0), '', 'jamais renvoyés seuls')]));

    // répartition par état : barres étiquetées (texte + forme, pas la couleur seule)
    var cadre = el('div', { class: 'carte' }, [el('h3', { texte: 'Répartition des ' + t.total + ' messages' })]);
    ['livre', 'envoye', 'echec', 'incertain', 'annule', 'attente'].forEach(function (e) {
      var n = t[e] || 0; if (!n) return;
      var d = ETATS[e], pct = Math.round(n * 100 / t.total);
      cadre.appendChild(el('div', { class: 'stat-ligne' }, [el('div', { class: 'stat-lib' }, [el('span', { 'aria-hidden': 'true', texte: d[1] + ' ' }), d[2]]),
        el('div', { class: 'barre' }, [el('i', { style: 'width:' + pct + '%' })]), el('div', { class: 'stat-val', texte: n + ' · ' + pct + ' %' })]));
    });
    z.appendChild(cadre);

    if (s.raisons.length) {
      var c2 = el('div', { class: 'carte' }, [el('h3', { texte: 'Pourquoi ça échoue' })]);
      s.raisons.slice(0, 6).forEach(function (r) { c2.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps', texte: r.raison }), el('strong', { texte: String(r.n) })])); });
      z.appendChild(c2);
    }
    if (s.parListe.length) {
      var c3 = el('div', { class: 'carte' }, [el('h3', { texte: 'Par liste' })]);
      s.parListe.slice(0, 8).forEach(function (l) {
        c3.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: l.liste }), el('div', { class: 'sous', texte: l.ok + ' partis sur ' + l.total + (l.echec ? ' · ' + l.echec + ' échec' + (l.echec > 1 ? 's' : '') : '') })]),
          el('strong', { texte: Math.round(l.ok * 100 / l.total) + ' %' })]));
      });
      z.appendChild(c3);
    }
    if (s.parCanal.length > 1) {
      var c4 = el('div', { class: 'carte' }, [el('h3', { texte: 'Par canal' })]);
      s.parCanal.forEach(function (c) { c4.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps', texte: NOMS_CANAL[c.canal] || c.canal }), el('strong', { texte: c.ok + ' / ' + c.total })])); });
      z.appendChild(c4);
    }
    z.appendChild(el('p', { class: 'doux petit', texte: '« Envoyé » = pris en charge par le réseau ; « Remis » = accusé de réception de l\'opérateur (pas toujours fourni). Un contact qui a répondu STOP n\'est pas détecté automatiquement : ajoutez-le dans « Désinscrits » (menu ⋮).' }));
  }

  // ------------------------------------------------------------ suivi en direct (SMS)
  function ouvrir(id) {
    var derniere = '';
    var feuille = UI.feuille('Suivi de l\'envoi', null, function () { clearInterval(minuteur); minuteur = null; App.majPermissions(); App.vue(); });
    function reprendre(cid) {
      var r = j(P.lancer(cid), { ok: false });
      if (!r.ok) UI.info('Envoi non lancé', r.raison === 'permission' ? 'L\'autorisation SMS manque.' : 'Impossible de démarrer l\'envoi (un autre est en cours ?).');
      derniere = ''; setTimeout(dessiner, 300);
    }
    function dessiner() {
      var brut = P.campagne(id);
      if (brut === derniere) return;
      derniere = brut;
      var c = j(brut, null);
      if (!c) { vider(feuille.corps).appendChild(el('p', { texte: 'Envoi introuvable.' })); return; }
      var etat = c.etat;
      if ((etat === 'en_cours' || etat === 'pause') && !c.actif) etat = 'interrompue';
      var k = c.compte, total = 0, n;
      for (n in k) if (Object.prototype.hasOwnProperty.call(k, n)) total += k[n];
      var traites = (k.envoye || 0) + (k.livre || 0) + (k.echec || 0) + (k.incertain || 0);
      var pct = total ? Math.round(traites * 100 / total) : 0;
      var z = vider(feuille.corps), pied = vider(feuille.pied);
      z.appendChild(el('h3', { texte: c.titre }));
      z.appendChild(el('p', { class: 'doux', texte: ETATS_CAMPAGNE[etat] + ' · ' + traites + ' sur ' + total }));
      z.appendChild(el('div', { class: 'barre', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, [el('i', { style: 'width:' + pct + '%' })]));
      var puces = el('div', { class: 'rang', style: 'margin-top:8px' });
      ['envoye', 'livre', 'en_cours', 'attente', 'echec', 'incertain', 'annule'].forEach(function (e) { if (k[e]) { var d = ETATS[e]; puces.appendChild(UI.puce(d[0], d[1], k[e] + ' ' + d[2].toLowerCase())); } });
      z.appendChild(puces);
      if (k.incertain) z.appendChild(el('div', { class: 'carte attention' }, [el('strong', { texte: 'Résultat inconnu : jamais renvoyé tout seul' }),
        el('p', { class: 'petit', texte: 'Pour éviter un doublon, ces messages ne sont pas relancés automatiquement. Vérifiez dans votre application Messages, puis tranchez ci-dessous.' })]));
      if (c.actif && k.attente) z.appendChild(el('p', { class: 'doux petit', texte: 'Laissez le téléphone allumé ; l\'envoi continue même si vous quittez l\'appli.' }));
      var cont = el('div', { class: 'carte' });
      c.envois.forEach(function (e) {
        var d = ETATS[e.etat] || ETATS.attente;
        var corps = [el('div', { class: 'nom', texte: e.nom || e.numero }), el('div', { class: 'sous', texte: L.joli(e.numero) + (e.liste ? ' · ' + e.liste : '') }), UI.puce(d[0], d[1], d[2])];
        if (e.detail) corps.push(el('div', { class: 'sous', texte: e.detail }));
        if (e.etat === 'incertain') corps.push(el('div', { class: 'rang' }, [
          UI.bouton('Bien reçu', '', function () { P.trancherIncertain(e.id, false); derniere = ''; dessiner(); }),
          UI.bouton('Pas parti : renvoyer', '', function () { P.trancherIncertain(e.id, true); derniere = ''; dessiner(); })]));
        cont.appendChild(el('div', { class: 'ligne haut' }, [el('div', { class: 'corps' }, corps)]));
      });
      z.appendChild(cont);
      var rang = el('div', { class: 'rang' });
      if (etat === 'en_cours') {
        rang.appendChild(UI.bouton('Pause', 'grandit', function () { P.pause(true); derniere = ''; dessiner(); }));
        rang.appendChild(UI.bouton('Arrêter', 'danger grandit', function () { UI.confirmer('Arrêter l\'envoi ?', 'Les messages restants ne partiront pas. Ceux déjà partis le sont.', 'Arrêter', function () { P.arreter(); }, true); }));
      } else if (etat === 'pause') {
        rang.appendChild(UI.bouton('Reprendre', 'principal grandit', function () { P.pause(false); derniere = ''; dessiner(); }));
        rang.appendChild(UI.bouton('Arrêter', 'danger grandit', function () { UI.confirmer('Arrêter l\'envoi ?', 'Les messages restants ne partiront pas.', 'Arrêter', function () { P.arreter(); }, true); }));
      } else {
        var rest = k.attente || 0;
        if (rest && etat !== 'terminee') rang.appendChild(UI.bouton('Lancer / reprendre (' + rest + ')', 'principal grandit', function () { reprendre(id); }));
        var rel = (k.echec || 0) + (k.annule || 0);
        if (rel) rang.appendChild(UI.bouton('Relancer échecs et annulés (' + rel + ')', 'grandit', function () { P.relancerEchecs(id); reprendre(id); }));
        rang.appendChild(UI.bouton('Supprimer', 'danger', function () {
          UI.confirmer('Supprimer cet envoi ?', 'Seul l\'historique est supprimé, pas les SMS déjà envoyés.', 'Supprimer', function () { P.supprimerCampagne(id); feuille.fermer(); }, true); }));
      }
      pied.appendChild(rang);
    }
    dessiner();
    minuteur = setInterval(dessiner, 1000);
  }

  // ------------------------------------------------------------ file d'envoi assisté
  function assiste(id) {
    var ouvertes = {}; // envois dont l'appli a été ouverte
    var f = UI.feuille('Envoi assisté', null, function () { App.vue(); });
    function dessiner() {
      var c = j(P.campagne(id), null);
      var z = vider(f.corps), pied = vider(f.pied);
      if (!c) { z.appendChild(el('p', { texte: 'Envoi introuvable.' })); return; }
      var canal = c.canal || 'whatsapp', nomCanal = NOMS_CANAL[canal] || canal;
      var reste = c.envois.filter(function (e) { return e.etat === 'attente'; });
      var faits = c.envois.filter(function (e) { return e.etat === 'envoye'; }).length, passes = c.envois.filter(function (e) { return e.etat === 'annule'; }).length;
      var total = c.envois.length, pct = total ? Math.round((faits + passes) * 100 / total) : 100;
      z.appendChild(el('h3', { texte: c.titre }));
      z.appendChild(el('p', { class: 'doux', role: 'status', texte: reste.length ? faits + passes + ' sur ' + total + ' traités' : 'Terminé' }));
      z.appendChild(el('div', { class: 'barre', 'aria-hidden': 'true' }, [el('i', { style: 'width:' + pct + '%' })]));
      if (!reste.length) {
        z.appendChild(UI.vide('🎉', 'File terminée', faits + ' envoyé' + (faits > 1 ? 's' : '') + ' · ' + passes + ' passé' + (passes > 1 ? 's' : '') + '.', [UI.bouton('Fermer', 'principal', function () { f.fermer(); })]));
        return;
      }
      var e = reste[0];
      var carte = el('div', { class: 'carte assiste' }, [el('div', { class: 'revue-avatar', 'aria-hidden': 'true', texte: String(e.nom || '?').charAt(0).toUpperCase() }), el('div', { class: 'revue-nom', texte: e.nom }),
        el('div', { class: 'sous centre', texte: canal === 'email' ? e.numero : (canal === 'partage' ? 'Vous choisirez la personne dans le menu de partage' : L.joli(e.numero)) }),
        el('div', { class: 'apercu-texte', texte: e.texte })]);
      z.appendChild(carte);
      z.appendChild(el('p', { class: 'doux petit', texte: 'Touchez « Ouvrir ' + nomCanal + ' », envoyez le message, puis revenez ici et touchez « C\'est envoyé ».' }));
      var ouvert = !!ouvertes[e.id];
      pied.appendChild(el('div', { class: 'rang' }, [
        UI.bouton('Ouvrir ' + nomCanal, ouvert ? 'grandit' : 'principal grandit', function () {
          var r = j(P.ouvrirCanal(canal, e.numero, e.texte, e.objet || c.titre || ''), { ok: false });
          if (!r.ok) { UI.info('Impossible d\'ouvrir ' + nomCanal, r.raison === 'absent' ? nomCanal + ' ne semble pas installé.' : 'L\'application n\'a pas pu être ouverte. Vous pouvez copier le texte et l\'envoyer à la main.'); return; }
          ouvertes[e.id] = true; dessiner();
        }),
        UI.bouton('C\'est envoyé ✔', ouvert ? 'principal grandit' : 'grandit', function () { P.marquerEnvoi(e.id, 'envoye', ''); dessiner(); })]));
      pied.appendChild(el('div', { class: 'rang' }, [
        UI.bouton('Copier le texte', 'grandit', function () { UI.copier(e.texte, function (ok) { UI.toast(ok ? 'Texte copié.' : 'Copie impossible : sélectionnez le texte à la main.'); }); }),
        UI.bouton('Passer', 'grandit', function () { P.marquerEnvoi(e.id, 'annule', 'Passé'); dessiner(); })]));
    }
    dessiner();
    return f;
  }

  App.modules.Suivi = { vue: vue, ouvrir: ouvrir, assiste: assiste, ETATS_CAMPAGNE: ETATS_CAMPAGNE };
})(window);
