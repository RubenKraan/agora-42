# 42 Agora

Plateforme indépendante de représentation étudiante pour les étudiants de **42 Paris**, leurs délégués et l’administration (**le Bocal**).

> **Stack technique (AI Studio Cloud SQL)** : React 19, TypeScript, Tailwind CSS v4, Express (`server.ts`), PostgreSQL (Cloud SQL), Drizzle ORM et Firebase Authentication (Google Sign-In).

---

## Architecture du projet

```text
/
├── server.ts                      # Serveur Express (API REST, RBAC, upload sécurisé, Vite SSR/SPA)
├── firebase-applet-config.json    # Configuration Firebase Web (générée par OAuth setup)
├── src/
│   ├── App.tsx                    # Routeur SPA, gestion thème clair/sombre, FR/EN, Firebase Auth
│   ├── index.css                  # Tailwind CSS v4 (@custom-variant dark) & typographie
│   ├── types.ts                   # Types TypeScript partagés et dictionnaires de statuts
│   ├── i18n.ts                    # Dictionnaire bilingue FR / EN
│   ├── db/
│   │   ├── schema.ts              # Schéma PostgreSQL complet (17 tables & relations Drizzle)
│   │   ├── drizzle.config.ts      # Configuration Drizzle Kit (PostgreSQL)
│   │   ├── index.ts               # Pool pg configuré via SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME
│   │   └── seed.ts                # Jeu de données de démonstration idempotent
│   ├── lib/
│   │   ├── firebase.ts            # Client Firebase Auth + authFetch / optionalAuthFetch
│   │   ├── firebase-admin.ts      # Vérification cryptographique des ID tokens côté serveur
│   │   └── security.ts            # Hachage SHA-256 des codes secrets, confinement fichiers, rate limiting
│   ├── middleware/
│   │   └── auth.ts                # Middlewares optionalAuth, requireAuth, requireRole
│   ├── components/
│   │   └── Layout.tsx             # Navigation principale, barre utilitaire et pied de page
│   └── pages/
│       ├── HomePage.tsx           # Page 1 : Accueil, statistiques, délégués, aperçu public
│       ├── SubmitRequestPage.tsx  # Page 2 : Soumission anonyme ou identifiée + récépissé secret
│       ├── RequestsFeedPage.tsx   # Page 3 : Suivi public filtrable & suivi secret anonyme
│       ├── BocalQuestionsPage.tsx # Page 4 : Questions au Bocal en 5 étapes structurées
│       ├── ContactDelegatesPage.tsx # Page 5 : Fiches délégués, messages privés & rendez-vous
│       ├── PollsPage.tsx          # Page 6 : Sondages & consultations avec vote unique vérifié
│       ├── NewsPage.tsx           # Page 7 : Actualités, annonces, comptes rendus & événements
│       ├── StudentSpacePage.tsx   # Page 8 : Espace étudiant, notifications & suppression RGPD
│       └── DelegateAdminPage.tsx  # Page 9 : Tableau de bord délégués, modération & export PDF
└── tests/
    └── security-and-rbac.test.ts  # Tests unitaires, confinement fichiers & contrôle d'accès
```

---

## Anonymat, Modération & Sécurité

1. **Mode anonyme réel** :
   - Aucune authentification requise pour déposer une demande anonyme.
   - `authorUserId` reste strictement `NULL` en base de données même si l’utilisateur est connecté.
   - Un code de suivi (`AGORA-XXXXXX`) et un code secret aléatoire sont générés ; seul le condensat **SHA-256** du code secret est enregistré (`timingSafeEqual` lors de la vérification).
   - **Limites techniques documentées** : l’hébergement cloud et les proxys HTTP peuvent conserver des journaux réseau techniques ; il est recommandé de ne pas inclure d’éléments identifiants dans le texte ou les pièces jointes.
2. **Modération avant publication** :
   - `isPublicApproved` est toujours `false` lors de la création d’une demande.
   - Seuls les délégués et administrateurs peuvent anonymiser (`publicTitle`, `publicDescription`) et approuver la mise en ligne.
   - Les demandes marquées comme confidentielles (`visibility = 'private'`) ne peuvent jamais être publiées publiquement.
3. **Sondages & votes** :
   - L’authentification étudiante empêche les votes multiples ; la plateforme indique explicitement que les votes sont liés au compte pour garantir l’unicité et que seuls les totaux agrégés sont publiés.
4. **RBAC (Moindre privilège)** :
   - Rôles : `student`, `delegate`, `admin`.
   - Validation stricte via `zod`, limitation de débit en mémoire, confinement des pièces jointes via `path.resolve` et vérification stricte des types MIME (`PDF`, `PNG`, `JPEG`, `TXT`, max 5 Mo).

---

## Lancement local et commandes

```bash
# 1. Installer les dépendances
npm install

# 2. Configurer les variables d'environnement (.env) selon .env.example
# (SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME, SQL_ADMIN_USER, SQL_ADMIN_PASSWORD)

# 3. Synchroniser le schéma PostgreSQL
npx drizzle-kit push --config=src/db/drizzle.config.ts --force

# 4. Lancer les tests et la vérification TypeScript
npm run lint
npm test

# 5. Démarrer l'application (dev ou production)
npm run dev
# ou
npm run build && npm start
```
