/**
 * ROBOT DES SONDES — Boucherie El Fen (BHVA Gestion)
 * ---------------------------------------------------------------------------------------------------------------
 * Toutes les 5 minutes, ce robot :
 *   1. se connecte au compte X-Sense réservé au robot (les capteurs lui sont partagés depuis le compte principal) ;
 *   2. lit la température et l'humidité de chaque thermomètre X-Sense ;
 *   3. les écrit dans la base de l'appli (onglet Températures : valeurs en direct + courbes) ;
 *   4. remplit tout seul le relevé du matin (10 h) et du soir (19 h) pour les équipements reliés à une sonde ;
 *   5. prévient sur le téléphone (appli ntfy) quand une salle reste hors de sa plage, quand une sonde ne donne plus
 *      de mesure, ou quand X-Sense ne répond plus.
 *
 * ATTENTION : X-Sense ne propose pas d'accès officiel. Ce robot parle à leurs serveurs comme le fait leur appli
 * (même méthode que le module libre « python-xsense »). Si X-Sense change quelque chose, la lecture peut s'arrêter :
 * l'appli l'affiche et le robot prévient. L'appli X-Sense du téléphone, elle, continue de marcher normalement.
 *
 * INSTALLATION (une seule fois, avec le compte Google de la boucherie) :
 *   1. script.google.com → Nouveau projet → coller tout ce fichier à la place du code affiché → Enregistrer.
 *   2. Roue dentée « Paramètres du projet » → Propriétés du script → ajouter deux propriétés :
 *        XSENSE_COMPTE         l'adresse du compte X-Sense réservé au robot
 *        XSENSE_MOT_DE_PASSE   son mot de passe (il reste dans Google, personne d'autre ne le voit)
 *   3. Retour dans l'éditeur : choisir la fonction « tester » → Exécuter → accepter les autorisations.
 *      Le journal doit afficher les capteurs avec leur température, puis « Le robot est en route ».
 *      C'est fini : « tester » met lui-même le robot en route, il relit les sondes toutes les 5 minutes.
 *
 * Pour arrêter le robot : fonction « arreter ».
 */

const CONFIG = {
  MINUTES: 5,                 // une lecture toutes les 5 minutes
  HEURE_MATIN: 10,            // le relevé du matin est rempli à partir de 10 h
  HEURE_SOIR: 19,             // le relevé du soir est rempli à partir de 19 h
  ALERTE_APRES_MIN: 30,       // une salle doit rester hors plage 30 minutes avant d'alerter (ouverture de porte, dégivrage…)
  RAPPEL_MIN: 120,            // tant que ça dure : un rappel toutes les 2 heures
  FRAICHEUR_MIN: 90,          // une mesure plus vieille que ça n'est pas utilisée pour les relevés ni pour les alertes
  MUET_MIN: 180,              // une sonde sans nouvelle mesure depuis 3 heures : on prévient
  PANNE_MIN: 30,              // X-Sense injoignable depuis 30 minutes : on prévient
  DIRECT_MIN: 2,              // à chaque lecture, on demande aux sondes d'envoyer leurs mesures en direct pendant 2 minutes (comme quand l'appli X-Sense
                              // est ouverte). Sans cette demande, X-Sense ne rafraîchit une sonde qu'environ une fois par heure. 0 = ne pas demander.
  ATTENTE_DIRECT_S: 6,        // secondes laissées aux sondes pour répondre avant de lire
  PROJET: 'bhva-gestion',
  CLE_API: 'AIzaSyAuEx9IUK0JdWXJeLgFj86IB0-KCdwaf4U',  // clé publique de l'appli (déjà visible dans le site)
  NTFY_SUJET: 'bhva-factures-bxq7cn',                   // même sujet ntfy que le robot des factures → téléphone d'Adam
  LIEN_APPLI: 'https://bhva59-dev.github.io/bhva-gestion/#temperatures',
  XS_API: 'https://api.x-sense-iot.com',
  XS_GENRE: '1', XS_VERSION: 'v1.22.0_20240914.1', XS_CODE: '1220'
};

/* ======================================================================================================
   Fonctions à lancer à la main (menu déroulant en haut de l'éditeur, puis ▶ Exécuter)
   ====================================================================================================== */

/* Vérifie tout, étape par étape, sans rien installer. Le journal dit exactement où ça bloque. */
function tester() {
  const p = PropertiesService.getScriptProperties();
  ['xs_service', 'xs_jetons', 'xs_rafraichir', 'xs_aws', 'xs_plan', 'xs_pause', 'xs_moi'].forEach(k => p.deleteProperty(k));
  Logger.log('1/6 Identifiants…');
  if (!compte_() || !p.getProperty('XSENSE_MOT_DE_PASSE')) throw new Error('Il manque XSENSE_COMPTE ou XSENSE_MOT_DE_PASSE dans Paramètres du projet → Propriétés du script.');
  Logger.log('     présents.');
  Logger.log('2/6 Adresse du service X-Sense…');
  const c = service_();
  Logger.log('     trouvé (région ' + c.region + ').');
  Logger.log('3/6 Connexion au compte…');
  const s = session_();
  Logger.log('     connecté.');
  Logger.log('4/6 Clés de lecture…  reçues.');
  Logger.log('5/6 Liste des capteurs…');
  const pl = plan_(s, true);
  const noms = Object.keys(pl.ent).map(sn => pl.ent[sn].nom + ' (' + pl.ent[sn].type + ')');
  Logger.log('     ' + (noms.length ? noms.join(' · ') : 'aucun appareil'));
  Logger.log('6/6 Températures…');
  const r = relever_(true);
  r.liste.forEach(x => Logger.log('     ' + x.nom + ' : ' + virgule_(x.temp) + ' °C' + (x.hum == null ? '' : ' · ' + Math.round(x.hum) + ' %') + (x.maj ? ' · mesure de ' + heure_(new Date(x.maj)) : '') + (x.eqNom ? ' · relié à « ' + x.eqNom + ' »' : ' · pas encore relié à un équipement de l\'appli')));
  poser_();
  Logger.log('Tout marche : ' + r.liste.length + ' sonde(s) lue(s), écrites dans l\'appli.');
  Logger.log('Le robot est en route : il relit les sondes tout seul toutes les ' + CONFIG.MINUTES + ' minutes. Tu peux fermer cette page.');
}

/* Met le robot en route : une lecture toutes les 5 minutes. */
function installer() {
  poser_();
  const r = relever_(true);
  Logger.log('Robot des sondes installé (lecture toutes les ' + CONFIG.MINUTES + ' minutes). ' + r.liste.length + ' sonde(s) lue(s) à l\'instant.');
}

function poser_() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'toutesLes5Minutes') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('toutesLes5Minutes').timeBased().everyMinutes(CONFIG.MINUTES).create();
}

/* Arrête le robot (les mesures déjà enregistrées restent dans l'appli). */
function arreter() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'toutesLes5Minutes') ScriptApp.deleteTrigger(t); });
  Logger.log('Robot des sondes arrêté.');
}

/* Pour vérifier que les alertes arrivent bien sur le téléphone. */
function testerNotification() {
  envoyer_('Essai du robot des sondes', 'Si tu lis ça, les alertes de température arriveront bien ici.', 'thermometer', 3);
  Logger.log('Notification d\'essai envoyée sur le sujet ntfy « ' + sujet_() + ' ».');
}

/* Montre ce que X-Sense renvoie, sans les valeurs sensibles (à copier à Claude si une sonde n'apparaît pas). */
function voirBrut() {
  const s = session_(); const pl = plan_(s, true);
  const lots = demandes_(s, pl, true); const reps = UrlFetchApp.fetchAll(lots.demandes);
  Logger.log('Appareils : ' + JSON.stringify(Object.keys(pl.ent).map(sn => ({ sn: '…' + sn.slice(-4), nom: pl.ent[sn].nom, type: pl.ent[sn].type, station: pl.ent[sn].station ? '…' + pl.ent[sn].station.slice(-4) : '' }))));
  lots.idx.forEach((x, i) => {
    const code = reps[i].getResponseCode(); let texte = reps[i].getContentText();
    try { texte = JSON.stringify(masquer_(JSON.parse(texte))); } catch (e) { }
    Logger.log('[' + code + '] …' + x.pg.chose.slice(-4) + ' / ' + x.nom.replace(/[0-9A-F]{6,}/gi, m => '…' + m.slice(-4)) + ' → ' + texte.slice(0, 1500));
  });
}

/* Appelée par le déclencheur toutes les 5 minutes. */
function toutesLes5Minutes() {
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(1000)) return;                      // la lecture précédente n'est pas finie
  try { relever_(false); }
  catch (e) { Logger.log('Lecture impossible : ' + (e && e.message || e)); try { panne_(e); } catch (e2) { Logger.log('Panne non signalée : ' + e2); } }
  finally { verrou.releaseLock(); }
}

/* ======================================================================================================
   Une lecture complète
   ====================================================================================================== */
function relever_(bavard) {
  inscrire_();
  let lu;
  try { lu = lire_(); }
  catch (e) {
    if (!e.session && !e.aws) throw e;
    oublier_(e.aws ? ['xs_aws'] : ['xs_jetons', 'xs_aws']);     // session ou clés périmées : on recommence une fois
    lu = lire_();
  }
  const maintenant = Date.now(); const etat = lireJson_('xs_etat') || {};
  etat.vu = etat.vu || {}; etat.al = etat.al || {}; etat.muet = etat.muet || {};
  const eqs = lu.eqs; const prises = {}; const points = {}; const liste = [];
  const cle = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  Object.keys(lu.releves).sort((a, b) => lu.pl.ent[a].nom.localeCompare(lu.pl.ent[b].nom)).forEach(sn => {
    const r = lu.releves[sn]; const ent = lu.pl.ent[sn];
    const majMs = r.maj ? (r.maj > 1e12 ? r.maj : r.maj * 1000) : 0;
    const age = majMs ? (maintenant - majMs) / 60000 : 0;
    const frais = age <= CONFIG.FRAICHEUR_MIN && r.enLigne !== false;
    const temp = Math.round(r.temp * 10) / 10;
    /* équipement de l'appli relié à cette sonde : lien choisi dans l'appli, sinon même nom */
    let eq = eqs.filter(e => e.sonde === sn)[0];
    if (!eq) eq = eqs.filter(e => !e.sonde && !prises[e.id] && cle(e.nom) && cle(e.nom) === cle(ent.nom))[0];
    if (eq) prises[eq.id] = sn;
    const hors = !!eq && frais && ((eq.min != null && temp < eq.min) || (eq.max != null && temp > eq.max));
    /* un point de courbe par nouvelle mesure (pas de point répété quand la sonde n'a rien envoyé de neuf) */
    const repere = majMs || maintenant;
    if (!majMs || majMs > (etat.vu[sn] || 0)) {
      const quand = new Date(repere); const jour = Utilities.formatDate(quand, 'Europe/Paris', 'yyyy-MM-dd');
      ((points[jour] = points[jour] || {})['k' + sn.replace(/[^A-Za-z0-9]/g, '_')] = []).push(Utilities.formatDate(quand, 'Europe/Paris', 'HHmm') + ';' + temp + ';' + (r.hum == null ? '' : Math.round(r.hum)));
      etat.vu[sn] = repere;
    }
    const ligne = { sn: sn, nom: ent.nom || 'Sonde', type: ent.type || '', temp: temp, hum: r.hum == null ? null : Math.round(r.hum), maj: majMs ? new Date(majMs).toISOString() : '', enLigne: r.enLigne !== false, eq: eq ? eq.id : '', eqNom: eq ? eq.nom : '', hors: '' };
    alerte_(etat, ligne, eq, hors, frais, age, maintenant);
    ligne.frais = frais;
    liste.push(ligne);
  });
  Object.keys(etat.vu).forEach(sn => { if (!lu.pl.ent[sn]) { delete etat.vu[sn]; delete etat.al[sn]; delete etat.muet[sn]; } });

  /* écriture dans l'appli : les valeurs en direct + les nouveaux points des courbes, en un seul envoi */
  const base = 'projects/' + CONFIG.PROJET + '/databases/(default)/documents/';
  const ecritures = [{ update: { name: base + 'sondes/direct', fields: champs_({ t: new Date(maintenant).toISOString(), ok: true, err: '', liste: liste.map(l => { const o = Object.assign({}, l); delete o.frais; return o; }) }) } }];
  Object.keys(points).forEach(jour => {
    ecritures.push({
      update: { name: base + 'sondesj/' + jour, fields: champs_({ date: jour }) }, updateMask: { fieldPaths: ['date'] },
      updateTransforms: Object.keys(points[jour]).map(k => ({ fieldPath: 's.' + k, appendMissingElements: { values: points[jour][k].map(val_) } }))
    });
  });
  valider_(ecritures);

  releveAuto_(etat, eqs, liste, maintenant);
  if (etat.panne) { if (etat.panne.p) envoyer_('Sondes : c\'est reparti', 'Le robot lit de nouveau les températures X-Sense.', 'white_check_mark', 3); delete etat.panne; }
  ecrireJson_('xs_etat', etat);
  if (bavard) Logger.log('Lecture faite : ' + liste.map(l => l.nom + ' ' + virgule_(l.temp) + ' °C').join(' · '));
  return { liste: liste };
}

/* Alertes d'une sonde : hors plage qui dure, retour à la normale, sonde muette. */
function alerte_(etat, l, eq, hors, frais, age, maintenant) {
  const sn = l.sn; let a = etat.al[sn];
  if (hors) {
    if (!a) a = etat.al[sn] = { d: maintenant, p: 0 };
    l.hors = new Date(a.d).toISOString();
    const duree = (maintenant - a.d) / 60000;
    if (duree >= CONFIG.ALERTE_APRES_MIN && (!a.p || (maintenant - a.p) / 60000 >= CONFIG.RAPPEL_MIN)) {
      envoyer_((a.p ? 'Toujours hors plage : ' : 'Température hors plage : ') + eq.nom, eq.nom + ' est à ' + virgule_(l.temp) + ' °C depuis ' + duree_(duree) + ' (attendu ' + plage_(eq) + ').', 'rotating_light', 5);
      a.p = maintenant;
    }
  } else if (a && frais) {
    if (a.p) envoyer_('Retour à la normale : ' + (eq ? eq.nom : l.nom), (eq ? eq.nom : l.nom) + ' est revenu à ' + virgule_(l.temp) + ' °C.', 'white_check_mark', 3);
    delete etat.al[sn];
  }
  if (eq && (age >= CONFIG.MUET_MIN || (l.enLigne === false && age >= CONFIG.FRAICHEUR_MIN))) {
    if (!etat.muet[sn]) { etat.muet[sn] = 1; envoyer_('Sonde muette : ' + eq.nom, 'La sonde « ' + l.nom + ' » n\'a plus envoyé de mesure depuis ' + duree_(age) + ' (pile, portée ou box internet ?).', 'warning', 4, true); }
  } else if (etat.muet[sn] && frais) delete etat.muet[sn];
}

/* Relevé du matin et du soir, rempli tout seul pour les équipements reliés à une sonde. */
function releveAuto_(etat, eqs, liste, maintenant) {
  const d = new Date(maintenant); const H = Number(Utilities.formatDate(d, 'Europe/Paris', 'H'));
  const moment = H >= CONFIG.HEURE_SOIR ? 'soir' : (H >= CONFIG.HEURE_MATIN && H < 14 ? 'matin' : '');
  if (!moment) return;
  const date = Utilities.formatDate(d, 'Europe/Paris', 'yyyy-MM-dd'); const cle = date + '-' + moment;
  if (etat.rel === cle) return;
  const vals = {}; const horsPlage = [];
  eqs.forEach(e => {
    const l = liste.filter(x => x.eq === e.id && x.frais)[0]; if (!l) return;
    vals[e.id] = l.temp;
    if ((e.min != null && l.temp < e.min) || (e.max != null && l.temp > e.max)) horsPlage.push(e.nom);
  });
  if (!Object.keys(vals).length) return;                  // aucune sonde reliée et fraîche : on réessaie à la prochaine lecture
  creer_('temperatures', 'r-' + cle, { date: date, moment: moment, heure: Utilities.formatDate(d, 'Europe/Paris', 'HH:mm'), vals: vals, par: 'Sondes', t: d.toISOString(), horsPlage: horsPlage, auto: true });
  etat.rel = cle;                                         // si quelqu'un l'avait déjà saisi à la main, on n'y touche pas
}

/* X-Sense injoignable : l'appli l'affiche tout de suite, le téléphone est prévenu si ça dure. */
function panne_(e) {
  const maintenant = Date.now(); const etat = lireJson_('xs_etat') || {};
  const message = String(e && e.message || e).slice(0, 180);
  if (!etat.panne) etat.panne = { d: maintenant, p: 0 };
  const base = 'projects/' + CONFIG.PROJET + '/databases/(default)/documents/';
  try { valider_([{ update: { name: base + 'sondes/direct', fields: champs_({ ok: false, err: message, tEssai: new Date(maintenant).toISOString(), depuis: new Date(etat.panne.d).toISOString() }) }, updateMask: { fieldPaths: ['ok', 'err', 'tEssai', 'depuis'] } }]); } catch (e2) { Logger.log('Base injoignable : ' + e2.message); }
  if (!etat.panne.p && (maintenant - etat.panne.d) / 60000 >= CONFIG.PANNE_MIN) {
    envoyer_('Sondes : lecture arrêtée', 'Le robot n\'arrive plus à lire X-Sense depuis ' + duree_((maintenant - etat.panne.d) / 60000) + ' : ' + message + '. L\'appli X-Sense du téléphone continue de marcher.', 'warning', 4, true);
    etat.panne.p = maintenant;
  }
  ecrireJson_('xs_etat', etat);
}

/* ======================================================================================================
   X-Sense : lecture des capteurs
   ====================================================================================================== */
function lire_() {
  const s = session_(); const pl = plan_(s, false);
  demanderDirect_(s, pl);
  const lots = demandes_(s, pl, false);
  lots.demandes.push({ url: url_('equipements') + '?pageSize=300', headers: { Authorization: 'Bearer ' + jeton_() }, muteHttpExceptions: true });
  const reps = UrlFetchApp.fetchAll(lots.demandes);
  const releves = {}; let refus = 0, vues = 0; const utiles = {}, codes = {};
  lots.idx.forEach((x, i) => {
    const code = reps[i].getResponseCode(); codes[code] = 1;
    if (code === 403) { refus++; return; }
    if (code !== 200) return;
    vues++;
    let corps = null; try { corps = JSON.parse(reps[i].getContentText()); } catch (e) { return; }
    if (extraire_(pl, x.pg, corps, releves)) (utiles[x.pg.chose] = utiles[x.pg.chose] || []).push(x.nom);
  });
  if (refus && !vues) { const e = new Error('X-Sense refuse les clés de lecture (403)'); e.aws = true; throw e; }
  if (lots.idx.length && !vues) { if (codes[404]) oublier_(['xs_plan']); throw new Error('X-Sense ne répond pas (réponse ' + Object.keys(codes).join(', ') + ')'); }
  if (!pl.sur) {                                           // première lecture : on retient quelles pages portent les températures
    pl.pages.forEach(pg => { pg.u = utiles[pg.chose] || []; });
    pl.sur = Object.keys(releves).length > 0; ecrireJson_('xs_plan', pl);
  }
  if (!Object.keys(releves).length) {
    oublier_(['xs_plan']);
    const vus = Object.keys(pl.ent).map(sn => pl.ent[sn].nom + ' (' + pl.ent[sn].type + ')');
    throw new Error(vus.length ? 'Aucune température trouvée chez X-Sense. Appareils vus : ' + vus.join(', ') + '. Lance « voirBrut » et copie le journal à Claude.' : 'Ce compte X-Sense ne voit aucun appareil : partage les capteurs depuis le compte principal, puis ouvre une fois l\'appli X-Sense avec le compte du robot pour accepter l\'invitation.');
  }
  /* équipements de l'appli (plages attendues, sonde reliée) */
  const rEq = reps[reps.length - 1]; let eqs = [];
  if (rEq.getResponseCode() === 200) {
    eqs = (JSON.parse(rEq.getContentText()).documents || []).map(doc => Object.assign({ id: doc.name.split('/').pop() }, deval_({ mapValue: { fields: doc.fields || {} } })))
      .filter(e => e.actif !== false && e.nom).sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
  } else if (rEq.getResponseCode() === 403) inscrire_(true);
  return { pl: pl, releves: releves, eqs: eqs };
}

/* Demande aux thermomètres d'envoyer leurs mesures tout de suite, comme le fait l'appli X-Sense quand on l'ouvre.
   Sans cela X-Sense garde une valeur vieille de près d'une heure. Si la demande échoue, on lit quand même. */
function demanderDirect_(s, pl) {
  if (!CONFIG.DIRECT_MIN) return;
  const date = new Date(), envois = [];
  pl.pages.forEach(pg => {
    if (!pg.sn) return;
    const sondes = Object.keys(pl.ent).filter(sn => pl.ent[sn].station === pg.sn && /^STH(51|0A|0B)$/i.test(pl.ent[sn].type || '')); if (!sondes.length) return;
    const corps = JSON.stringify({ state: { desired: { shadow: 'appTempData', deviceSN: sondes, source: '1', report: '1', reportDst: '1', timeoutM: String(CONFIG.DIRECT_MIN), userId: moi_(s), time: Utilities.formatDate(date, 'UTC', 'yyyyMMddHHmmss'), stationSN: pg.sn } } });
    const hote = pg.region + '.x-sense-iot.com', chemin = '/things/' + encodeURIComponent(pg.chose) + '/shadow', requete = 'name=2nd_apptempdata';
    envois.push({ url: 'https://' + hote + chemin + '?' + requete, method: 'post', contentType: 'application/x-amz-json-1.0', payload: corps, headers: signer_(s.aws, pg.region, hote, chemin, requete, date, 'POST', corps), muteHttpExceptions: true });
  });
  if (!envois.length) return;
  try {
    const reps = UrlFetchApp.fetchAll(envois);
    if (reps.some(r => r.getResponseCode() === 200)) Utilities.sleep(CONFIG.ATTENTE_DIRECT_S * 1000);
    else Logger.log('Demande de mesures en direct refusée (' + reps.map(r => r.getResponseCode()).join(', ') + ') : on lit la dernière valeur connue.');
  } catch (e) { Logger.log('Demande de mesures en direct impossible : ' + e.message); }
}
/* l'identifiant du compte chez X-Sense (noté à la connexion) */
function moi_(s) {
  const p = PropertiesService.getScriptProperties().getProperty('xs_moi'); if (p) return p;
  try { let x = String(s.j.acces).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); while (x.length % 4) x += '='; const j = JSON.parse(Utilities.newBlob(Utilities.base64Decode(x)).getDataAsString()); return j.username || j.sub || compte_(); } catch (e) { return compte_(); }
}

/* Les lectures à faire chez X-Sense (une « page » par station ou par maison), signées. */
function demandes_(s, pl, tout) {
  const demandes = [], idx = [], date = new Date();
  pl.pages.forEach(pg => pg.pages.forEach(nom => {
    if (!tout && pl.sur && (pg.u || []).indexOf(nom) < 0) return;
    const hote = pg.region + '.x-sense-iot.com', chemin = '/things/' + encodeURIComponent(pg.chose) + '/shadow', requete = 'name=' + encodeURIComponent(nom);
    demandes.push({ url: 'https://' + hote + chemin + '?' + requete, method: 'get', headers: signer_(s.aws, pg.region, hote, chemin, requete, date), muteHttpExceptions: true });
    idx.push({ pg: pg, nom: nom });
  }));
  return { demandes: demandes, idx: idx };
}

/* Cherche les températures dans une réponse X-Sense, quel que soit le modèle (avec station ou en wifi direct). */
function extraire_(pl, pg, corps, releves) {
  const rep = corps && corps.state && corps.state.reported; if (!rep || typeof rep !== 'object') return 0;
  const meta = (corps.metadata && corps.metadata.reported) || {};
  let n = 0;
  const voir = (sn, d, m) => {
    const ent = pl.ent[sn]; if (!ent || !d || typeof d !== 'object') return;
    const st = d.status && typeof d.status === 'object' ? d.status : {}; const ms = (m && m.status) || {};
    const val = k => st[k] !== undefined ? st[k] : d[k];
    const quand = k => { const x = st[k] !== undefined ? ms[k] : (m || {})[k]; return x && x.timestamp ? Number(x.timestamp) : 0; };
    const kT = val('temperature') !== undefined ? 'temperature' : (/^STH/i.test(ent.type || '') && val('b') !== undefined ? 'b' : '');
    if (!kT) return;
    const t = parseFloat(val(kT)); if (!isFinite(t)) return;
    const h = parseFloat(val(kT === 'b' ? 'c' : 'humidity'));
    const r = releves[sn] || (releves[sn] = {}); const maj = quand(kT);
    if (r.temp === undefined || maj >= (r.maj || 0)) { r.temp = t; r.hum = isFinite(h) ? h : null; r.maj = maj; }
    const en = val('online'); if (en !== undefined) r.enLigne = String(en) !== '0';
    n++;
  };
  if (pg.sn) voir(pg.sn, rep, meta);
  const parcourir = (o, m, prof) => Object.keys(o).forEach(k => {
    const v = o[k]; if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    if (pl.ent[k]) voir(k, v, (m || {})[k]); else if (prof < 2) parcourir(v, (m || {})[k], prof + 1);
  });
  parcourir(rep, meta, 0);
  return n;
}

/* Maisons, stations et capteurs du compte (relu toutes les 6 heures : un capteur renommé suit dans la journée). */
function plan_(s, refaire) {
  let pl = lireJson_('xs_plan');
  if (!refaire && pl && Date.now() - pl.t < 6 * 3600 * 1000) return pl;
  const secret = octHex_(s.c.secret);
  pl = { t: Date.now(), sur: false, ent: {}, pages: [] };
  (xs_('102007', { utctimestamp: '0' }, s.j.acces, secret) || []).forEach(m => {
    const region = m.mqttRegion;
    pl.pages.push({ chose: m.houseId, region: region, pages: ['mainpage', '2nd_mainpage'] });
    const st = xs_('103007', { houseId: m.houseId, utctimestamp: '0' }, s.j.acces, secret) || {};
    (st.stations || []).forEach(x => {
      const sn = x.stationSn, type = x.category || '';
      pl.ent[sn] = { nom: x.stationName || '', type: type, station: '' };
      const prefixe = type === 'SBS10' ? '' : (type === 'XC04-WX' || type === 'SC07-WX' ? type + '-' : type);
      pl.pages.push({ chose: prefixe + sn, region: region, sn: sn, pages: ['2nd_mainpage', 'mainpage', '2nd_info_' + sn, 'info_' + sn] });
      (x.devices || []).forEach(d => { pl.ent[d.deviceSn] = { nom: d.deviceName || '', type: d.deviceType || '', station: sn }; });
    });
  });
  ecrireJson_('xs_plan', pl);
  return pl;
}

/* ======================================================================================================
   X-Sense : connexion (même échange que l'appli officielle)
   ====================================================================================================== */
function compte_() { return String(PropertiesService.getScriptProperties().getProperty('XSENSE_COMPTE') || '').trim(); }

function service_() {
  let c = lireJson_('xs_service'); if (c) return c;
  const d = xs_('101001', {}, null, null);
  const brut = tab_(Utilities.base64Decode(d.clientSecret));
  c = { id: d.clientId, secret: hex_(brut.slice(4, -1)), region: d.cgtRegion, pool: d.userPoolId };
  ecrireJson_('xs_service', c);
  return c;
}

function session_() {
  const c = service_();
  let j = lireJson_('xs_jetons');
  if (!j || Date.now() > j.fin - 120000) j = rafraichir_(c) || connecter_(c);
  let aws = lireJson_('xs_aws');
  if (!aws || Date.now() > aws.fin - 120000) {
    const d = xs_('101003', { userName: compte_() }, j.acces, octHex_(c.secret));
    let fin = Date.parse(String(d.expiration || '').replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
    if (!isFinite(fin)) fin = Date.now() + 50 * 60000;
    aws = { cle: d.accessKeyId, secret: d.secretAccessKey, jeton: d.sessionToken, fin: fin };
    ecrireJson_('xs_aws', aws);
  }
  return { c: c, j: j, aws: aws };
}

function garder_(res, duree) {
  const p = PropertiesService.getScriptProperties();
  if (res.RefreshToken) p.setProperty('xs_rafraichir', res.RefreshToken);
  const j = { acces: res.AccessToken, fin: Date.now() + Number(res.ExpiresIn || duree) * 1000 };
  ecrireJson_('xs_jetons', j);
  return j;
}

/* Prolonge la session sans redonner le mot de passe (c'est le cas normal, une fois par heure environ). */
function rafraichir_(c) {
  const rt = PropertiesService.getScriptProperties().getProperty('xs_rafraichir'); if (!rt) return null;
  const r = cognito_(c.region, 'InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: rt, SECRET_HASH: texte_(octHex_(c.secret)) }, ClientId: c.id, UserContextData: {} });
  if (r.code !== 200 || !r.j.AuthenticationResult || !r.j.AuthenticationResult.AccessToken) return null;
  return garder_(r.j.AuthenticationResult, 3600);
}

/* Connexion complète avec le mot de passe (échange SRP : le mot de passe lui-même n'est jamais envoyé). */
function connecter_(c) {
  const p = PropertiesService.getScriptProperties(); const qui = compte_(), mdp = p.getProperty('XSENSE_MOT_DE_PASSE');
  if (!qui || !mdp) throw new Error('Il manque XSENSE_COMPTE ou XSENSE_MOT_DE_PASSE dans les propriétés du script.');
  const pause = Number(p.getProperty('xs_pause') || 0);
  if (Date.now() < pause) throw new Error('X-Sense a refusé l\'adresse ou le mot de passe. Nouvel essai à ' + heure_(new Date(pause)) + ' (ou lance « tester » après correction).');
  const cle = octHex_(c.secret); const hache = s => Utilities.base64Encode(hmac_(oct_(s), cle));
  const d = srpDepart_();
  const refus = r => {
    const type = String(r.j.__type || '').split('#').pop(), msg = r.j.message || r.j.Message || '';
    if (/NotAuthorized|UserNotFound/.test(type)) { p.setProperty('xs_pause', String(Date.now() + 60 * 60000)); return new Error('X-Sense refuse l\'adresse ou le mot de passe du compte du robot (' + msg + '). Vérifie XSENSE_COMPTE et XSENSE_MOT_DE_PASSE.'); }
    return new Error('Connexion X-Sense refusée (' + r.code + ' ' + type + ' ' + msg + ')' + (r.j.ChallengeName ? ' étape demandée : ' + r.j.ChallengeName : ''));
  };
  let r = cognito_(c.region, 'InitiateAuth', { AuthFlow: 'USER_SRP_AUTH', ClientId: c.id, AuthParameters: { USERNAME: qui, SRP_A: d.A, SECRET_HASH: hache(qui + c.id) } });
  if (r.code !== 200 || r.j.ChallengeName !== 'PASSWORD_VERIFIER' || !r.j.ChallengeParameters) throw refus(r);
  const defi = r.j.ChallengeParameters;
  const rep = srpReponse_(c.pool, mdp, d.a, d.A, defi, horodatage_(new Date()));
  rep.USERNAME = defi.USERNAME || qui; rep.SECRET_HASH = hache(rep.USERNAME + c.id);
  p.setProperty('xs_moi', String(defi.USER_ID_FOR_SRP || defi.USERNAME || qui));
  r = cognito_(c.region, 'RespondToAuthChallenge', { ChallengeName: 'PASSWORD_VERIFIER', ClientId: c.id, ChallengeResponses: rep });
  if (r.code !== 200 || !r.j.AuthenticationResult || !r.j.AuthenticationResult.AccessToken) throw refus(r);
  p.deleteProperty('xs_pause');
  return garder_(r.j.AuthenticationResult, 3600);
}

function cognito_(region, cible, corps) {
  const r = UrlFetchApp.fetch('https://cognito-idp.' + region + '.amazonaws.com/', {
    method: 'post', contentType: 'application/x-amz-json-1.1', muteHttpExceptions: true,
    headers: { 'X-Amz-Target': 'AWSCognitoIdentityProviderService.' + cible }, payload: JSON.stringify(corps)
  });
  let j = {}; try { j = JSON.parse(r.getContentText()) || {}; } catch (e) { }
  return { code: r.getResponseCode(), j: j };
}

/* Appel au service X-Sense (liste des maisons, des stations, clés de lecture). */
function xs_(code, params, jeton, secret) {
  const corps = Object.assign({}, params, { clientType: CONFIG.XS_GENRE, mac: jeton ? mac_(params, secret) : 'abcdefg', appVersion: CONFIG.XS_VERSION, bizCode: code, appCode: CONFIG.XS_CODE });
  const r = UrlFetchApp.fetch(CONFIG.XS_API + '/app', { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: jeton ? { Authorization: jeton } : {}, payload: JSON.stringify(corps) });
  let j = null; try { j = JSON.parse(r.getContentText()); } catch (e) { }
  if (r.getResponseCode() >= 400 || !j || j.reCode === undefined) throw new Error('X-Sense ne répond pas comme prévu (appel ' + code + ', réponse ' + r.getResponseCode() + ' ' + String(j && j.message || r.getContentText()).slice(0, 120) + ')');
  if (j.reCode !== 200) {
    const e = new Error('X-Sense refuse l\'appel ' + code + ' (' + j.errCode + ' ' + String(j.reMsg || '').slice(0, 120) + ')');
    if (['10000008', '10000020'].indexOf(String(j.errCode)) >= 0) e.session = true;
    throw e;
  }
  return j.reData;
}
function mac_(params, secret) {
  let s = ''; Object.keys(params).forEach(k => { s += String(params[k]); });
  return hex_(tab_(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, oct_(s).concat(secret))));
}

/* Signature des lectures (AWS Signature V4, service iotdata). */
function signer_(aws, region, hote, chemin, requete, date, methode, corps) {
  const amz = Utilities.formatDate(date, 'UTC', "yyyyMMdd'T'HHmmss'Z'"), jour = amz.slice(0, 8);
  const portee = jour + '/' + region + '/iotdata/aws4_request', entetes = 'host;x-amz-date;x-amz-security-token';
  const canon = [methode || 'GET', chemin, requete, 'host:' + hote, 'x-amz-date:' + amz, 'x-amz-security-token:' + aws.jeton, '', entetes, corps ? hex_(sha_(oct_(corps))) : 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'].join('\n');
  const aSigner = ['AWS4-HMAC-SHA256', amz, portee, hex_(sha_(oct_(canon)))].join('\n');
  let k = hmac_(oct_(jour), oct_('AWS4' + aws.secret));
  k = hmac_(oct_(region), k); k = hmac_(oct_('iotdata'), k); k = hmac_(oct_('aws4_request'), k);
  return { 'X-Amz-Date': amz, 'X-Amz-Security-Token': aws.jeton, Authorization: 'AWS4-HMAC-SHA256 Credential=' + aws.cle + '/' + portee + ', SignedHeaders=' + entetes + ', Signature=' + hex_(hmac_(oct_(aSigner), k)) };
}

/* ---------- échange SRP (Amazon Cognito) ---------- */
const N_HEX = 'FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DD'
  + 'EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED'
  + 'EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F'
  + '83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B'
  + 'E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA0510'
  + '15728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7'
  + 'ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200C'
  + 'BBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF';
function grand_(h) { return BigInt('0x' + (h || '0')); }
function puissance_(b, e, m) {
  const zero = BigInt(0), un = BigInt(1); let r = un; b = ((b % m) + m) % m;
  while (e > zero) { if (e & un) r = (r * b) % m; e = e >> un; b = (b * b) % m; }
  return r;
}
function cale_(h) { h = String(h); if (h.length % 2) return '0' + h; return /^[89a-fA-F]/.test(h) ? '00' + h : h; }
function hexHache_(h) { return hex_(sha_(octHex_(h))); }
function srpDepart_() {
  let h = ''; for (let i = 0; i < 4; i++) h += hex_(sha_(oct_(Utilities.getUuid() + Utilities.getUuid() + ':' + Date.now() + ':' + i)));   // 128 octets au hasard
  const N = grand_(N_HEX), a = grand_(h) % N, A = puissance_(BigInt(2), a, N);
  if (A % N === BigInt(0)) throw new Error('Tirage SRP invalide, relancer.');
  return { a: a.toString(16), A: A.toString(16) };
}
function srpReponse_(pool, mdp, a, A, defi, horodatage) {
  const N = grand_(N_HEX), g = BigInt(2), k = grand_(hexHache_('00' + N_HEX + '02'));
  const B = grand_(defi.SRP_B); if (B % N === BigInt(0)) throw new Error('Réponse SRP invalide.');
  const u = grand_(hexHache_(cale_(grand_(A).toString(16)) + cale_(B.toString(16)))); if (u === BigInt(0)) throw new Error('Réponse SRP invalide.');
  const nom = String(pool).split('_')[1], qui = defi.USER_ID_FOR_SRP;
  const x = grand_(hexHache_(cale_(defi.SALT) + hex_(sha_(oct_(nom + qui + ':' + mdp)))));
  const S = puissance_(B - k * puissance_(g, x, N), grand_(a) + u * x, N);
  const prk = hmac_(octHex_(cale_(S.toString(16))), octHex_(cale_(u.toString(16))));
  const cle = hmac_(oct_('Caldera Derived Key').concat([1]), prk).slice(0, 16);
  const message = oct_(nom).concat(oct_(qui), tab_(Utilities.base64Decode(defi.SECRET_BLOCK)), oct_(horodatage));
  return { TIMESTAMP: horodatage, PASSWORD_CLAIM_SECRET_BLOCK: defi.SECRET_BLOCK, PASSWORD_CLAIM_SIGNATURE: Utilities.base64Encode(hmac_(message, cle)) };
}
function horodatage_(d) {
  const J = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], z = n => ('0' + n).slice(-2);
  return J[d.getUTCDay()] + ' ' + M[d.getUTCMonth()] + ' ' + d.getUTCDate() + ' ' + z(d.getUTCHours()) + ':' + z(d.getUTCMinutes()) + ':' + z(d.getUTCSeconds()) + ' UTC ' + d.getUTCFullYear();
}

/* ---------- octets ---------- */
function tab_(o) { const r = []; for (let i = 0; i < o.length; i++) r.push(o[i]); return r; }
function oct_(s) { return tab_(Utilities.newBlob(String(s)).getBytes()); }                       // texte → octets
function texte_(o) { return Utilities.newBlob(o).getDataAsString(); }                            // octets → texte
function octHex_(h) { const o = []; for (let i = 0; i < h.length; i += 2) { const b = parseInt(h.substr(i, 2), 16); o.push(b > 127 ? b - 256 : b); } return o; }
function hex_(o) { let s = ''; for (let i = 0; i < o.length; i++) s += ('0' + ((o[i] + 256) % 256).toString(16)).slice(-2); return s; }
function sha_(o) { return tab_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, o)); }
function hmac_(message, cle) { return tab_(Utilities.computeHmacSha256Signature(message, cle)); }

/* ---------- petits outils ---------- */
function lireJson_(k) { const v = PropertiesService.getScriptProperties().getProperty(k); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
function ecrireJson_(k, o) { PropertiesService.getScriptProperties().setProperty(k, JSON.stringify(o)); }
function oublier_(cles) { const p = PropertiesService.getScriptProperties(); cles.forEach(k => p.deleteProperty(k)); }
function virgule_(n) { return String(n).replace('.', ','); }
function heure_(d) { return Utilities.formatDate(d, 'Europe/Paris', 'HH:mm'); }
function duree_(min) { min = Math.round(min); return min < 60 ? min + ' min' : Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + ('0' + (min % 60)).slice(-2) : ''); }
function plage_(e) { return (e.min != null ? virgule_(e.min) : '…') + ' à ' + (e.max != null ? virgule_(e.max) : '…') + ' °C'; }
function masquer_(o) {
  if (Array.isArray(o)) return o.map(masquer_);
  if (!o || typeof o !== 'object') return o;
  const r = {};
  Object.keys(o).forEach(k => { const cle = /^[0-9A-F]{8,}$/i.test(k) ? '…' + k.slice(-4) : k; r[cle] = /ssid|pass|pwd|token|secret|mac|ip$|^ip|key/i.test(k) ? '•••' : masquer_(o[k]); });
  return r;
}

/* ======================================================================================================
   Notifications (appli gratuite ntfy sur le téléphone)
   ====================================================================================================== */
function sujet_() { return PropertiesService.getScriptProperties().getProperty('NTFY_SUJET') || CONFIG.NTFY_SUJET; }
function envoyer_(titre, message, tag, priorite, discretLaNuit) {
  const sujet = sujet_(); if (!sujet) return;
  const h = Number(Utilities.formatDate(new Date(), 'Europe/Paris', 'H'));
  if (discretLaNuit && (h >= 21 || h < 7)) priorite = 2;   // une sonde muette ou X-Sense en panne ne réveille personne ; une salle trop chaude, si
  try {
    UrlFetchApp.fetch('https://ntfy.sh', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ topic: sujet, title: titre, message: message, priority: priorite, tags: [tag], click: CONFIG.LIEN_APPLI, actions: [{ action: 'view', label: 'Voir les températures', url: CONFIG.LIEN_APPLI }] })
    });
  } catch (e) { Logger.log('Notification impossible : ' + e); }
}

/* ======================================================================================================
   Base de l'appli (Firestore) — même fonctionnement que le robot des factures
   ====================================================================================================== */
function url_(chemin) { return 'https://firestore.googleapis.com/v1/projects/' + CONFIG.PROJET + '/databases/(default)/documents/' + chemin; }
function valider_(ecritures) {
  const r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/' + CONFIG.PROJET + '/databases/(default)/documents:commit', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + jeton_() }, payload: JSON.stringify({ writes: ecritures })
  });
  if (r.getResponseCode() === 403) inscrire_(true);
  if (r.getResponseCode() !== 200) throw new Error('Écriture dans l\'appli refusée (' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 160) + ')');
}
function creer_(collection, id, obj) {
  const r = UrlFetchApp.fetch(url_(collection) + '?documentId=' + encodeURIComponent(id), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + jeton_() }, payload: JSON.stringify({ fields: champs_(obj) })
  });
  const c = r.getResponseCode();
  if (c === 200 || c === 409) return c;                    // 409 = existe déjà (relevé saisi à la main)
  throw new Error('Écriture dans l\'appli refusée (' + c + ' ' + r.getContentText().slice(0, 160) + ')');
}
function champs_(o) { const f = {}; Object.keys(o).forEach(k => { f[k] = val_(o[k]); }); return f; }
function val_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(val_) } };
  return { mapValue: { fields: champs_(v) } };
}
function deval_(v) {
  if (!v) return null;
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.mapValue) { const o = {}; Object.keys(v.mapValue.fields || {}).forEach(k => { o[k] = deval_(v.mapValue.fields[k]); }); return o; }
  if (v.arrayValue) return (v.arrayValue.values || []).map(deval_);
  return null;
}
/* Connexion anonyme à l'appli (comme l'iPad), jeton renouvelé automatiquement. */
function jeton_() {
  const p = PropertiesService.getScriptProperties();
  let jeton = p.getProperty('jeton'), fin = Number(p.getProperty('fin') || 0), rafraichir = p.getProperty('rafraichir');
  if (jeton && Date.now() < fin - 2 * 60 * 1000) return jeton;
  if (rafraichir) {
    const r = UrlFetchApp.fetch('https://securetoken.googleapis.com/v1/token?key=' + CONFIG.CLE_API, {
      method: 'post', contentType: 'application/x-www-form-urlencoded', muteHttpExceptions: true,
      payload: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rafraichir)
    });
    if (r.getResponseCode() === 200) {
      const j = JSON.parse(r.getContentText());
      jeton = j.id_token; rafraichir = j.refresh_token; fin = Date.now() + Number(j.expires_in) * 1000;
    } else rafraichir = null;
  }
  if (!rafraichir) {
    const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + CONFIG.CLE_API, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify({ returnSecureToken: true })
    });
    const j = JSON.parse(r.getContentText());
    jeton = j.idToken; rafraichir = j.refreshToken; fin = Date.now() + Number(j.expiresIn) * 1000;
  }
  p.setProperties({ jeton: jeton, fin: String(fin), rafraichir: rafraichir });
  return jeton;
}
/* La base de l'appli n'accepte que les appareils de sa liste « acces » (Réglages → Appareils autorisés).
   Le robot s'y inscrit tout seul tant que le verrou n'est pas posé ; sinon il envoie une demande à autoriser dans l'appli. */
function uid_(jeton) {
  try {
    let p = String(jeton).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); while (p.length % 4) p += '=';
    return JSON.parse(Utilities.newBlob(Utilities.base64Decode(p)).getDataAsString()).user_id || '';
  } catch (e) { return ''; }
}
function inscrire_(forcer) {
  const p = PropertiesService.getScriptProperties(); const jeton = jeton_(); const uid = uid_(jeton);
  if (forcer) p.deleteProperty('inscrit');
  if (!uid || p.getProperty('inscrit') === uid) return;
  const maintenant = new Date().toISOString();
  const poster = (collection, fiche) => UrlFetchApp.fetch(url_(collection) + '?documentId=' + encodeURIComponent(uid), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + jeton }, payload: JSON.stringify({ fields: champs_(fiche) })
  }).getResponseCode();
  const c = poster('acces', { nom: 'Robot des sondes (Google)', appli: 'robot', ua: 'Google Apps Script', cree: maintenant, vu: maintenant });
  if (c === 200 || c === 409) { p.setProperty('inscrit', uid); return; }
  if (c === 403 && p.getProperty('demande') !== uid) {
    const d = poster('demandes', { code: 'SOND', nom: 'Robot des sondes (Google)', ua: 'Google Apps Script', appli: 'robot', t: maintenant });
    if (d === 200 || d === 409) {
      p.setProperty('demande', uid);
      envoyer_('Robot des sondes : accès à autoriser', 'Dans l\'appli : Réglages → Appareils autorisés → « Robot des sondes » → Autoriser (code SOND).', 'lock', 4);
    }
  }
}
