/* Un seul envoi à la fois. Tout est noté dans chrome.storage : Chrome peut arrêter ce programme à tout moment.
   job : l'envoi en cours. resultats : réponses pas encore reçues par BHVA Gestion. vus : envois déjà pris (jamais deux fois le même). */
const PAGE = 'https://admin.hexagonia.fr/customer-campaign/my-campaigns', APPLI = 'https://bhva59-dev.github.io/bhva-gestion/', DELAI = 4 * 60000;
const lire = async () => Object.assign({ job: null, resultats: {}, vus: {} }, await chrome.storage.local.get(['job', 'resultats', 'vus']));
let file = Promise.resolve(); const seul = f => (file = file.then(f, f));   // les écritures passent une par une

async function conclure(r) {
  const s = await lire(); if (!s.job || s.job.id !== r.id) return;
  const res = Object.assign({ type: 'resultat' }, r); s.resultats[r.id] = res;
  await chrome.storage.local.set({ job: null, resultats: s.resultats }); chrome.alarms.clear('delai');
  if (!r.incertain) { try { await chrome.windows.remove(s.job.fenetre); } catch (e) { } }   // en cas de doute, la fenêtre reste ouverte pour vérifier
  for (const t of await chrome.tabs.query({ url: APPLI + '*' })) chrome.tabs.sendMessage(t.id, res).catch(() => { });
}
async function envoyer(m) {
  const s = await lire();
  if (s.vus[m.id]) return s.resultats[m.id] || null;
  if (s.job) return { type: 'occupe', id: m.id };
  const il30j = Date.now() - 30 * 864e5; Object.keys(s.vus).forEach(k => { if (s.vus[k] < il30j) delete s.vus[k]; }); s.vus[m.id] = Date.now();
  await chrome.storage.local.set({ vus: s.vus, job: { id: m.id, sms: m.sms, essai: !!m.essai, debut: Date.now(), fenetre: 0, onglet: 0, pris: false, parti: false } });
  chrome.alarms.create('delai', { delayInMinutes: 1, periodInMinutes: 1 });
  try {
    const f = await chrome.windows.create({ url: PAGE, type: 'popup', focused: true, width: 1280, height: 860 });
    const { job } = await lire(); job.fenetre = f.id; job.onglet = f.tabs[0].id; await chrome.storage.local.set({ job });
  } catch (e) { await conclure({ id: m.id, ok: false, erreur: 'Chrome n\'a pas pu ouvrir Hexagonia.' }); }
  return null;
}
async function traiter(m, de) {
  const page = de.url || '';
  if (page.startsWith(APPLI)) {
    if (m.type === 'bonjour') { const s = await lire(); for (const r of Object.values(s.resultats)) chrome.tabs.sendMessage(de.tab.id, r).catch(() => { }); return { type: 'pret' }; }
    if (m.type === 'recu') { const s = await lire(); delete s.resultats[m.id]; await chrome.storage.local.set({ resultats: s.resultats }); return null; }
    if (m.type === 'envoyer' && m.id && m.sms && typeof m.sms.texte === 'string') return envoyer(m);
    return null;
  }
  if (page.startsWith('https://admin.hexagonia.fr/')) {
    const { job } = await lire(); if (!job || !de.tab || de.tab.id !== job.onglet) return null;
    if (m.type === 'travail') { if (job.pris) return null; job.pris = true; await chrome.storage.local.set({ job }); return { id: job.id, sms: job.sms, essai: job.essai }; }
    if (m.id !== job.id) return null;
    if (m.type === 'depart') { if (job.essai || job.parti) return { non: true }; job.parti = true; await chrome.storage.local.set({ job }); return { oui: true }; }   // noté AVANT le clic final
    if (m.type === 'resultat') { await conclure(m); return null; }
  }
  return null;
}
chrome.runtime.onMessage.addListener((m, de, repondre) => { seul(() => traiter(m, de)).then(repondre, () => repondre(null)); return true; });
const abandon = job => conclure({ id: job.id, ok: false, incertain: job.parti, erreur: job.parti ? 'Le départ n\'est pas confirmé. Vérifie dans Hexagonia avant de recommencer.' : 'Hexagonia n\'a pas répondu à temps. Rien n\'est parti.' });
chrome.alarms.onAlarm.addListener(() => seul(async () => { const { job } = await lire(); if (!job) chrome.alarms.clear('delai'); else if (Date.now() - job.debut > DELAI) await abandon(job); }));
chrome.windows.onRemoved.addListener(id => seul(async () => { const { job } = await lire(); if (job && job.fenetre === id) await abandon(job); }));
