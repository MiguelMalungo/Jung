# Jung

A Jungian companion app: a 20-question mapping that names five shadows, a morning
ritual built on an authentic Carl Jung quote, a conversation that always ends in one
concrete piece of work, ten lessons on the architecture of attraction, a birth
chart, and a Couple Mode for two linked accounts.

The app is in Portuguese (Portugal). It installs on a phone from the browser.

Try it: https://miguelmalungo.github.io/Jung/ (a demonstration that runs entirely in
the browser; see [The live page](#the-live-page)).

## Run it on this Mac

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. The first command is only needed once. If another
program already uses that address, start the app with `PORT=5174 npm run dev` and open
http://localhost:5174 instead.

For now, two lines at the top of `.env.local` keep things simple:

- `JUNG_PAID_SERVICES=hold` keeps Claude and OpenAI switched off, even if a key or a
  sign-in exists on this Mac, so nothing can be charged. The app runs in
  **demonstration mode**: every screen works, but Jung's answers are labelled examples,
  the phone reads the ritual aloud, and the image of the day is symbolic art drawn by the app.
- `JUNG_LOGIN=off` opens the app straight in, with no account screen, as one person.
  It works only on this computer and is ignored once the app is online. Couple Mode
  needs two accounts, so change it to `on` to try that. The person created this way
  has no password: with the login back on, start with a new account.

While both lines are set like this, the first step also offers **an example person**
("Entrar com uma pessoa de exemplo"): the app answers the twenty questions with example
answers, so the whole app can be seen in a minute. "Apagar tudo e recomeçar", under Eu,
starts again for real.

Restart `npm run dev` after changing either line.

## Connect the real services

Settings live in `.env.local`. Open it in a text editor; each line says what it does.
Never paste a key into a chat.

First change `JUNG_PAID_SERVICES=hold` to `on`. While it says `hold`, keys and sign-ins
are ignored and neither service is contacted.

| Service | What it does | How to connect |
| --- | --- | --- |
| Claude | Questions, the five-shadow profile, conversation, the ritual text, Couple Mode | Run `ant auth login` in a terminal (no key needed on this Mac), or put a key in `ANTHROPIC_API_KEY` |
| OpenAI | The recorded morning voice, voice-note transcription, the AI image of the day | Put a key in `OPENAI_API_KEY` |

Restart `npm run dev` after changing the file. The "Eu" screen says which services are connected.

The model is one line: `JUNG_MODEL` (default `claude-opus-5-5`; cheaper: `claude-sonnet-5-5`, `claude-haiku-5-5`).

## What is real and what is simulated

- **Payments are simulated.** "Subscrever (teste)" switches Couple Mode on for 30 days without charging anyone.
  The two functions that change a plan are in `server/routes/extras.ts`; a payment provider replaces them.
- **Quotes are never written by the AI.** They come from `shared/content/quotes.ts`, each with its source.
  The Portuguese wording is the app's own translation and is labelled as such.
- **Astrology** is calculated by the app (`shared/astro`), not looked up from a service.

## The live page

https://miguelmalungo.github.io/Jung/ is this app without a server. GitHub Pages only
hands out files, so for that page the server code in `server/` is built to run inside the
visitor's browser. The stand-ins in `browser/` supply what a browser lacks: the database is
SQLite compiled to WebAssembly ([sql.js](https://github.com/sql-js/sql.js)), saved in the
browser's own storage together with the photo and the voice notes.

For someone who opens that page:

- There is no account and nothing is sent anywhere. What they write stays in that browser,
  on that device, and is gone if they clear the browser's data. "Exportar os meus dados" gives them a copy.
- It is always in demonstration mode. A public page cannot keep a key, so Claude and OpenAI are never contacted.
- The ritual is prepared when the app is opened. Nothing runs at 08:00 and there are no notifications.
- Couple Mode is described but cannot be used: it needs two accounts and a server between them.
- It works in one tab at a time, and opens without a connection after the first visit.

Publish the current code to that page:

```bash
npm run deploy:pages
```

That builds the site into `dist-browser.nosync` and pushes it as the only commit of the
`gh-pages` branch, which GitHub Pages serves. To look at the build first, run
`npm run build:browser`, then `npm run preview:browser`, and open http://localhost:4173/Jung/.
The address it is built for is `/Jung/`; set `JUNG_BASE` to build for another one.

## Put it online with a server

Everything the live page leaves out (accounts, the real AI, the 08:00 ritual, Couple Mode)
needs the server. The app is one Node process with a SQLite file and a folder of uploads, so it needs a
host that stays on and has a persistent disk (for example Railway or Render), not a serverless one.

```bash
npm run build
```

```bash
npm start
```

On the host, set `NODE_ENV=production`, `PUBLIC_URL`, `JUNG_DATA_DIR` (pointing at the persistent disk),
`ADMIN_EMAIL`, `VAPID_SUBJECT`, and the two service keys. Phones only allow installation and
notifications over https. Online the login is always on: `JUNG_LOGIN=off` is ignored there.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/` | The app people see (React): screens, components, styles |
| `server/` | Accounts, database, the AI calls, the morning scheduler, notifications |
| `browser/` | What replaces the server's surroundings when the app runs in a browser alone (the live page) |
| `server/ai/prompts.ts` | How Jung talks and what it must never do |
| `shared/content/` | The 20 questions, the 10 lessons, the opening sequence, the quote library, the help lines |
| `shared/astro/` | Birth chart and tone-of-the-day calculations |
| `shared/art/` | The image of the day as geometry: the person's map under that day's real sky. The app draws it live; the server turns the same drawing into a picture |
| `data.nosync/` | The database and uploaded files (created on first run, never synced or committed) |

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

## Note about iCloud Drive

This folder is inside iCloud Drive. `node_modules`, `data.nosync`, `dist.nosync`, `dist-browser.nosync`
and `git.nosync` (the git history) are kept out of iCloud on purpose. If the app ever fails to start
with "Cannot find module", run `npm install` again.
