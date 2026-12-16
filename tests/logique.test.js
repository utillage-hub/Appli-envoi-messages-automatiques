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
egal('champ libre listé', L.champsLibres('Salut {Prenom2} et {Prénom} et {Surnom|Prénom} {Date} {Lieu|ici}'), ['Prenom2','Date','Lieu']);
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


// --- champs libres, année, STOP ---
const d1 = new Date(2026, 11, 5), d2 = new Date(2026, 5, 5);
egal('année voeux déc', L.appliquer('Bonne année {Année voeux} !', marie, {}, d1).texte, 'Bonne année 2027 !');
egal('année voeux juin', L.appliquer('{Année voeux}', marie, {}, d2).texte, '2026');
egal('champ commun', L.appliquer('RDV le {Date} à {Lieu}', marie, { Date: 'lundi', Lieu: 'Lyon' }).texte, 'RDV le lundi à Lyon');
egal('champ du contact prioritaire', L.appliquer('Code {Code}', { prenom: 'A', champs: { code: 'X1' } }, { Code: 'Z' }).texte, 'Code X1');
egal('champ manquant signalé', L.appliquer('RDV {Date}', marie, {}).manque, true);
egal('champ avec secours', L.appliquer('RDV {Date|bientôt}', marie, {}).texte, 'RDV bientôt');
egal('stop ajouté', L.ajouterStop('Promo !'), 'Promo !\n' + L.MENTION_STOP);
egal('stop pas doublé', L.ajouterStop('Promo, STOP au 36'), 'Promo, STOP au 36');
const lc = L.preparer([{ id: 'a', nom: 'A', prenom: 'A', numero: '06 12 34 56 78', liste: 'Pro' }, { id: 'b', nom: 'B', prenom: 'B', numero: '06 99 88 77 66', liste: 'Pro' }],
  { defaut: 'Promo {Prénom}', typesListe: { Pro: 'commercial' }, desinscrits: { '+33699887766': true } });
egal('commercial: stop', /STOP/.test(lc[0].texte), true);
egal('désinscrit exclu', lc.map(L.envoyable), [true, false]);

// --- CSV / Google Contacts ---
egal('csv guillemets', L.parseCsv('a,b\n"x,1","y ""z"""\n'), [['a','b'],['x,1','y "z"']]);
egal('csv ;', L.parseCsv('a;b\n1;2'), [['a','b'],['1','2']]);
const g = L.importerContacts(L.parseCsv('First Name,Last Name,Labels,Birthday,Phone 1 - Value,Phone 2 - Value,Ville\nMarie,Dupont,* myContacts ::: Famille,1985-03-12,06 12 34 56 78 ::: 07 00 00 00 01,01 02 03 04 05,Lyon\nPaul,,Amis,,,,\n'), '33');
egal('import 1 contact', g.contacts.length, 1);
egal('import ignorés', g.ignores, 1);
egal('import numéros', g.contacts[0].numeros.map(x => x.n + (x.mobile ? 'm' : 'f')), ['+33612345678m', '+33700000001m', '+33102030405f']);
egal('import libellé', g.libelles.map(x => x.nom), ['Famille']);
egal('import champ', g.contacts[0].champs, { Ville: 'Lyon' });
egal('import anniv', g.contacts[0].anniv, '1985-03-12');
const f = L.importerContacts(L.parseCsv('Prénom;Nom;Téléphone\nLuc;Martin;0611223344'), '33');
egal('import fr', [f.contacts[0].prenom, f.contacts[0].famille, f.contacts[0].numeros[0].n], ['Luc', 'Martin', '+33611223344']);

// --- anniversaires ---
egal('anniv iso', L.parseAnniv('1985-03-12'), { mois: 3, jour: 12, annee: 1985 });
egal('anniv fr', L.parseAnniv('12/03/1985'), { mois: 3, jour: 12, annee: 1985 });
egal('anniv sans année', L.parseAnniv('--03-12'), { mois: 3, jour: 12, annee: null });
egal('anniv invalide', L.parseAnniv('99/99'), null);
const pa = L.prochainAnniv('1985-12-08', new Date(2026, 11, 5));
egal('anniv dans 3 j', [pa.jours, pa.age], [3, 41]);
egal('anniv passé -> an prochain', L.prochainAnniv('1990-12-01', new Date(2026, 11, 5)).jours, 361);
egal('anniv aujourd\'hui', L.prochainAnniv('--12-05', new Date(2026, 11, 5)).jours, 0);
egal('anniversaires proches', L.anniversairesProches([{ nom: 'A', anniv: '--12-06' }, { nom: 'B', anniv: '--01-01' }, { nom: 'C' }], 7, new Date(2026, 11, 5)).map(x => x.contact.nom), ['A']);

// --- statistiques ---
const st = L.statistiques([{ canal: 'sms', envois: [{ etat: 'livre', liste: 'F' }, { etat: 'envoye', liste: 'F' }, { etat: 'echec', detail: 'Pas de réseau', liste: 'F' }, { etat: 'incertain', liste: 'A' }] }]);
egal('stats taux', st.taux, 50);
egal('stats raisons', st.raisons, [{ raison: 'Pas de réseau', n: 1 }]);
egal('stats par liste', st.parListe.map(x => x.liste + ':' + x.total), ['F:3', 'A:1']);



// --- canaux ---
const ce = L.preparer([{ id: 'a', nom: 'A', prenom: 'A', numero: '', email: 'A@Mail.fr', liste: 'X' }, { id: 'b', nom: 'B', prenom: 'B', numero: '06 12 34 56 78', email: '', liste: 'X' }], { defaut: 'Salut {Prénom}', canal: 'email' });
egal('email valide', ce.map(L.envoyable), [true, false]);
egal('email normalisé', ce[0].numero, 'a@mail.fr');
const cp = L.preparer([{ id: 'a', nom: 'A', prenom: 'A', numero: '', liste: 'X' }], { defaut: 'Salut', canal: 'partage' });
egal('partage sans numéro', L.envoyable(cp[0]), true);
const gm = L.importerContacts(L.parseCsv('Prénom,Nom,E-mail\nAnne,Roy,anne@exemple.fr\nZoé,Lin,\n'), '33');
egal('import e-mail seul', [gm.contacts.length, gm.contacts[0].emails, gm.ignores], [1, ['anne@exemple.fr'], 1]);

// ---- retours : qui répond, qui ne répond pas
const env = (nom, num, etat, retour, liste) => ({ nom: nom, numero: num, etat: etat, retour: retour, liste: liste || 'Amis' });
const rt = L.retours([
  { envois: [env('Anne', '+33 6 11 22 33 44', 'envoye', 'oui'), env('Paul', '06 55 66 77 88', 'livre', 'non'), env('Zoé', '0699887766', 'envoye', ''), env('Échec', '0600000000', 'echec', ''), env('Luc', '0611000000', 'envoye', 'oui', 'Famille')] },
  { envois: [env('Anne', '0611223344', 'envoye', 'non'), env('Paul', '+33655667788', 'envoye', 'non'), env('Luc', '0611000000', 'envoye', 'oui', 'Famille')] }
]);
egal('retours : partis / oui / non / inconnu', [rt.totaux.parti, rt.totaux.oui, rt.totaux.non, rt.totaux.inconnu], [8 - 1, 3, 3, 1]);
egal('retours : un échec ne compte pas', rt.totaux.parti, 7);
egal('retours : taux sur les renseignés seulement', rt.taux, 50);
egal('retours : même contact regroupé par numéro', rt.repondent.concat(rt.parfois, rt.silencieux).length + rt.inconnus, 4);
egal('retours : Luc répond toujours', rt.repondent.map(x => x.nom + x.taux), ['Luc100']);
egal('retours : Anne répond parfois', rt.parfois.map(x => x.nom + x.taux), ['Anne50']);
egal('retours : Paul ne répond jamais', rt.silencieux.map(x => x.nom + ':' + x.non), ['Paul:2']);
egal('retours : Zoé inconnue, jamais comptée comme silence', [rt.inconnus, rt.silencieux.length], [1, 1]);
egal('retours : par liste', rt.parListe.map(x => x.liste + x.taux), ['Famille100', 'Amis25']);
egal('retours : rien de renseigné => pas de taux', L.retours([{ envois: [env('A', '0611', 'envoye', '')] }]).taux, null);

console.log(ok + ' réussis, ' + ko + ' échec(s)');
process.exit(ko ? 1 : 0);
