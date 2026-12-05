/* Essais de la bibliothèque de modèles : node tests/modeles.test.js */
const L = require('../web/logique.js');
const M = require('../web/modeles.js');
let ok = 0, ko = 0;
function egal(nom, obt, att) {
  const a = JSON.stringify(obt), b = JSON.stringify(att);
  if (a === b) ok++; else { ko++; console.log('ÉCHEC', nom, '\n  obtenu :', a, '\n  attendu:', b); }
}
const exemple = { prenom: 'Marie', famille: 'Dupont', nom: 'Marie Dupont', surnom: '' };
const communs = { Date: 'lundi 12 janvier', Heure: '14 h 30', Lieu: 'au bureau', Produit: 'le portail', Code: 'NOEL10' };
const d = new Date(2026, 11, 5);

egal('au moins 25 événements', M.CATALOGUE.length >= 25, true);
egal('identifiants uniques', new Set(M.CATALOGUE.map(x => x.id)).size, M.CATALOGUE.length);
const catIds = M.CATEGORIES.map(c => c.id);

M.CATALOGUE.forEach(ev => {
  egal(ev.id + ' catégorie connue', catIds.indexOf(ev.cat) >= 0, true);
  egal(ev.id + ' variantes', ev.variantes.length >= 1, true);
  ev.variantes.forEach(va => {
    const nom = ev.id + '/' + va.id;
    egal(nom + ' ni tu ni vous', M.TUVOUS.test(L.cle(va.texte)), false);
    // champs déclarés = champs libres réellement utilisés
    egal(nom + ' champs déclarés', L.champsLibres(va.texte).filter(c => ev.champs.indexOf(c) < 0), []);
    const r = L.appliquer(va.texte, exemple, communs, d);
    egal(nom + ' complet', r.manque, false);
    // la variante courte (ou toute variante) tient en un SMS une fois simplifiée
    const simple = L.compter(L.simplifier(r.texte, true));
    egal(nom + ' un SMS simplifié (' + simple.unites + ')', simple.morceaux <= (va.style === 'court' ? 1 : 2), true);
    if (va.style === 'court') egal(nom + ' court ≤ 1 SMS', simple.morceaux, 1);
  });
});
egal('offres commerciales marquées', M.trouver('promo').commercial && M.trouver('nouveaute').commercial, true);
egal('devis non commercial', M.trouver('devis-pret').commercial, false);

// état : modifier, favori, masquer, perso
let s = M.etatVide();
s = M.modifier(s, 'nouvel-an/b', 'Bonne année à tous');
egal('modif appliquée', M.tous(s).filter(x => x.cle === 'nouvel-an/b')[0].texte, 'Bonne année à tous');
egal('modif marquée', M.tous(s).filter(x => x.cle === 'nouvel-an/b')[0].modifie, true);
s = M.reinitialiser(s, 'nouvel-an/b');
egal('réinitialisé', M.tous(s).filter(x => x.cle === 'nouvel-an/b')[0].modifie, false);
s = M.basculer(s, 'favoris', 'noel/a');
egal('favori', M.filtrer(M.tous(s), { favoris: true }, L.cle).map(x => x.cle), ['noel/a']);
s = M.basculer(s, 'masques', 'noel/b');
egal('masqué absent', M.tous(s).some(x => x.cle === 'noel/b'), false);
egal('masqué visible si demandé', M.tous(s, { avecMasques: true }).some(x => x.cle === 'noel/b'), true);
const r1 = M.dupliquer(s, M.tous(s).filter(x => x.cle === 'noel/a')[0]);
egal('copie perso', M.tous(r1.etat).filter(x => x.cle === r1.cle)[0].nom, 'Joyeux Noël (copie)');
const r2 = M.modifier(r1.etat, r1.cle, 'Mon texte');
egal('perso modifié', M.tous(r2).filter(x => x.cle === r1.cle)[0].texte, 'Mon texte');
egal('perso supprimé', M.tous(M.supprimerPerso(r2, r1.cle)).some(x => x.cle === r1.cle), false);
egal('recherche sans accent', M.filtrer(M.tous(s), { q: 'retablissement' }, L.cle).length >= 1, true);
egal('saison déc', M.saisonniers(M.tous(s), d).some(x => x.evenement === 'noel' || x.evenement === 'nouvel-an'), true);
egal('état inconnu', M.normaliserEtat(null), M.etatVide());

console.log(ok + ' réussis, ' + ko + ' échec(s)');
process.exit(ko ? 1 : 0);
