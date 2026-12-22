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
3. In the Firebase console, under Firestore → `users`, set `isActive` to `false` for anyone not coming, and `true` for anyone returning. First ask the other owners of their games to open the Games tab, so picks are copied to their own copies.
4. Test on the live site: log in, search for a game, import a collection, and pick a game.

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

**Opening a function's address directly says "Please log in".** That's correct. The functions only answer people logged in to the site.

## How the data is stored

- `users/{uid}`: `libraryName` (the name others see), `isActive` and `role`.
- `{uid}/{game}`: one collection per person, named after their user ID, with one document per game. `status` lists the IDs of everyone who picked it.

When several people own the same game, each has their own copy. The site combines the picks from all copies and saves each new pick to all of them.
