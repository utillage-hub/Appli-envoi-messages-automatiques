/* Pièces jointes : choix, vignettes, limites par canal. Le fichier est copié par Android dans l'appli ; on n'en garde ici
   que la description {id, nom, mime, taille}. Les SMS n'acceptent que du texte : les pièces sont gardées, mais ignorées. Chrome 78. */
(function (racine) {
  'use strict';
  var App = racine.App, UI = App.UI, E = App.E, P = App.P;
  var el = UI.el, pluriel = UI.pluriel;
  var MAX = 5, MO = 1048576;
  // Taille totale au-delà de laquelle beaucoup de messageries refusent ou réduisent le fichier.
  var ALERTE = { email: [20, 'Beaucoup de messageries refusent un e-mail de plus de 20 Mo.'], whatsapp: [60, 'WhatsApp peut refuser ou réduire un fichier aussi lourd.'], partage: [60, 'L\'appli choisie peut refuser un fichier aussi lourd.'] };
  var ERREURS = { taille: 'dépasse 64 Mo', vide: 'est vide', lecture: 'n\'a pas pu être lu', ecriture: 'n\'a pas pu être copié (mémoire du téléphone pleine ?)' };

  function poids(o) { return o >= MO ? String(Math.round(o / MO * 10) / 10).replace('.', ',') + ' Mo' : Math.max(1, Math.round(o / 1024)) + ' Ko'; }
  function total(l) { return l.reduce(function (s, p) { return s + (p.taille || 0); }, 0); }
  function genre(p) {
    var m = p.mime || '';
    return m.indexOf('image/') === 0 ? ['🖼️', 'Image'] : m === 'application/pdf' ? ['📄', 'PDF'] : m.indexOf('video/') === 0 ? ['🎬', 'Vidéo'] : m.indexOf('audio/') === 0 ? ['🎵', 'Son'] : ['📎', 'Fichier'];
  }
  function vignette(p) {
    var src = ''; if ((p.mime || '').indexOf('image/') === 0) { try { src = P.apercuPiece(p.id) || ''; } catch (e) { src = ''; } }
    return src ? el('img', { class: 'pj-img', src: src, alt: '' }) : el('span', { class: 'pj-img pj-ico', 'aria-hidden': 'true', texte: genre(p)[0] });
  }
  function ligne(p, action) {
    return el('div', { class: 'pj' }, [vignette(p), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: p.nom }), el('div', { class: 'sous', texte: genre(p)[1] + ' · ' + poids(p.taille || 0) })]), action || null]);
  }

  racine.auPieces = function (r) {
    var b = E.brouillon, ajout = (r && r.pieces) || [], place = MAX - b.pieces.length;
    b.pieces = b.pieces.concat(ajout.slice(0, place));
    if (ajout.length) App.sauverBrouillon();
    var soucis = ((r && r.erreurs) || []).map(function (x) { return '« ' + x.nom + ' » ' + (ERREURS[x.erreur] || ERREURS.lecture) + '.'; });
    if (ajout.length > place) soucis.push('Cinq fichiers au plus par envoi : les suivants n\'ont pas été ajoutés.');
    if (ajout.length) App.vue();
    if (soucis.length) UI.info('Fichier non ajouté', soucis.join(' '));   // après l'écran, pour rester au-dessus
  };

  /** Bloc « Pièces jointes » de l'écran Envoyer. */
  function zone(b, canal) {
    var sms = canal.id === 'sms', l = b.pieces;
    var c = el('div', { class: 'carte pieces' }, [el('div', { class: 'nom', texte: '📎 Pièces jointes' })]);
    if (sms) {
      c.appendChild(el('p', { class: 'sous', texte: l.length
        ? '⚠ Un SMS ne transporte que du texte : ' + pluriel(l.length, 'ce fichier ne partira pas', 'ces fichiers ne partiront pas') + '. Choisissez WhatsApp, e-mail ou Partager plus bas.'
        : 'Pour joindre une image ou un document, choisissez WhatsApp, e-mail ou Partager plus bas. Un SMS ne transporte que du texte.' }));
      if (!l.length) return c;
    }
    l.forEach(function (p) {
      c.appendChild(ligne(p, UI.bouton('Retirer', '', function () {
        b.pieces = b.pieces.filter(function (x) { return x.id !== p.id; }); App.sauverBrouillon(); try { P.purgerPieces(); } catch (e) { /* ignoré */ } App.vue();
      }, { 'aria-label': 'Retirer ' + p.nom })));
    });
    if (!sms) {
      var a = ALERTE[canal.id];
      if (a && total(l) > a[0] * MO) c.appendChild(el('p', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ ' + poids(total(l)) + ' au total. ' + a[1] }));
      c.appendChild(el('div', { class: 'rang' }, [UI.bouton(l.length ? 'Ajouter un autre fichier' : 'Joindre une image ou un document', '', function () { P.choisirPieces(); }, { disabled: l.length >= MAX })]));
      c.appendChild(el('p', { class: 'doux petit', texte: l.length >= MAX ? 'Cinq fichiers, c\'est le maximum.' : 'Les mêmes fichiers partent à tout le monde. Vous touchez Envoyer pour chaque personne.' }));
    }
    return c;
  }
  function resume(l) { return el('div', { class: 'pieces' }, l.map(function (p) { return ligne(p); })); }

  App.modules.Pieces = { zone: zone, resume: resume, poids: poids };
})(window);
