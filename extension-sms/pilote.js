/* Remplit l'écran « Créer une campagne » d'Hexagonia comme on le ferait à la main (écran relevé le 30 décembre 2026).
   Au moindre écart, on s'arrête AVANT le départ. Aucun achat de SMS, jamais. */
async function piloterHexagonia(sms, { code = '', essai = false, depart = async () => false, rythme = 1 } = {}) {
  const pause = ms => new Promise(r => setTimeout(r, ms * rythme));
  const stop = (msg, plus) => { throw Object.assign(new Error(msg), plus); };
  const attendre = async (f, quoi, ms = 20000) => { const fin = Date.now() + ms; for (;;) { const x = f(); if (x) return x; if (Date.now() > fin) stop(`L'écran d'Hexagonia a changé ou ne répond pas (${quoi}). Rien n'est parti.`); await new Promise(r => setTimeout(r, 200)); } };
  const net = s => String(s || '').replace(/\s+/g, ' ').trim(), dlg = () => document.querySelector('[role=dialog]');
  const bouton = (racine, txt) => racine && [...racine.querySelectorAll('button')].find(b => net(b.innerText) === txt && b.offsetParent !== null);
  const actif = (txt) => { const b = bouton(dlg(), txt); return b && !b.disabled ? b : null; };
  const ecrire = (el, v) => { el.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const numero = t => { const c = String(t || '').replace(/[^\d+]/g, '').replace(/^(?:\+33|0033)0?/, '0'); return /^0[67]\d{8}$/.test(c) ? c : ''; };
  const nombre = re => { const m = net(dlg() && dlg().innerText).match(re); return m ? Number(m[1].replace(/\D/g, '')) : null; };
  const solde = () => nombre(/Solde restant : ?([\d ]+) ?SMS/), cibles = () => nombre(/pour ?([\d ]+) ?client\(s\) ciblé/);
  const titre = net(`${sms.titre || 'SMS'} ${code}`);

  const debut = await attendre(() => /\/auth\//.test(location.pathname) ? 'dehors' : bouton(document, 'Créer une campagne'), 'page des campagnes', 45000);
  if (debut === 'dehors') stop('Hexagonia est déconnecté sur le PC. Reconnecte-toi à Hexagonia dans Chrome, puis recommence. Rien n\'est parti.');
  await pause(800); debut.click();
  // 1. nom et mode SMS
  const champ = await attendre(() => dlg() && dlg().querySelector('input[placeholder^="Titre de la campagne"]'), 'nom de la campagne');
  const mode = [...dlg().querySelectorAll('button,[role=button],div')].filter(e => /^Campagne en mode SMS/.test(net(e.innerText))).pop(); if (mode) mode.click();
  ecrire(champ, titre); await pause(400); (await attendre(() => actif('Créer le SMS'), 'étape 1')).click();
  // 2. texte
  const zone = await attendre(() => dlg() && dlg().querySelector('[contenteditable=true]'), 'texte du SMS');   // éditeur ProseMirror, pas une case ordinaire
  zone.focus(); getSelection().selectAllChildren(zone); document.execCommand('insertText', false, sms.texte); await pause(600);
  if (net(zone.innerText) !== net(sms.texte)) stop('Hexagonia a modifié le texte du SMS. Rien n\'est parti.');
  const lg = nombre(/(\d+) ?\/ ?\d+/), max = nombre(/\d+ ?\/ ?(\d+)/); if (lg == null || lg > max) stop('Le texte est trop long pour Hexagonia. Rien n\'est parti.');
  (await attendre(() => actif('Définir la cible'), 'étape 2')).click();
  // 3. clients
  const onglet = await attendre(() => dlg() && [...dlg().querySelectorAll('[role=tab]')].find(t => net(t.innerText) === 'Vos clients'), 'liste des clients');
  if (onglet.dataset.state !== 'active') { onglet.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); onglet.focus(); }
  const lignes = () => [...dlg().querySelectorAll('tbody tr')], tous = () => lignes().find(r => /^Tout sélectionner/.test(net(r.innerText)));
  await attendre(() => tous() && lignes().length > 1 && solde() != null && cibles() === 0, 'clients'); await pause(800);
  const coche = r => r.querySelector('[role=checkbox]'); let voulu;
  if (sms.cible === 'tous') { voulu = lignes().length - 1; coche(tous()).click(); }
  else {
    const reste = new Set(sms.nums.map(numero)), L = lignes().filter(r => { const n = [...r.querySelectorAll('td')].map(td => numero(td.innerText)).find(Boolean); return n && reste.delete(n); });
    if (!sms.nums.length || reste.size) stop(`Pas dans ton fichier Hexagonia, ou n'accepte pas les SMS : ${[...reste].join(', ') || 'aucun numéro'}. Rien n'est parti.`);
    voulu = L.length; for (const r of L) { coche(r).click(); await pause(80); }
  }
  await attendre(() => cibles() === voulu, 'nombre de clients'); const nb = cibles(), credit = solde();
  if (nb > credit && !essai) stop(`Il faut ${nb} SMS et il t'en reste ${credit}. Rachète des SMS dans Hexagonia, puis recommence. Rien n'est parti.`, { nb, solde: credit });
  if (essai) { lignes().filter(r => r !== tous()).map(coche).filter(c => c && c.dataset.state === 'checked').length === lignes().length - 1 ? coche(tous()).click() : lignes().map(coche).filter(c => c && c.dataset.state === 'checked').forEach(c => c.click()); await attendre(() => cibles() === 0, 'clients décochés'); }   // le brouillon laissé par un essai ne vise personne
  (await attendre(() => actif('Tester mon SMS'), 'étape 3')).click();
  // 4. SMS de test : facultatif, on passe
  (await attendre(() => actif('Paramétrer l\'envoi'), 'étape 4')).click();
  // 5. départ
  const maintenant = await attendre(() => dlg() && /Envoyer la campagne maintenant/.test(dlg().innerText) && dlg().querySelector('button[role=checkbox]'), 'étape 5');
  await attendre(() => bouton(dlg(), 'Terminer'), 'bouton Terminer');
  if (essai) return { ok: true, essai: true, nb, solde: credit };
  maintenant.click(); const fin = await attendre(() => maintenant.dataset.state === 'checked' && actif('Terminer'), 'bouton Terminer');
  if (!await depart()) stop('Envoi refusé par sécurité. Rien n\'est parti.');
  fin.click();
  // après ce clic, on ne dit « envoyé » que si Hexagonia montre la campagne autrement qu'en brouillon
  const limite = Date.now() + 60000;
  while (Date.now() < limite) {
    await new Promise(r => setTimeout(r, 500));
    const l = !dlg() && [...document.querySelectorAll('tr')].find(r => net(r.innerText).includes(titre));
    if (l && !/Brouillon|Annulée/.test(l.innerText)) return { ok: true, nb, solde: credit - nb };
  }
  stop('Le départ n\'est pas confirmé. Vérifie dans Hexagonia avant de recommencer.', { incertain: true, nb });
}
