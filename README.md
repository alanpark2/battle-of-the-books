# Battle of the Books

A live game-show desk for a middle-school Battle of the Books night. One laptop runs the match, the gym projector shows the questions and the double-elimination bracket, and student Chromebooks join with a four-letter room code. Teachers claim one of 22 books and fill a 20-question bank. A pair of Netlify functions feeds MacroDroid the weekly reminder texts.

Without Firebase keys the app runs entirely in this browser, with eight demo teams and a seeded question bank so you can rehearse the whole night in three tabs.

## Run it locally

```bash
npm install
npm run dev
```

The dev server prints a local URL. Open three tabs:

1. `/host` — judge console
2. `/display` — projector
3. `/play` — a Chromebook

Demo mode is selected on the host. Generate the bracket, open the first match, and put the room code into `/play`.

```bash
npm test
npm run build
```

## Demo mode and live mode

Every team, question, and match is tagged `demo` or `live`. The host console has a **Demo mode (testing)** / **Live tournament (22 books)** switch. Demo questions, including anything submitted at `/test-submit`, never enter the live bank.

Without Firebase, the teacher portal uses a practice account that lives only in this browser. The first time, that practice reader confirms a name, a role, and the no-sharing pledge, and those answers stay in this browser. On a real deploy, Google sign-in is enough. `verify-teacher` checks the Google ID token and, the first time, the name, role, and pledge, then creates the teacher record with the Admin SDK. Clients cannot create that document. A later visit finds the document and skips the form.

## The match

Each match is three acts and pulls questions from more than one book. Asked questions are marked `usedInTournament` so they do not repeat later in the bracket.

- **Act 1 — Buzzer brawl.** Six, seven, or eight questions on the projector. Students use physical Eggspert buzzers. The host awards Team A, Team B, or a steal.
- **Act 2 — Chaos.** The wheel picks one Chromebook minigame. Students tap buttons. They never type during these rounds.
  - **Book Relay** (90s). The right book title is on one teammate’s screen, with three other titles from the book list on the rest of the team.
  - **Boss Rush** (60s) and **Plot Twist** (90s). Each question becomes four buttons: the real answer, plus three other answers from that book (or from the same mode when the book has fewer than four questions). Answers longer than 65 characters are skipped so the buttons stay readable. A tap is graded immediately. Boss damage and Plot Twist meters use `100 / active players`.
- **Act 3 — Boss round.** Three double-point difficult questions, then a secret wager of 0–50%. The projector shows the book title first. After the question, the team has 25 seconds to type one shared answer. The host sees both texts and marks Team A and Team B correct or incorrect, so a partial name still counts. Scores on the projector change only after both teams are judged.

Ending the match slides the winner along the winners bracket and drops the loser into the **Redemption Bracket**. If the redemption champion beats the undefeated team in the grand final, a bracket-reset match is created.

## Teacher portal

`/teachers` uses Google sign-in when Firebase is configured. Anonymous student sign-in is ignored here, so the page still shows Google sign-in. The first visit asks for the adult’s name, whether they teach at Box Elder Middle School or are a parent of a child there, and an agreement not to share book titles with any students, including their own children, until the end of January. The pledge box starts unchecked. `verify-teacher` stores that confirmation and creates the teacher record. If the record already exists, the form is not shown again. A teacher can later change only their cell number, reminder day, and text opt-in. From the board a teacher claims a book, then either opens the 20-row editor or opts into a weekly text.

The editor saves a row on blur, or after two seconds of not typing, and only when both the question and the answer have text. `/opt-out?t=…` posts the token to the school site and turns texts off. Student names on a roster are visible to teachers, not on the public team list. Chromebooks on `/` and `/play` sign in anonymously in the background, with no extra tap.

Settings is on the teacher board for `alan.park@besd.net` when Firebase is connected, and for the demo teacher in the practice portal. The button is only a hint. `admin-settings` checks the Firebase ID token, requires Google sign-in, and requires that email. It is the only writer of book titles and cover images, and the only reader of the full adult reader list. That list shows each person’s name, email, role, and whether they accepted the no-sharing pledge. Other adults cannot list those records; Firestore allows a signed-in adult to read only their own `approvedTeachers` document. A title change updates the book, every question with that book id, and `bookTitle` on an active or pending match. Covers are stored in Firebase Storage at `book-covers/{bookId}/…` when `FIREBASE_STORAGE_BUCKET` is set. Storage rules allow the public to read that path and do not allow client writes. Without a bucket, a small image is saved on the book document as a data URL. In the practice portal, titles, covers, and the practice reader’s confirmation stay in local storage.

## Firebase (Spark) and Netlify

Netlify deploys from GitHub (`alanpark2/battle-of-the-books` on `main`). Cursor Cloud Agents often push to Cursor Origin first; a GitHub push is what triggers bems-botb.netlify.app.

Copy `.env.example` to `.env` for local Firebase, and set the same `VITE_*` values in the Netlify UI. Enable Google sign-in and Anonymous sign-in in Firebase Authentication. Deploy rules and indexes:

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

On pushes to `main` that touch `firestore.rules`, `storage.rules`, or related Firebase config, `.github/workflows/firebase-rules.yml` runs the same deploy. Add a repository secret named `FIREBASE_SERVICE_ACCOUNT` with the service-account JSON (same value as Netlify). That account needs **Firebase Rules Admin** (and Storage rules permission if you deploy `storage.rules`). You can also run the workflow manually from the Actions tab.

Create the default Storage bucket before deploying storage rules. Netlify function environment:

- `REMINDER_API_KEY` — long random string MacroDroid sends in the `x-api-key` header
- `SITE_URL` — public site origin, no trailing slash. Netlify also sets `URL` for the opt-out page.
- `FIREBASE_SERVICE_ACCOUNT` — service account JSON, or the trio `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
- `FIREBASE_STORAGE_BUCKET` — bucket name for book covers, such as `battle-of-the-books-33a7c.firebasestorage.app`. The service account needs access to upload objects.

Reminders (Mountain Time, one text per phone number per day):

```text
GET /.netlify/functions/daily-reminders
x-api-key: SECRET
```

The body is `[{ "phone": "...", "message": "..." }]`. Point MacroDroid at that URL on school mornings, send the key as a header, and send one SMS per item.

Stop texts for a phone number (the same header):

```text
POST /.netlify/functions/sms-stop
x-api-key: SECRET
{"phone":"3035550199"}
```

The public opt-out page posts `{ "token" }` to `/.netlify/functions/opt-out`. That function answers only the school site.

Spark-plan habits baked into the client:

- Chromebooks on `/play` subscribe only to the one `matches/{matchId}` document. They write answers; they do not listen to the `answers` subcollection. The host is the only screen that grades that stream, then copies scores onto the match so the projector does not open a second listener.
- The host loads the question bank once per mode and keeps it in memory.
- The teacher grid writes on blur or a 2 second pause, never per keystroke.

## Routes

| Path | Who |
| --- | --- |
| `/` | Lobby and team registration (2–10 readers) |
| `/play` | Student Chromebook |
| `/host` | Judge and bracket admin |
| `/display` | Projector, with a mute button |
| `/teachers` | Claim a book, reminders, your questions |
| `/teachers/settings` | Owner: adult reader list, titles, and covers |
| `/teachers/book/:bookId` | 20-slot question editor |
| `/test-submit` | Public demo questions |
| `/opt-out?t=` | Unsubscribe from texts |
