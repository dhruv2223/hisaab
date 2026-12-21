# Hisaab

**Hisaab** (Hindi/Urdu for "the accounts") is a MERN app for shared expenses between flatmates and on trips. You log who paid for what and how it's split; Hisaab keeps everyone's balance and works out the payments that settle the group.

It solves a familiar problem: after a month of rent, groceries and bills, nobody is sure who owes whom, and settling up pairwise takes far more payments than needed. Hisaab reduces a group's debts to a short list of payments, such as "Neha pays Aarav ₹10,748.97".

![Dashboard](docs/screenshots/dashboard.png)

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Technologies](#technologies)
- [Architecture](#architecture)
- [Setup and running](#setup-and-running)
- [API](#api)
- [Testing](#testing)
- [AI development experience: Code0](#ai-development-experience-code0)
- [Known limitations](#known-limitations)

## Features

**Accounts**
- Sign up, log in and log out. Passwords are hashed with bcrypt, and the session is a JWT in an httpOnly cookie.
- Sign-up and log-in are rate-limited per IP.

**Groups**
- Create a group and add people by email; they need an account first, and unknown emails are named in the error.
- Rename a group, add members, and remove them (the creator removes others; anyone can leave).
- A member who still owes or is owed money can't be removed until they settle up.
- The creator can delete a group, which also deletes its expenses and payments.
- People outside a group get the same "Group not found" as for a group that doesn't exist.

**Expenses**
- Add, edit and delete expenses with a description, amount, payer, category and date.
- Three ways to split:
  - **Equally** among the people ticked. Leftover paise go one each to the first people: ₹10 among 3 is ₹3.34, ₹3.33, ₹3.33.
  - **Exact amounts.** The form shows how much is still to assign.
  - **Percentages**, up to 2 decimals and adding to exactly 100%. Rounding uses the largest remainder: ₹1.00 at 33.33 / 33.33 / 33.34% is 33p, 33p, 34p.
- The list is paginated and can be filtered by category.

**Balances and settling up**
- Each member's net balance, in words: "gets back ₹500.00", "owes ₹300.00", "settled up".
- **Settle up** suggests a short list of payments that clears every balance. "Record" opens the payment form already filled in.
- Recorded payments update both people's balances, and can be deleted if entered by mistake.

**Dashboard**
- What you're owed, what you owe, and your overall position across all groups.
- Your balance in each group.
- Your own share of spending per month for the last 6 months: a bar chart with hover and keyboard tooltips, and a table view. Months are counted in your time zone.
- Spending by category, and recent expenses across your groups.

**Throughout**
- Every form checks input as you go, and server errors appear under the field they concern.
- Layouts work down to 360px wide.
- Amounts use Indian digit grouping (₹1,23,456.78).

## Screenshots

| Group: expenses, balances, settle-up, members | Adding an expense (a split that doesn't add up is caught) |
|---|---|
| ![Group page](docs/screenshots/group.png) | ![Expense form](docs/screenshots/expense-form.png) |
| **Recording a payment from a suggestion** | **Log in** |
| ![Settle up](docs/screenshots/settle-up.png) | ![Login](docs/screenshots/login.png) |

<img src="docs/screenshots/dashboard-mobile.png" alt="Dashboard on a phone" width="300">

The screenshots use the seed data (`npm run seed`), logged in as Priya. `npm run screenshots` regenerates them.

## Technologies

| Layer | Used |
|---|---|
| Database | **MongoDB** with **Mongoose 9**: schema validation, indexes, and aggregation pipelines for the dashboard |
| API | **Node.js** (20.19 or later) and **Express 5**: Zod request validation, helmet, CORS, cookie-parser, express-rate-limit, jsonwebtoken, bcryptjs |
| Client | **React 19**, **Vite 8**, React Router, TanStack Query, Tailwind CSS 4. No component library; the chart is a hand-drawn SVG |
| Tests | Vitest, Supertest against a real MongoDB test database, React Testing Library with jsdom, and a Playwright-driven Chrome workflow |
| Tooling | ESLint (flat config), concurrently; `server/` and `client/` are separate npm packages, driven by root scripts |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React pages] --> Q[TanStack Query<br/>cache + invalidation]
    Q --> API[lib/api.js<br/>fetch wrapper]
  end
  API -- "/api/* (Vite proxy in dev)<br/>httpOnly cookie" --> R
  subgraph Server [Express 5]
    R[routes] --> M[middleware<br/>requireAuth · loadGroup · validate]
    M --> C[controllers]
    C --> S[services]
    S --> P[pure logic<br/>split.service · balance.service]
    S --> DB[(MongoDB<br/>users · groups · expenses · settlements)]
    E[errorHandler] -.-> R
  end
```

**The server** is layered, and each layer has one job:

- **routes:** URL to handler. Everything under `/api/groups/:groupId` runs through `loadGroup`, which loads the group only for its members.
- **validators:** Zod schemas for each request body, query and params, applied by `middleware/validate.js`.
- **controllers:** thin. They read the request, call a service and send `{ data }`.
- **services:** the business rules, such as "the payer must be a member" or "a member with a balance can't leave", plus database access.
- **pure logic:** `split.service.js` (`computeSplits`) and `balance.service.js` (`computeBalances`, `simplifyDebts`). No database and no Express, so they're tested directly.
- **errorHandler:** the only place that sends errors, always as `{ error: { code, message, details? } }`. Mongoose validation, cast and duplicate-key errors, and the JSON body parser's 400/413/415, are mapped to it. Unexpected errors become a logged 500 with no stack trace sent.

**The client** is organised by feature (`features/auth`, `groups`, `expenses`, `settlements`, `dashboard`). All server reads go through query hooks in `features/groups/queries.js`. Every change to a group invalidates the `['groups']` and `['dashboard']` keys, so balances and totals are never stale. Rules a form can check locally (amount format, splits adding up) live in pure modules such as `expenseForm.js`, and the server checks everything again.

### Design decisions

- **Money is integer paise everywhere.** Floating-point rupees drift (`0.29 * 100 === 28.999999999999996`). Amounts are stored, summed and split as integers. The client parses what you type ("1,234.50") straight to paise with string arithmetic, and percentages are converted to integer basis points before multiplying.
- **Balances are computed, not stored.** A balance is derived from the expenses and payments, so editing or deleting an expense can never leave a stale balance behind.
- **Two ways to compute the same balance, checked against each other.** The group page uses the pure `computeBalances` function. The dashboard needs one user's balance in every group, so it uses a MongoDB aggregation that sums only that user's part of each expense. A test asserts that both give the same numbers.
- **Greedy settle-up.** `simplifyDebts` repeatedly matches the person who owes the most with the person owed the most. It never needs more than *(people with a non-zero balance − 1)* payments. Finding the true minimum is NP-hard, so the app takes this predictable bound; see [Known limitations](#known-limitations).
- **Dates are calendar dates.** An expense happens on a day, so `2026-12-21` is stored as midday UTC on that date. Everyone sees the date that was picked, and month totals use the viewer's time zone.
- **Auth uses an httpOnly cookie, not localStorage**, so page scripts can't read the token. It's SameSite=Lax, and in development the Vite proxy keeps the API on the same origin.

### Project structure

```
hisaab/
├── server/
│   ├── src/
│   │   ├── app.js · server.js          Express app (no listen) and the process entry point
│   │   ├── config/                     env validation (Zod), MongoDB connection
│   │   ├── constants.js                categories, split types, limits shared by models and validators
│   │   ├── models/                     User, Group, Expense, Settlement
│   │   ├── validators/                 Zod schemas per resource
│   │   ├── middleware/                 auth, loadGroup, validate, notFound, errorHandler
│   │   ├── routes/ · controllers/      HTTP layer
│   │   ├── services/                   business rules, ledger, dashboard aggregation, pure split/balance logic
│   │   └── scripts/seed.js             demo data
│   └── tests/                          Vitest + Supertest (real MongoDB test database)
├── client/
│   └── src/
│       ├── components/ (ui/)           Button, Input, Select, Card, Alert, Balance, QueryState…
│       ├── features/                   auth, groups, expenses, settlements, dashboard
│       ├── lib/                        api client, money, dates, categories, form errors
│       └── pages/                      dashboard, 404
├── e2e/                                browser workflow test and screenshot script
├── docs/screenshots/
└── .code0/tasks/                       Code0's notes linking each task's commits to its plan
```

## Setup and running

**You need:** Node.js 20.19 or later, and MongoDB 6 or later, either running locally or a MongoDB Atlas connection string.

```bash
git clone https://github.com/dhruv2223/hisaab.git
cd hisaab
npm run setup                          # installs the root, server/ and client/ packages
cp server/.env.example server/.env     # then set JWT_SECRET (see below)
npm run seed                           # optional: demo users, groups and expenses
npm run dev                            # API on http://localhost:4000, app on http://localhost:5173
```

Open http://localhost:5173. After seeding, log in as `priya@hisaab.test` (or `aarav@`, `rohan@`, `neha@hisaab.test`). The password for all of them is `Password123!`.

**`server/.env`**

| Variable | Meaning | Default |
|---|---|---|
| `PORT` | API port | `4000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/hisaab` |
| `JWT_SECRET` | Signs session tokens. **Required**, at least 32 characters. Generate one with `openssl rand -hex 32` | — |
| `CLIENT_ORIGIN` | The client's origin, for CORS | `http://localhost:5173` |
| `NODE_ENV` | `development`, `test` or `production`. In `production` the cookie is `Secure` and seeding is refused | `development` |
| `AUTH_RATE_LIMIT` | Log-in and sign-up attempts per IP per 15 minutes | `20` |

The server checks this configuration at startup and exits with a list of problems if anything is wrong.

**Other commands** (run from the repository root)

| Command | Does |
|---|---|
| `npm test` | Server and client test suites |
| `npm run test:e2e` | The browser workflow; needs `npm run dev` running and Chrome installed |
| `npm run lint` | ESLint on server and client |
| `npm run seed` | Resets the development database to the demo data |
| `npm run screenshots` | Regenerates `docs/screenshots` from the demo data |
| `npm run build --prefix client` | Production build of the client |

## API

Every response is `{ "data": … }` on success or `{ "error": { "code", "message", "details"? } }` on failure. `details` lists `{ path, message }` per invalid field. Everything except `auth` and `health` requires the session cookie.

| Method and path | Does |
|---|---|
| `POST /api/auth/register` · `login` · `logout`, `GET /api/auth/me` | Session |
| `GET /api/groups` | Your groups, each with your net balance |
| `POST /api/groups` | Create: `{ name, description?, memberEmails? }` |
| `GET` · `PATCH` · `DELETE /api/groups/:groupId` | Read, rename, delete (creator only) |
| `POST /api/groups/:groupId/members` | Add a member by `{ email }` |
| `DELETE /api/groups/:groupId/members/:userId` | Remove a member, or leave (only with a zero balance) |
| `GET /api/groups/:groupId/balances` | Net balances and suggested payments |
| `GET /api/groups/:groupId/expenses?page&limit&category` | Paginated expenses, newest first |
| `POST /api/groups/:groupId/expenses` | Add: `{ description, amountPaise, paidBy, category, date, splitType, participants }` |
| `GET` · `PUT` · `DELETE /api/groups/:groupId/expenses/:expenseId` | Read, replace, delete |
| `GET` · `POST /api/groups/:groupId/settlements`, `DELETE …/:settlementId` | Recorded payments: `{ from, to, amountPaise, note?, date? }` |
| `GET /api/dashboard?tz=Asia/Kolkata` | Totals, per-group balances, 6 months of spending, recent expenses |
| `GET /api/health` | Status and database connection |

`participants` depends on `splitType`: `[{ user }]` for `equal`, `[{ user, sharePaise }]` for `exact`, `[{ user, percent }]` for `percentage`.

Errors you might see include:
- `VALIDATION_ERROR`
- `SPLIT_SUM_MISMATCH`, `PERCENT_SUM_MISMATCH`
- `PAYER_NOT_MEMBER`, `PARTICIPANT_NOT_MEMBER`
- `UNKNOWN_EMAILS`, `ALREADY_MEMBER`, `MEMBER_HAS_BALANCE`, `CREATOR_CANNOT_LEAVE`
- `GROUP_NOT_FOUND`, `INVALID_ID`
- `EMAIL_TAKEN`, `INVALID_CREDENTIALS`, `UNAUTHENTICATED`, `RATE_LIMITED`
- `PAYLOAD_TOO_LARGE`, `INVALID_JSON`

## Testing

| Suite | Count | What it covers |
|---|---|---|
| Server (`npm test --prefix server`) | **207 tests**, 10 files | **Split and settle-up logic:** every split type and error code, and 200-case property tests (shares always add up, balances sum to zero, the suggested payments settle everyone within the n−1 bound). **Models and seed rules.** **Auth:** cookies, tampered tokens, identical 401s for a wrong email and a wrong password, NoSQL-injection bodies. **Groups, expenses, settlements:** permissions, non-member 404s, cross-group ids, pagination, validation per field. **Dashboard:** totals, aggregation agreeing with `computeBalances`, months across a time zone and year boundary |
| Client (`npm test --prefix client`) | **77 tests**, 11 files | Money parsing and formatting (no floating-point rupees), expense-form rules, form pages with a mocked API (payloads, server errors under the right field, focus), dashboard and group page rendering, auth flow and route guards |
| End to end (`npm run test:e2e`) | **16 checks** in Chrome | Sign up → create a group (an unknown email is rejected) → two expenses → the balances and suggested payments match a hand-worked example → a 90% split is rejected → record a suggested payment → edit an expense and check the recalculated balances → delete an expense → a non-member is refused → the dashboard → no sideways scrolling at 360px on three screens |

How the tests were checked:
- **Deliberate bugs.** Three bugs were introduced into the money logic one at a time: rounding with `round` instead of `floor`, leftover paise going to the wrong person, and settlements applied in the wrong direction. Each made 4 tests fail. The same was done for the API: settlements counted backwards in the aggregation, the payer-membership check removed, and members with a balance allowed to leave. Each was caught.
- **A worked example.** A pays ₹900 split equally among A, B and C; B pays ₹300 split the same way. Worked on paper, that gives A +₹500, B −₹100, C −₹400, settled by C paying A ₹400 and B paying A ₹100. The API tests, the end-to-end test and the README all use these numbers.
- **Bugs the tests found during development:**
  - the dashboard overflowed sideways at 360px, because a grid item wouldn't shrink below the chart's width
  - row actions had accessible names like "RemoveBen Shah", because `sr-only` text loses its leading space
  - the chart axis read "₹20.0T", because `Intl`'s compact `en-IN` format uses T for thousand
  - the dashboard showed "0%" for a category with a tiny share

## AI development experience: Code0

I used **[Code0 (CodeZero AI IDE)](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** in VS Code to build the foundation of the app: the server skeleton, data models, authentication, the money logic and the React sign-in flow. These were five tasks, each a separate pull request (#1–#5), and each commit is co-authored by `Code-Zero`. For every task I wrote a detailed brief and ran Code0 in **Planned** mode, with **Claude Code** chosen as Code0's AI provider. In Planned mode Code0 writes a plan with phases, tasks and the exact commands it may run, and changes nothing until the plan is approved. It then commits each task as it finishes. The `.code0/tasks/` notes link each task's commits back to its plan.

I checked each task's work outside Code0 before merging it. Planning the briefs, that checking, and building the remaining features (groups, expenses, balances, dashboard, the end-to-end test and this README) were done with **Claude Code** in a terminal. Every check below was actually run, and the results quoted are the ones it produced.

### 1. Server foundation: understanding requirements and API creation (PR #1)

- **What Code0 did:** built the Express 5 skeleton: Zod-validated config, the MongoDB connection with clean shutdown, `ApiError`, the `validate`/`notFound`/`errorHandler` middleware, a health route, 7 tests and ESLint.
- **How it helped:** before writing any code, Code0 found a gap in my brief. My error rules sent "anything else" to 500, which would have turned Express's own client errors (a body over 100kb, an unsupported charset) into 500s logged as crashes. I chose to keep their 4xx status, and Code0 added a 413 test.
- **Setting it up taught me how Code0 works:**
  - It only writes to a repository that is in its team graph, which needs a git remote. Its plan was refused until I created the GitHub repo.
  - It runs git without prompts. My credential manager needed a prompt, so I switched this repository to the `gh` credential helper.
  - Its shell doesn't return to the repository root between commands, so `cd server && …` failed on the second command. All later plans use absolute paths.
  - Its own checker reported the `timeout 10 npm run dev` check as failed, because `timeout` exits with 124.
- **What I verified:** the dev-server output showed MongoDB connected, the port, and a clean SIGTERM shutdown, so I overrode the false failure. I ran the server and hit it with `curl`: health returned 200 with `db: connected`, an unknown route 404, malformed JSON 400 `INVALID_JSON`, a 200KB body 413 `PAYLOAD_TOO_LARGE`, and a bad charset 415. None of those 4xx errors was logged as a crash.
- **Outcome:** merged; every later layer builds on it.

### 2. Data models and seed data: database integration (PR #2)

- **What Code0 did:** the User, Group, Expense and Settlement schemas (amounts as whole paise, splits that must add up to the total, no duplicate members, a `toJSON` without `_id` or `passwordHash`), shared constants, a seed script and 20 model tests.
- **How it helped:** Code0 reported that Mongoose 9 warns `validateSync()` is deprecated, and used `validate()` in the tests instead. It also made the seed print counts read back from the database rather than the arrays it had built. It said plainly that it hadn't tested the seed's refusal to run in production, because none of its approved commands set that variable.
- **What I verified:** I ran that production check myself: it refused and exited with code 1. I queried MongoDB with `mongosh`:
  - 4 users, 2 groups, 12 expenses, 2 settlements
  - the `{ group: 1, date: -1 }` index and the unique `email` index exist
  - 0 expenses whose splits don't add up, and 0 non-integer amounts
  - 0 payers or split users outside their group
  - passwords stored as bcrypt `$2b$` hashes
- **Outcome:** merged. Later I extended the seed (see below).

### 3. Authentication API: API creation and security review (PR #3)

- **What Code0 did:** register, login, logout and `me`, with a JWT in an httpOnly cookie, Zod validation, rate limiting and 36 tests against a real MongoDB.
- **How it helped:** Code0 brought in its **Security Reviewer** specialist on its own. The review found a real flaw in Code0's *own* test helper: the guard against dropping the wrong database accepted any name containing "test", so `latest` would have passed. Code0 fixed it to require "test" as a whole word. Two more things went beyond my brief: an unknown email still runs a bcrypt comparison, so response times don't reveal which emails have accounts, and passwords over bcrypt's 72-byte limit are rejected. The review also left four low-severity findings, which are listed under [Known limitations](#known-limitations).
- **What I verified:** 11 live requests:
  - the cookie is `HttpOnly; SameSite=Lax` with a 7-day expiry, and the token never appears in a response body
  - a duplicate email gives 409
  - a wrong password and an unknown email give byte-identical 401s
  - `{"email":{"$gt":""}}` (NoSQL injection) gives 400, and an unknown field gives 400
  - an unsigned `alg: none` token gives 401
  - after logout, `/me` gives 401
  - the stored email is lowercased
- **Outcome:** merged.

### 4. Split and settle-up logic: problem solving and testing (PR #4)

- **What Code0 did:** `computeSplits`, `computeBalances` and `simplifyDebts` as pure functions in integer paise and basis points. Its **Test Writer** specialist added 70 tests, including 200-case property tests with a seeded random generator.
- **How it helped:** Code0 again asked about a gap first. My brief named error codes for sums and duplicates but not for a single bad entry, so I chose specific codes (`INVALID_SHARE`, `INVALID_PERCENT`, …). These let the form say which person's value is wrong. It also documented why greedy settle-up isn't always minimal (the problem is NP-hard).
- **What I verified:** I worked the A/B/C example by hand and compared it with the functions' output; they matched. I checked that 1000 paise split three ways gives 334/333/333 and that 33.33/33.33/33.34% of 100 paise gives 33/33/34. Then I made three deliberate bugs, one at a time (above). Each was caught by 4 tests, and the files were restored to 133 of 133 passing.
- **Outcome:** merged. These functions decide every number the app shows.

### 5. React client and sign-in flow: component development and debugging (PR #5)

- **What Code0 did:** the Vite and React client: an API wrapper matching the server's response shapes, an auth context, route guards, login and register forms with client checks that mirror the server, and 26 tests.
- **How it helped:** Code0's **PR Reviewer** specialist found six real problems in Code0's own code, and Code0 fixed them with 16 new tests:
  - an **open redirect**: the "return to the page you wanted" path accepted `//evil.example`
  - a client email rule looser than the server's (`asha@hisaab.c` passed on the client, then failed on the server)
  - focus lost after an error
  - a possible double submit
  - cached data surviving a change of user
  - button contrast below WCAG AA
- **What I verified:** a 15-check browser walk-through in headless Chrome: redirect when logged out, empty-form errors with no request sent, register, the session surviving a reload, the cookie unreadable by page scripts, the duplicate-email and wrong-password messages, the network-failure message, and no overflow at 360px. Code0 had reached its daily limit of 400 tool calls before committing, so I committed this task myself, keeping the Code-Zero co-author line.
- **Outcome:** merged.

### What I took from using Code0

- **Planned mode and the approved list of commands made it predictable.** It stopped and asked rather than running anything it wasn't allowed to, including a single `cd`.
- **It was most useful when it questioned the spec** (tasks 1 and 4) **and when its specialists reviewed its own output** (tasks 3 and 5).
- **It still needed independent checking.** Its checker reported a passing command as failed, one summary claimed nothing was committed when it was, and it couldn't drive a browser. Every task above was checked outside Code0 before merging.

## Known limitations

- **Settle-up is near-minimal, not minimal.** The greedy algorithm guarantees at most n−1 payments, but some groups could be settled in fewer. Finding the true minimum is NP-hard.
- **No transactions.** A local MongoDB is often a standalone server without transaction support. Deleting a group removes the group first, then its expenses and payments. If the process died between those steps, orphaned expenses would remain, but no one could reach them. The "zero balance before leaving" check and the removal are also two separate steps, so an expense added in between could leave a non-zero balance behind.
- **Trust-based editing.** Any member can edit or delete any expense or payment in the group, as in most shared-expense apps, and there is no edit history.
- **People must sign up before they can be added.** There are no email invitations. Adding a member, like registering, reveals whether an email has an account.
- **One currency (INR).** There's no multi-currency support and no receipt uploads.
- **Former members.** Someone who has left still appears in old expenses and balances, but not in the edit form. Editing an expense that included them means removing them from the split.
- **Security notes from the Code0 Security Reviewer, all low severity:**
  - The logout endpoint doesn't require a session, so another site could log a user out.
  - The cookie gets `Secure` only when `NODE_ENV=production`.
  - The rate limit is per IP and in memory: behind a reverse proxy you'd set Express's `trust proxy`, and with several server instances you'd use a shared store such as Redis.
- **No real-time updates.** Other members see changes when their page refetches (on focus or navigation), not instantly.
- **Dates are stored as midday UTC.** That shows the chosen date correctly between UTC−11 and UTC+11, but not at the extremes.
- **The end-to-end test needs a running dev server and Chrome.** It creates new users in the development database on each run. Rerunning it often can reach the log-in rate limit; raise `AUTH_RATE_LIMIT` in `server/.env`.
- **Not deployed.** There is no hosted demo; it runs locally in a few minutes with the steps above.
