/* Ne fait quelque chose que dans la fenêtre ouverte par l'extension pour un envoi. Partout ailleurs, Hexagonia reste normal. */
(async () => {
  const dire = m => new Promise(r => { try { chrome.runtime.sendMessage(m, x => { void chrome.runtime.lastError; r(x || null); }); } catch (e) { r(null); } });
  let t = null; for (let i = 0; i < 10 && !t; i++) { t = await dire({ type: 'travail' }); if (!t) await new Promise(r => setTimeout(r, 400)); }   // le numéro de la fenêtre peut être noté juste après l'ouverture
  if (!t) return;
  let r; try { r = await piloterHexagonia(t.sms, { code: t.id.slice(-5), essai: t.essai, depart: async () => { const x = await dire({ type: 'depart', id: t.id }); return !!(x && x.oui); } }); }
  catch (e) { r = { ok: false, incertain: !!e.incertain, erreur: e.message, solde: e.solde, nb: e.nb }; }
  await dire(Object.assign({ type: 'resultat', id: t.id }, r));
})();
