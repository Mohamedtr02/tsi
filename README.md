# TSI Connect

Réseau des étudiants et anciens de la prépa TSI du Lycée Technique d’Abidjan. [Ouvrir le site](https://tsi-connect.vercel.app)

## Développement

Utiliser Node.js 24 et npm. Copier `.env.example` dans `.env.local` et renseigner les paramètres d’un projet Supabase de développement déjà configuré.

```sh
npm ci
npm run dev
```

Ouvrir http://localhost:3000. Lancer `npm test` pour les contrôles SQL dans PGlite, `node backend-check.mjs` pour le test simulé de l’inscription et `npm run build` pour la compilation.

## Architecture et configuration

- `app/` contient l’interface Next.js et les routes serveur de demande d’accès et de messagerie.
- `signup.ts` est le point d’entrée de la fonction Supabase Edge `tsi-signup`. La route serveur vérifie le domaine Supabase du projet. Adapter ce domaine dans `app/api/request/route.ts` pour une autre instance.
- Les fichiers SQL documentent les évolutions du schéma. Ils ne constituent pas une restauration complète. Ne pas les rejouer sur la production. La table des autorisations spéciales et les réservations administratives restent dans Supabase.
- Conserver les clés Brevo et le secret de distribution uniquement côté serveur. Le condensat SHA-256 du secret doit correspondre à celui configuré dans Supabase.
- Le réglage `tsi.signup_config.otp_required` contrôle les nouvelles inscriptions. Pour réactiver les codes, vérifier le modèle `confirmation.html` et le service d’envoi, puis exécuter `update tsi.signup_config set otp_required = true where singleton;` avec le rôle d’administration.
- Quand les codes sont suspendus, Supabase permet la connexion par mot de passe. Le marqueur serveur `tsi_unverified` indique que l’adresse reste non vérifiée. Le gestionnaire doit vérifier l’identité avant activation, y compris pour les autorisations spéciales.
