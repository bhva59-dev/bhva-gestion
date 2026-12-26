# BHVA Gestion

Application de gestion de la Boucherie El Fen (SAS BHVA) : affichage des prix (HP A4 / Brother 62 mm), traçabilité, calendrier DLC, commandes clients, factures et BL, stocks, recettes.

- `index.html` : le comptoir (iPad, PC, employés)
- `prix.html` : Prix BHVA, l'application de gestion des prix (téléphone du responsable)

Site publié avec GitHub Pages.
- `marche/index.html` : Liste MIN DE LOMME, la liste à cocher des fruits et légumes pour le marché de gros

## Version 2 (décembre 2026)

- Poste de travail pour grand écran tactile (27 pouces) : rubriques à gauche, heure en haut, « Ma journée » en liste de choses à faire, commandes en tringle à bons, pavé numérique tactile.
- Verrou de la base sans mot de passe : seuls les appareils autorisés lisent et écrivent (voir `SECURITE.md` et `firestore.rules`).
- Fonctionne sans internet : l'appli s'ouvre depuis la copie de l'appareil, les saisies partent au retour de la connexion.
- Rappels de commandes, sauvegardes automatiques (14 jours), polices et bibliothèques hébergées avec l'appli (`lib/`).

## Version 3 (décembre 2026) : fluidité

- Passage d'un écran à l'autre en fondu, case active qui glisse dans la colonne des rubriques.
- Tâches et bons de commande qui glissent à leur nouvelle place quand on les traite.
- Fenêtres et messages animés (entrée douce, sortie rapide), boutons qui réagissent sous le doigt.
- Titre et boutons de la page toujours visibles en haut, températures sur deux colonnes, écran d'attente à l'ouverture.
- Réglages → Cet écran → « Animations » pour tout couper sur un appareil lent ; le réglage « moins d'animations » du système est respecté.

Après chaque modification de `index.html` : `python3 tools/build.py` (tamponne la version et refait `prix.html`).

