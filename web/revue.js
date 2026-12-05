/* Relecture des contacts façon « cartes à glisser » : droite = garder, gauche = retirer, haut ou toucher = modifier.
   Fond flouté festif quand on garde, sobre quand on retire. Boutons et clavier pour qui ne glisse pas. Chrome 78. */
(function (racine) {
  'use strict';
  var App = racine.App, UI = App.UI, L = App.L;
  var el = UI.el, vider = UI.vider;
  var SEUIL = 90;
  var reduit = !!(racine.matchMedia && racine.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function initiales(nom) {
    var m = String(nom || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); });
    return m.join('') || '?';
  }

  /**
   * opts : { contacts, mode: 'choisis' | 'trier', st, apres }
   *  mode 'choisis' : on relit les contacts déjà choisis (gauche = retirer de la liste).
   *  mode 'trier'   : on parcourt des contacts non choisis (droite = choisir, gauche = passer).
   */
  function lancer(opts) {
    var C = App.modules.Contacts, st = opts.st, liste = opts.contacts.slice(), i = 0, historique = [];
    var gardes = 0, retires = 0, mode = opts.mode;
    var surClavier = null;
    var stade, fondFete, fondSobre, progres, compte, texteProgres, aide;

    var f = UI.feuille(mode === 'trier' ? 'Trier un par un' : 'Relire les choisis', function (corps, pied) {
      corps.className = 'feuille-corps revue-corps';
      fondFete = el('div', { class: 'revue-fond fete', 'aria-hidden': 'true' }, ['🎉', '✨', '🎈', '🎊', '🥳', '🎁'].map(function (e, k) { return el('span', { class: 'confetti c' + k, texte: e }); }));
      fondSobre = el('div', { class: 'revue-fond sobre', 'aria-hidden': 'true' }, ['·', '✖', '·', '○', '·'].map(function (e, k) { return el('span', { class: 'confetti c' + k, texte: e }); }));
      texteProgres = el('div', { class: 'revue-progres-texte', role: 'status', 'aria-live': 'polite' });
      progres = el('div', { class: 'barre', 'aria-hidden': 'true' }, [el('i')]);
      stade = el('div', { class: 'revue-stade' });
      aide = el('p', { class: 'revue-aide', texte: mode === 'trier' ? 'Droite : choisir · Gauche : passer · Haut ou toucher : modifier' : 'Droite : garder · Gauche : retirer · Haut ou toucher : modifier' });
      corps.appendChild(fondFete); corps.appendChild(fondSobre);
      corps.appendChild(el('div', { class: 'revue-contenu' }, [texteProgres, progres, stade, aide]));
      var boutons = el('div', { class: 'revue-boutons' }, [
        bouton('✖', mode === 'trier' ? 'Passer' : 'Retirer', function () { decider('gauche'); }),
        bouton('↶', 'Annuler', annuler),
        bouton('✎', 'Modifier', function () { modifier(); }),
        bouton('✔', mode === 'trier' ? 'Choisir' : 'Garder', function () { decider('droite'); })]);
      pied.appendChild(boutons);
    }, function () {
      if (surClavier) document.removeEventListener('keydown', surClavier);
      if (opts.apres) opts.apres();
    });

    function bouton(ico, texte, action) {
      return el('button', { class: 'revue-bouton', onclick: action, 'aria-label': texte }, [el('span', { class: 'revue-rond', 'aria-hidden': 'true', texte: ico }), el('span', { class: 'revue-lib', texte: texte })]);
    }
    function fond(dx) {
      // 0 = neutre, > 0 festif, < 0 sobre
      var t = Math.max(-1, Math.min(1, dx / 160));
      fondFete.style.opacity = String(t > 0 ? 0.35 + 0.65 * t : 0.35 + 0.35 * t);
      fondSobre.style.opacity = String(t < 0 ? -t : 0);
    }

    function carte(c, devant) {
      var sel = {}; // numéros cochés sur la carte
      if (st.choisis[c.id]) Object.keys(st.choisis[c.id]).forEach(function (n) { sel[n] = true; });
      else C.cibles(c).forEach(function (n) { sel[n] = true; });
      var corr = st.corr[c.id] || {};
      var nom = corr.nom || c.nom || '(sans nom)';
      var infos = [el('div', { class: 'revue-avatar', 'aria-hidden': 'true', texte: initiales(nom) }), el('div', { class: 'revue-nom', texte: nom })];
      var libs = c.libelles.map(App.nomLibelle).filter(function (x) { return x; });
      if (libs.length) infos.push(el('div', { class: 'chips fixe centre' }, libs.slice(0, 4).map(function (l) { return el('span', { class: 'puce neutre', texte: l }); })));
      var nums = el('div', { class: 'revue-nums', 'data-nodrag': '1' });
      c.numeros.forEach(function (x) {
        var cn = el('input', { type: 'checkbox', class: 'coche', 'aria-label': 'Numéro ' + L.joli(x.n) }); cn.checked = !!sel[x.n];
        cn.addEventListener('change', function () { if (cn.checked) sel[x.n] = true; else delete sel[x.n]; });
        nums.appendChild(el('label', { class: 'revue-num' }, [el('span', { class: 'zone-coche' }, [cn]), el('span', { class: 'corps', texte: L.joli(x.n) + (x.mobile ? '' : ' · fixe') })]));
      });
      if (!c.numeros.length && c.emails.length) nums.appendChild(el('div', { class: 'revue-num' }, [el('span', { class: 'corps', texte: c.emails[0] })]));
      infos.push(nums);
      if (c.anniv || corr.anniv) { var a = C.annivVersTexte(corr.anniv || c.anniv); if (a) infos.push(el('div', { class: 'sous', texte: 'Anniversaire : ' + a })); }
      var tampons = el('div', { class: 'revue-tampons', 'aria-hidden': 'true' }, [
        el('span', { class: 'tampon droite', texte: mode === 'trier' ? '✔ CHOISIR' : '✔ GARDER' }),
        el('span', { class: 'tampon gauche', texte: mode === 'trier' ? '✖ PASSER' : '✖ RETIRER' }),
        el('span', { class: 'tampon haut', texte: '✎ MODIFIER' })]);
      var n = el('div', { class: 'revue-carte' + (devant ? '' : ' derriere') }, [tampons].concat(infos));
      n._sel = sel; n._c = c;
      if (devant) brancher(n);
      return n;
    }

    function brancher(n) {
      var x0 = 0, y0 = 0, dx = 0, dy = 0, actif = false, bouge = false;
      n.addEventListener('pointerdown', function (e) {
        if (e.target.closest && e.target.closest('[data-nodrag]')) return;
        actif = true; bouge = false; x0 = e.clientX; y0 = e.clientY; dx = 0; dy = 0; n.classList.add('tire');
        try { n.setPointerCapture(e.pointerId); } catch (err) { /* ignoré */ }
      });
      n.addEventListener('pointermove', function (e) {
        if (!actif) return;
        dx = e.clientX - x0; dy = e.clientY - y0;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) bouge = true;
        n.style.transform = 'translate(' + dx + 'px,' + Math.min(dy, 40) + 'px) rotate(' + (dx / 18) + 'deg)';
        var tampons = n.querySelectorAll('.tampon');
        tampons[0].style.opacity = String(Math.max(0, Math.min(1, dx / SEUIL)));
        tampons[1].style.opacity = String(Math.max(0, Math.min(1, -dx / SEUIL)));
        tampons[2].style.opacity = String(Math.max(0, Math.min(1, -dy / SEUIL)));
        fond(dx);
      });
      function fin() {
        if (!actif) return; actif = false; n.classList.remove('tire');
        if (dx > SEUIL) decider('droite');
        else if (dx < -SEUIL) decider('gauche');
        else if (dy < -SEUIL) { revenir(n); modifier(); }
        else if (!bouge) { revenir(n); modifier(); }
        else revenir(n);
      }
      n.addEventListener('pointerup', fin);
      n.addEventListener('pointercancel', function () { if (actif) { actif = false; n.classList.remove('tire'); revenir(n); } });
    }
    function revenir(n) {
      n.style.transform = ''; fond(0);
      Array.prototype.forEach.call(n.querySelectorAll('.tampon'), function (t) { t.style.opacity = '0'; });
    }

    function dessiner() {
      vider(stade);
      var total = liste.length;
      texteProgres.textContent = i < total ? 'Contact ' + (i + 1) + ' sur ' + total : 'Terminé';
      progres.firstChild.style.width = (total ? Math.round(i * 100 / total) : 100) + '%';
      fond(0);
      if (i >= total) {
        stade.appendChild(el('div', { class: 'revue-fin' }, [el('div', { class: 'gros', 'aria-hidden': 'true', texte: '🎉' }), el('h2', { texte: 'Relecture terminée' }),
          el('p', { texte: gardes + (mode === 'trier' ? ' choisi' : ' gardé') + (gardes > 1 ? 's' : '') + ' · ' + retires + (mode === 'trier' ? ' passé' : ' retiré') + (retires > 1 ? 's' : '') }),
          UI.bouton('Terminer', 'principal', function () { f.fermer(); })]));
        aide.hidden = true;
        return;
      }
      if (i + 1 < total) stade.appendChild(carte(liste[i + 1], false));
      stade.appendChild(carte(liste[i], true));
    }
    function carteCourante() { var cs = stade.querySelectorAll('.revue-carte:not(.derriere)'); return cs.length ? cs[0] : null; }

    function decider(sens) {
      var n = carteCourante(); if (!n) return;
      var c = n._c, avant = st.choisis[c.id] ? JSON.parse(JSON.stringify(st.choisis[c.id])) : null;
      if (sens === 'droite') {
        var cles = Object.keys(n._sel);
        if (!cles.length) C.cocherContact(st.choisis, c, true); else st.choisis[c.id] = n._sel;
        gardes++;
      } else {
        if (mode === 'choisis') delete st.choisis[c.id];
        retires++;
      }
      historique.push({ c: c, avant: avant, sens: sens });
      fond(sens === 'droite' ? 160 : -160);
      n.classList.remove('tire');
      if (reduit) { i++; dessiner(); return; }
      n.style.transition = 'transform .22s ease-out, opacity .22s';
      n.style.transform = 'translate(' + (sens === 'droite' ? 520 : -520) + 'px,0) rotate(' + (sens === 'droite' ? 24 : -24) + 'deg)'; n.style.opacity = '0';
      setTimeout(function () { i++; dessiner(); }, 200);
    }
    function annuler() {
      var h = historique.pop(); if (!h) { UI.toast('Rien à annuler.'); return; }
      if (h.avant) st.choisis[h.c.id] = h.avant; else delete st.choisis[h.c.id];
      if (h.sens === 'droite') gardes--; else retires--;
      i = Math.max(0, i - 1); aide.hidden = false; dessiner();
    }
    function modifier() {
      var n = carteCourante(); if (!n) return;
      C.editerContact(n._c, st, function () { dessiner(); });
    }

    surClavier = function (e) {
      if (UI.fenetresOuvertes() > 1) return; // une fenêtre est ouverte par-dessus
      if (e.key === 'ArrowRight') { e.preventDefault(); decider('droite'); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); decider('gauche'); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); modifier(); }
      else if (e.key === 'Backspace') { e.preventDefault(); annuler(); }
    };
    document.addEventListener('keydown', surClavier);
    dessiner();
    return f;
  }

  App.modules.Revue = { lancer: lancer };
})(window);
