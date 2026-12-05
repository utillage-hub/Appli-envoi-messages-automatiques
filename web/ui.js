/* Petits outils d'écran partagés : éléments, fenêtres, menus ⋮, messages brefs, appui long pour déplacer.
   Écrit pour d'anciens navigateurs (Chrome 78) : pas de ?. ni ??, pas de gap en flex. */
(function (racine) {
  'use strict';
  var UI = {};

  UI.j = function (txt, defaut) { try { var v = JSON.parse(txt); return v === null || v === undefined ? defaut : v; } catch (e) { return defaut; } };
  UI.el = function (tag, attrs, enfants) {
    var n = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
      if (k === 'class') n.className = attrs[k];
      else if (k === 'texte') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] === true) n.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    (enfants || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  };
  UI.vider = function (n) { while (n.firstChild) n.removeChild(n.firstChild); return n; };
  UI.$ = function (id) { return document.getElementById(id); };
  UI.pluriel = function (n, un, plusieurs) { return n + ' ' + (n > 1 ? plusieurs : un); };
  var el = UI.el, vider = UI.vider;

  // ------------------------------------------------------------ réglages (pont)
  UI.reglage = function (cle) { try { return racine.NBEnvoi.reglage(cle) || ''; } catch (e) { return ''; } };
  UI.regler = function (cle, v) { try { racine.NBEnvoi.regler(cle, v); } catch (e) { /* ignoré */ } };
  UI.reglageJson = function (cle, defaut) { return UI.j(UI.reglage(cle), defaut); };
  UI.reglerJson = function (cle, v) { UI.regler(cle, JSON.stringify(v)); };

  // ------------------------------------------------------------ dates
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  UI.heure = function (d) { return deux(d.getHours()) + ' h ' + deux(d.getMinutes()); };
  UI.dateLongue = function (d) { return JOURS[d.getDay()] + ' ' + d.getDate() + (d.getDate() === 1 ? 'er' : '') + ' ' + MOIS[d.getMonth()]; };
  UI.dateCourte = function (d) { return deux(d.getDate()) + '/' + deux(d.getMonth() + 1) + '/' + d.getFullYear(); };
  /** « demain à 08 h 00 », « lundi 12 janvier à 14 h 30 » */
  UI.quand = function (ms, maintenant) {
    var d = new Date(ms), n = maintenant || new Date();
    var j0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()), j1 = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var ecart = Math.round((j1 - j0) / 86400000);
    var jour = ecart === 0 ? 'aujourd\'hui' : ecart === 1 ? 'demain' : ecart === -1 ? 'hier' : UI.dateLongue(d) + (d.getFullYear() !== n.getFullYear() ? ' ' + d.getFullYear() : '');
    return jour + ' à ' + UI.heure(d);
  };
  /** Valeur pour <input type="datetime-local"> (heure locale, sans secondes). */
  UI.versChampDate = function (ms) { var d = new Date(ms); return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()) + 'T' + deux(d.getHours()) + ':' + deux(d.getMinutes()); };
  UI.depuisChampDate = function (v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(v || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null;
  };
  /** Prochain créneau rond : dans une heure, minutes à 0. */
  UI.creneauProche = function () { var d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0); return d.getTime(); };

  // ------------------------------------------------------------ éléments récurrents
  UI.puce = function (classe, symbole, texte) { return el('span', { class: 'puce ' + classe }, [el('span', { class: 'sym', 'aria-hidden': 'true', texte: symbole }), texte]); };
  UI.kpi = function (lib, val, unite, note) {
    return el('div', { class: 'kpi' }, [el('div', { class: 'lib', texte: lib }), el('div', { class: 'val' }, [val, unite ? el('small', { texte: ' ' + unite }) : null]),
      note ? el('div', { class: 'note', texte: note }) : null]);
  };
  UI.vide = function (ico, titre, texte, boutons) {
    return el('div', { class: 'vide' }, [el('div', { class: 'gros', 'aria-hidden': 'true', texte: ico }), el('p', { class: 'vide-titre', texte: titre }),
      texte ? el('p', { class: 'petit', texte: texte }) : null, boutons && boutons.length ? el('div', { class: 'rang centre' }, boutons) : null]);
  };
  UI.bouton = function (texte, classe, action, extra) {
    var a = { class: 'bouton' + (classe ? ' ' + classe : ''), texte: texte, onclick: action };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) a[k] = extra[k];
    return el('button', a);
  };
  /** Bouton ⋮ (menu d'actions d'un élément). */
  UI.boutonMenu = function (libelle, items) {
    return el('button', { class: 'bouton rond', 'aria-label': libelle, 'aria-haspopup': 'true', texte: '⋮', onclick: function (e) { e.stopPropagation(); UI.menu(libelle, items()); } });
  };
  /** Case à cocher large avec libellé. */
  UI.coche = function (libelle, coche, quand) {
    var c = el('input', { type: 'checkbox', class: 'coche', 'aria-label': libelle });
    c.checked = !!coche;
    if (quand) c.addEventListener('change', function () { quand(c.checked); });
    return c;
  };

  // ------------------------------------------------------------ fenêtres : pile commune
  var pile = []; // éléments { type, ferme, noeud }
  UI.pile = pile;
  UI.fenetresOuvertes = function () { return pile.length; };
  function retirerDerniere() { var d = pile.pop(); if (d && d.noeud && d.noeud.parentNode) d.noeud.parentNode.removeChild(d.noeud); if (d && d.ferme) d.ferme(); }

  /** Feuille plein écran. construire(corps, pied, feuille). Retourne {corps, pied, fermer}. */
  UI.feuille = function (titre, construire, ferme, actionsEntete) {
    var corps = el('div', { class: 'feuille-corps', tabindex: '-1' }), pied = el('div', { class: 'feuille-pied' });
    var entete = el('div', { class: 'feuille-entete' }, [el('button', { class: 'bouton rond', 'aria-label': 'Retour', texte: '←', onclick: function () { fermerCette(); } }), el('h2', { texte: titre })]);
    (actionsEntete || []).forEach(function (a) { entete.appendChild(a); });
    var c = el('div', { class: 'calque', role: 'dialog', 'aria-modal': 'true', 'aria-label': titre }, [entete, corps, pied]);
    document.body.appendChild(c);
    var entree = { type: 'feuille', ferme: ferme, noeud: c };
    pile.push(entree);
    function fermerCette() {
      var i = pile.indexOf(entree);
      if (i < 0) return;
      // ferme aussi ce qui est au-dessus
      while (pile.length > i) retirerDerniere();
    }
    var f = { corps: corps, pied: pied, fermer: fermerCette, noeud: c, titre: entete.querySelector('h2') };
    if (construire) construire(corps, pied, f);
    try { corps.focus(); } catch (e) { /* ignoré */ }
    return f;
  };

  UI.dialogue = function (titre, texte, boutons, opts) {
    var zone = el('div', { class: 'rang fin' });
    var boite = el('div', { class: 'boite', role: 'dialog', 'aria-modal': 'true', 'aria-label': titre }, [el('h2', { texte: titre }),
      typeof texte === 'string' ? el('p', { texte: texte }) : texte, zone]);
    var sup = el('div', { class: 'calque dialogue' }, [boite]);
    document.body.appendChild(sup);
    var entree = { type: 'dialogue', noeud: sup, ferme: opts && opts.ferme };
    pile.push(entree);
    function clore() { var i = pile.indexOf(entree); if (i < 0) return; while (pile.length > i) retirerDerniere(); }
    (boutons || []).forEach(function (b) {
      zone.appendChild(el('button', { class: 'bouton ' + (b.style || ''), texte: b.texte, onclick: function () { clore(); if (b.action) b.action(); } }));
    });
    sup.addEventListener('click', function (e) { if (e.target === sup) clore(); });
    return { fermer: clore, boite: boite };
  };
  UI.confirmer = function (titre, texte, bouton, action, danger) {
    UI.dialogue(titre, texte, [{ texte: 'Annuler' }, { texte: bouton, style: danger ? 'danger' : 'principal', action: action }]);
  };
  UI.info = function (titre, texte) { UI.dialogue(titre, texte, [{ texte: 'OK', style: 'principal' }]); };

  /** Menu d'actions (feuille du bas). items : [{texte, ico, action, danger, desactive, separateur}] */
  UI.menu = function (titre, items) {
    var t = UI.$('toast'); if (t) t.hidden = true;
    var liste = el('div', { class: 'menu-liste', role: 'menu' });
    var sup = el('div', { class: 'calque dialogue bas' }, [el('div', { class: 'menu-feuille' }, [el('div', { class: 'menu-titre', texte: titre }), liste])]);
    document.body.appendChild(sup);
    var entree = { type: 'menu', noeud: sup };
    pile.push(entree);
    function clore() { var i = pile.indexOf(entree); if (i < 0) return; while (pile.length > i) retirerDerniere(); }
    items.forEach(function (it) {
      if (!it) return;
      if (it.separateur) { liste.appendChild(el('div', { class: 'menu-sep', role: 'separator' })); return; }
      liste.appendChild(el('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), role: 'menuitem', disabled: !!it.desactive,
        onclick: function () { clore(); if (it.action) it.action(); } },
        [el('span', { class: 'menu-ico', 'aria-hidden': 'true', texte: it.ico || '' }), el('span', { class: 'menu-texte', texte: it.texte })]));
    });
    sup.addEventListener('click', function (e) { if (e.target === sup) clore(); });
    return { fermer: clore };
  };

  /** Bouton Retour d'Android : ferme la fenêtre du dessus. Retourne true si consommé. */
  UI.retour = function () {
    if (!pile.length) return false;
    retirerDerniere();
    return true;
  };

  // ------------------------------------------------------------ message bref (avec annulation possible)
  var minuteurToast = null;
  UI.toast = function (texte, actionTexte, action) {
    var z = UI.$('toast');
    if (!z) { z = el('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(z); }
    vider(z); z.hidden = false;
    z.appendChild(el('span', { class: 'toast-texte', texte: texte }));
    if (actionTexte) z.appendChild(el('button', { class: 'toast-bouton', texte: actionTexte, onclick: function () { z.hidden = true; if (action) action(); } }));
    clearTimeout(minuteurToast);
    minuteurToast = setTimeout(function () { z.hidden = true; }, actionTexte ? 6000 : 2800);
  };

  // ------------------------------------------------------------ copier dans le presse-papiers
  UI.copier = function (texte, apres) {
    try { if (racine.NBEnvoi && racine.NBEnvoi.copier) { racine.NBEnvoi.copier(texte); if (apres) apres(true); return; } } catch (e) { /* repli ci-dessous */ }
    try {
      var t = el('textarea', { style: 'position:fixed;top:0;left:0;opacity:0' }); t.value = texte; document.body.appendChild(t); t.select();
      var ok = document.execCommand('copy'); document.body.removeChild(t); if (apres) apres(ok);
    } catch (e2) { if (apres) apres(false); }
  };

  // ------------------------------------------------------------ appui long pour déplacer
  UI.deplacable = function (cont, sel, horizontal, apres) {
    var minuteur = null, actif = null, x0 = 0, y0 = 0, enDeplacement = false;
    function items() { return Array.prototype.slice.call(cont.querySelectorAll(sel)); }
    function debut(cible, x, y) {
      annuler(); x0 = x; y0 = y;
      minuteur = setTimeout(function () {
        actif = cible; enDeplacement = true; actif.classList.add('deplace');
        try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) { /* ignoré */ }
      }, 450);
    }
    function annuler() { if (minuteur) { clearTimeout(minuteur); minuteur = null; } }
    function bouge(x, y, evt) {
      if (!enDeplacement) { if (Math.abs(x - x0) > 10 || Math.abs(y - y0) > 10) annuler(); return; }
      if (evt && evt.cancelable) evt.preventDefault();
      var sous = document.elementFromPoint(x, y);
      var autre = sous && sous.closest ? sous.closest(sel) : null;
      if (!autre || autre === actif || autre.parentNode !== cont) return;
      var r = autre.getBoundingClientRect();
      var apresMoitie = horizontal ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
      cont.insertBefore(actif, apresMoitie ? autre.nextSibling : autre);
    }
    function fin() {
      annuler();
      if (enDeplacement && actif) {
        actif.classList.remove('deplace');
        var ordre = items().map(function (n) { return n.getAttribute('data-id'); });
        enDeplacement = false; actif = null;
        apres(ordre);
        cont.setAttribute('data-bloque', '1');
        setTimeout(function () { cont.removeAttribute('data-bloque'); }, 350);
      }
    }
    cont.addEventListener('touchstart', function (e) { var c = e.target.closest ? e.target.closest(sel) : null; if (c && c.parentNode === cont) debut(c, e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
    cont.addEventListener('touchmove', function (e) { bouge(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false });
    cont.addEventListener('touchend', fin); cont.addEventListener('touchcancel', fin);
    cont.addEventListener('mousedown', function (e) { var c = e.target.closest ? e.target.closest(sel) : null; if (c && c.parentNode === cont) debut(c, e.clientX, e.clientY); });
    var mv = function (e) { if (minuteur || enDeplacement) bouge(e.clientX, e.clientY, e); };
    var up = function () { if (minuteur || enDeplacement) fin(); };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    return function () { annuler(); document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
  };
  UI.clicBloque = function (n) { var c = n; while (c) { if (c.getAttribute && c.getAttribute('data-bloque')) return true; c = c.parentNode; } return false; };

  racine.UI = UI;
})(window);
