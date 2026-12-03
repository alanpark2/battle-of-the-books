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

The practice teacher code, when Firebase is not configured, is `BOOKS2026`. Set `VITE_TEACHER_ACCESS_CODE` before a real deploy. That value is compiled into the frontend, so it is a shared classroom code, not a password.

## The match

Each match is three acts and pulls questions from more than one book. Asked questions are marked `usedInTournament` so they do not repeat later in the bracket.

- **Act 1 — Buzzer brawl.** Six, seven, or eight questions on the projector. Students use physical Eggspert buzzers. The host awards Team A, Team B, or a steal.
- **Act 2 — Chaos.** The wheel picks one Chromebook minigame. Students tap buttons. They never type during these rounds.
  - **Book Relay** (90s). The right book title is on one teammate’s screen, with three other titles from the book list on the rest of the team.
  - **Boss Rush** (60s) and **Plot Twist** (90s). Each question becomes four buttons: the real answer, plus three other answers from that book (or from the same mode when the book has fewer than four questions). Answers longer than 65 characters are skipped so the buttons stay readable. A tap is graded immediately. Boss damage and Plot Twist meters use `100 / active players`.
- **Act 3 — Boss round.** Three double-point difficult questions, then a secret wager of 0–50%. The projector shows the book title first. After the question, the team has 25 seconds to type one shared answer. The host sees both texts and marks Team A and Team B correct or incorrect, so a partial name still counts. Scores on the projector change only after both teams are judged.

Ending the match slides the winner along the winners bracket and drops the loser into the **Redemption Bracket**. If the redemption champion beats the undefeated team in the grand final, a bracket-reset match is created.

## Teacher portal

`/teachers` uses Google sign-in when Firebase is configured. The first visit asks for the teacher access code and writes an `approvedTeachers/{uid}` document. From the board a teacher claims a book, then either opens the 20-row editor or opts into a weekly text.

The editor saves a row on blur, or after two seconds of not typing, and only when both the question and the answer have text. `/opt-out?t=…` is the public unsubscribe link included in every reminder.

## Firebase (Spark) and Netlify

Copy `.env.example` to `.env` for local Firebase, and set the same `VITE_*` values in the Netlify UI. Enable Google sign-in in Firebase Authentication. Deploy rules and indexes:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

Netlify function environment:

- `REMINDER_API_KEY` — long random string MacroDroid sends as `?key=`
- `SITE_URL` — public site origin, no trailing slash
- `FIREBASE_SERVICE_ACCOUNT` — service account JSON, or the trio `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`

Reminders (Mountain Time, one text per teacher):

```text
GET /.netlify/functions/daily-reminders?key=SECRET
```

The body is `[{ "phone": "...", "message": "..." }]`. Point MacroDroid at that URL on school mornings and send one SMS per item.

Stop texts for a phone number (the same secret):

```text
GET /.netlify/functions/sms-stop?key=SECRET&phone=3035550199
```

The public opt-out page calls `sms-stop?t=TOKEN` with no API key. The token in the link is the credential.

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
| `/teachers/book/:bookId` | 20-slot question editor |
| `/test-submit` | Public demo questions |
| `/opt-out?t=` | Unsubscribe from texts |
