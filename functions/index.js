import { onRequest } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { defineSecret } from "firebase-functions/params";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import cors from "cors";

const BGG_TOKEN = defineSecret("BGG_TOKEN");
const corsHandler = cors({ origin: true });

initializeApp();
setGlobalOptions({ maxInstances: 5 }); // Limits the cost of a flood of requests

/**
 * Create an endpoint that only runs for members who are logged in to the site.
 * The site sends their Firebase ID token in the Authorization header. Members
 * have a profile in Firestore, which can only be created with the invite code.
 */
function onMemberRequest(handler) {
  return onRequest({ secrets: [BGG_TOKEN] }, (req, res) => {
    corsHandler(req, res, async () => {
      const token = (req.get("Authorization") || "").match(/^Bearer (.+)$/)?.[1];

      let user;
      try {
        if (!token) throw new Error("no login token");
        user = await getAuth().verifyIdToken(token);
      } catch (err) {
        console.warn("Rejected request:", err.message);
        return res.status(401).send("Please log in");
      }

      try {
        const profile = await getFirestore().doc(`users/${user.uid}`).get();
        if (!profile.exists) {
          console.warn("Rejected request: not a member");
          return res.status(403).send("Please join with an invite code");
        }
      } catch (err) {
        console.error("ERROR checking membership:", err);
        return res.status(500).send("Failed to check membership");
      }

      return handler(req, res);
    });
  });
}

/**
 * Native fetch helper (Node 18+ / 20 / 24)
 */
async function fetchBGG(url) {
  console.log("fetchBGG() using native fetch");

  const response = await fetch(url, {
    headers: {
      "User-Agent": "FrogCon/1.0 (contact: admin@frogcon)",
      "Accept": "application/xml,text/xml,*/*",
      "Authorization": `Bearer ${BGG_TOKEN.value()}`
    }
  });

  console.log("BGG HTTP status:", response.status);
  console.log("BGG content-type:", response.headers.get("content-type"));

  // 401/403: BGG rejected our token. 429: too many requests.
  if ([401, 403, 429].includes(response.status) || response.status >= 500) {
    throw new Error(`BGG returned HTTP ${response.status}`);
  }

  const xml = await response.text();

  console.log("BGG body length:", xml.length);

  return xml;
}

// BGG labels expansions as ordinary games unless they're filtered like this
const EXPANSION_FILTERS = new Map([
  ["exclude", "&excludesubtype=boardgameexpansion"],
  ["only", "&subtype=boardgameexpansion"]
]);

/**
 * GET /getBGGCollection?username=XXXX[&expansions=exclude|only]
 * Server-side queue detection (NO frontend changes)
 */
export const getBGGCollection = onMemberRequest(async (req, res) => {
  console.log("=== getBGGCollection START ===");

  const username = req.query.username;
  console.log("Username:", username);

  if (!username) {
    console.log("ERROR: Missing username");
    return res.status(400).send("Missing username");
  }

  try {
    const url =
      `https://boardgamegeek.com/xmlapi2/collection` +
      `?username=${encodeURIComponent(username)}&own=1` +
      (EXPANSION_FILTERS.get(req.query.expansions) ?? "");

    console.log("Fetching BGG URL:", url);

    const xml = await fetchBGG(url);

    console.log("BGG response length:", xml.length);

    console.log(
      "BGG response preview:",
      xml.substring(0, 500).replace(/\n/g, " ")
    );

    const hasItems = xml.includes("<items");
    const isQueued = !hasItems;

    console.log("BGG has <items>:", hasItems);
    console.log("BGG queued:", isQueued);

    res.set("Content-Type", "text/xml");
    res.set("X-BGG-Queued", isQueued ? "true" : "false");

    console.log("Sending response back to client");
    console.log("=== getBGGCollection END ===");

    res.send(xml);
  } catch (err) {
    console.error("ERROR fetching BGG collection:", err);
    res.status(500).send("Failed to fetch collection");
  }
});

/**
 * GET /searchBGGGames?query=XXXX
 */
export const searchBGGGames = onMemberRequest(async (req, res) => {
  const query = req.query.query;
  if (!query) {
    return res.status(400).send("Missing query");
  }

  try {
    const url =
      `https://boardgamegeek.com/xmlapi2/search` +
      `?query=${encodeURIComponent(query)}&type=boardgame`;

    const xml = await fetchBGG(url);
    res.set("Content-Type", "text/xml");
    res.send(xml);
  } catch (err) {
    console.error(err);
    res.status(500).send("Failed to search games");
  }
});

/**
 * GET /getBGGGameDetails?id=XXXX or ?id=XXXX,YYYY,ZZZZ (up to 20, BGG's limit)
 */
export const getBGGGameDetails = onMemberRequest(async (req, res) => {
  const id = req.query.id;
  if (!/^\d+(,\d+){0,19}$/.test(id)) {
    return res.status(400).send("Missing or invalid id");
  }

  try {
    const url = `https://boardgamegeek.com/xmlapi2/thing?id=${id}`;

    const xml = await fetchBGG(url);
    res.set("Content-Type", "text/xml");
    res.send(xml);
  } catch (err) {
    console.error(err);
    res.status(500).send("Failed to fetch game details");
  }
});
