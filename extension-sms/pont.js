/* Relie la page BHVA Gestion à l'extension : la page demande un envoi, l'extension répond par le résultat. */
const vers = m => window.postMessage(Object.assign({ de: 'bhva-sms-extension' }, m), location.origin);
window.addEventListener('message', e => {
  if (e.source !== window || e.origin !== location.origin || !e.data || e.data.de !== 'bhva-gestion') return;
  try { chrome.runtime.sendMessage(e.data, r => { if (!chrome.runtime.lastError && r) vers(r); }); } catch (x) { /* extension rechargée : la page se reconnecte à la prochaine ouverture */ }
});
chrome.runtime.onMessage.addListener(m => { vers(m); });
vers({ type: 'pret' });
