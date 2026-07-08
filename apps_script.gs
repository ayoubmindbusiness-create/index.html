/**
 * =========================================================================
 * SuivUp — Backend Google Apps Script pour le funnel commercial
 * =========================================================================
 *
 * INSTALLATION
 * 1. Crée un Google Sheet avec deux onglets nommés exactement :
 *      "Leads_Chaud" et "Leads_Froid"
 *    Renseigne la première ligne de chaque onglet avec les en-têtes de
 *    colonnes exacts (voir README.md pour le détail des colonnes).
 * 2. Dans le Sheet : Extensions > Apps Script.
 * 3. Colle le contenu de ce fichier dans Code.gs (remplace le contenu par défaut).
 * 4. (Recommandé) Configure un token secret :
 *      Apps Script > Paramètres du projet (icône engrenage) > Propriétés du script
 *      > Ajouter une propriété : clé = API_TOKEN, valeur = une chaîne aléatoire longue.
 *    Ce token doit ensuite être collé dans SHEETS_API_TOKEN côté index.html.
 * 5. Déployer > Nouveau déploiement > Type : "Application Web".
 *      - Exécuter en tant que : Moi (le propriétaire du classeur)
 *      - Qui a accès : voir la section "OPTIONS D'ACCÈS" ci-dessous
 * 6. Copie l'URL du Web App fournie après déploiement dans
 *    SHEETS_API_URL (index.html).
 *
 * -------------------------------------------------------------------------
 * OPTIONS D'ACCÈS AU DÉPLOIEMENT — ce que ça implique pour des données
 * sensibles (numéros de téléphone de prospects) :
 *
 * a) "Uniquement moi" (Only myself)
 *    - Le plus restrictif : seul le compte Google du propriétaire peut
 *      appeler l'API, et seulement via une requête authentifiée par une
 *      session Google (cookie), pas via un simple fetch() anonyme
 *      depuis une page HTML statique hébergée ailleurs.
 *    - Casse ce tableau de bord tel qu'il est conçu : le fetch() du
 *      navigateur n'aura pas la session Google de l'utilisateur, donc les
 *      appels échoueront (redirection vers une page de connexion Google).
 *    - À réserver à un usage où seul toi ouvres l'URL directement dans
 *      ton navigateur (déjà connecté), sans passer par index.html.
 *
 * b) "Toute personne disposant d'un compte Google" / "au sein de [organisation]"
 *    - Nécessite que l'appelant soit authentifié via OAuth Google. Un
 *      simple fetch() depuis une page HTML statique n'a pas de jeton
 *      OAuth, donc ça ne fonctionne pas sans ajouter une couche de
 *      connexion Google côté frontend (Google Identity Services), ce qui
 *      complexifie l'outil pour 2 utilisateurs internes.
 *    - Le plus sûr des options utilisables par un frontend web, mais
 *      demande ce travail d'intégration supplémentaire.
 *
 * c) "Tout le monde" (Anyone) — anonyme, sans connexion Google
 *    - La seule option qui fonctionne nativement avec un simple fetch()
 *      depuis index.html hébergé n'importe où (GitHub Pages, etc.), sans
 *      complexité additionnelle.
 *    - RISQUE : n'importe qui connaissant l'URL du Web App peut lire (et,
 *      si doPost est ouvert, écrire) les données du Sheet — y compris les
 *      numéros de téléphone des prospects. L'URL n'est pas indexée par
 *      Google mais n'est PAS un secret si elle fuite (capture d'écran,
 *      historique navigateur partagé, code source public, etc.).
 *    - RECOMMANDATION pour cet outil (2 commerciaux, pas de vrai besoin
 *      d'auth complexe) : utiliser "Tout le monde" MAIS ajouter un jeton
 *      partagé (API_TOKEN, voir étape 4 ci-dessus) vérifié par ce script
 *      sur chaque requête. Ne publie jamais index.html avec l'URL et le
 *      token en clair sur un dépôt public — garde-les dans un
 *      environnement privé ou injecte le token côté build.
 *
 * En résumé : ce script est écrit pour l'option (c) + vérification de
 * token partagé, qui est le compromis pragmatique recommandé ici.
 * -------------------------------------------------------------------------
 */

const SHEET_NAMES = {
  chaud: "Leads_Chaud",
  froid: "Leads_Froid"
};

// Laisse vide ("") pour désactiver la vérification de token (déconseillé
// si le déploiement est en accès "Tout le monde").
function getApiToken_() {
  return PropertiesService.getScriptProperties().getProperty("API_TOKEN") || "";
}

function checkToken_(e) {
  const required = getApiToken_();
  if (!required) return true; // vérification désactivée
  const provided = (e.parameter && e.parameter.token) || "";
  return provided === required;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSheet_(key) {
  const name = SHEET_NAMES[key];
  if (!name) return null;
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
}

function sheetToObjects_(sheet) {
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0].map(h => String(h).trim());
  const rows = values.slice(1);
  return rows
    .filter(row => row.some(cell => cell !== "" && cell !== null))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => {
        let v = row[i];
        if (v instanceof Date) v = v.toISOString();
        obj[h] = v;
      });
      return obj;
    });
}

/**
 * GET /exec?sheet=chaud|froid (optionnel)  &token=... (si configuré)
 * Retourne { chaud: [...], froid: [...] } ou uniquement l'onglet demandé.
 */
function doGet(e) {
  try {
    if (!checkToken_(e)) {
      return jsonResponse_({ error: "Non autorisé (token invalide)." });
    }
    const requested = e.parameter && e.parameter.sheet;
    const result = {};
    if (requested === "chaud" || requested === "froid") {
      result[requested] = sheetToObjects_(getSheet_(requested));
    } else {
      result.chaud = sheetToObjects_(getSheet_("chaud"));
      result.froid = sheetToObjects_(getSheet_("froid"));
    }
    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({ error: String(err) });
  }
}

/**
 * POST body JSON: { sheet: "chaud"|"froid", action: "add"|"update", id: "...", data: {...} }
 * - "add"    : ajoute une nouvelle ligne (data doit contenir au minimum "ID").
 * - "update" : met à jour la ligne dont la colonne "ID" == id, en fusionnant
 *              les champs fournis dans "data" (les champs absents ne sont pas modifiés).
 */
function doPost(e) {
  try {
    const params = (e.parameter && e.parameter.token) ? e.parameter : {};
    if (!checkToken_({ parameter: params })) {
      // Le token peut aussi être passé dans le corps JSON.
      const bodyPeek = e.postData ? JSON.parse(e.postData.contents) : {};
      if (!checkToken_({ parameter: { token: bodyPeek.token } })) {
        return jsonResponse_({ error: "Non autorisé (token invalide)." });
      }
    }

    const body = JSON.parse(e.postData.contents);
    const sheetKey = body.sheet;
    const sheet = getSheet_(sheetKey);
    if (!sheet) return jsonResponse_({ error: "Onglet inconnu : " + sheetKey });

    const values = sheet.getDataRange().getValues();
    const headers = values[0].map(h => String(h).trim());
    const idCol = headers.indexOf("ID");
    if (idCol === -1) return jsonResponse_({ error: "Colonne 'ID' introuvable dans " + sheetKey });

    if (body.action === "add") {
      const newRow = headers.map(h => (body.data && h in body.data) ? body.data[h] : "");
      if (body.id) newRow[idCol] = body.id;
      sheet.appendRow(newRow);
      return jsonResponse_({ success: true, action: "add" });
    }

    if (body.action === "update") {
      let targetRowIndex = -1;
      for (let r = 1; r < values.length; r++) {
        if (String(values[r][idCol]) === String(body.id)) {
          targetRowIndex = r;
          break;
        }
      }
      if (targetRowIndex === -1) {
        return jsonResponse_({ error: "Lead introuvable pour ID=" + body.id });
      }
      const rowNumber = targetRowIndex + 1; // 1-indexé pour getRange
      headers.forEach((h, colIndex) => {
        if (body.data && h in body.data) {
          sheet.getRange(rowNumber, colIndex + 1).setValue(body.data[h]);
        }
      });
      return jsonResponse_({ success: true, action: "update" });
    }

    return jsonResponse_({ error: "Action inconnue : " + body.action });
  } catch (err) {
    return jsonResponse_({ error: String(err) });
  }
}
