// Connects the scripts in this folder to our Firebase project.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const PROJECT_ID = "frogcon-a9770";

// Uses the packages already installed for the functions
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp, cert } = require("firebase-admin/app");
export const { getAuth } = require("firebase-admin/auth");
export const { getFirestore, FieldValue } = require("firebase-admin/firestore");

export function stop(message) {
  console.error(message);
  process.exit(1);
}

// keyFile is a service account key from the Firebase console. Keep it private.
export function connect(keyFile) {
  const key = JSON.parse(readFileSync(keyFile, "utf8"));
  if (key.project_id !== PROJECT_ID) {
    stop(`This key is for "${key.project_id}", not "${PROJECT_ID}". Nothing was changed.`);
  }
  initializeApp({ credential: cert(key), projectId: PROJECT_ID });
}
