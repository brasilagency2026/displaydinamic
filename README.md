# DisplayQR

Application web (interface en portugais du Brésil) pour vendre des displays avec **QR code dynamique** et **NFC** :
bibliothèque de designs, personnalisation avec logo, paiement **Mercado Pago**, données et fichiers dans **Convex**, hébergement **Vercel**.

## Fonctionnement

1. Le client choisit un design et le personnalise (textes, couleurs, logo) avec un aperçu en direct.
2. Il indique l'URL de destination du QR (également utilisée par la puce NFC incluse), la quantité et l'adresse de livraison.
3. La commande est créée dans Convex (le prix est recalculé côté serveur), puis le client est redirigé vers Mercado Pago (Checkout Pro, API Orders).
4. Le webhook Mercado Pago confirme le paiement après avoir reconsulté l'order via l'API Mercado Pago et vérifié le statut, la devise et le montant.
5. Le client garde un **lien magique** `/pedido/<token>` : suivi du statut, envoi de logo/fichiers, changement de l'URL de destination, téléchargement du QR en SVG.
6. Le QR (et la puce NFC) pointe vers `/q/<slug>` : une fonction Vercel lit la destination dans Convex, compte le scan et redirige (302). Changer la destination ne demande aucune réimpression.

## Mise en route

```bash
npm install
npx convex dev            # crée/relie le projet Convex et régénère convex/_generated
npx convex env set SERVER_SECRET "un-long-secret-aleatoire"
npx convex run designs:seed   # charge les 6 designs de la bibliothèque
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

## Structure

- `convex/` : schéma, designs (catalogue + seed), commandes, liens dynamiques, uploads.
- `api/` : `q/[slug]` (redirection QR/NFC), `create-order` (Mercado Pago Checkout Pro), `mp-webhook`.
- `src/` : pages (`Home`, `Customize`, `Order`) et `DisplayPreview` (aperçu SVG des 6 modèles, QR vectoriel).

## Pas encore fait (prochaines étapes)

- Intégration MercadoLivre (reportée à votre demande).
- Back-office : pour l'instant, le statut d'une commande (`em_producao`, `enviado`) se change depuis le tableau de bord Convex.
- E-mail de confirmation avec le lien du pedido (le lien s'affiche dans l'app après le retour du paiement).
- Génération des fichiers d'impression finaux (PDF) à partir du design.
- Limitation de débit sur la création de commandes et les envois de fichiers.
