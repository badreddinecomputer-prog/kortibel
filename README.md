# Kortibel

Les promos des magasins belges, triées par vraie remise, avec date de fin. Essai de 14 jours sans carte, puis 2,99 € par mois.
kortibel.be et kortibel.com n’étaient pas enregistrés le 26/12/2026. Vérifie encore la marque (BOIP et EUIPO) avant de lancer.

## Mise à jour automatique, chaque matin, gratuite

Le fichier `.github/workflows/matin.yml` travaille tout seul sur GitHub, sans IA et sans abonnement :

1. il lit une page qui regroupe les folders belges (`collecte/mine.js`) ;
2. il garde seulement les vraies promos : un produit offert (1+1, 1+2, 2+3, 2+1, 3+1) ou au moins -50 % ;
3. il met les noms en français (`collecte/francais.js` et `collecte/memoire.json`), choisit la photo et la description ;
4. il contrôle tout (`tests/donnees.test.js`). S'il y a un doute, l'ancienne liste reste en ligne et GitHub t'envoie un e-mail ;
5. il met le site en ligne.

Pour le lancer à la main : onglet Actions, « Mise à jour du matin », « Run workflow ».

**Avant de vendre des abonnements** : la source est ThepromoMine (info@thepromomine.be). Son site laisse passer les robots, mais il n'a pas donné d'accord pour un usage payant. Écris-lui pour l'obtenir, ou passe aux flux officiels des magasins (Awin).

## Essayer sur ton ordinateur

Il faut Node.js 22.13 ou plus récent. Rien d'autre à installer.

    npm start        → ouvre http://localhost:3000
    npm test         → lance les contrôles
    python3 tests/parcours-complet.py  → simule 2 semaines de promos dans un vrai navigateur (demande Playwright et Chrome)

Sans clé d'e-mail, le lien de connexion s'affiche dans le terminal.

## Ce qui est automatique

1. Chaque jour dès 6 h (heure belge), le serveur lit les sources de `sources.json`.
2. Un folder PDF est lu par Claude. Un flux JSON est lu directement.
3. Chaque promo est contrôlée : prix, dates, remise recalculée. Une promo douteuse est rejetée, jamais affichée.
4. La photo est choisie avec `public/img/catalogue.json` (ce que chaque photo montre, et pour quels noms). Pas de photo fidèle : le nom du produit est écrit à la place.
5. Les promos finies disparaissent. Si une source tombe en panne, ses anciennes promos restent jusqu'à leur date de fin.
6. Les membres reçoivent un e-mail pour leurs produits surveillés.

`/sante` montre le résultat des dernières collectes.

## Ajouter un magasin

Dans `sources.json`, copie un exemple, mets l'adresse du folder et passe `autorise` à `true` **seulement quand tu as le droit d'utiliser cette source**. Le robot respecte aussi robots.txt.
Pour un folder chaque semaine à la même adresse, il n'y a rien d'autre à faire. Si l'adresse change, il faut la mettre à jour ou demander un flux au magasin.

## Avoir les mêmes images que les magasins, automatiquement

1. Inscris ton site comme éditeur chez Awin (réseau de Coolblue, Vanden Borre et Krëfel) et demande l'accès à chaque magasin. MediaMarkt a aussi un programme d'affiliation.
2. Dans Awin, crée le flux de produits (CSV, virgule) et copie son adresse.
3. Dans `sources.json`, copie `exemple-partenaire`, mets le nom du magasin, l'adresse, et `autorise` à `true`.

Chaque matin le site prend alors le prix, l'ancien prix, la photo exacte et le lien. Si une photo ne charge pas, la photo du catalogue la remplace. Colonnes lues : `product_name`, `search_price`, `product_price_old`, `merchant_image_url`, `aw_deep_link`, `in_stock` (à changer avec `champs` si le flux a d'autres noms). Pas encore essayé avec un vrai flux : il faut ton compte.
Pour les supermarchés, demande par écrit le droit d'utiliser les images de leurs folders.

## Mettre en ligne

1. Prends un domaine et un hébergeur qui accepte Docker, avec un disque permanent monté sur `/data`. Garde une seule instance (base SQLite).
2. Copie `.env.example`, remplis les valeurs chez l'hébergeur. Ne mets jamais ces clés dans le code.
3. Stripe : crée un prix récurrent de 2,99 € par mois, active le portail client, puis un webhook vers `https://ton-domaine.be/api/stripe` avec `customer.subscription.created`, `.updated` et `.deleted`. Teste d'abord avec les clés de test.
4. Resend : valide ton domaine pour envoyer les e-mails.
5. Claude Console : crée une clé API pour lire les folders PDF.

## Application téléphone

- **Tout de suite :** le site s'installe depuis le navigateur (« Ajouter à l'écran d'accueil ») sur iPhone et Android.
- **Dans les stores :** le dossier `mobile/` est un point de départ Capacitor, pas encore compilé ni testé. Mets ton domaine dans `capacitor.config.json`, puis `npm install` et `npm run android` ou `npm run ios` (il faut un Mac). Apple refuse souvent une app qui n'est qu'un site : prévois des notifications et une vraie fonction mobile. Vérifie aussi les règles d'Apple et de Google sur la vente d'abonnements dans l'app.

## À régler avant de faire payer

- [ ] Accord écrit des magasins ou d'un fournisseur de données (droit d'auteur, droit des bases de données, conditions des sites).
- [ ] Entreprise, TVA et comptable.
- [ ] Conditions générales, droit de rétractation, politique de confidentialité, export et suppression de compte (RGPD).
- [ ] Relecture humaine des textes NL, DE et EN, et noms de produits en néerlandais.
- [ ] Photos exactes des produits : demander les visuels aux magasins ou aux marques.
- [ ] Garder `public/img/LICENCE.txt` avec les images.
- [ ] Polices hébergées sur ton serveur plutôt que chez Google.
- [ ] Audit d’accessibilité (par exemple AnySurfer) avec des utilisateurs aveugles.
- [ ] Sauvegarde quotidienne de la base.

## Fichiers

- `public/` : le site et l'app
- `serveur/` : comptes, essai, abonnement
- `collecte/` : lecture et contrôle des promos
- `donnees/releve-2026-12-26.py` : le relevé de départ (137 promos, tirées de folders publiés en ligne)

## Les fiches produit (description et petit truc)

- `public/recettes.json` : 49 plats simples. Chaque jour, le site choisit ceux dont les ingrédients sont en promo.
- « Ma semaine » (dans `public/index.html`, fonction `semaine`) : choisit le jour, les magasins, les repas et les quantités selon la famille, le budget et les goûts. Tout se calcule sur le téléphone, sans IA et sans coût. Un plat de viande ou de poisson n'est proposé que si cette viande ou ce poisson est en promo.
- « Au magasin » (dans `public/index.html`, fonctions `verifier`, `scanner`, `panVue`) : calcule la vraie remise d'une étiquette, lit un code-barres, compte le panier et garde un carnet de prix. Tout reste sur l'appareil, sauf le code-barres, envoyé à Open Food Facts pour trouver le nom (15 lectures par minute au plus, licence ODbL). `public/lib/zxing.js` (licence MIT) sert aux téléphones sans lecteur intégré.
- **Lancement gratuit** : tout est ouvert à tous tant que `data-lancement="1"` est écrit en haut de `public/index.html`. Pour remettre l'essai de 14 jours, écris `data-lancement=""`, seulement quand le vrai paiement marche.
- `collecte/memoire-prix.js` et `collecte/historique.json` : la mémoire des prix, remplie chaque matin par le robot.
- `collecte/pages.js` : fabrique, à chaque mise en ligne, une page par magasin, par rayon et par type de promo (français et néerlandais), plus `sitemap.xml` et `robots.txt`. Ces pages ne sont pas gardées dans le dépôt.
- `collecte/a-verifier.js` : petit rapport lu par Claude chaque matin (noms à traduire, descriptions ou photos qui manquent).
- Nouveau nom de domaine : change l'adresse dans `public/index.html` (`canonical`, `og:image`, `partage.jpg`), tout le reste suit. Déclare ensuite `sitemap.xml` dans Google Search Console.
- `public/fiches.json` contient une description et une astuce par **type** de produit (croquettes pour chien, frites, télé, etc.), et un texte de secours par rayon.
- Le site reconnaît le type avec le nom du produit : une nouvelle promo a donc sa fiche toute seule.
- Pour un texte propre à un produit, ajoute `desc` à la promo dans `promos.json` : il remplace le texte du type.
- « La promo expliquée » est calculée avec le prix payé, le prix normal et la mécanique. Rien n'est écrit à la main.

## Mettre le site en ligne avec GitHub Pages (pour tester)

1. Dans le dépôt GitHub : Settings, Pages, Source, choisis « GitHub Actions ».
2. Dans l'onglet Actions, lance « Mettre le site en ligne » (il se relance ensuite à chaque changement).
3. Pour ton domaine : Settings, Pages, Custom domain, puis suis les réglages DNS affichés par GitHub.

GitHub Pages montre seulement le dossier `public/` : le site, les promos et l'essai de démonstration. Les comptes, le paiement et les e-mails ont besoin du serveur (`serveur/`), donc d'un vrai hébergement.
