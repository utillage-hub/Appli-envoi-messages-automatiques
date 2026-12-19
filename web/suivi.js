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
    if (Date.now() - derniereDetection > 600000 && j(P.etat(), {}).lectureSms) { derniereDetection = Date.now(); P.verifierRetours(); }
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
    blocRetours(z, detail);
    z.appendChild(el('p', { class: 'doux petit', texte: '« Envoyé » = pris en charge par le réseau ; « Remis » = accusé de réception de l\'opérateur (pas toujours fourni). Une réponse STOP n\'est pas reconnue comme telle : ajoutez la personne dans « Désinscrits » (menu ⋮).' }));
  }

  // ------------------------------------------------------------ retours : qui répond, qui ne répond pas
  var derniereDetection = 0;
  function parti(e) { return e.etat === 'envoye' || e.etat === 'livre'; }

  // Deux boutons « A répondu » / « Pas de réponse » ; retoucher le bouton actif remet « inconnu ».
  function boutonsRetour(e, apres) {
    var seg = el('div', { class: 'segments retour', role: 'group', 'aria-label': 'A-t-il répondu ?' });
    [['oui', 'A répondu'], ['non', 'Pas de réponse']].forEach(function (o) {
      var actif = e.retour === o[0];
      seg.appendChild(el('button', { class: 'segment', 'aria-pressed': actif ? 'true' : 'false', texte: o[1], onclick: function () {
        var v = actif ? '' : o[0]; P.marquerRetour(e.id, v); e.retour = v; apres(); } }));
    });
    return seg;
  }

  // Liste d'une campagne : on indique pour chaque personne si elle a répondu.
  function feuilleRetours(cid, apres) {
    var f = UI.feuille('Qui a répondu ?', null, function () { if (apres) apres(); });
    function dessiner() {
      var c = j(P.campagne(cid), null), z = vider(f.corps), pied = vider(f.pied);
      if (!c) { z.appendChild(el('p', { texte: 'Envoi introuvable.' })); return; }
      var lignes = c.envois.filter(parti);
      var oui = lignes.filter(function (e) { return e.retour === 'oui'; }).length, non = lignes.filter(function (e) { return e.retour === 'non'; }).length;
      var inconnus = lignes.length - oui - non;
      z.appendChild(el('h3', { texte: c.titre }));
      if (!lignes.length) { z.appendChild(el('p', { class: 'doux', texte: 'Aucun message n\'est encore parti dans cet envoi.' })); return; }
      z.appendChild(el('p', { class: 'doux', role: 'status', texte: oui + ' ont répondu · ' + non + ' sans réponse · ' + inconnus + ' à renseigner' }));
      z.appendChild(el('p', { class: 'doux petit', texte: 'Ce que vous ne renseignez pas reste « inconnu » : ce n\'est jamais compté comme un silence.' }));
      lignes.slice().sort(function (a, b) { return (a.retour ? 1 : 0) - (b.retour ? 1 : 0); }).forEach(function (e) {
        z.appendChild(el('div', { class: 'carte' }, [el('div', { class: 'nom', texte: e.nom || e.numero }), el('div', { class: 'sous', texte: L.joli(e.numero) + (e.liste ? ' · ' + e.liste : '') }), boutonsRetour(e, dessiner)]));
      });
      if (inconnus) pied.appendChild(UI.bouton('Les ' + inconnus + ' restants : pas de réponse', 'grandit', function () {
        UI.confirmer('Marquer les restants ?', inconnus + ' personne' + (inconnus > 1 ? 's' : '') + ' seront notées « pas de réponse ». Vous pourrez toujours corriger une par une.', 'Marquer', function () {
          lignes.forEach(function (e) { if (!e.retour) P.marquerRetour(e.id, 'non'); }); dessiner(); });
      }));
      pied.appendChild(UI.bouton('Fermer', 'principal grandit', function () { f.fermer(); }));
    }
    dessiner();
  }

  function choisirCampagneRetours(detail) {
    var avec = detail.filter(function (c) { return c.envois.some(parti); });
    if (!avec.length) { UI.info('Rien à renseigner', 'Aucun message n\'est encore parti sur cette période.'); return; }
    if (avec.length === 1) { feuilleRetours(avec[0].id, App.vue); return; }
    var f = UI.feuille('Quel envoi ?', null, function () { App.vue(); });
    avec.forEach(function (c) {
      var p = c.envois.filter(parti), reste = p.filter(function (e) { return e.retour !== 'oui' && e.retour !== 'non'; }).length;
      var ouvrirCe = function () { f.fermer(); feuilleRetours(c.id, App.vue); };
      f.corps.appendChild(el('div', { class: 'carte cliquable', role: 'button', tabindex: '0', onclick: ouvrirCe, onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrirCe(); } } },
        [el('div', { class: 'rang nowrap' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: c.titre || 'Envoi' }),
          el('div', { class: 'doux petit', texte: reste ? reste + ' à renseigner sur ' + p.length : 'Tout est renseigné · ' + p.length })]), el('span', { 'aria-hidden': 'true', texte: '›' })])]));
    });
  }

  function ligneContact(x) {
    var rep = x.oui + ' réponse' + (x.oui > 1 ? 's' : '') + ' sur ' + (x.oui + x.non) + ' message' + (x.oui + x.non > 1 ? 's' : '');
    return el('div', { class: 'ligne' }, [el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: x.nom || L.joli(x.numero) }), el('div', { class: 'sous', texte: rep + (x.inconnu ? ' · ' + x.inconnu + ' à renseigner' : '') })]),
      el('strong', { texte: x.taux + ' %' })]);
  }
  function carteContacts(titre, aide, liste, z) {
    if (!liste.length) return;
    var c = el('div', { class: 'carte' }, [el('h3', { texte: titre + ' (' + liste.length + ')' }), el('p', { class: 'doux petit', texte: aide })]);
    liste.slice(0, 8).forEach(function (x) { c.appendChild(ligneContact(x)); });
    if (liste.length > 8) c.appendChild(el('p', { class: 'doux petit', texte: '… et ' + (liste.length - 8) + ' autre' + (liste.length - 8 > 1 ? 's' : '') + '.' }));
    z.appendChild(c);
  }

  function blocRetours(z, detail) {
    var r = L.retours(detail), t = r.totaux;
    if (!t.parti) return;
    z.appendChild(el('h2', { texte: 'Qui répond ?' }));
    z.appendChild(el('p', { class: 'doux', texte: r.renseignes ? r.taux + ' % des personnes renseignées ont répondu.' : 'Rien n\'est encore renseigné : indiquez qui a répondu pour voir les statistiques.' }));
    z.appendChild(el('div', { class: 'kpis' }, [UI.kpi('Ont répondu', String(t.oui), '', 'sur ' + r.renseignes + ' renseignés'), UI.kpi('Sans réponse', String(t.non), '', 'aucune réponse reçue'), UI.kpi('À renseigner', String(t.inconnu), '', 'ni oui, ni non')]));
    if (t.inconnu) z.appendChild(el('p', { class: 'doux petit', texte: 'Un message dont le retour est « à renseigner » ne compte ni comme réponse ni comme silence.' }));

    var perm = j(P.etat(), {});
    var rang = el('div', { class: 'rang' }, [UI.bouton('Renseigner qui a répondu', 'principal grandit', function () { choisirCampagneRetours(detail); })]);
    if (perm.lectureSms) {
      rang.appendChild(UI.bouton('Chercher les réponses SMS', 'grandit', function () {
        var v = j(P.verifierRetours(), { ok: false }); derniereDetection = Date.now();
        UI.toast(v.ok ? (v.oui ? v.oui + ' réponse' + (v.oui > 1 ? 's' : '') + ' trouvée' + (v.oui > 1 ? 's' : '') + '.' : 'Aucune nouvelle réponse trouvée.') : 'Lecture impossible : autorisation refusée.'); App.vue(); }));
    } else {
      rang.appendChild(UI.bouton('Détecter les réponses SMS', 'grandit', function () {
        UI.confirmer('Repérer les réponses automatiquement ?', 'L\'appli lira, dans vos SMS reçus, seulement l\'expéditeur et la date (jamais le texte) pour savoir qui a répondu. Rien ne quitte le téléphone. Android va vous demander l\'autorisation « SMS ». C\'est facultatif : vous pouvez aussi tout noter à la main.', 'Continuer', function () { P.demanderLectureSms(); });
      }));
    }
    z.appendChild(rang);

    carteContacts('Répondent', 'Plus de la moitié de leurs messages ont une réponse.', r.repondent, z);
    carteContacts('Répondent parfois', 'La moitié ou moins de leurs messages ont une réponse.', r.parfois, z);
    if (r.silencieux.length) {
      var c = el('div', { class: 'carte' }, [el('h3', { texte: 'Ne répondent pas (' + r.silencieux.length + ')' }), el('p', { class: 'doux petit', texte: 'Aucune réponse à leurs messages. Un silence n\'est pas forcément un refus.' })]);
      r.silencieux.slice(0, 8).forEach(function (x) {
        c.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: x.nom || L.joli(x.numero) }), el('div', { class: 'sous', texte: '0 réponse sur ' + x.non + ' message' + (x.non > 1 ? 's' : '') + (x.inconnu ? ' · ' + x.inconnu + ' à renseigner' : '') })]), el('strong', { texte: '0 %' })]));
      });
      if (r.silencieux.length > 8) c.appendChild(el('p', { class: 'doux petit', texte: '… et ' + (r.silencieux.length - 8) + ' autre' + (r.silencieux.length - 8 > 1 ? 's' : '') + '.' }));
      z.appendChild(c);
    }
    if (r.parListe.length) {
      var c5 = el('div', { class: 'carte' }, [el('h3', { texte: 'Réponses par liste' })]);
      r.parListe.slice(0, 8).forEach(function (l) {
        c5.appendChild(el('div', { class: 'ligne' }, [el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: l.liste }), el('div', { class: 'sous', texte: l.oui + ' réponse' + (l.oui > 1 ? 's' : '') + ' sur ' + (l.oui + l.non) + ' renseignés' })]), el('strong', { texte: l.taux + ' %' })]));
      });
      z.appendChild(c5);
    }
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
        if (e.etat === 'envoye' || e.etat === 'livre') corps.push(boutonsRetour(e, function () { derniere = ''; dessiner(); }));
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
      var canal = c.canal || 'whatsapp', nomCanal = NOMS_CANAL[canal] || canal, pieces = c.pieces || [];
      var reste = c.envois.filter(function (e) { return e.etat === 'attente'; });
      var faits = c.envois.filter(function (e) { return e.etat === 'envoye'; }).length, passes = c.envois.filter(function (e) { return e.etat === 'annule'; }).length;
      var total = c.envois.length, pct = total ? Math.round((faits + passes) * 100 / total) : 100;
      z.appendChild(el('h3', { texte: c.titre }));
      z.appendChild(el('p', { class: 'doux', role: 'status', texte: reste.length ? faits + passes + ' sur ' + total + ' traités' : 'Terminé' }));
      z.appendChild(el('div', { class: 'barre', 'aria-hidden': 'true' }, [el('i', { style: 'width:' + pct + '%' })]));
      if (!reste.length) {
        z.appendChild(UI.vide('🎉', 'File terminée', faits + ' envoyé' + (faits > 1 ? 's' : '') + ' · ' + passes + ' passé' + (passes > 1 ? 's' : '') + '.', [UI.bouton('Noter qui a répondu', 'principal', function () { f.fermer(); feuilleRetours(id, App.vue); }), UI.bouton('Fermer', '', function () { f.fermer(); })]));
        return;
      }
      var e = reste[0];
      var carte = el('div', { class: 'carte assiste' }, [el('div', { class: 'revue-avatar', 'aria-hidden': 'true', texte: String(e.nom || '?').charAt(0).toUpperCase() }), el('div', { class: 'revue-nom', texte: e.nom }),
        el('div', { class: 'sous centre', texte: canal === 'email' ? e.numero : (canal === 'partage' ? 'Vous choisirez la personne dans le menu de partage' : L.joli(e.numero)) }),
        el('div', { class: 'apercu-texte', texte: e.texte }), pieces.length ? App.modules.Pieces.resume(pieces) : null]);
      z.appendChild(carte);
      z.appendChild(el('p', { class: 'doux petit', texte: 'Touchez « Ouvrir ' + nomCanal + ' », envoyez le message, puis revenez ici et touchez « C\'est envoyé ».'
        + (pieces.length ? ' Le texte est aussi copié : si ' + nomCanal + ' n\'affiche que le fichier, collez-le.' + (canal === 'whatsapp' ? ' Vérifiez le nom de la personne avant d\'envoyer.' : '') : '') }));
      var ouvert = !!ouvertes[e.id];
      pied.appendChild(el('div', { class: 'rang' }, [
        UI.bouton('Ouvrir ' + nomCanal, ouvert ? 'grandit' : 'principal grandit', function () {
          var r;
          if (pieces.length) { P.copier(e.texte); r = j(P.ouvrirCanalPieces(canal, e.numero, e.texte, e.objet || c.titre || '', JSON.stringify(pieces.map(function (x) { return x.id; }))), { ok: false }); }
          else r = j(P.ouvrirCanal(canal, e.numero, e.texte, e.objet || c.titre || ''), { ok: false });
          if (!r.ok) { UI.info('Impossible d\'ouvrir ' + nomCanal, r.raison === 'fichier' ? 'Une pièce jointe n\'est plus sur le téléphone. Refaites l\'envoi avec le fichier.' : r.raison === 'absent' ? nomCanal + ' ne semble pas installé.' : 'L\'application n\'a pas pu être ouverte. Vous pouvez copier le texte et l\'envoyer à la main.'); return; }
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
