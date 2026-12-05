/* Stockage de l'outil de débogage dans la base de l'appli (table « reglages » du pont Android).
   Le WebView n'a pas de stockage navigateur : les notes passent donc par le pont, sur le téléphone seulement.
   Interface attendue par l'outil : collection(nom).doc(id).set/update/delete, onSnapshot, get, add. */
(function (racine) {
  'use strict';
  var UI = racine.UI;
  function lire(nom) { var o = UI.reglageJson('debug:' + nom, {}); return o && typeof o === 'object' ? o : {}; }
  function ecrire(nom, o) { UI.reglerJson('debug:' + nom, o); }
  function docs(o) {
    return Object.keys(o).map(function (id) { return { id: id, data: function () { return JSON.parse(JSON.stringify(o[id])); } }; });
  }
  racine.DebogageStockage = {
    collection: function (nom) {
      var ecouteurs = [];
      function prevenir() { var s = { docs: docs(lire(nom)) }; ecouteurs.forEach(function (f) { f(s); }); }
      return {
        doc: function (id) {
          return {
            set: function (d) { var o = lire(nom); o[id] = d; ecrire(nom, o); prevenir(); return Promise.resolve(); },
            update: function (d) { var o = lire(nom); o[id] = Object.assign({}, o[id] || {}, d); ecrire(nom, o); prevenir(); return Promise.resolve(); },
            delete: function () { var o = lire(nom); delete o[id]; ecrire(nom, o); prevenir(); return Promise.resolve(); }
          };
        },
        add: function (d) {
          var id = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), o = lire(nom);
          o[id] = d; ecrire(nom, o); prevenir(); return Promise.resolve({ id: id });
        },
        get: function () { return Promise.resolve({ docs: docs(lire(nom)) }); },
        onSnapshot: function (ok) { ecouteurs.push(ok); ok({ docs: docs(lire(nom)) }); return function () { ecouteurs = ecouteurs.filter(function (f) { return f !== ok; }); }; }
      };
    }
  };
})(typeof window !== 'undefined' ? window : this);
