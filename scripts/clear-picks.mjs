// Clears everyone's game picks so they start fresh for the next Frog Con.
// Games, names and accounts are not touched.
//
//   node scripts/clear-picks.mjs KEY.json                        preview only
//   node scripts/clear-picks.mjs KEY.json --clear                back up, then clear
//   node scripts/clear-picks.mjs KEY.json --restore BACKUP.json  put picks back
//
// KEY.json is a service account key from the Firebase console. Keep it private.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const PROJECT_ID = "frogcon-a9770";
const BATCH_SIZE = 400; // Firestore allows 500 changes at a time

// Uses the packages already installed for the functions
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

function stop(message) {
  console.error(message);
  process.exit(1);
}

const [keyFile, mode, backupFile, ...extra] = process.argv.slice(2);
const validMode = mode === undefined
  || (mode === "--clear" && !backupFile)
  || (mode === "--restore" && backupFile);
if (!keyFile || keyFile.startsWith("--") || !validMode || extra.length > 0) {
  stop("Usage: node scripts/clear-picks.mjs KEY.json [--clear | --restore BACKUP.json]");
}

const key = JSON.parse(readFileSync(keyFile, "utf8"));
if (key.project_id !== PROJECT_ID) {
  stop(`This key is for "${key.project_id}", not "${PROJECT_ID}". Nothing was changed.`);
}
initializeApp({ credential: cert(key), projectId: PROJECT_ID });
const db = getFirestore();

// Every game that has at least one pick, including inactive users' games
async function findPicks() {
  const users = await db.collection("users").get();
  const found = [];
  for (const user of users.docs) {
    const games = await db.collection(user.id).get();
    for (const game of games.docs) {
      const { name, status } = game.data();
      if (Array.isArray(status) && status.length > 0) {
        found.push({ path: game.ref.path, name, status });
      }
    }
  }
  return found;
}

async function updateAll(games, getStatus) {
  for (let i = 0; i < games.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const game of games.slice(i, i + BATCH_SIZE)) {
      batch.update(db.doc(game.path), { status: getStatus(game) });
    }
    await batch.commit();
  }
}

if (mode === "--restore") {
  const backup = JSON.parse(readFileSync(backupFile, "utf8"));
  const existing = [];
  for (const game of backup) {
    if ((await db.doc(game.path).get()).exists) existing.push(game);
  }
  // Adds the old picks back and keeps any made since
  await updateAll(existing, game => FieldValue.arrayUnion(...game.status));
  console.log(`Restored picks on ${existing.length} game(s).`);
  if (existing.length < backup.length) {
    console.log(`Skipped ${backup.length - existing.length} game(s) that have since been removed.`);
  }
} else {
  const games = await findPicks();
  const people = new Set(games.flatMap(game => game.status));
  console.log(`Found picks by ${people.size} user(s) on ${games.length} saved game(s).`);

  if (games.length === 0) {
    console.log("There is nothing to clear.");
  } else if (mode !== "--clear") {
    console.log("This was only a preview. Nothing was changed. Add --clear to clear them.");
  } else {
    const file = `picks-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    writeFileSync(file, JSON.stringify(games, null, 2), { flag: "wx" });
    console.log(`Saved a backup to ${file}`);
    await updateAll(games, () => []);
    const left = await findPicks();
    console.log(left.length === 0
      ? "Done. All picks are cleared."
      : `${left.length} game(s) have picks, probably made just now. Run the preview to check.`);
  }
}
