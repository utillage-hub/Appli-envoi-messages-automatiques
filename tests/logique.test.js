'use strict';
const L = require('../web/logique.js');
let ok = 0, ko = 0;
function egal(nom, a, b) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa === sb) ok++; else { ko++; console.log('ÉCHEC', nom, '\n  obtenu :', sa, '\n  attendu:', sb); }
}

// --- comptage SMS ---
egal('vide', L.compter('').morceaux, 0);
egal('160 GSM = 1', L.compter('a'.repeat(160)).morceaux, 1);
egal('161 GSM = 2', L.compter('a'.repeat(161)).morceaux, 2);
egal('306 GSM = 2', L.compter('a'.repeat(306)).morceaux, 2);
egal('307 GSM = 3', L.compter('a'.repeat(307)).morceaux, 3);
egal('é è à ù en GSM', L.compter('éèàù').encodage, 'GSM');
egal('ê passe en UCS2', L.compter('Bonne fête').encodage, 'UCS2');
egal('ç minuscule passe en UCS2', L.compter('ça va').encodage, 'UCS2');
egal('Ç majuscule reste GSM', L.compter('Ça va').encodage, 'GSM');
egal('70 UCS2 = 1', L.compter('ê' + 'a'.repeat(69)).morceaux, 1);
egal('71 UCS2 = 2', L.compter('ê' + 'a'.repeat(70)).morceaux, 2);
egal('apostrophe typographique', L.compter('l’année').nonGsm, ['’']);
egal('€ compte double', L.compter('€').unites, 2);
egal('emoji = 2 unités UTF-16', L.compter('😀').unites, 2);
egal('emoji liste non-GSM', L.compter('Bonne année 😀').encodage, 'UCS2');

// --- simplifier ---
egal('typo', L.simplifier('l’année « 2027 » …'), 'l\'année " 2027 " ...');
egal('typo rend GSM', L.compter(L.simplifier('Bonne année ! L’équipe')).encodage, 'GSM');
egal('sans accents', L.simplifier('Bonne fête, ça va ?', true), 'Bonne fete, ca va ?');
egal('garde é è à', L.simplifier('été à la mère', true), 'été à la mère');

// --- numéros ---
egal('06 espaces', L.normaliser('06 12 34 56 78').n, '+33612345678');
egal('06 points', L.normaliser('06.12.34.56.78').n, '+33612345678');
egal('+33 (0)', L.normaliser('+33 6 12 34 56 78').n, '+33612345678');
egal('0033', L.normaliser('0033612345678').n, '+33612345678');
egal('fixe', L.normaliser('01 23 45 67 89').fixe, true);
egal('mobile pas fixe', L.normaliser('07 12 34 56 78').fixe, false);
egal('08 refusé', L.normaliser('08 12 34 56 78').valide, false);
egal('trop court FR', L.normaliser('06 12 34').valide, false);
egal('belge', L.normaliser('+32 470 12 34 56').valide, true);
egal('vide', L.normaliser('').valide, false);
egal('lettres', L.normaliser('abc').valide, false);

// --- variables ---
const marie = { prenom: 'Marie', famille: 'Dupont', surnom: 'Mimi', nom: 'Marie Dupont' };
const sans = { prenom: '', famille: '', surnom: '', nom: '0612345678' };
egal('prénom', L.appliquer('Bonne année {Prénom} !', marie).texte, 'Bonne année Marie !');
egal('sans accent', L.appliquer('Salut {prenom}', marie).texte, 'Salut Marie');
egal('surnom puis prénom', L.appliquer('{Surnom|Prénom}', marie).texte, 'Mimi');
egal('surnom absent -> prénom', L.appliquer('{Surnom|Prénom}', { prenom: 'Luc', surnom: '' }).texte, 'Luc');
egal('secours libre', L.appliquer('Bonjour {Prénom|cher ami} !', sans).texte, 'Bonjour cher ami !');
egal('manque signalé', L.appliquer('Bonjour {Prénom} !', sans).manque, true);
egal('manque nettoyé', L.appliquer('Bonjour {Prénom} !', sans).texte, 'Bonjour !');
egal('nom complet', L.appliquer('{Nom complet}', marie).texte, 'Marie Dupont');
egal('inconnue', L.variablesInconnues('Salut {Prenom2} et {Prénom} et {Surnom|Prénom}'), ['{Prenom2}']);
egal('retours à la ligne gardés', L.appliquer('A\nB', marie).texte, 'A\nB');

// --- préparer ---
const contacts = [
  { id: '1', nom: 'Marie Dupont', prenom: 'Marie', famille: 'Dupont', surnom: '', numero: '06 12 34 56 78', liste: 'Famille' },
  { id: '2', nom: 'Marie D', prenom: 'Marie', famille: '', surnom: '', numero: '+33 6 12 34 56 78', liste: 'Amis' },
  { id: '3', nom: 'Fixe', prenom: 'Paul', famille: '', surnom: '', numero: '01 02 03 04 05', liste: 'Amis' },
  { id: '4', nom: 'Luc', prenom: 'Luc', famille: '', surnom: '', numero: '07 11 22 33 44', liste: 'Amis' }
];
const m = { defaut: 'Bonne année {Prénom} !', parListe: { Famille: 'Bonne année {Prénom}, on t\'embrasse.' } };
const lignes = L.preparer(contacts, m);
egal('texte par liste', lignes[0].texte, 'Bonne année Marie, on t\'embrasse.');
egal('doublon détecté', lignes[1].doublon, true);
egal('fixe détecté', lignes[2].fixe, true);
egal('envoyables', lignes.map(L.envoyable), [true, false, false, true]);
egal('total morceaux', L.totalMorceaux(lignes), 2);
egal('durée', L.formatDuree(125), '2 min');
egal('durée h', L.formatDuree(3700), '1 h 1 min');

console.log(ok + ' réussis, ' + ko + ' échec(s)');
process.exit(ko ? 1 : 0);
