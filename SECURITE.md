# Sécurité de BHVA Gestion : mise en service du verrou

## Ce qui change

Avant, la base acceptait n'importe quel appareil : toute personne connaissant l'adresse du site pouvait lire,
modifier ou effacer les données (factures, prix d'achat, marges, commandes avec noms et téléphones).

Maintenant, la base n'accepte que les **appareils autorisés**. Il n'y a toujours **aucun mot de passe** :

- chaque appareil a sa propre identité, créée toute seule au premier lancement ;
- un appareil inconnu affiche un code à 4 caractères et envoie une demande ;
- un appareil déjà autorisé l'accepte d'un appui (la demande s'affiche toute seule dans Prix BHVA, sinon
  Réglages → Appareils autorisés).

## Mise en service, dans l'ordre

1. **Publier la version 2** du site (index.html, prix.html, sw.js, lib/, version.json).
   Les appareils ouverts se rechargent tout seuls dans les 3 minutes.
2. **Ouvrir l'appli une fois sur chaque appareil** de la boucherie : iPad du comptoir, écran 27 pouces, PC,
   téléphone du responsable, téléphone du collègue. Chacun s'inscrit tout seul dans la liste.
3. **Mettre à jour le robot des factures** : script.google.com → projet du robot → remplacer tout le code par
   `robot/Robot-Factures-BHVA.gs` → Enregistrer → lancer une fois la fonction `verifierInscription`.
4. **Vérifier la liste** : Réglages → Appareils autorisés. On doit y voir chaque appareil et « Robot des factures ».
   Donner un nom clair à chacun (bouton Renommer) et **retirer tout appareil inconnu**.
5. **Poser le verrou** : console.firebase.google.com → projet bhva-gestion → Firestore Database → Règles →
   remplacer tout le texte par le contenu de `firestore.rules` → **Publier**.
6. **Supprimer l'ancien compte à mot de passe** : console Firebase → Authentication → Users →
   `boucherie@bhva-gestion.app` → Supprimer le compte. Son mot de passe se devinait à partir de l'historique
   public du dépôt ; il ne sert plus à rien.

## En cas de problème

- **Un appareil affiche « pas encore autorisé »** : c'est normal pour un appareil neuf ou réinstallé.
  L'autoriser depuis un autre appareil (vérifier le code).
- **Tous les appareils sont bloqués** (verrou posé trop tôt) : console Firebase → Règles → remettre
  `allow read, write: if request.auth != null;` → Publier. Tout repart en 10 secondes ; reprendre à l'étape 2.
- **Le robot ne dépose plus les factures** : il envoie une notification « accès à autoriser ».
  Réglages → Appareils autorisés → « Robot des factures » → Autoriser (code ROBO).

## Ce qui reste public (à savoir)

- L'adresse du site et la configuration Firebase (`apiKey`…) : c'est normal, elles ne donnent aucun droit.
  Ce sont les règles ci-dessus qui protègent la base.
- Les sujets ntfy des notifications sont écrits dans le code public : n'importe qui peut envoyer une fausse
  notification ou lire les vraies. Pour les changer : Réglages → Alertes et notifications → Sujet ntfy
  (nouveau nom au hasard, à reprendre dans l'appli ntfy de chaque appareil), et pour le robot :
  Paramètres du projet Apps Script → Propriétés du script → `NTFY_SUJET`.
- Le fichier du robot liste les adresses mail des fournisseurs. Pour le cacher : le sortir du dépôt public.

## Sauvegardes

- L'appareil du comptoir garde une copie des données chaque jour pendant 14 jours
  (Réglages → Sauvegardes automatiques → Restaurer ou Télécharger).
- Les PDF des factures et les photos de traçabilité ne sont pas dans cette copie : ils restent dans la base.
- Une fois par mois : télécharger une copie et la ranger hors de la boutique.
