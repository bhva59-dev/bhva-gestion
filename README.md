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



## Comptes vierges (27 décembre 2026)

Réglages → Comptes → « Créer un compte vierge » ouvre, sur l'appareil, un compte séparé et vide : aucun produit, aucun réglage de la boucherie. Il sert à essayer le logiciel et à le présenter.

- **Premier lancement.** Un assistant demande l'adresse e-mail et le nom du commerce, puis les coordonnées, le matériel utilisé (aucun n'est obligatoire) et le point de départ (compte vide ou une quinzaine de produits d'exemple).
- **Premiers pas.** « Ma journée » affiche cinq étapes qui se cochent toutes seules : premier produit, étiquette de prix, températures, commande, livraison ou lot.
- **Séparation.** Un compte vierge garde ses données dans la mémoire du navigateur, sous un préfixe à part (`cb@<identifiant>:`). Il ne se connecte jamais à la base partagée et n'envoie aucune notification vers les canaux de la boucherie. L'appli « Prix » du téléphone reste toujours sur le compte principal.
- **Limites.** Les données d'un compte vierge restent sur l'appareil (pas de synchronisation) ; l'adresse e-mail n'est pas vérifiée ; cinq comptes vierges au plus par appareil ; la mémoire du navigateur est limitée (environ 5 Mo), donc peu de documents scannés.
- **Retour.** Réglages → Comptes → « Revenir à … », ou la pastille « Compte vierge » en haut de l'écran. « Remettre ce compte à zéro » relance le premier lancement pour une nouvelle démonstration.

Vérification : `node test-comptes.mjs <dossier>` (banc d'essai, base simulée).

## Clavier tactile (29 décembre 2026)

Sur un écran tactile branché à un PC, il n'y a pas de clavier à sortir : toucher une case de texte ouvre un grand clavier AZERTY en bas de l'écran. Un iPad ou un téléphone garde son propre clavier, rien n'y change.

- **Touches.** Chiffres, lettres, accents courants (é è à ç ù ê), apostrophe et tiret. La touche « #+= » donne les signes (@ € % / …) et les autres accents. Majuscule automatique en début de case et après un point ; deux appuis rapides sur la flèche verrouillent les majuscules. Le doigt maintenu sur « effacer » efface en continu.
- **Aperçu.** Ce qu'on tape est répété juste au-dessus des touches, avec le nom de la case. La croix efface tout.
- **Propositions.** Pour une case qui en a (fournisseurs récents, produits du catalogue, unités), elles s'affichent au-dessus des touches et se resserrent à chaque lettre. En toucher une remplit la case et passe à la suivante.
- **OK et flèche.** « OK » passe à la case suivante (le pavé numérique prend le relais sur une case de chiffres) et range le clavier après la dernière. La flèche vers le bas le range tout de suite.
- **Quand il sort.** Seulement si la case est touchée au doigt ou au stylet. À la souris, rien ne s'ouvre : on a alors un vrai clavier, qui continue de marcher en même temps.
- **Écran plus petit que le poste de travail.** Sur un écran tactile de PC de moins de 1500 points de large (Windows réglé à 125 % ou 150 %), le clavier et le pavé numérique s'ouvrent aussi, au toucher.
- **Réglage.** Réglages → Cet écran → « Clavier à l'écran », par appareil.

Corrections faites en même temps, pour l'écran tactile :

- Le pavé ou le clavier ne s'ouvrent et ne se rangent plus au milieu d'un appui. Avant, la fenêtre se décalait sous le doigt : un appui dans une case pouvait fermer la fenêtre, et un appui sur « Enregistrer » pouvait être perdu.
- « OK » agit au relâcher du doigt : la fin de l'appui ne tombe plus sur ce qui se trouve derrière.
- Une fenêtre ne se ferme en touchant le fond que si l'appui a commencé sur le fond.
- « OK » ne s'arrête plus sur une case rangée dans un bloc replié.

Vérification : banc d'essai dans Chrome, écrans 1920 × 1080, 1536 × 730 et 1280 × 620 tactiles, iPad, téléphone et PC à la souris, sur un compte vierge (aucune donnée de la boucherie, aucun appel vers la base).

Corrections du 29 décembre 2026 (après essai sur le vrai écran tactile) :

- **Aperçu qui sautait.** À chaque lettre tapée dans une recherche, la liste se redessinait et le curseur de l'aperçu sautait au début le temps d'une image. L'aperçu est maintenant refait avant l'affichage.
- **Liste redessinée à chaque lettre.** Avec le clavier à l'écran, une recherche attend une courte pause (350 ms) avant de redessiner la liste : la frappe n'est plus interrompue. Les touches ne sont plus refabriquées quand la page se redessine.
- **Deux doigts sur le clavier.** Le clavier et le pavé ne laissent plus passer les gestes du navigateur : poser deux doigts ne zoome plus la page, un doigt qui glisse ne la fait plus défiler.
- **Touche éclairée.** Une touche reste éclairée tant que le doigt est posé dessus.
- **OK et flèche.** Ces touches agissent au relâcher du doigt, même sur un écran qui n'envoie pas de « click » ; relâcher le doigt ailleurs annule.

Vérification : frappe à vitesse humaine et très rapide sur un catalogue de 370 produits, ordinateur ralenti quatre fois, deux doigts, doigt qui glisse, effacement en continu, page redessinée au milieu d'un mot.


## Sondes de température X-Sense (en direct, courbes, relevés automatiques)

- `robot/Robot-Sondes-BHVA.gs` : robot Google Apps Script (projet séparé du robot des factures). Toutes les 5 minutes il lit les thermomètres X-Sense avec un compte X-Sense réservé au robot (capteurs partagés depuis le compte principal), écrit `sondes/direct` (valeurs du moment) et `sondesj/<jour>` (points des courbes), remplit le relevé de 10 h et de 19 h (`temperatures/r-<date>-<moment>`, champ `auto: true`) et prévient par ntfy (hors plage qui dure 30 min, sonde muette, X-Sense injoignable). Installation : voir l'en-tête du fichier. Identifiants : propriétés du script `XSENSE_COMPTE` et `XSENSE_MOT_DE_PASSE`, saisies par le propriétaire, jamais dans le dépôt.
- X-Sense n'a pas d'accès officiel : le robot parle à leurs serveurs comme leur appli (méthode du module libre python-xsense). Si X-Sense change, la lecture s'arrête ; l'appli l'affiche et le robot prévient.
- Dans l'appli, onglet Températures → « En direct » : une tuile par sonde, une courbe par salle (24 h, 3 jours, 7 jours), lien sonde ↔ équipement (`equipements.sonde` = numéro de série, `-` = volontairement sans sonde ; sans lien choisi, le même nom suffit). `sondes` et `sondesj` ne sont pas dans `COLLS` : elles sont écoutées à part (objet `Sondes`), les courbes seulement quand l'onglet est ouvert.
- Un relevé `auto` ne compte comme fait que si tous les équipements actifs ont leur valeur (`releveFait`) ; sinon il reste « à compléter ».
- « Fiche de relevés » (ancien Historique) : un mois par écran, une ligne par jour, matin et soir pour chaque équipement, hors plage en rouge gras ; un équipement retiré reste sur la fiche des mois où il a des relevés. Toucher un jour ouvre le détail (matin, soir, mini et maxi mesurés par les sondes, courbes de la journée ; un jour passé est lu à la demande dans `sondesj`). « Imprimer la fiche » sort le mois affiché sur une page A4 en largeur.
- « Faire la liste d'après mes sondes » (onglet En direct) : crée et relie un équipement par sonde sans équipement et retire de la liste (sans effacer leurs relevés) les équipements sans sonde, après confirmation.

Corrections du 29 décembre 2026 (après-midi), cases de chiffres sur l'écran tactile :

- **Fenêtre basse.** Le pavé et le clavier à l'écran ne sortaient pas du tout quand la fenêtre faisait moins de 560 px de haut (écran réglé à 150 %, fenêtre non agrandie : environ 1280 × 559). Seuils ramenés à 760 × 420, avec un clavier plus plat dans les fenêtres basses.
- **Case qui a déjà le curseur.** Retoucher une case de chiffres qui avait déjà le curseur ne rouvrait pas le pavé (seul le clavier de texte le faisait). C'est corrigé, avec un filet pour les écrans qui n'envoient pas de « click ».
- **Petites flèches.** Les flèches des cases de chiffres sont retirées partout : au doigt elles faisaient avancer la valeur centime par centime.
- **Dates et heures.** Au doigt, toucher la case n'importe où ouvre le calendrier.
- **Accueil « Ma journée ».** La ligne d'une salle hors plage affiche la température à gauche (le mot « Maintenant » débordait sur le titre).
- **Écran tactile vu comme une souris.** Sur certains PC, le navigateur ne voit pas l'écran tactile comme un « doigt » : ni clavier ni pavé ne sortaient. En affichage poste de travail (ou avec la case « Cet écran n'a pas de vrai clavier » dans Réglages → Écran), un clic compte maintenant comme un appui, tant que personne ne tape sur un vrai clavier (3 touches à vitesse humaine le coupent pour 20 minutes ; une douchette ne compte pas). Réglages → Écran affiche un diagnostic du toucher.
- **Commandes.** Le téléphone du client est obligatoire et placé à côté du nom.
- **Robot des sondes.** « tester » pose lui-même le déclencheur ; à chaque lecture le robot demande aux thermomètres une mesure en direct (`2nd_apptempdata`, réglage `DIRECT_MIN`), sinon X-Sense ne rafraîchit une sonde qu'environ une fois par heure.

### Relevés automatiques (29 déc. 2026, soir)

Dès qu'au moins une sonde est connue, l'appli ne demande plus aucun relevé :

- **Ma journée** : plus de tâche « Températures du matin / du soir », plus de bouton « Faire le relevé ». Il ne reste que les alertes (salle hors plage, sondes qui ne remontent plus).
- **Températures** : deux onglets, « En direct » et « Fiche de relevés ». La saisie à la main devient le bouton **« Relevé manuel de secours »** (sous les tuiles, et dans le bandeau quand le robot est muet).
- **Veille** (`Sondes.veiller`, toutes les minutes sur chaque appareil ouvert) : si le robot ne donne plus signe de vie depuis 45 min (ni lecture réussie `t`, ni essai raté `tEssai`), l'appli relit `sondes/direct` en ligne puis écrit **une** alerte `notifications/n-sondes-<date heure>` (alarme sur tous les appareils, `de_: 'sondes'`) et envoie un message ntfy. Une seule alerte par arrêt. Quand X-Sense est en panne mais que le robot tourne, c'est le robot qui prévient.
- Sans aucune sonde (autre boucherie, compte vierge), rien ne change : relevés à la main comme avant.

### Nouvelle page d'accueil (29 déc. 2026, soir)

« Ma journée » est redessinée pour tous les écrans (`Plan3D`, `tachesDuJour`, `Accueil` dans `index.html`, styles sous `.maison`). Les autres pages n'ont pas changé.

- **Boutique en 3D** (SVG dessiné par l'appli, sans bibliothèque) : les salles froides au fond, le comptoir devant, d'après les sondes connues (à défaut, les équipements et leur dernier relevé). Plan volontairement simple : ce n'est **pas** le « Plan 2D de la boucherie », choix d'Ayoub. Bleu = dans la plage, orange = hors plage, pointillés = sonde muette. L'orange est réservé à cet usage.
- **À faire maintenant** : sondes, commandes en retard ou sans heure, dates limites, factures échues, stock bas, étiquettes en attente, produits à relier. La liste défile seule et garde sa place quand la page se redessine.
- **Frise** (à partir de 1000 px de large) : les commandes du jour à leur heure, grandes cartes avec le bouton « Prête » / « Retirée » ; au-delà, pastilles sur 4 lignes, puis « n clients ». L'heure avance seule (`Accueil.tic`). En dessous de 1000 px, liste « Prochaines commandes » (8 au plus).
- **Téléphone** : les températures sont écrites sous le dessin, et toutes les rubriques sont en bas de page.

### SMS clients (30 déc. 2026)

Rubrique « SMS clients » (objet `Sms`, collection `sms`, styles `.sms-*`) : message de 145 caractères sans emoji (€ compte double, comme chez Hexagonia), clients (tout le fichier Hexagonia, ou choix parmi les mobiles des commandes), départ immédiat ou programmé, brouillons et suivi.

L'API publique d'Hexagonia n'envoie pas de SMS : l'envoi passe par l'extension Chrome `extension-sms/`, installée sur le PC de la boutique, qui remplit l'écran « Créer une campagne » avec la session Hexagonia déjà ouverte. Aucun mot de passe n'est enregistré.

- **Chemin** : n'importe quel appareil dépose une fiche `a_envoyer`. La page BHVA Gestion ouverte sur le PC la réserve par transaction (`en_cours`), la passe à l'extension (`pont.js` → `fond.js`), qui ouvre une fenêtre Hexagonia et lance `pilote.js`. Résultat : `envoye`, `echec` (rien n'est parti) ou `incertain` (à vérifier à la main).
- **Jamais deux fois** : une fiche n'est jamais relancée toute seule, l'extension retient les identifiants déjà pris et note le départ avant le clic final.
- **Garde-fous** : arrêt si l'écran d'Hexagonia a changé, si le texte ou le nombre de clients ne correspond pas, ou si le solde de SMS ne suffit pas. Aucun achat de SMS.
- **Horaires d'Hexagonia** : du lundi au samedi, de 8 h à 20 h, hors jours fériés. Un SMS programmé attend dans l'appli : le PC doit être allumé à l'heure prévue (une heure de retard au plus, sinon `echec`).
- `reglages/sms-pc` : dernier signe de vie du PC (`vu`) et solde de SMS (`solde`).
- `pilote.js` dépend de l'écran d'Hexagonia relevé le 30 déc. 2026. « Faire un essai sans envoyer » le vérifie et laisse un brouillon dans Hexagonia.

**Menu** : une rubrique de `ROUTES` avec `sous: 'prix'` se range sous sa rubrique mère, derrière une flèche (`lienRubriques`), sur PC comme sur la page d'accueil des tablettes et téléphones. Après une modification de `extension-sms/`, augmenter `version` dans son `manifest.json` et refaire le zip : l'extension du PC ne se met pas à jour toute seule.

### Factures scannées et doublons (1er janv. 2027)

- **Entrées.** Le robot `robot/Robot-Factures-BHVA.gs` prend les PDF des mails et ceux du dossier Drive « Scanner BHVA » (le scanner y dépose tout seul), puis l'appli les lit. Il n'a pas été modifié.
- **Doublons** (`Doublons` dans `index.html`). Chaque document lu est comparé aux autres du même fournisseur avant d'entrer en stock, puis toute la liste est revue à chaque changement. Doublon sûr : même numéro, facture qui cite le numéro du bon, ou mêmes poids. Cas douteux : carte « Est-ce la même facture ? ».
- **Ce qui reste.** La facture avant le bon, avec prix avant sans prix, reçue par mail avant scannée. L'autre n'est pas effacé : `ecarte: 'doublon'`, `doublonDe`, `doublonRaison` ; il sort de la liste, des totaux et du stock, et son scan reste joint à la facture gardée. « Ce n'est pas la même » le rétablit (`pasDoublon`).
- **Limites.** Bons Ken Verplancken manuscrits : numéro à taper. Factures Ken Verplancken : le mail contient un lien et non un PDF, le robot ne les prend pas.
- `GABARITS_VERSION` passé à 12 : les documents non corrigés à la main sont relus automatiquement.

### Coran et Dhikr (1er janv. 2027)

Rubrique « Coran et Dhikr », sous Recettes (objet `Coran`, styles `.cor-*`). Tout est propre à l'appareil : rien n'est écrit dans la base de la boucherie.

- **Ce matin** : un bouton lance le programme (par défaut les adhkar du matin puis Ya-Sin), à composer avec le « + » des sourates. Après le premier lancement, le programme est gardé sur l'appareil et marche sans internet (sauf un fichier de plus de 60 Mo, à garder à la main).
- **Sourates** : les 114, onze récitateurs (`RECITATEURS`), lues sur `cdn.mp3quran.net/audio/<récitateur>/NNN.mp3`. Adresses tirées de l'API officielle `https://www.mp3quran.net/api/v3/reciters` : si le site déplace ses fichiers, c'est là qu'il faut regarder.
- **Dhikr** (`ADHKAR`) : textes arabes de Hisn al-Muslim (relevés dans rn0x/Adhkar-json), phonétique et sens en français rédigés pour l'appli. Le compte repart à zéro chaque jour. Audio : `coran/adhkar-matin.mp3` (Hamad ad-Durayhim, islamhouse.com).
- **Mes audios** : fichiers son ou vidéo de l'appareil, rangés dans IndexedDB (`bhva-coran`).
- La lecture continue sur les autres pages (petit lecteur). Une alerte la met en pause, puis elle reprend. Pas de mise à jour automatique de l'appli pendant une lecture.

### Étiquettes libre-service avec prix (1er janv. 2027)

Traçabilité → « Libre-service avec prix » (objet `LsForm`, dessin `lsLabelHTML`, styles `.lslabel`). L'étiquette est un lot de `fabrications` (`typeEtiquette: 'libre_service'`, détail dans `ls`) : elle entre donc dans le registre et le calendrier DLC.

- **Prix.** Au kilo (prix à payer calculé d'après le poids) ou à la barquette (prix au kilo calculé). Une ligne par poids, avec le nombre de barquettes ; la file d'impression garde une ligne par poids (`bq`).
- **Mentions.** Dénomination, poids net, prix, prix au kg, DLC, conservation, origine et agréments selon l'espèce, lot, ingrédients et allergènes pour une préparation, matières grasses et collagène pour la viande hachée, nom et adresse. Ce qui manque est listé à côté de l'aperçu ; sans nom, prix, poids, DLC ou lot, on ne peut pas enregistrer.
- **Taille des lettres.** `LS_MIN` = 2,35 mm, soit des minuscules d'au moins 1,2 mm (règlement UE 1169/2011, article 13). Une étiquette trop chargée pour une moitié prend l'étiquette entière.
- **Papier.** `tracePages` met deux étiquettes sur une 62 × 100 (réglage `tdeux` par appareil, trait de coupe au milieu), pour tous les types. `ajusterEtiquette` choisit la plus grande écriture qui tient : plus de vide au milieu.
- **Viande hachée à l'avance** : déclaration DDPP (arrêté du 21 décembre 2009, annexe VII) ; l'appli le rappelle mais ne le vérifie pas.

### Impression directe sur la bonne imprimante (1er janv. 2027)

Une page web ne peut pas choisir l'imprimante : sur le PC, un petit programme, « BHVA Impression » (dossier `impression/`), reçoit les pages et les envoie sans fenêtre. Étiquettes du rouleau → Brother, tout le reste (A4) → HP.

- **Programme.** `Installer-BHVA-Impression.cmd` contient à la fois l'installation et le source C# ; il est compilé sur le PC par le compilateur fourni avec Windows, rangé dans `%LOCALAPPDATA%\BHVA-Impression`, et démarre avec Windows. Fins de ligne Windows (CRLF) obligatoires. Pour l'enlever : supprimer ce dossier et la valeur « BHVA Impression » de `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`.
- **Échange.** `http://127.0.0.1:18259` : `GET /etat` (liste des imprimantes), `POST /imprimer` (pages en images, tailles en mm). Il n'écoute que sur le PC et ne répond qu'à `https://bhva59-dev.github.io`.
- **Dans l'appli.** Objet `ImprPC`, appelé par `directPrint` : Réglages → « Imprimantes de ce PC », par appareil (`cbx:impr`). Programme absent : on retombe sur la fenêtre de Chrome.
- **Rouleau.** « Continu 62 mm » par défaut (celui de la boutique) : en 62 × 100 ou 62 × 29, 2 mm de blanc sont ajoutés, sinon le pilote Brother choisit le format prédécoupé et rien ne sort. Réglable sur la même carte.
- **Imprimante éteinte ou déconnectée.** La demande est retirée de la file de Windows et un message le dit : rien ne sort en double plus tard.
- Après une modification, augmenter `VERSION`, lancer `tools/build.py` (refait le zip) et réinstaller sur le PC.

### Balance reliée à la traçabilité (1er janv. 2027)

Objet `Balance` : sur le PC (Chrome, Web Serial), le poids s'affiche en direct en haut de « Nouveau lot fabriqué » et de « Libre-service avec prix », et remplit la case du poids. Rien ne s'affiche tant qu'aucune balance n'est reliée (Réglages → « Balance de ce PC », par appareil, `cbx:balance`).

- **Matériel visé.** Gram ZFOC-30 RS (certifiée) + câble USB-RS232, 9600 bauds, 8N1 : on envoie `05`, elle répond `06`, on envoie `11`, elle renvoie une trame `01 02 … 03 04` avec contrôle XOR (notice MU_ZFOC_Protocol_RS). Aussi : KERN FCB + KUP-03 (`SI` → `S S` ou `S D`) et les balances qui envoient `ST,GS,…` toutes seules. Le langage est reconnu tout seul puis retenu. **Pas encore essayé sur une vraie balance.**
- **Prise du poids.** Poids stable pendant une demi-seconde, 100 g au minimum. Une fois le produit retiré, le poids est gardé ; un poids tapé à la main n'est jamais remplacé. Libre-service : la balance remplit la dernière ligne, et après « Une barquette d'un autre poids » il faut retirer le produit précédent. Enregistrer est refusé tant que le poids bouge.
- **Certifiée ou non.** Case dans Réglages (`c`, décochée par défaut) : une balance non certifiée remplit les lots fabriqués, pour information, mais jamais « Libre-service avec prix ».
- **My Weigh HDCS 60** (non certifiée) : lignes `:W  12.34kgS`, envoyées au retour chariot en mode SCI.0 (format lu dans la notice HD ; mode d'usine SCI.1 à changer : tenir « M » jusqu'à « SCI.x »). USB à vérifier sur la vraie.
- **Règle.** Poids qui sert à vendre : balance homologuée (CE M), vérification chaque année pour des produits emballés à l'avance, carnet métrologique. L'appli ne le vérifie pas.

### Étiquettes à la chaîne (1er janv. 2027)

Traçabilité → « Traçabilité simplifiée » (ancien « Suivi simplifié ») → « Étiquettes à la chaîne » (objet `CamChaine`, styles `.chaine` et `.ch-*`). On passe les étiquettes des viandes une par une devant une caméra USB : bip, la photo est prise et enregistrée seule par `TP.save` (collections `tracephotos` et `tracephotos_full`, inchangées).

- **Détection.** À l'ouverture, l'appli mémorise la place vide, puis compare l'image toutes les 55 ms. Étiquette présente, immobile et nette : photo. Elle attend ensuite que l'étiquette parte ou soit remplacée. Dans le doute, elle reprend une photo plutôt que d'en manquer une.
- **Étiquette manquée.** Passée trop vite : son grave et bandeau rouge « Repassez l'étiquette ».
- **Photo.** Recadrée sur l'étiquette, 1400 px au plus, jour et heure écrits dans l'image.
- **Réglages.** Caméra (s'il y en a plusieurs) et sens de l'image, gardés par appareil (`camchaine`). « La place est vide » refait la référence si la caméra ou la table a bougé. Fond sombre et uni conseillé.
- **Vérification.** Chrome avec une fausse caméra (`--use-file-for-fake-video-capture`), sur un compte vierge. Seuils à revoir avec la vraie caméra (IPEVO V4K).
