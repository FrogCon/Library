# Frog Con Library

The website for picking which board games to bring to Frog Con: https://frogcon.github.io/Library/

People log in, add the games they own (by search or by importing a BoardGameGeek collection), and pick the games they want to play.

## What's in here

| File | What it does |
|---|---|
| `index.html` | The page, its styles, the event details and the version number |
| `script.js` | Everything the page does |
| `functions/index.js` | Three Firebase functions that ask BoardGameGeek (BGG) for data without exposing our BGG token |
| `firestore.rules` | Who can read and change what in the database |

The Firebase project is `frogcon-a9770`. It must be on the **Blaze** plan, or the functions stop working.

## Every year

1. In `index.html`, update the year, dates and times on the home page. This repo is public, so don't add the street address.
2. In `script.js`, add the new end date to `FROGCON_END_DATES`. "New" badges are cleared 30 days after each date.
3. In the Firebase console, under Firestore → `users`, set `isActive` to `false` to hide the games of anyone not coming, and `true` for anyone returning. People can also hide their own games in Account settings.
4. Clear last year's picks (see below).
5. Test on the live site: log in, search for a game, import a collection, and pick a game.

### Clearing picks

Do this before people start picking for the new year. It needs the setup under "Publishing changes", and `npm --prefix functions ci` run first.

1. In the Firebase console, open Project settings → Service accounts and click **Generate new private key**. Save it **outside** this folder. Anyone with this file has full access to the database.
2. From inside the `Library` folder, preview what will be cleared:

   ```bash
   node scripts/clear-picks.mjs PATH-TO-KEY.json
   ```

3. Clear the picks. This saves a backup file first:

   ```bash
   node scripts/clear-picks.mjs PATH-TO-KEY.json --clear
   ```

4. Check the site, then delete the key file. Also delete the key itself in the Google Cloud console, under IAM & Admin → Service Accounts → Keys.

To undo it, before deleting the key:

```bash
node scripts/clear-picks.mjs PATH-TO-KEY.json --restore BACKUP-FILE.json
```

## Publishing changes

**Website:** anything merged into `main` goes live within a few minutes. Raise the version number in `index.html` so you can tell when it has updated.

**Functions and database rules:** these have to be deployed from a computer. First time only:

1. Install [Node.js 24](https://nodejs.org/en/download).
2. Open a terminal (Command Prompt on Windows) and run:

   ```bash
   git clone https://github.com/FrogCon/Library.git
   npm install -g firebase-tools
   firebase login
   ```

Then, each time, from inside the `Library` folder:

```bash
git pull
npm --prefix functions ci
```

Deploy the functions:

```bash
firebase deploy --only functions
```

Deploy the database rules:

```bash
firebase deploy --only firestore:rules
```

Warnings about deprecated packages or moderate vulnerabilities are expected.

## Fixing problems

**Search and import both fail, with a CORS error in the browser console.** The functions probably aren't running. Check that the project is still on the Blaze plan with working billing.

**Search and import both fail, without a CORS error.** Check the function logs in the Firebase console. "BGG returned HTTP 401" means the BGG token has expired. Get a new one from BGG, then run these and paste the token when asked:

```bash
firebase functions:secrets:set BGG_TOKEN
firebase deploy --only functions
```

Never put the token in this repo.

**"Your selection was not saved."** Refresh and try again. If it keeps happening, check the rules in the Firebase console against `firestore.rules`.

**Opening a function's address directly says "Please log in".** That's correct. The functions only answer members who are logged in to the site.

## Letting new people join

New people need an invite code to sign up. Set or change it in the Firebase console, under Firestore → `config` → `signup` → `inviteCode`. Capitals don't matter. Changing it doesn't affect people who already joined, and deleting it stops anyone new from joining.

Use something that's hard to guess, like three random words, and share it privately. Don't put it in this repo.

## Helping people log in

- **Forgot their password:** they use "Forgot your password?" on the site.
- **Losing their email, but can still log in:** they click "Account settings" under their email and change it themselves.
- **Forgot which email they used, or locked out without their email:** use the script below. First confirm who they are in person or by phone, because whoever controls the new email controls the account.

Create a key as described in "Clearing picks", then look someone up by the name they use on the site:

```bash
node scripts/user-email.mjs PATH-TO-KEY.json --find "NAME"
```

To change their login email:

```bash
node scripts/user-email.mjs PATH-TO-KEY.json --change OLD-EMAIL NEW-EMAIL
```

Then ask them to use "Forgot your password?" with the new email. Delete the key when you're done.

## How the data is stored

- `users/{uid}`: `libraryName` (the name others see), `gamesHidden` (set by the user in Account settings), `isActive` (set by you in the Firebase console) and `role`. A user's games only show if `isActive` isn't `false` and `gamesHidden` isn't `true`.
- `config/signup`: `inviteCode`, which the site can't read.
- `{uid}/{game}`: one collection per person, named after their user ID, with one document per game. `status` lists the IDs of everyone who picked it.

When several people own the same game, each has their own copy. The site combines the picks from all copies and saves each new pick to all of them.
