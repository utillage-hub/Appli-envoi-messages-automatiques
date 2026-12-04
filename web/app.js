/* Écran de l'appli « Envoi de messages ». Écrit pour d'anciens navigateurs (Chrome 78). */
(function () {
  'use strict';
  var P = window.NBEnvoi;            // pont Android
  var L = window.Logique;            // logique pure
  var PAYS = '33';

  // ------------------------------------------------------------ petits outils
  function j(txt, defaut) { try { var v = JSON.parse(txt); return v === null ? defaut : v; } catch (e) { return defaut; } }
  function el(tag, attrs, enfants) {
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
  }
  function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function $(id) { return document.getElementById(id); }
  function pluriel(n, un, plusieurs) { return n + ' ' + (n > 1 ? plusieurs : un); }
  function reglage(cle) { try { return P.reglage(cle) || ''; } catch (e) { return ''; } }
  function regler(cle, v) { try { P.regler(cle, v); } catch (e) { /* ignoré */ } }

  // ------------------------------------------------------------ état
  var E = {
    perm: {}, aDemande: false, contacts: [], listes: [], sims: [],
    onglet: 'listes',
    brouillon: { listes: [], defaut: 'Bonne année {Prénom} !', parListe: {}, exclus: {}, essai: '', delai: 4, sim: -1 },
    suivi: null // identifiant de la campagne ouverte
  };
  function sauverBrouillon() { regler('brouillon', JSON.stringify(E.brouillon)); }
  function chargerBrouillon() {
    var b = j(reglage('brouillon'), null);
    if (b && typeof b === 'object') for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) E.brouillon[k] = b[k];
  }

  // ------------------------------------------------------------ appui long pour déplacer
  /**
   * Rend les enfants de `cont` (sélecteur `sel`) déplaçables par appui long.
   * `apres` reçoit la liste des data-id dans le nouvel ordre. Tactile et souris.
   */
  function deplacable(cont, sel, horizontal, apres) {
    var minuteur = null, actif = null, x0 = 0, y0 = 0, enDeplacement = false;
    function items() { return Array.prototype.slice.call(cont.querySelectorAll(sel)); }
    function debut(cible, x, y) {
      annuler();
      x0 = x; y0 = y;
      minuteur = setTimeout(function () {
        actif = cible; enDeplacement = true; actif.classList.add('deplace');
        try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) { /* ignoré */ }
      }, 450);
    }
    function annuler() { if (minuteur) { clearTimeout(minuteur); minuteur = null; } }
    function bouge(x, y, evt) {
      if (!enDeplacement) {
        if (Math.abs(x - x0) > 10 || Math.abs(y - y0) > 10) annuler();
        return;
      }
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
        // le clic qui suit le relâchement ne doit pas ouvrir l'élément
        cont.setAttribute('data-bloque', '1');
        setTimeout(function () { cont.removeAttribute('data-bloque'); }, 350);
      }
    }
    cont.addEventListener('touchstart', function (e) {
      var c = e.target.closest ? e.target.closest(sel) : null;
      if (c && c.parentNode === cont) debut(c, e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    cont.addEventListener('touchmove', function (e) { bouge(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false });
    cont.addEventListener('touchend', fin);
    cont.addEventListener('touchcancel', fin);
    cont.addEventListener('mousedown', function (e) {
      var c = e.target.closest ? e.target.closest(sel) : null;
      if (c && c.parentNode === cont) debut(c, e.clientX, e.clientY);
    });
    var mv = function (e) { if (minuteur || enDeplacement) bouge(e.clientX, e.clientY, e); };
    var up = function () { if (minuteur || enDeplacement) fin(); };
    document.addEventListener('mousemove', mv);
    document.addEventListener('mouseup', up);
    return function () { annuler(); document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
  }
  var nettoyages = []; // écouteurs à retirer quand l'écran est redessiné
  function deplacableVue(cont, sel, horizontal, apres) { nettoyages.push(deplacable(cont, sel, horizontal, apres)); }
  function clicBloque(n) { var c = n; while (c) { if (c.getAttribute && c.getAttribute('data-bloque')) return true; c = c.parentNode; } return false; }

  // ------------------------------------------------------------ fenêtres
  var pile = []; // fenêtres ouvertes (la dernière est au-dessus)
  function calque() { return $('calque'); }
  function ouvrirFeuille(titre, construire, ferme) {
    var c = calque();
    vider(c); c.className = 'calque'; c.hidden = false;
    var corps = el('div', { class: 'feuille-corps' }), pied = el('div', { class: 'feuille-pied' });
    var retour = el('button', { class: 'bouton', 'aria-label': 'Retour', texte: '←', onclick: fermerFeuille });
    c.appendChild(el('div', { class: 'feuille-entete' }, [retour, el('h2', { texte: titre })]));
    c.appendChild(corps); c.appendChild(pied);
    pile.push({ type: 'feuille', ferme: ferme });
    construire(corps, pied);
    corps.focus();
    return { corps: corps, pied: pied };
  }
  function fermerFeuille() {
    var f = pile.pop();
    calque().hidden = true; vider(calque());
    if (f && f.ferme) f.ferme();
  }
  function dialogue(titre, texte, boutons) {
    var zone = el('div', { class: 'rang' });
    var boite = el('div', { class: 'boite', role: 'dialog', 'aria-modal': 'true' }, [el('h2', { texte: titre }),
      typeof texte === 'string' ? el('p', { texte: texte }) : texte, zone]);
    var superposition = el('div', { class: 'calque dialogue' }, [boite]);
    superposition.style.zIndex = 30;
    document.body.appendChild(superposition);
    pile.push({ type: 'dialogue', ferme: function () { if (superposition.parentNode) superposition.parentNode.removeChild(superposition); } });
    function clore() { var d = pile[pile.length - 1]; if (d && d.type === 'dialogue') { pile.pop(); d.ferme(); } }
    boutons.forEach(function (b) {
      zone.appendChild(el('button', { class: 'bouton ' + (b.style || ''), texte: b.texte, onclick: function () { clore(); if (b.action) b.action(); } }));
    });
    superposition.addEventListener('click', function (e) { if (e.target === superposition) clore(); });
  }
  function confirmer(titre, texte, bouton, action, danger) {
    dialogue(titre, texte, [{ texte: 'Annuler' }, { texte: bouton, style: danger ? 'danger' : 'principal', action: action }]);
  }
  function info(titre, texte) { dialogue(titre, texte, [{ texte: 'OK', style: 'principal' }]); }

  // Bouton Retour d'Android : ferme d'abord la fenêtre du dessus, puis revient à la première section
  window.auRetour = function () {
    if (pile.length) {
      var d = pile[pile.length - 1];
      if (d.type === 'dialogue') { pile.pop(); d.ferme(); } else fermerFeuille();
      return true;
    }
    if (E.onglet !== 'listes') { aller('listes'); return true; }
    return false;
  };

  // ------------------------------------------------------------ autorisations
  function majPermissions() { E.perm = j(P.etat(), {}); }
  window.auPermissions = function () { majPermissions(); alertes(); vue(); };
  window.auRetourAppli = function () { majPermissions(); alertes(); };

  function alertes() {
    var z = vider($('alertes'));
    var p = E.perm;
    if (p.telephonie === false) {
      z.appendChild(el('div', { class: 'bandeau' }, [el('strong', { texte: 'Pas de téléphonie sur cet appareil' }),
        el('p', { class: 'petit', texte: 'Cet appareil ne peut pas envoyer de SMS. Les listes restent utilisables.' })]));
    }
    if (!p.contacts || !p.sms) {
      var b = el('div', { class: 'bandeau', role: 'alert' }, [
        el('strong', { texte: 'Autorisations nécessaires' }),
        el('p', { class: 'petit', texte: (!p.contacts ? 'Lire vos contacts pour composer les listes. ' : '') +
          (!p.sms ? 'Envoyer des SMS à votre place, un par contact.' : '') }),
        el('div', { class: 'rang' }, [el('button', { class: 'bouton principal', texte: 'Autoriser',
          onclick: function () { E.aDemande = true; P.demander(); } })])]);
      if (E.aDemande && !p.sms) {
        b.appendChild(el('p', { class: 'petit', texte: 'Si « SMS » reste grisé (Android 15 et plus, appli installée depuis un fichier) : ' +
          'ouvrez la fiche de l\'appli, menu ⋮ en haut à droite, « Autoriser les paramètres restreints », puis Autorisations › SMS.' }));
        b.appendChild(el('div', { class: 'rang' }, [el('button', { class: 'bouton', texte: 'Ouvrir la fiche de l\'appli', onclick: function () { P.ouvrirReglages(); } })]));
      }
      z.appendChild(b);
    }
  }

  // ------------------------------------------------------------ onglets
  var ONGLETS = [
    { id: 'listes', nom: 'Listes', ico: '👥' },
    { id: 'message', nom: 'Message', ico: '✉️' },
    { id: 'envoi', nom: 'Envoi', ico: '🚀' },
    { id: 'historique', nom: 'Suivi', ico: '📋' }
  ];
  function ordreOnglets() {
    var ordre = j(reglage('ordre-onglets'), []);
    var res = [];
    ordre.forEach(function (id) { ONGLETS.forEach(function (o) { if (o.id === id && res.indexOf(o) < 0) res.push(o); }); });
    ONGLETS.forEach(function (o) { if (res.indexOf(o) < 0) res.push(o); });
    return res;
  }
  function dessinerOnglets() {
    var nav = vider($('onglets'));
    ordreOnglets().forEach(function (o) {
      nav.appendChild(el('button', { class: 'onglet', 'data-id': o.id, 'aria-current': E.onglet === o.id ? 'page' : null,
        onclick: function (e) { if (!clicBloque(e.target)) aller(o.id); } },
        [el('span', { class: 'ico', 'aria-hidden': 'true', texte: o.ico }), o.nom]));
    });
  }
  function aller(id) { E.onglet = id; dessinerOnglets(); vue(); $('vue').scrollTop = 0; }

  // ------------------------------------------------------------ données
  function chargerContacts() { E.contacts = j(P.contacts(), []); }
  function chargerListes() { E.listes = j(P.listes(), []); }
  function chargerSims() { E.sims = j(P.sims(), []); }
  function resume() {
    var n = 0; E.listes.forEach(function (l) { n += l.n; });
    $('resume').textContent = E.listes.length ? pluriel(E.listes.length, 'liste', 'listes') + ' · ' + pluriel(n, 'contact', 'contacts') : 'Un message, toute une liste de contacts.';
  }
  function nomListe(id) { var r = ''; E.listes.forEach(function (l) { if (String(l.id) === String(id)) r = l.nom; }); return r; }

  // ------------------------------------------------------------ vue : listes
  function vueListes(z) {
    z.appendChild(el('div', { class: 'rang' }, [el('button', { class: 'bouton principal grandit', texte: '+ Nouvelle liste', onclick: function () { editerListe(null); } })]));
    if (!E.listes.length) {
      z.appendChild(el('div', { class: 'vide' }, [el('div', { class: 'gros', 'aria-hidden': 'true', texte: '👥' }),
        el('p', { texte: 'Aucune liste pour l\'instant.' }),
        el('p', { class: 'petit', texte: 'Créez par exemple « Famille » ou « Clients », sans limite de taille : 10 contacts ou 300, c\'est pareil.' })]));
      return;
    }
    z.appendChild(el('p', { class: 'doux petit', texte: 'Appui long sur une liste pour la déplacer.' }));
    var cont = el('div', { id: 'cartes-listes' });
    E.listes.forEach(function (l) {
      cont.appendChild(el('div', { class: 'carte cliquable', 'data-id': l.id, role: 'button', tabindex: '0',
        onclick: function (e) { if (!clicBloque(e.target)) editerListe(l.id); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editerListe(l.id); } } },
        [el('div', { class: 'rang' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', texte: l.nom, style: 'font-weight:700' }),
          el('div', { class: 'doux petit', texte: pluriel(l.n, 'contact', 'contacts') })]), el('span', { 'aria-hidden': 'true', texte: '›' })])]));
    });
    z.appendChild(cont);
    deplacableVue(cont, '.carte', false, function (ordre) { P.ordreListes(JSON.stringify(ordre.map(Number))); chargerListes(); });
  }

  function editerListe(id) {
    if (!E.perm.contacts) { info('Autorisation nécessaire', 'Autorisez la lecture des contacts pour composer une liste.'); return; }
    if (!E.contacts.length) chargerContacts();
    var existante = id == null ? null : j(P.liste(id), null);
    var choisis = {}; // clé = id du contact -> numéro choisi
    var horsRepertoire = [];
    if (existante) {
      var connus = {}; E.contacts.forEach(function (c) { connus[c.id] = true; });
      existante.membres.forEach(function (m) { if (connus[m.id]) choisis[m.id] = m.numero; else horsRepertoire.push(m); });
    }
    var nomChamp, recherche = '';
    ouvrirFeuille(existante ? 'Modifier la liste' : 'Nouvelle liste', function (corps, pied) {
      nomChamp = el('input', { type: 'text', value: existante ? existante.nom : '', placeholder: 'Ex. Famille', autocomplete: 'off' });
      corps.appendChild(el('label', { class: 'champ' }, ['Nom de la liste', nomChamp]));
      var champRech = el('input', { type: 'search', placeholder: 'Chercher un contact', 'aria-label': 'Chercher un contact', autocomplete: 'off' });
      var compteur = el('p', { class: 'compteur doux' });
      var zoneListe = el('div');
      var visibles = [];
      function dessiner() {
        vider(zoneListe);
        var q = L.simplifier(recherche).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
        visibles = E.contacts.filter(function (c) {
          return !q || (c.nom || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').indexOf(q) >= 0;
        });
        visibles.forEach(function (c) {
          var coche = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Choisir ' + c.nom });
          coche.checked = choisis[c.id] !== undefined;
          var numero = numeroParDefaut(c, choisis[c.id]);
          var sous = el('div', { class: 'sous', texte: numero });
          var rang = el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [coche]),
            el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: c.nom || '(sans nom)' }), sous])]);
          if (c.numeros.length > 1) {
            var sel = el('select', { 'aria-label': 'Numéro de ' + c.nom, onclick: function (e) { e.stopPropagation(); } });
            c.numeros.forEach(function (n) { sel.appendChild(el('option', { value: n.n, texte: n.n + (n.mobile ? ' (mobile)' : '') })); });
            sel.value = numero;
            sel.addEventListener('change', function () { if (choisis[c.id] !== undefined) choisis[c.id] = sel.value; sous.textContent = sel.value; });
            rang.appendChild(sel);
            sel.style.width = '11em'; sel.style.fontSize = '14px';
            sous.style.display = 'none';
          }
          coche.addEventListener('change', function () {
            if (coche.checked) choisis[c.id] = rang.querySelector('select') ? rang.querySelector('select').value : numero; else delete choisis[c.id];
            maj();
          });
          zoneListe.appendChild(rang);
        });
        if (!visibles.length) zoneListe.appendChild(el('p', { class: 'vide', texte: E.contacts.length ? 'Aucun contact ne correspond.' : 'Aucun contact avec un numéro dans ce téléphone.' }));
        maj();
      }
      function maj() {
        var n = Object.keys(choisis).length + horsRepertoire.length;
        compteur.textContent = pluriel(n, 'contact choisi', 'contacts choisis');
      }
      champRech.addEventListener('input', function () { recherche = champRech.value; dessiner(); });
      var tout = el('button', { class: 'bouton', texte: 'Tout cocher', onclick: function () {
        visibles.forEach(function (c) { if (choisis[c.id] === undefined) choisis[c.id] = numeroParDefaut(c); }); dessiner(); } });
      var rien = el('button', { class: 'bouton', texte: 'Tout décocher', onclick: function () {
        visibles.forEach(function (c) { delete choisis[c.id]; }); dessiner(); } });
      corps.appendChild(champRech);
      corps.appendChild(el('div', { class: 'rang' }, [tout, rien]));
      corps.appendChild(compteur);
      corps.appendChild(zoneListe);
      if (horsRepertoire.length) corps.appendChild(el('p', { class: 'doux petit', texte: pluriel(horsRepertoire.length, 'contact de la liste n\'est plus', 'contacts de la liste ne sont plus') + ' dans le répertoire : ' + (horsRepertoire.length > 1 ? 'ils sont conservés.' : 'il est conservé.') }));
      dessiner();

      var enr = el('button', { class: 'bouton principal grandit', texte: 'Enregistrer la liste', onclick: function () {
        var nom = nomChamp.value.trim();
        if (!nom) { info('Nom manquant', 'Donnez un nom à la liste.'); return; }
        var membres = horsRepertoire.slice();
        E.contacts.forEach(function (c) {
          if (choisis[c.id] !== undefined) membres.push({ id: c.id, nom: c.nom, prenom: c.prenom, famille: c.famille, surnom: c.surnom, numero: choisis[c.id] });
        });
        if (!membres.length) { info('Liste vide', 'Cochez au moins un contact.'); return; }
        var r = P.sauverListe(JSON.stringify({ id: existante ? existante.id : -1, nom: nom, membres: membres }));
        if (r === '-1') { info('Échec', 'La liste n\'a pas pu être enregistrée.'); return; }
        fermerFeuille(); chargerListes(); resume(); vue();
      } });
      var rangPied = el('div', { class: 'rang' }, [enr]);
      if (existante) rangPied.appendChild(el('button', { class: 'bouton danger', texte: 'Supprimer', onclick: function () {
        confirmer('Supprimer la liste ?', '« ' + existante.nom + ' » sera supprimée. Vos contacts du téléphone ne sont pas touchés.', 'Supprimer', function () {
          P.supprimerListe(existante.id); E.brouillon.listes = E.brouillon.listes.filter(function (x) { return String(x) !== String(existante.id); });
          sauverBrouillon(); fermerFeuille(); chargerListes(); resume(); vue();
        }, true); } }));
      pied.appendChild(rangPied);
    });
  }
  function numeroParDefaut(c, voulu) {
    if (voulu) return voulu;
    var i; for (i = 0; i < c.numeros.length; i++) if (c.numeros[i].mobile) return c.numeros[i].n;
    return c.numeros.length ? c.numeros[0].n : '';
  }

  // ------------------------------------------------------------ vue : message
  function vueMessage(z) {
    var b = E.brouillon;
    if (!E.listes.length) {
      z.appendChild(el('div', { class: 'vide' }, [el('div', { class: 'gros', 'aria-hidden': 'true', texte: '✉️' }),
        el('p', { texte: 'Créez d\'abord une liste de contacts.' }),
        el('button', { class: 'bouton principal', texte: 'Aller aux listes', onclick: function () { aller('listes'); } })]));
      return;
    }
    z.appendChild(el('h2', { texte: '1. À qui ?' }));
    var cartes = el('div', { class: 'carte' });
    E.listes.forEach(function (l) {
      var coche = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Envoyer à ' + l.nom });
      coche.checked = b.listes.map(String).indexOf(String(l.id)) >= 0;
      coche.addEventListener('change', function () {
        b.listes = b.listes.map(String).filter(function (x) { return x !== String(l.id); });
        if (coche.checked) b.listes.push(String(l.id));
        sauverBrouillon(); vue();
      });
      cartes.appendChild(el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [coche]),
        el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: l.nom }), el('div', { class: 'sous', texte: pluriel(l.n, 'contact', 'contacts') })])]));
    });
    z.appendChild(cartes);

    z.appendChild(el('h2', { texte: '2. Quel message ?' }));
    var ta = el('textarea', { 'aria-label': 'Texte du message', placeholder: 'Bonne année {Prénom} !', rows: '5' });
    ta.value = b.defaut;
    var compteur = el('p', { class: 'compteur' });
    var avert = el('div');
    function majCompteur() {
      var c = L.compter(ta.value);
      compteur.textContent = c.caracteres + ' caractères · ' + pluriel(c.morceaux, 'SMS', 'SMS') + ' par contact · encodage ' + (c.encodage === 'GSM' ? 'standard (160)' : 'étendu (70)');
      vider(avert);
      if (c.encodage === 'UCS2') {
        var liste = c.nonGsm.map(function (x) { return x === '\n' ? '↵' : x; }).join(' ');
        avert.appendChild(el('div', { class: 'carte', style: 'border-color: var(--alerte)' }, [
          el('strong', { texte: '⚠ Ce texte passe en 70 caractères par SMS' }),
          el('p', { class: 'petit', texte: 'À cause de : ' + liste + ' (accents comme ê ou ç, apostrophe courbe, emoji…). Chaque SMS contient alors moins de texte, donc il en faut plus.' }),
          el('div', { class: 'rang' }, [
            el('button', { class: 'bouton', texte: 'Simplifier la typographie', onclick: function () { ta.value = L.simplifier(ta.value, false); changer(); } }),
            el('button', { class: 'bouton', texte: 'Retirer aussi ê, ç, â…', onclick: function () { ta.value = L.simplifier(ta.value, true); changer(); } })])]));
      }
      var inc = L.variablesInconnues(ta.value);
      if (inc.length) avert.appendChild(el('p', { class: 'petit', style: 'color: var(--erreur)', texte: '⚠ Variable inconnue : ' + inc.join(', ') + '. Variables possibles : {Prénom}, {Surnom}, {Nom}, {Nom complet}.' }));
    }
    function changer() { b.defaut = ta.value; sauverBrouillon(); majCompteur(); }
    ta.addEventListener('input', changer);
    z.appendChild(ta);
    var puces = el('div', { class: 'puces-var' });
    ['{Prénom}', '{Surnom|Prénom}', '{Nom}', '{Nom complet}'].forEach(function (v) {
      puces.appendChild(el('button', { class: 'bouton', texte: v, onclick: function () {
        var d = ta.selectionStart == null ? ta.value.length : ta.selectionStart, f = ta.selectionEnd == null ? d : ta.selectionEnd;
        ta.value = ta.value.slice(0, d) + v + ta.value.slice(f); ta.focus(); ta.selectionStart = ta.selectionEnd = d + v.length; changer();
      } }));
    });
    z.appendChild(puces);
    z.appendChild(el('p', { class: 'doux petit', texte: '{Prénom|cher ami} : si le prénom manque, le texte après | le remplace. {Surnom|Prénom} : le surnom, sinon le prénom.' }));
    z.appendChild(compteur); z.appendChild(avert);
    majCompteur();

    // Variante par liste
    var sel = b.listes.map(String);
    if (sel.length) {
      z.appendChild(el('h3', { texte: 'Un texte différent pour certaines listes (tu / vous…)' }));
      sel.forEach(function (id) {
        var nom = nomListe(id); if (!nom) return;
        var autre = b.parListe[id] !== undefined;
        var coche = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Texte propre à ' + nom });
        coche.checked = autre;
        var zone = el('div');
        coche.addEventListener('change', function () {
          if (coche.checked) b.parListe[id] = b.parListe[id] !== undefined ? b.parListe[id] : b.defaut; else delete b.parListe[id];
          sauverBrouillon(); vue();
        });
        z.appendChild(el('div', { class: 'carte' }, [el('label', { class: 'ligne' }, [el('span', { class: 'zone-coche' }, [coche]), el('div', { class: 'corps' }, [el('div', { class: 'nom', texte: 'Texte propre à « ' + nom + ' »' })])]), zone]));
        if (autre) {
          var t2 = el('textarea', { 'aria-label': 'Texte pour ' + nom, rows: '4' }); t2.value = b.parListe[id];
          var c2 = el('p', { class: 'compteur' });
          function m2() { var c = L.compter(t2.value); c2.textContent = c.caracteres + ' caractères · ' + pluriel(c.morceaux, 'SMS', 'SMS') + (c.encodage === 'UCS2' ? ' · encodage étendu (70)' : ''); }
          t2.addEventListener('input', function () { b.parListe[id] = t2.value; sauverBrouillon(); m2(); });
          zone.appendChild(t2); zone.appendChild(c2); m2();
        }
      });
    }
    z.appendChild(el('div', { class: 'rang', style: 'margin-top:16px' }, [el('button', { class: 'bouton principal plein', texte: 'Continuer : aperçu et envoi →',
      onclick: function () { if (!b.listes.length) { info('Aucune liste choisie', 'Cochez au moins une liste.'); return; } if (!b.defaut.trim()) { info('Message vide', 'Écrivez le message.'); return; } aller('envoi'); } })]));
  }

  // ------------------------------------------------------------ vue : envoi (aperçu, réglages, lancement)
  function contactsDuBrouillon() {
    var res = [];
    E.brouillon.listes.map(String).forEach(function (id) {
      var l = j(P.liste(Number(id)), null); if (!l) return;
      l.membres.forEach(function (m) {
        res.push({ id: m.id, nom: m.nom, prenom: m.prenom, famille: m.famille || '', surnom: m.surnom, numero: m.numero, liste: String(id) });
      });
    });
    return res;
  }

  function vueEnvoi(z) {
    var b = E.brouillon;
    var enCours = E.perm.enCours;
    if (enCours != null && enCours >= 0) {
      z.appendChild(el('div', { class: 'carte' }, [el('strong', { texte: 'Un envoi est en cours.' }),
        el('div', { class: 'rang' }, [el('button', { class: 'bouton principal', texte: 'Voir l\'envoi', onclick: function () { ouvrirSuivi(enCours); } })])]));
    }
    if (!b.listes.length) {
      z.appendChild(el('div', { class: 'vide' }, [el('div', { class: 'gros', 'aria-hidden': 'true', texte: '🚀' }),
        el('p', { texte: 'Choisissez d\'abord les listes et le message.' }),
        el('button', { class: 'bouton principal', texte: 'Aller au message', onclick: function () { aller('message'); } })]));
      return;
    }
    var lignes = L.preparer(contactsDuBrouillon(), { defaut: b.defaut, parListe: b.parListe }, PAYS);
    lignes.forEach(function (l) { l.exclu = !!b.exclus[l.numero]; });
    var aEnvoyer = lignes.filter(function (l) { return L.envoyable(l) && !l.exclu; });
    var morceaux = L.totalMorceaux(lignes);
    var duree = morceaux * b.delai;

    z.appendChild(el('div', { class: 'kpis' }, [
      kpi('Contacts', String(aEnvoyer.length), ''),
      kpi('SMS au total', String(morceaux), ''),
      kpi('Durée', L.formatDuree(duree), '')]));
    var problemes = lignes.length - aEnvoyer.length - lignes.filter(function (l) { return l.exclu && L.envoyable(l); }).length;
    if (problemes > 0) z.appendChild(el('p', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ ' + pluriel(problemes, 'contact ne sera pas envoyé', 'contacts ne seront pas envoyés') + ' (numéro invalide, fixe, doublon ou texte vide) : voir la liste ci-dessous.' }));
    if (aEnvoyer.some(function (l) { return l.compte.morceaux > 3; })) z.appendChild(el('p', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ Certains messages dépassent 3 SMS : pensez au coût de votre forfait.' }));

    // Réglages
    z.appendChild(el('h2', { texte: 'Réglages' }));
    var delai = el('select', { 'aria-label': 'Cadence' });
    [[2, 'Rapide : 2 s par SMS'], [4, 'Normal : 4 s (conseillé)'], [6, 'Prudent : 6 s'], [10, 'Très prudent : 10 s']].forEach(function (o) {
      delai.appendChild(el('option', { value: o[0], texte: o[1] }));
    });
    delai.value = String(b.delai);
    delai.addEventListener('change', function () { b.delai = Number(delai.value); sauverBrouillon(); vue(); });
    z.appendChild(el('label', { class: 'champ' }, ['Cadence d\'envoi', delai]));
    z.appendChild(el('p', { class: 'doux petit', texte: 'Android demande une confirmation au-delà d\'un certain nombre de SMS par minute (30 en général). Une cadence prudente évite cette fenêtre.' }));
    if (E.sims.length > 1) {
      var sim = el('select', { 'aria-label': 'Carte SIM' });
      sim.appendChild(el('option', { value: '-1', texte: 'Carte par défaut' }));
      E.sims.forEach(function (s) { sim.appendChild(el('option', { value: s.id, texte: s.nom })); });
      sim.value = String(b.sim);
      sim.addEventListener('change', function () { b.sim = Number(sim.value); sauverBrouillon(); });
      z.appendChild(el('label', { class: 'champ' }, ['Carte SIM', sim]));
    }

    // Essai
    z.appendChild(el('h2', { texte: 'M\'envoyer un essai' }));
    var champEssai = el('input', { type: 'tel', placeholder: 'Votre numéro (06 12 34 56 78)', 'aria-label': 'Votre numéro pour l\'essai', autocomplete: 'off' });
    champEssai.value = b.essai || '';
    champEssai.addEventListener('input', function () { b.essai = champEssai.value; sauverBrouillon(); });
    z.appendChild(champEssai);
    z.appendChild(el('div', { class: 'rang' }, [el('button', { class: 'bouton', texte: 'Envoyer l\'essai', onclick: function () {
      var n = L.normaliser(champEssai.value, PAYS);
      if (!n.valide || n.fixe) { info('Numéro à corriger', n.raison || 'Saisissez votre numéro de mobile.'); return; }
      var modele = aEnvoyer.length ? aEnvoyer[0].texte : L.appliquer(b.defaut, { prenom: 'Essai', famille: '', surnom: '', nom: 'Essai' }).texte;
      lancerEnvoi('Essai', [{ nom: 'Moi (essai)', numero: n.n, texte: modele, liste: '' }]);
    } })]));
    z.appendChild(el('p', { class: 'doux petit', texte: 'Reçoit le texte du premier contact de la liste : vérifiez l\'accentuation et la longueur.' }));

    // Aperçu
    z.appendChild(el('h2', { texte: 'Aperçu contact par contact' }));
    var carte = el('div', { class: 'carte' });
    lignes.forEach(function (l) {
      var ok = L.envoyable(l);
      var coche = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Envoyer à ' + l.nom });
      coche.checked = ok && !l.exclu; coche.disabled = !ok;
      coche.addEventListener('change', function () { if (coche.checked) delete b.exclus[l.numero]; else b.exclus[l.numero] = true; sauverBrouillon(); vue(); });
      var etat = !ok ? puce('erreur', '✖', l.avertissement || 'Texte vide') : (l.exclu ? puce('neutre', '–', 'Exclu') : null);
      var infos = [el('div', { class: 'nom', texte: l.nom }), el('div', { class: 'sous', texte: l.numero || '(pas de numéro)' + (l.manque ? '' : '') })];
      if (etat) infos.push(etat);
      if (l.manque) infos.push(el('div', { class: 'petit', style: 'color: var(--alerte)', texte: '⚠ Variable vide (prénom manquant ?) : la variable reste vide' }));
      infos.push(el('div', { class: 'apercu-texte', texte: l.texte || '(vide)' }));
      infos.push(el('div', { class: 'sous', texte: pluriel(Math.max(l.compte.morceaux, 0), 'SMS', 'SMS') }));
      carte.appendChild(el('label', { class: 'ligne', style: 'align-items:flex-start' }, [el('span', { class: 'zone-coche' }, [coche]), el('div', { class: 'corps' }, infos)]));
    });
    z.appendChild(carte);

    var go = el('button', { class: 'bouton principal plein', texte: aEnvoyer.length ? 'Envoyer à ' + pluriel(aEnvoyer.length, 'contact', 'contacts') + ' (' + morceaux + ' SMS)' : 'Rien à envoyer',
      disabled: !aEnvoyer.length || E.perm.sms === false,
      onclick: function () {
        confirmer('Lancer l\'envoi ?', pluriel(aEnvoyer.length, 'contact va recevoir', 'contacts vont recevoir') + ' le message, soit ' + morceaux + ' SMS (environ ' + L.formatDuree(duree) + '). ' +
          'Les SMS partis ne peuvent pas être rappelés. Vous pourrez mettre en pause ou arrêter.', 'Envoyer', function () {
          var envois = aEnvoyer.map(function (l) { return { nom: l.nom, numero: l.numero, texte: l.texte, liste: nomListe(l.liste) }; });
          lancerEnvoi('Envoi du ' + new Date().toLocaleDateString('fr-FR') + ' ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), envois);
        });
      } });
    z.appendChild(el('div', { style: 'margin-top:14px' }, [go]));
    if (E.perm.sms === false) z.appendChild(el('p', { class: 'petit', style: 'color: var(--erreur)', texte: 'L\'autorisation SMS manque : voir le bandeau en haut.' }));
  }

  function kpi(lib, val, unite) {
    return el('div', { class: 'kpi' }, [el('div', { class: 'lib', texte: lib }), el('div', { class: 'val' }, [val, unite ? el('small', { texte: ' ' + unite }) : null])]);
  }
  function puce(classe, symbole, texte) { return el('span', { class: 'puce ' + classe }, [el('span', { 'aria-hidden': 'true', style: 'margin-right:4px', texte: symbole }), texte]); }

  function lancerEnvoi(titre, envois) {
    var b = E.brouillon;
    var id = Number(P.creerCampagne(JSON.stringify({ titre: titre, sim: b.sim, delai: b.delai, envois: envois })));
    if (!(id > 0)) { info('Échec', 'La campagne n\'a pas pu être créée.'); return; }
    var r = j(P.lancer(id), { ok: false });
    if (!r.ok) {
      var m = r.raison === 'permission' ? 'L\'autorisation SMS manque.' : (r.raison === 'occupe' ? 'Un autre envoi est déjà en cours.' : 'Android a refusé de démarrer le service d\'envoi.');
      info('Envoi non lancé', m);
      return;
    }
    ouvrirSuivi(id);
  }

  // ------------------------------------------------------------ vue : suivi (historique)
  var ETATS = {
    attente: ['neutre', '…', 'En attente'], en_cours: ['alerte', '⏳', 'En cours'], envoye: ['ok', '✔', 'Envoyé'], livre: ['ok', '✔✔', 'Remis'],
    echec: ['erreur', '✖', 'Échec'], incertain: ['alerte', '?', 'Résultat inconnu'], annule: ['neutre', '–', 'Annulé']
  };
  var ETATS_CAMPAGNE = { prete: 'Prête', en_cours: 'En cours', pause: 'En pause', terminee: 'Terminée', arretee: 'Arrêtée', interrompue: 'Interrompue' };

  function vueHistorique(z) {
    var l = j(P.campagnes(), []);
    if (!l.length) {
      z.appendChild(el('div', { class: 'vide' }, [el('div', { class: 'gros', 'aria-hidden': 'true', texte: '📋' }), el('p', { texte: 'Aucun envoi pour l\'instant.' })]));
      return;
    }
    l.forEach(function (c) {
      z.appendChild(el('div', { class: 'carte cliquable', role: 'button', tabindex: '0', onclick: function () { ouvrirSuivi(c.id); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ouvrirSuivi(c.id); } } },
        [el('div', { class: 'rang' }, [el('div', { class: 'grandit' }, [el('div', { class: 'nom', style: 'font-weight:700', texte: c.titre || 'Envoi' }),
          el('div', { class: 'doux petit', texte: pluriel(c.n, 'message', 'messages') + ' · ' + ETATS_CAMPAGNE[c.etat] })]), el('span', { 'aria-hidden': 'true', texte: '›' })])]));
    });
  }

  var minuteurSuivi = null;
  function ouvrirSuivi(id) {
    E.suivi = id;
    var derniere = '';
    var feuille = ouvrirFeuille('Suivi de l\'envoi', function () { }, function () { clearInterval(minuteurSuivi); minuteurSuivi = null; E.suivi = null; majPermissions(); vue(); });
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
      ['envoye', 'livre', 'en_cours', 'attente', 'echec', 'incertain', 'annule'].forEach(function (e) {
        if (k[e]) { var d = ETATS[e]; puces.appendChild(puce(d[0], d[1], k[e] + ' ' + d[2].toLowerCase())); }
      });
      z.appendChild(puces);
      if (k.incertain) z.appendChild(el('div', { class: 'carte', style: 'border-color: var(--alerte)' }, [el('strong', { texte: 'Résultat inconnu : jamais renvoyé tout seul' }),
        el('p', { class: 'petit', texte: 'Pour éviter un doublon, ces messages ne sont pas relancés automatiquement. Vérifiez dans votre application Messages, puis tranchez ci-dessous.' })]));
      if (c.actif && k.attente) z.appendChild(el('p', { class: 'doux petit', texte: 'Laissez le téléphone allumé ; l\'envoi continue même si vous quittez l\'appli.' }));

      var cont = el('div', { class: 'carte' });
      c.envois.forEach(function (e) {
        var d = ETATS[e.etat] || ETATS.attente;
        var corps = [el('div', { class: 'nom', texte: e.nom || e.numero }), el('div', { class: 'sous', texte: e.numero + (e.liste ? ' · ' + e.liste : '') }), puce(d[0], d[1], d[2])];
        if (e.detail) corps.push(el('div', { class: 'sous', texte: e.detail }));
        if (e.etat === 'incertain') corps.push(el('div', { class: 'rang' }, [
          el('button', { class: 'bouton', texte: 'Bien reçu', onclick: function () { P.trancherIncertain(e.id, false); derniere = ''; dessiner(); } }),
          el('button', { class: 'bouton', texte: 'Pas parti : renvoyer', onclick: function () { P.trancherIncertain(e.id, true); derniere = ''; dessiner(); } })]));
        cont.appendChild(el('div', { class: 'ligne', style: 'align-items:flex-start' }, [el('div', { class: 'corps' }, corps)]));
      });
      z.appendChild(cont);

      var rang = el('div', { class: 'rang' });
      if (etat === 'en_cours') {
        rang.appendChild(el('button', { class: 'bouton grandit', texte: 'Pause', onclick: function () { P.pause(true); derniere = ''; dessiner(); } }));
        rang.appendChild(el('button', { class: 'bouton danger grandit', texte: 'Arrêter', onclick: function () {
          confirmer('Arrêter l\'envoi ?', 'Les messages restants ne partiront pas. Ceux déjà partis le sont.', 'Arrêter', function () { P.arreter(); }, true); } }));
      } else if (etat === 'pause') {
        rang.appendChild(el('button', { class: 'bouton principal grandit', texte: 'Reprendre', onclick: function () { P.pause(false); derniere = ''; dessiner(); } }));
        rang.appendChild(el('button', { class: 'bouton danger grandit', texte: 'Arrêter', onclick: function () {
          confirmer('Arrêter l\'envoi ?', 'Les messages restants ne partiront pas.', 'Arrêter', function () { P.arreter(); }, true); } }));
      } else {
        var rest = (k.attente || 0);
        if (rest && etat !== 'terminee') rang.appendChild(el('button', { class: 'bouton principal grandit', texte: 'Lancer / reprendre (' + rest + ')', onclick: function () { reprendre(id); } }));
        var rel = (k.echec || 0) + (k.annule || 0);
        if (rel) rang.appendChild(el('button', { class: 'bouton grandit', texte: 'Relancer échecs et annulés (' + rel + ')', onclick: function () { P.relancerEchecs(id); reprendre(id); } }));
        rang.appendChild(el('button', { class: 'bouton danger', texte: 'Supprimer', onclick: function () {
          confirmer('Supprimer cet envoi ?', 'Seul l\'historique est supprimé, pas les SMS déjà envoyés.', 'Supprimer', function () { P.supprimerCampagne(id); fermerFeuille(); }, true); } }));
      }
      pied.appendChild(rang);
    }
    function reprendre(cid) { var r = j(P.lancer(cid), { ok: false }); if (!r.ok) info('Envoi non lancé', r.raison === 'permission' ? 'L\'autorisation SMS manque.' : 'Impossible de démarrer l\'envoi (un autre est en cours ?).'); derniere = ''; setTimeout(dessiner, 300); }
    dessiner();
    minuteurSuivi = setInterval(dessiner, 1000);
  }

  // ------------------------------------------------------------ vue principale
  function vue() {
    nettoyages.forEach(function (f) { f(); }); nettoyages = [];
    var z = vider($('vue'));
    resume();
    if (E.onglet === 'listes') vueListes(z);
    else if (E.onglet === 'message') vueMessage(z);
    else if (E.onglet === 'envoi') vueEnvoi(z);
    else vueHistorique(z);
  }

  function demarrer() {
    if (!P) { $('vue').textContent = 'Cette page doit être ouverte dans l\'application.'; return; }
    chargerBrouillon();
    majPermissions(); chargerListes(); chargerSims();
    if (E.perm.contacts) chargerContacts();
    dessinerOnglets();
    deplacable($('onglets'), '.onglet', true, function (ordre) { regler('ordre-onglets', JSON.stringify(ordre)); });
    alertes(); vue();
    if (!E.perm.sms || !E.perm.contacts) { E.aDemande = false; }
    // Premier lancement : demander les autorisations une fois
    if ((!E.perm.contacts || !E.perm.sms) && !reglage('permissions-demandees')) { regler('permissions-demandees', '1'); E.aDemande = true; P.demander(); }
  }
  var ancienPerm = window.auPermissions;
  window.auPermissions = function () { ancienPerm(); if (E.perm.contacts) { chargerContacts(); chargerSims(); } };
  demarrer();
})();
