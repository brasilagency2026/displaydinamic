# DisplayJá

Application web (interface en portugais du Brésil) pour vendre des displays avec **QR code** et **NFC** :
bibliothèque de designs, personnalisation avec logo, paiement **Mercado Pago**, données et fichiers dans **Convex**, hébergement **Vercel**.

## Fonctionnement

1. Le client choisit un modèle prêt à l'emploi dans la bibliothèque; seul le modèle « Customizado » demande le nom du commerce, un logo/graphisme et une description pour préparer le visuel.
2. Il indique le type de commerce, choisit un type de lien autorisé (URL, lien de paiement, WhatsApp, Instagram, Facebook ou YouTube), puis renseigne sa destination, la quantité et l'adresse de livraison.
3. La commande est créée dans Convex (le prix est recalculé côté serveur), puis le client est redirigé vers Mercado Pago (Checkout Pro, API Orders).
4. Le webhook Mercado Pago confirme le paiement après avoir reconsulté l'order via l'API Mercado Pago et vérifié le statut, la devise et le montant.
5. Le client garde un **lien magique** `/pedido/<token>` : suivi du statut, envoi de logo/fichiers, changement de l'URL de destination, téléchargement du QR en SVG.
6. Le QR code encode directement l'adresse demandée. La puce NFC utilise le lien `/q/<slug>` : une fonction Vercel lit la destination dans Convex, compte les accès NFC et redirige (302).
7. La page `/demo` affiche le QR code fixe `https://www.displayja.com.br/q/displayjaqr`; son formulaire public modifie le lien de redirection associé, qui est partagé par tous les utilisateurs. Les destinations acceptées sont les URL, WhatsApp, Instagram, YouTube, Facebook, TikTok et les liens de paiement Mercado Livre/Mercado Pago.

## Mise en route

```bash
npm install
npx convex dev            # crée/relie le projet Convex et régénère convex/_generated
npx convex env set SERVER_SECRET "un-long-secret-aleatoire"
npx convex run designs:seed   # charge les modèles initiaux, dont « Customizado »
cp .env.example .env.local    # complétez VITE_CONVEX_URL, CONVEX_URL, SERVER_SECRET, MP_ACCESS_TOKEN, SITE_URL
npm run dev
```

Les fonctions `api/` (redirection QR, paiement) tournent sur Vercel : en local, utilisez `npx vercel dev` à la place de `npm run dev`.

> Les fichiers de `convex/_generated` fournis sont des versions minimales pour que le projet compile ; `npx convex dev` les remplace par les vrais.

## Déploiement (GitHub + Vercel)

1. Poussez le dépôt sur GitHub et importez-le dans Vercel (framework Vite détecté).
2. Variables d'environnement Vercel : `VITE_CONVEX_URL`, `CONVEX_URL`, `SERVER_SECRET`, `MP_ACCESS_TOKEN`, `SITE_URL` (URL publique, sans slash final).
3. Déployez Convex en production : `npx convex deploy` (et `npx convex env set SERVER_SECRET ...` sur le déploiement de prod, même valeur que sur Vercel).
4. Mercado Pago : le `callback_url` est envoyé à chaque order (`SITE_URL/api/mp-webhook`) ; activez les notifications « Orders » dans le tableau de bord développeur.
5. Administration : configurez `ADMIN_PASSWORD` comme variable **Secret** dans Vercel Production (au moins 16 caractères), puis redéployez. L'accès est disponible sur `/admin` pour `glwebagency2@gmail.com`; le mot de passe n'est jamais stocké dans le dépôt. Dans l'onglet « Catégories de commandes », créez les types de commerce et sélectionnez les sous-catégories de liens disponibles; les commandes peuvent ensuite être filtrées par ces deux champs. Des catégories courantes sont créées automatiquement si la liste est vide. Après le déploiement d'un nouveau type de lien, exécutez sa migration Convex pour l'activer dans les catégories déjà créées (par exemple `npx convex run categories:enablePaymentLinkType --prod` pour le lien de paiement ou `npx convex run categories:enableGoogleReviewType --prod` pour les avis Google). Le formulaire de modèle permet de choisir le type de commerce, puis d'associer un type de lien à chaque photo de variante; celles-ci seules apparaissent dans la bibliothèque et dans le choix d'achat. Des photos complémentaires sans type de lien peuvent aussi être ajoutées : elles apparaissent uniquement dans la galerie de la fiche produit, jamais dans la bibliothèque ni dans les variantes commandables. Les photos anciennes sans association restent visibles avec « Tous » et doivent être retaguées dans l'administration pour apparaître dans un filtre de sous-catégorie. Les photos acceptées sont PNG, JPG, WEBP ou SVG, jusqu'à 5 Mo chacune. La photo de variante commandée est conservée dans la commande et visible par l'administration. L'admin affiche le QR de chaque commande et permet de le télécharger en PNG; il encode directement l'adresse demandée, contrairement au lien de suivi réservé à la tag NFC. Les commandes peuvent être supprimées de l'administration avec leur lien QR et leurs fichiers locaux; cette suppression ne rembourse ni n'annule la transaction Mercado Pago.

## Structure

- `convex/` : schéma, designs (catalogue + seed), commandes, liens de destination, uploads.
- `api/` : `q/[slug]` (redirection QR/NFC), `create-order` (Mercado Pago Checkout Pro), `mp-webhook`.
- `src/` : pages (`Home`, `Customize`, `Order`, `Admin`) et `DisplayPreview` (aperçu SVG des modèles, QR vectoriel).

## Pas encore fait (prochaines étapes)

- Intégration MercadoLivre (reportée à votre demande).
- E-mail de confirmation avec le lien du pedido (le lien s'affiche dans l'app après le retour du paiement).
- Génération des fichiers d'impression finaux (PDF) à partir du design.
- Limitation de débit sur la création de commandes et les envois de fichiers.
