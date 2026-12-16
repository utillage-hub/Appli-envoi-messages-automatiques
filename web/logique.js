/* Logique pure de l'appli (sans écran, sans Android) : testée avec Node.
   Écrite pour d'anciens navigateurs (Chrome 78) : pas de ?. ni ??, pas de replaceAll. */
(function (racine) {
  'use strict';

  // ---------------------------------------------------------------- comptage des SMS
  // Alphabet GSM 7 bits (norme 3GPP 23.038)
  var GSM_BASE = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
  var GSM_EXT = '^{}\\[~]|€'; // chaque caractère compte pour 2

  function estBase(c) { return GSM_BASE.indexOf(c) >= 0 && c !== '\u001b'; }
  function estExt(c) { return GSM_EXT.indexOf(c) >= 0; }

  /** Compte les SMS d'un texte. Estimation : Android fait la découpe réelle. */
  function compter(texte) {
    texte = String(texte == null ? '' : texte);
    var cars = Array.from(texte), nonGsm = [], gsm = true, unitesGsm = 0, i;
    for (i = 0; i < cars.length; i++) {
      var c = cars[i];
      if (estBase(c)) unitesGsm += 1;
      else if (estExt(c)) unitesGsm += 2;
      else { gsm = false; if (nonGsm.indexOf(c) < 0) nonGsm.push(c); }
    }
    var unites, seul, multi;
    if (gsm) { unites = unitesGsm; seul = 160; multi = 153; }
    else { unites = texte.length; seul = 70; multi = 67; } // UTF-16 : un emoji = 2 unités
    var morceaux = unites === 0 ? 0 : (unites <= seul ? 1 : Math.ceil(unites / multi));
    var capacite = morceaux <= 1 ? seul : morceaux * multi;
    return { caracteres: cars.length, unites: unites, encodage: gsm ? 'GSM' : 'UCS2', morceaux: morceaux, restant: capacite - unites, nonGsm: nonGsm };
  }

  var TYPO = [
    [/[‘’ʼ`´]/g, "'"], [/[“”«»„]/g, '"'],
    [/…/g, '...'], [/[–—−]/g, '-'], [/ | | /g, ' '], [/œ/g, 'oe'], [/Œ/g, 'OE']
  ];
  var ACCENTS = {
    'â': 'a', 'ê': 'e', 'î': 'i', 'ô': 'o', 'û': 'u', 'ë': 'e', 'ï': 'i', 'ç': 'c',
    'Â': 'A', 'Ê': 'E', 'Î': 'I', 'Ô': 'O', 'Û': 'U', 'Ë': 'E', 'Ï': 'I', 'À': 'A', 'È': 'E', 'Ù': 'U', 'ÿ': 'y'
  };
  /** Remplace la typographie (’ « » … –). Avec sansAccents : retire aussi ê, ç, â… (é, è, à, ù restent). */
  function simplifier(texte, sansAccents) {
    var t = String(texte == null ? '' : texte), i;
    for (i = 0; i < TYPO.length; i++) t = t.replace(TYPO[i][0], TYPO[i][1]);
    if (sansAccents) t = Array.from(t).map(function (c) { return ACCENTS[c] !== undefined ? ACCENTS[c] : c; }).join('');
    return t;
  }

  // ---------------------------------------------------------------- numéros
  function normaliser(brut, paysDefaut) {
    paysDefaut = paysDefaut || '33';
    var s = String(brut == null ? '' : brut).replace(/[\s.\-()  ]/g, '');
    if (s === '') return { n: '', valide: false, fixe: false, raison: 'Numéro vide' };
    if (s.indexOf('00') === 0) s = '+' + s.slice(2);
    if (s.charAt(0) !== '+') {
      if (s.charAt(0) === '0') s = '+' + paysDefaut + s.slice(1);
      else if (/^\d+$/.test(s)) s = '+' + s;
    }
    if (!/^\+\d{8,15}$/.test(s)) return { n: s, valide: false, fixe: false, raison: 'Format de numéro invalide' };
    var fixe = false, raison = '';
    if (s.indexOf('+33') === 0) {
      var r = s.slice(3);
      if (r.length !== 9) return { n: s, valide: false, fixe: false, raison: 'Numéro français : 10 chiffres attendus' };
      if (/^[1-59]/.test(r)) { fixe = true; raison = 'Numéro fixe : ne reçoit pas de SMS'; }
      else if (/^8/.test(r)) return { n: s, valide: false, fixe: false, raison: 'Numéro spécial (08) : pas de SMS' };
    }
    return { n: s, valide: true, fixe: fixe, raison: raison };
  }

  /** Numéro lisible : +33 6 12 34 56 78 */
  function joli(n) {
    var s = String(n || '');
    var m = /^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(s);
    return m ? '0' + m[1] + ' ' + m[2] + ' ' + m[3] + ' ' + m[4] + ' ' + m[5] : s;
  }

  // ---------------------------------------------------------------- variables
  function cle(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim(); }

  var INTEGREES = ['prenom', 'surnom', 'nom', 'nom complet', 'annee', 'annee suivante', 'annee voeux'];

  /** Année à souhaiter : de novembre à décembre on souhaite l'année suivante. */
  function anneeVoeux(date) { var d = date || new Date(); return d.getFullYear() + (d.getMonth() >= 10 ? 1 : 0); }

  function valeurIntegree(k, c, date) {
    switch (k) {
      case 'prenom': return c.prenom || '';
      case 'surnom': return c.surnom || '';
      case 'nom': return c.famille || '';
      case 'nom complet': return c.nom || '';
      case 'annee': return String((date || new Date()).getFullYear());
      case 'annee suivante': return String((date || new Date()).getFullYear() + 1);
      case 'annee voeux': return String(anneeVoeux(date));
      default: return null;
    }
  }

  function champValeur(nom, c, commun) {
    var k = cle(nom), p, ch = c.champs || {}, co = commun || {};
    for (p in ch) if (Object.prototype.hasOwnProperty.call(ch, p) && cle(p) === k && ch[p] !== '') return String(ch[p]);
    for (p in co) if (Object.prototype.hasOwnProperty.call(co, p) && cle(p) === k && co[p] !== '') return String(co[p]);
    return '';
  }

  function estChampLibre(nom) { return nom.trim() !== '' && INTEGREES.indexOf(cle(nom)) < 0; }

  /**
   * Remplace les {variables}. Plusieurs choix séparés par | : {Surnom|Prénom|cher ami} prend le premier non vide ;
   * un choix qui n'est pas une variable connue est le texte de secours. Les noms qui ne sont pas intégrés
   * ({Date}, {Produit}, {Code}…) sont des champs libres : valeur du contact, sinon valeur commune.
   * Retourne {texte, manque}.
   */
  function appliquer(modele, contact, commun, date) {
    var manque = false;
    var t = String(modele == null ? '' : modele).replace(/\{([^{}]+)\}/g, function (tout, corps) {
      var choix = corps.split('|'), i, v, nom;
      for (i = 0; i < choix.length; i++) {
        nom = choix[i];
        v = valeurIntegree(cle(nom), contact, date);
        if (v === null) {
          // dernier choix d'une liste : texte de secours ; sinon champ libre (contact, puis valeur commune)
          if (i === choix.length - 1 && choix.length > 1) return nom.trim();
          v = champValeur(nom, contact, commun);
        }
        if (v) return v;
      }
      manque = true;
      return '';
    });
    t = t.replace(/[ \t]+([,.])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+|[ \t]+$/g, '');
    return { texte: t, manque: manque };
  }

  /** Champs libres utilisés dans un modèle : à renseigner une fois pour tous (Date, Lieu, Produit…). */
  function champsLibres(modele) {
    var res = [], vus = {};
    String(modele || '').replace(/\{([^{}]+)\}/g, function (tout, corps) {
      var choix = corps.split('|'), i;
      for (i = 0; i < choix.length; i++) {
        var nom = choix[i].trim();
        if (!estChampLibre(nom)) continue;
        if (i === choix.length - 1 && choix.length > 1) continue; // secours texte
        if (!vus[cle(nom)]) { vus[cle(nom)] = true; res.push(nom); }
      }
      return tout;
    });
    return res;
  }

  // ---------------------------------------------------------------- mention STOP (listes commerciales)
  var MENTION_STOP = 'Pour ne plus recevoir de messages, repondre STOP.';
  function ajouterStop(texte, mention) {
    var m = mention || MENTION_STOP;
    if (/\bSTOP\b/.test(texte)) return texte;
    return texte + '\n' + m;
  }

  // ---------------------------------------------------------------- CSV (Google Contacts, Excel exporté en CSV)
  function parseCsv(texte) {
    var t = String(texte == null ? '' : texte).replace(/^﻿/, '');
    var ligne1 = t.split(/\r?\n/)[0] || '';
    var delim = ',', best = 0, d, cand = [',', ';', '\t'];
    for (d = 0; d < cand.length; d++) { var n = ligne1.split(cand[d]).length; if (n > best) { best = n; delim = cand[d]; } }
    var rows = [], row = [], champ = '', dans = false, i, c;
    for (i = 0; i < t.length; i++) {
      c = t.charAt(i);
      if (dans) {
        if (c === '"') { if (t.charAt(i + 1) === '"') { champ += '"'; i++; } else dans = false; } else champ += c;
      } else if (c === '"') dans = true;
      else if (c === delim) { row.push(champ); champ = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && t.charAt(i + 1) === '\n') i++;
        row.push(champ); champ = ''; rows.push(row); row = [];
      } else champ += c;
    }
    if (champ !== '' || row.length) { row.push(champ); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }

  /** Date de naissance : « 1985-03-12 », « 12/03/1985 », « --03-12 », « 12/03 ». -> {mois, jour, annee|null} */
  function parseAnniv(s) {
    s = String(s || '').trim();
    var m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return valideAnniv(+m[2], +m[3], +m[1]);
    if ((m = /^--(\d{1,2})-(\d{1,2})$/.exec(s))) return valideAnniv(+m[1], +m[2], null);
    if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s))) return valideAnniv(+m[2], +m[1], +m[3]);
    if ((m = /^(\d{1,2})[\/.-](\d{1,2})$/.exec(s))) return valideAnniv(+m[2], +m[1], null);
    return null;
  }
  function valideAnniv(mois, jour, annee) {
    if (mois < 1 || mois > 12 || jour < 1 || jour > 31) return null;
    return { mois: mois, jour: jour, annee: annee && annee > 1900 ? annee : null };
  }

  var COL = {
    prenom: ['prenom', 'first name', 'given name', 'firstname', 'prenoms'],
    famille: ['nom', 'last name', 'family name', 'lastname', 'nom de famille'],
    complet: ['nom complet', 'name', 'full name', 'display name', 'nom affiche', 'contact'],
    surnom: ['surnom', 'nickname', 'pseudo'],
    libelles: ['libelles', 'libelle', 'labels', 'label', 'groupes', 'groupe', 'group membership', 'categories', 'categorie'],
    anniv: ['anniversaire', 'birthday', 'date de naissance', 'naissance'],
    mails: ['email', 'e-mail', 'mail', 'courriel', 'adresse e-mail', 'e-mail 1 - value', 'email 1 - value']
  };
  function estTel(h) { return /^(phone \d+ - value|(tel|telephone|mobile|portable|numero|gsm)( \d+)?|mobile phone|home phone|work phone)$/.test(h); }
  function cherche(h, liste) { return liste.indexOf(h) >= 0; }

  /**
   * Transforme un CSV en contacts. Reconnaît les colonnes de Google Contacts (First Name, Phone 1 - Value, Labels…)
   * et les noms français usuels. Les autres colonnes remplies deviennent des champs personnalisés.
   */
  function importerContacts(rows, pays) {
    if (!rows.length) return { contacts: [], libelles: [], colonnes: {}, ignores: 0 };
    var ent = rows[0].map(cle), idx = { tels: [], champs: [] }, k;
    ent.forEach(function (h, i) {
      if (cherche(h, COL.prenom) && idx.prenom === undefined) idx.prenom = i;
      else if (cherche(h, COL.famille) && idx.famille === undefined) idx.famille = i;
      else if (cherche(h, COL.complet) && idx.complet === undefined) idx.complet = i;
      else if (cherche(h, COL.surnom) && idx.surnom === undefined) idx.surnom = i;
      else if (cherche(h, COL.libelles) && idx.libelles === undefined) idx.libelles = i;
      else if (cherche(h, COL.anniv) && idx.anniv === undefined) idx.anniv = i;
      else if (cherche(h, COL.mails) && idx.mail === undefined) idx.mail = i;
      else if (estTel(h)) idx.tels.push(i);
      else if (h && !/ - (type|label)$/.test(h)) idx.champs.push(i);
    });
    var contacts = [], libs = {}, ignores = 0, n = 0;
    rows.slice(1).forEach(function (r) {
      var g = function (i) { return i === undefined ? '' : String(r[i] == null ? '' : r[i]).trim(); };
      var tels = [], vus = {};
      idx.tels.forEach(function (i) {
        g(i).split(/\s*:::\s*/).forEach(function (t) {
          var nn = normaliser(t, pays);
          if (t && nn.valide && !vus[nn.n]) { vus[nn.n] = true; tels.push({ n: nn.n, mobile: !nn.fixe }); }
        });
      });
      var mail = g(idx.mail).split(/\s*:::\s*/)[0];
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) mail = '';
      if (!tels.length && !mail) { ignores++; return; }
      var prenom = g(idx.prenom), famille = g(idx.famille), complet = g(idx.complet);
      if (!complet) complet = (prenom + ' ' + famille).trim() || (tels.length ? tels[0].n : mail);
      if (!prenom && !famille && complet && complet !== (tels.length ? tels[0].n : mail)) { var mots = complet.split(' '); prenom = mots[0]; famille = mots.slice(1).join(' '); }
      var ids = [];
      g(idx.libelles).split(/\s*(?::::?|;|\|)\s*/).forEach(function (l) {
        l = l.replace(/^\*\s*/, '').trim();
        if (l && l !== 'myContacts') { var kk = cle(l); if (!libs[kk]) libs[kk] = { id: 'imp:' + kk, nom: l, n: 0 }; libs[kk].n++; ids.push(libs[kk].id); }
      });
      var champs = {};
      idx.champs.forEach(function (i) { if (g(i)) champs[String(rows[0][i]).trim()] = g(i); });
      n++;
      contacts.push({ id: 'imp-' + n, nom: complet, prenom: prenom, famille: famille, surnom: g(idx.surnom), numeros: tels, emails: mail ? [mail] : [], libelles: ids,
        anniv: idx.anniv !== undefined ? g(idx.anniv) : '', champs: champs, source: 'import' });
    });
    var liste = Object.keys(libs).map(function (kk) { return libs[kk]; });
    for (k in idx) if (!Object.prototype.hasOwnProperty.call(idx, k)) delete idx[k];
    return { contacts: contacts, libelles: liste, colonnes: { telephones: idx.tels.length, champs: idx.champs.length, libelles: idx.libelles !== undefined, anniversaires: idx.anniv !== undefined }, ignores: ignores };
  }

  // ---------------------------------------------------------------- anniversaires
  var JOUR = 86400000;
  function debutJour(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  /** Jours avant le prochain anniversaire (0 = aujourd'hui). Retourne {jours, date, age|null} ou null. */
  function prochainAnniv(anniv, aujourdhui) {
    var a = typeof anniv === 'string' ? parseAnniv(anniv) : anniv;
    if (!a) return null;
    var auj = debutJour(aujourdhui || new Date());
    var an = auj.getFullYear();
    var cible = new Date(an, a.mois - 1, a.jour);
    if (a.mois === 2 && a.jour === 29 && cible.getMonth() !== 1) cible = new Date(an, 1, 28);
    if (cible < auj) { cible = new Date(an + 1, a.mois - 1, a.jour); if (a.mois === 2 && a.jour === 29 && cible.getMonth() !== 1) cible = new Date(an + 1, 1, 28); }
    return { jours: Math.round((cible - auj) / JOUR), date: cible, age: a.annee ? cible.getFullYear() - a.annee : null };
  }
  /** Anniversaires dans les `jours` prochains jours, triés. */
  function anniversairesProches(contacts, jours, aujourdhui) {
    var res = [];
    contacts.forEach(function (c) {
      var p = prochainAnniv(c.anniv, aujourdhui);
      if (p && p.jours <= jours) res.push({ contact: c, jours: p.jours, date: p.date, age: p.age });
    });
    res.sort(function (x, y) { return x.jours - y.jours || (x.contact.nom || '').localeCompare(y.contact.nom || ''); });
    return res;
  }

  // ---------------------------------------------------------------- préparer la liste d'envoi
  /**
   * contacts : [{id, nom, prenom, famille, surnom, champs, numero, liste}]
   * options : {defaut, parListe, commun, typesListe:{idListe:'commercial'}, desinscrits:{numero:true}, mention, pays, date, canal:'sms'|'whatsapp'|'email'|'partage'}
   */
  function preparer(contacts, options, pays) {
    var o = options || {}, vus = {}, lignes = [], i;
    pays = pays || o.pays;
    for (i = 0; i < contacts.length; i++) {
      var c = contacts[i];
      var canal = o.canal || 'sms';
      var num = normaliser(c.numero, pays);
      if (canal === 'email') {
        var mel = String(c.email || '').trim();
        num = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mel) ? { n: mel.toLowerCase(), valide: true, fixe: false, raison: '' } : { n: mel, valide: false, fixe: false, raison: 'Pas d\'adresse e-mail' };
      } else if (canal === 'partage') {
        num = { n: num.n || String(c.numero || ''), valide: true, fixe: false, raison: '' };
      }
      var modele = (o.parListe && o.parListe[c.liste] !== undefined) ? o.parListe[c.liste] : o.defaut;
      var r = appliquer(modele, c, o.commun, o.date);
      var commercial = !!(o.typesListe && o.typesListe[c.liste] === 'commercial');
      var texte = commercial && r.texte ? ajouterStop(r.texte, o.mention) : r.texte;
      var ligne = {
        id: c.id, nom: c.nom || c.prenom || c.numero, liste: c.liste, numero: num.n, texte: texte, manque: r.manque,
        valide: num.valide, fixe: num.fixe, doublon: false, desinscrit: false, commercial: commercial, avertissement: num.raison || ''
      };
      if (num.valide && canal !== 'email' && commercial && o.desinscrits && o.desinscrits[num.n]) { ligne.desinscrit = true; ligne.avertissement = 'Désinscrit : ne plus contacter'; }
      if (num.valide && !ligne.desinscrit && canal !== 'partage') {
        if (vus[num.n]) { ligne.doublon = true; ligne.avertissement = 'Doublon : ' + vus[num.n]; } else vus[num.n] = ligne.nom;
      }
      ligne.compte = compter(texte);
      lignes.push(ligne);
    }
    return lignes;
  }

  function envoyable(l) { return l.valide && !l.fixe && !l.doublon && !l.desinscrit && l.texte.length > 0; }
  function totalMorceaux(lignes) {
    var t = 0, i;
    for (i = 0; i < lignes.length; i++) if (envoyable(lignes[i]) && !lignes[i].exclu) t += Math.max(1, lignes[i].compte.morceaux);
    return t;
  }
  function formatDuree(s) {
    s = Math.round(s);
    if (s < 60) return s + ' s';
    var m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return m + ' min' + (r >= 30 ? ' 30 s' : '');
    return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  }

  // ---------------------------------------------------------------- statistiques
  /** campagnes : [{id, titre, cree, etat, canal, compte:{etat:n}, envois:[{etat, detail, liste}]}] */
  function statistiques(campagnes) {
    var tot = { envoye: 0, livre: 0, echec: 0, incertain: 0, annule: 0, attente: 0, en_cours: 0, total: 0 };
    var raisons = {}, parListe = {}, parCanal = {};
    campagnes.forEach(function (c) {
      var canal = c.canal || 'sms';
      (c.envois || []).forEach(function (e) {
        tot.total++; tot[e.etat] = (tot[e.etat] || 0) + 1;
        if (e.etat === 'echec' && e.detail) raisons[e.detail] = (raisons[e.detail] || 0) + 1;
        var l = e.liste || '(sans liste)';
        parListe[l] = parListe[l] || { liste: l, total: 0, ok: 0, echec: 0 };
        parListe[l].total++;
        if (e.etat === 'envoye' || e.etat === 'livre') parListe[l].ok++;
        if (e.etat === 'echec') parListe[l].echec++;
        parCanal[canal] = parCanal[canal] || { canal: canal, total: 0, ok: 0 };
        parCanal[canal].total++;
        if (e.etat === 'envoye' || e.etat === 'livre') parCanal[canal].ok++;
      });
    });
    var tentes = tot.envoye + tot.livre + tot.echec + tot.incertain;
    return {
      totaux: tot, tentes: tentes, reussis: tot.envoye + tot.livre,
      taux: tentes ? Math.round((tot.envoye + tot.livre) * 100 / tentes) : null,
      raisons: Object.keys(raisons).map(function (k) { return { raison: k, n: raisons[k] }; }).sort(function (a, b) { return b.n - a.n; }),
      parListe: Object.keys(parListe).map(function (k) { return parListe[k]; }).sort(function (a, b) { return b.total - a.total; }),
      parCanal: Object.keys(parCanal).map(function (k) { return parCanal[k]; })
    };
  }

  // ---------------------------------------------------------------- retours : qui répond, qui ne répond pas
  function cleNumero(n) { var d = String(n || '').replace(/[^0-9]/g, ''); return d.length > 9 ? d.slice(-9) : d; }
  // Un message compte s'il est parti (envoyé ou remis). e.retour : « oui », « non » ou vide (inconnu : jamais compté comme un silence).
  function retours(campagnes) {
    var tot = { parti: 0, oui: 0, non: 0, inconnu: 0 }, contacts = {}, listes = {};
    campagnes.forEach(function (c) {
      (c.envois || []).forEach(function (e) {
        if (e.etat !== 'envoye' && e.etat !== 'livre') return;
        var r = e.retour === 'oui' || e.retour === 'non' ? e.retour : 'inconnu';
        tot.parti++; tot[r]++;
        var k = cleNumero(e.numero) || String(e.nom || '?');
        var x = contacts[k] = contacts[k] || { nom: e.nom || e.numero, numero: e.numero, envois: 0, oui: 0, non: 0, inconnu: 0 };
        if (e.nom && !x.nom) x.nom = e.nom;
        x.envois++; x[r]++;
        var l = e.liste || '(sans liste)';
        var y = listes[l] = listes[l] || { liste: l, oui: 0, non: 0, inconnu: 0 };
        y[r]++;
      });
    });
    function taux(o) { var n = o.oui + o.non; return n ? Math.round(o.oui * 100 / n) : null; }
    var tous = Object.keys(contacts).map(function (k) {
      var x = contacts[k]; x.taux = taux(x);
      x.statut = x.oui + x.non === 0 ? 'inconnu' : (x.oui === 0 ? 'silencieux' : (x.oui * 2 > x.oui + x.non ? 'repond' : 'parfois'));
      return x;
    });
    function par(f) { return function (a, b) { return f(b) - f(a) || String(a.nom).localeCompare(String(b.nom)); }; }
    return {
      totaux: tot, renseignes: tot.oui + tot.non, taux: taux(tot),
      repondent: tous.filter(function (x) { return x.statut === 'repond'; }).sort(par(function (x) { return x.taux * 1000 + x.oui; })),
      parfois: tous.filter(function (x) { return x.statut === 'parfois'; }).sort(par(function (x) { return x.taux * 1000 + x.oui; })),
      silencieux: tous.filter(function (x) { return x.statut === 'silencieux'; }).sort(par(function (x) { return x.non; })),
      inconnus: tous.filter(function (x) { return x.statut === 'inconnu'; }).length,
      parListe: Object.keys(listes).map(function (k) { var y = listes[k]; y.taux = taux(y); return y; })
        .filter(function (y) { return y.taux !== null; }).sort(function (a, b) { return b.taux - a.taux; })
    };
  }

  var API = {
    compter: compter, simplifier: simplifier, normaliser: normaliser, joli: joli, cle: cle,
    appliquer: appliquer, champsLibres: champsLibres, anneeVoeux: anneeVoeux, ajouterStop: ajouterStop, MENTION_STOP: MENTION_STOP,
    parseCsv: parseCsv, parseAnniv: parseAnniv, importerContacts: importerContacts,
    prochainAnniv: prochainAnniv, anniversairesProches: anniversairesProches,
    preparer: preparer, envoyable: envoyable, totalMorceaux: totalMorceaux, formatDuree: formatDuree, statistiques: statistiques, retours: retours, cleNumero: cleNumero,
    variablesInconnues: function (modele) { return []; } // conservé pour compatibilité : tout nom inconnu est un champ libre
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else racine.Logique = API;
})(typeof window !== 'undefined' ? window : this);
