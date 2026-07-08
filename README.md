# SuivUp — Funnel Commercial (Chaud / Froid)

Outil interne, page unique (`index.html`), sans dépendance ni build : diagramme
de funnel bilingue (FR/Darija) pour les deux parcours de vente SuivUp, plus un
tableau de leads connecté à Google Sheets.

## Fichiers

- `index.html` — le funnel + le tableau de leads (tout en un fichier).
- `apps_script.gs` — le backend à coller dans l'éditeur Apps Script du Google Sheet.
- `README.md` — ce fichier.

## 1. Créer le Google Sheet

1. Crée un nouveau Google Sheet (ex. "SuivUp — Leads").
2. Crée deux onglets nommés **exactement** :
   - `Leads_Chaud`
   - `Leads_Froid`
3. Dans `Leads_Chaud`, mets ces en-têtes en ligne 1 (colonnes A à J) :

   ```
   ID | Nom Prospect | Téléphone (WhatsApp) | Nom Restaurant | Source Pub | Date Réservation Appel | Étape Actuelle | Date Dernier Contact | Notes | Résultat Final
   ```

   Pour la colonne **Étape Actuelle**, ajoute une validation de données
   (liste déroulante) avec : `Réservé, En attente, En appel, Objection, Signé, No-show`.

   Pour **Résultat Final** : `Gagné, Perdu, En cours`.

4. Dans `Leads_Froid`, mets ces en-têtes en ligne 1 :

   ```
   ID | Nom Prospect | Téléphone (WhatsApp) | Nom Restaurant | Source | Date 1er Appel (Triage) | Étape Actuelle | Date Dernier Contact | Notes | Résultat Final
   ```

   **Source** (liste déroulante) : `Lead Magnet, Ancien Lead, No-show`.
   **Étape Actuelle** (liste déroulante) : `Triage, 2e Appel Programmé, 2e Appel Fait, Objection, Relance, Signé, Perdu`.
   **Résultat Final** : `Gagné, Perdu, En cours`.

   Les en-têtes doivent correspondre au caractère près (accents compris) —
   le script Apps Script s'en sert comme clés JSON.

## 2. Coller et déployer le script Apps Script

1. Dans le Sheet : **Extensions > Apps Script**.
2. Supprime le contenu par défaut de `Code.gs` et colle-y le contenu de
   `apps_script.gs`.
3. (Recommandé, vivement conseillé vu que le tableau contient des numéros de
   téléphone) Configure un token secret :
   - Dans l'éditeur Apps Script : icône engrenage **Paramètres du projet**.
   - Section **Propriétés du script** > **Ajouter une propriété du script**.
   - Clé : `API_TOKEN`. Valeur : une chaîne aléatoire longue (ex. générée
     avec un gestionnaire de mots de passe).
4. **Déployer > Nouveau déploiement**.
   - Type de déploiement : **Application Web**.
   - Exécuter en tant que : **Moi** (ton compte, propriétaire du classeur).
   - Qui a accès : voir le tableau ci-dessous.
5. Autorise les permissions demandées (accès au Sheet).
6. Copie l'**URL du Web App** (se termine par `/exec`).

### Choisir l'option d'accès

| Option | Fonctionne avec `fetch()` depuis `index.html` ? | Sécurité |
|---|---|---|
| **Uniquement moi** | Non — nécessite une session Google, casse le fetch anonyme | Maximale, mais inutilisable ici |
| **Toute personne avec un compte Google** | Non sans intégration OAuth côté frontend (non implémentée) | Bonne, mais demande du travail supplémentaire |
| **Tout le monde** | Oui, nativement | Faible si l'URL fuite — **à utiliser avec le token `API_TOKEN` ci-dessus** |

Recommandation pour cet outil (2 utilisateurs, pas de budget pour une vraie
authentification) : déploie en **"Tout le monde"** et active le token
`API_TOKEN`. Le script rejette toute requête sans le bon token. Ne mets
jamais l'URL du Web App ni le token dans un dépôt public — garde-les dans un
espace privé (ce dépôt n'est pas censé être public) ou dans un fichier de
config non versionné si tu vas plus loin.

Si tu modifies le script plus tard, refais **Déployer > Gérer les
déploiements > modifier (icône crayon) > Nouvelle version** pour que les
changements soient pris en compte par l'URL existante.

## 3. Configurer `index.html`

Ouvre `index.html` et repère, tout en haut du `<script>` :

```js
const SHEETS_API_URL = "REMPLACER_PAR_URL_APPS_SCRIPT";
const SHEETS_API_TOKEN = "";
```

Remplace :
- `SHEETS_API_URL` par l'URL `.../exec` copiée à l'étape précédente.
- `SHEETS_API_TOKEN` par la valeur de `API_TOKEN` si tu l'as configurée
  (laisse `""` si tu as désactivé la vérification de token).

Sauvegarde, ouvre `index.html` dans un navigateur (ou héberge-le en statique).
Le tableau de leads charge automatiquement les deux onglets au chargement de
la page ; le bouton **Rafraîchir** relance le chargement.

## Utilisation

- Le toggle **Piste Chaude / Piste Froide** change le diagramme affiché.
- Cliquer sur une étape (encadré ou pastille d'action) du diagramme filtre
  automatiquement le tableau de leads sur la piste et l'étape correspondantes.
- Les filtres **Piste** / **Étape** au-dessus du tableau restent modifiables
  indépendamment.
- Le tableau est trié par défaut par **Date Dernier Contact** décroissante.
- Les numéros de téléphone sont cliquables (lien WhatsApp `wa.me`).
