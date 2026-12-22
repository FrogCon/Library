// Looks up or changes a user's login email, for people who are locked out.
// Their games, name, picks and password stay the same.
// Confirm who they are in person or by phone before changing anything.
//
//   node scripts/user-email.mjs KEY.json --find "NAME"
//   node scripts/user-email.mjs KEY.json --change OLD-EMAIL NEW-EMAIL
import { createInterface } from "node:readline/promises";
import { connect, getAuth, getFirestore, stop } from "./connect.mjs";

const [keyFile, mode, first, second, ...extra] = process.argv.slice(2);
const validMode = (mode === "--find" && first && !second)
  || (mode === "--change" && first && second);
if (!keyFile || !validMode || extra.length > 0) {
  stop(`Usage: node scripts/user-email.mjs KEY.json --find "NAME"
       node scripts/user-email.mjs KEY.json --change OLD-EMAIL NEW-EMAIL`);
}

connect(keyFile);
const auth = getAuth();
const db = getFirestore();

async function findByEmail(email) {
  try {
    return await auth.getUserByEmail(email);
  } catch (err) {
    if (err.code === "auth/user-not-found") return null;
    if (err.code === "auth/invalid-email") stop(`"${email}" is not a valid email address.`);
    throw err;
  }
}

if (mode === "--find") {
  const search = first.toLowerCase();
  const users = await db.collection("users").get();
  const matches = users.docs.filter(user =>
    String(user.data().libraryName ?? "").toLowerCase().includes(search));

  for (const match of matches) {
    const account = await auth.getUser(match.id).catch(() => null);
    console.log(`${match.data().libraryName}: ${account?.email ?? "(login deleted)"}`
      + ` - last login ${account?.metadata.lastSignInTime ?? "unknown"}`);
  }
  console.log(`${matches.length} user(s) found.`);
} else {
  const user = await findByEmail(first);
  if (!user) stop(`No account uses ${first}. Nothing was changed.`);
  if (await findByEmail(second)) stop(`${second} already has an account. Nothing was changed.`);

  const profile = await db.collection("users").doc(user.uid).get();
  console.log(`Name:      ${profile.data()?.libraryName ?? "(none)"}`);
  console.log(`Old email: ${user.email}`);
  console.log(`New email: ${second}`);

  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question("Have you confirmed who they are, and is this right? Type yes to change it: ");
  prompt.close();

  if (answer.trim().toLowerCase() !== "yes") stop("Nothing was changed.");
  await auth.updateUser(user.uid, { email: second, emailVerified: false });
  console.log("Done. Ask them to use \"Forgot your password?\" on the site with the new email.");
}
