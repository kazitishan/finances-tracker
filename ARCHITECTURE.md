# Architecture

This document explains how Finances Tracker works: what runs where, how data is stored and moves through the app, the rules behind every calculation, and the conventions to follow when changing it. For install and run instructions aimed at end users, see [README.md](README.md).

---

## Table of contents

1. [What the app is](#1-what-the-app-is)
2. [Tech stack](#2-tech-stack)
3. [Running it and the process lifecycle](#3-running-it-and-the-process-lifecycle)
4. [Directory map](#4-directory-map)
5. [The big picture](#5-the-big-picture)
6. [Data storage: profiles and `info.json`](#6-data-storage-profiles-and-infojson)
7. [The server layer](#7-the-server-layer)
8. [API reference](#8-api-reference)
9. [Saved logins (the password system)](#9-saved-logins-the-password-system)
10. [Logos: built-in platforms and "Other" uploads](#10-logos-built-in-platforms-and-other-uploads)
11. [Cross-item references](#11-cross-item-references)
12. [The client shell: layout, nav, settings, theme](#12-the-client-shell-layout-nav-settings-theme)
13. [Anatomy of a category page](#13-anatomy-of-a-category-page)
14. [Page-by-page reference](#14-page-by-page-reference)
15. [Dates, schedules and money math](#15-dates-schedules-and-money-math)
16. [Component catalog](#16-component-catalog)
17. [Styling system](#17-styling-system)
18. [Security and privacy model](#18-security-and-privacy-model)
19. [Quirks, inconsistencies and gotchas](#19-quirks-inconsistencies-and-gotchas)
20. [Recipes: how to extend the app](#20-recipes-how-to-extend-the-app)
21. [Conventions](#21-conventions)

---

## 1. What the app is

A **local-only** personal finance organizer with **multiple profiles** (no passwords: anyone at the machine can switch between them). You run it on your own machine with `npm run dev` and open it at `http://localhost:3000`. It stores:

- **Accounts:** bank accounts (with debit cards) and investment accounts (with recurring investments).
- **Expenses:** credit cards, subscriptions, loans (which can be grouped to share one monthly payment), insurance policies, utilities and other expenses.
- **Logins:** usernames and passwords for each platform, deduplicated into a password manager.
- **Budget:** income streams and extra monthly expenses.
- **Credit score:** the user's FICO score, one entry per month, charted on the Credit Cards page.

From that it derives an **upcoming payments** timeline (Home), per-category **totals**, and a monthly **budget breakdown** (Budgeting). It also has one page of general guidance that uses none of the data: the **FIRE flowchart**, off until a profile turns it on.

`private/router.json` lists the profiles and which one is signed in, and each profile's data lives in one JSON file, `private/profiles/<id>/info.json`. All of `private/` except its README is git-ignored. There is no database, no cloud service and no authentication.

---

## 2. Tech stack

| Piece | Version / detail |
|---|---|
| Framework | **Next.js 16.5.3**, App Router (`src/app`). Note [AGENTS.md](AGENTS.md): this Next version has breaking changes from older ones; check `node_modules/next/dist/docs/` before using framework APIs. |
| UI | **React 19.2.8**. Every page and almost every component is a client component (`"use client"`). |
| Styling | **Tailwind CSS v4** via `@tailwindcss/postcss`. Configured in CSS (`@import "tailwindcss"` plus `@theme inline` in [globals.css](src/app/globals.css)); there is no `tailwind.config.js`. |
| Language | Plain **JavaScript** (`.js` / `.jsx`). No TypeScript. |
| Path alias | `@/*` → `./src/*` ([jsconfig.json](jsconfig.json)). |
| Fonts | Geist and Geist Mono via `next/font/google`, exposed as `--font-geist-sans` / `--font-geist-mono`. |
| Linting | ESLint 9 flat config extending `eslint-config-next/core-web-vitals` ([eslint.config.mjs](eslint.config.mjs)). |
| Tests | None. |
| Runtime deps | Only `next`, `react`, `react-dom`. Everything else (dropdowns, modals, charts, icons) is hand-written. |

npm scripts ([package.json](package.json)):

| Script | Runs |
|---|---|
| `npm run dev` | `next dev -H localhost`, the normal way to use the app |
| `npm run build` / `npm start` | `next build` / `next start -H localhost` |
| `npm run lint` | `eslint` |
| `npm run setup` | `node scripts/setup.js`, which creates `private/router.json` and every profile's folder |

---

## 3. Running it and the process lifecycle

### First-time setup

[scripts/setup.js](scripts/setup.js) (plain CommonJS, run by Node directly):

- Creates `private/profiles/`.
- If `private/router.json` **doesn't exist**, it creates it: from a **legacy `private/info.json`** (from before profiles existed) it moves that file and its uploads into a new signed-in profile, exactly like `migrateLegacyInfo()` ([§6](#migrations-automatic-on-read)); otherwise it writes `[]`, so the app opens on the profile picker.
- For **every profile in `router.json`**, it makes `profiles/<id>/` and its `uploads/`, and writes a default `info.json` if there isn't one (an existing one with no `"user-info"` gets an empty one at the top). Ids that aren't safe folder names are skipped.
- It's safe to rerun: it only creates what's missing.

It duplicates `DEFAULT_INFO`, the id pattern and the legacy migration because it's plain CommonJS and can't import `src/lib`; **keep them in sync** when changing those.

Running setup is optional. The server's `readRouter()` also creates `router.json` on first access, and `readInfo()` creates a profile's `info.json` with defaults ([§7](#7-the-server-layer)).

### Auto-shutdown when the last tab closes

The README tells users "to stop the app, simply close the tab." That works like this:

1. [KeepAlive.jsx](src/components/KeepAlive.jsx) is mounted once in the root layout. It opens an `EventSource` to `/api/keep-alive` and closes it on unmount.
2. [api/keep-alive/route.js](src/app/api/keep-alive/route.js) keeps a counter on `globalThis.__keepAlive` (so it survives hot-module reloads in dev). Each request increments `connections` and returns a never-ending `text/event-stream` that sends a `: ping` comment every 15 seconds.
3. When a connection aborts (tab closed or navigated away), the counter decrements. When it reaches **0**, a **5-second** timer starts, then `process.exit(0)` runs.
4. Any new connection within those 5 seconds clears the timer. This is why a page refresh doesn't kill the server.

Consequences:
- Closing every tab kills `npm run dev` **and** `npm start`.
- If no tab has ever connected, the server stays up indefinitely, because the timer only starts after a disconnect.
- Multiple tabs are fine; the server exits only when all are gone.

### Legacy URL redirects

[next.config.mjs](next.config.mjs) permanently redirects old flat URLs to the current nested ones:

| Old | New |
|---|---|
| `/bank-accounts` | `/accounts/bank-accounts` |
| `/investing` | `/accounts/investing` |
| `/credit-cards`, `/subscriptions`, `/loans`, `/insurance` | `/expenses/<same>` |

---

## 4. Directory map

```
.
├── AGENTS.md / CLAUDE.md       Agent instructions (CLAUDE.md just includes AGENTS.md)
├── README.md                   End-user setup guide
├── ARCHITECTURE.md             This file
├── next.config.mjs             Legacy URL redirects
├── jsconfig.json               @/* path alias
├── eslint.config.mjs, postcss.config.mjs
├── scripts/setup.js            Creates private/router.json and each profile's folder
├── private/
│   ├── README.md               (tracked; everything else here is git-ignored)
│   ├── router.json             Every profile: [{ name, id, current }]
│   └── profiles/<id>/          One folder per profile
│       ├── info.json           ALL OF THAT PROFILE'S DATA
│       └── uploads/            Its images uploaded through "Other", served at /uploads/<file>
├── public/                     Built-in logos, served from "/"
│   ├── banks/*.png
│   ├── investment/*.png
│   ├── loans/*.png
│   ├── subscriptions/*.png
│   ├── insurance/*.png         + health/*.png
│   ├── utilities/*.svg         One icon per utility type
│   └── income/suitcase.svg     Paycheck picture on Home
└── src/
    ├── app/                    Routes (App Router)
    │   ├── layout.js           Root layout: theme script, KeepAlive, ToastProvider, NavBar
    │   ├── globals.css         Design tokens + component classes
    │   ├── page.js             Home: upcoming payments
    │   ├── budgeting/page.js
    │   ├── fire/page.js        FIRE Flowchart: renders data/fireFlowchart.json
    │   ├── passwords/page.js   Password Manager
    │   ├── taxes/page.js       Taxes: predicted tax forms (linked from Home's Tax Day reminder)
    │   ├── profile/page.js     Profile (name)
    │   ├── accounts/bank-accounts/page.js
    │   ├── accounts/investing/page.js
    │   ├── expenses/{credit-cards,subscriptions,loans,insurance,utilities,other}/page.js
    │   ├── uploads/[file]/route.js   GET an uploaded image from the signed-in profile's uploads/
    │   └── api/
    │       ├── [category]/route.js        GET list, POST add, PUT reorder
    │       ├── [category]/[id]/route.js   PUT update, DELETE
    │       ├── passwords/route.js         GET saved logins
    │       ├── passwords/[id]/route.js    PUT, DELETE a saved login
    │       ├── user-info/route.js         GET/PUT budgeting info, credit scores, tax info and FIRE progress
    │       ├── profile/route.js           GET the signed-in profile, PUT its name, DELETE it
    │       ├── profiles/route.js          GET every profile, POST create one (and sign in)
    │       ├── profiles/current/route.js  PUT sign in, DELETE sign out
    │       ├── download/route.js          GET the profile's info.json as attachment
    │       ├── import/route.js            POST replace the profile's info.json
    │       ├── reveal-data/route.js       POST show the profile's info.json in the computer's file manager
    │       └── keep-alive/route.js        SSE connection counter / auto-exit
    ├── proxy.js                Refuses /api requests made by other websites
    ├── components/
    │   ├── NavBar.jsx, SettingsMenu.jsx, ToastProvider.jsx, KeepAlive.jsx
    │   ├── ProfileProvider.jsx           Loads the signed-in profile; ProfileGate shows pages or the picker
    │   ├── ProfilePicker.jsx             Sign in to a profile or create one (shown at "/" while signed out)
    │   ├── LoginFields.jsx               Username/password inputs + saved-login picker
    │   ├── MortgageContributionFields.jsx Editor for who covers a mortgage's monthly payment
    │   ├── LoanDisbursementFields.jsx    Editor for a loan's disbursements (loan groups: modals/AddLoanGroupModal, info/LoanGroupInfo)
    │   ├── TypeFields.jsx      Inputs and card rows for type-specific fields (insurance, investment accounts)
    │   ├── RecurringInvestmentFields.jsx Editor for an account's recurring investments
    │   ├── CreditScoreCard.jsx           FICO score chart, add form and history (Credit Cards page)
    │   ├── DataCard.jsx                  View, download and import the profile's data (Profile page)
    │   ├── TaxInfoCard.jsx               Tax info form (Taxes page)
    │   ├── useSaveItem.jsx               Save/delete/close logic shared by all item modals
    │   ├── useUrlFilters.jsx             URL-backed filter state
    │   ├── dropdowns/                    Dropdown (dispatcher), LogoDropdown, TypeDropdown
    │   ├── info/                         Read-only cards for each category + detail rows
    │   ├── modals/                       Add/Edit forms, Rearrange, EditLogin, ImageUpload, NamePrompt, DeleteProfile, ViewData
    │   └── ui/                           InfoCard, Modal, PageHeader, FilterMenu, StatTile, ProgressBar, FormActions, AffixInput, icons, ...
    ├── data/platforms.json     Built-in platform names → logo paths
    ├── data/taxes.json         Every tax form the Taxes page knows: names, senders, deadlines, thresholds, reasons
    ├── data/fireFlowchart.json The FIRE flowchart's sections, steps, questions, answers and notes
    ├── lib/                    Server store (profiles, infoStore, uploads) + pure helpers
    │   ├── profiles.js         router.json: the profiles and who's signed in (server-only, uses fs)
    │   ├── infoStore.js        THE data layer for the signed-in profile (server-only, uses fs)
    │   ├── uploads.js          Uploaded image writes/reads/deletes in the profile's uploads/ (server-only, uses fs)
    │   ├── revealFile.js       Opens Finder / File Explorer / the file manager at a file (server-only)
    │   ├── formUtils.js        Formatting, masking, input sanitizing, date helpers
    │   ├── investmentTypes.js  Each investment account type's fields and wording
    │   ├── recurringInvestments.js  Investment schedule math
    │   ├── incomeStreams.js    Income stream shape and payday math
    │   ├── creditScores.js     Credit score shape, validation, FICO rating bands, month sorting
    │   ├── taxInfo.js          Tax info shape, options, validation, Tax Day
    │   ├── taxForms.js         predictTaxForms(): which forms in data/taxes.json the user will need
    │   ├── loans.js            isFederalStudentLoan(), isSubsidized(), loan groups: groupLoans(), loanEntries(), loanPayments()
    │   ├── itemNames.js        itemName(): what an item is called on every screen
    │   └── logos.js            builtInLogo(), utilityIcon(), imageOf()
    └── util/                   Client-side fetch helpers + pure lookups
        ├── getBankAccounts.js, getPaymentMethods.js, getUserInfo.js, saveUserInfo.js
        ├── getMonthlyExpenses.js   This month's costs per category (for Budgeting)
        └── findPaymentAccount.js   Resolve "credit:<id>" / "debit:<id>"
```

---

## 5. The big picture

```
 Browser (client components only)                       Node (Next.js server)
 ┌────────────────────────────────────┐                ┌──────────────────────────────────┐
 │ layout.js                          │                │ src/app/api/**/route.js          │
 │  ├ <script> theme (pre-paint)      │                │   thin wrappers: parse request,  │
 │  ├ KeepAlive ── EventSource ───────┼── /keep-alive ─┼─▶ count tabs, exit when 0        │
 │  └ ToastProvider                   │                │                                  │
 │     ├ NavBar / SettingsMenu        │                │                                  │
 │     │                              │                │        ┌────────────────────┐    │
 │     └ <page>                       │                │        │ lib/infoStore.js   │    │
 │        useEffect → fetch ──────────┼── /api/<cat> ─▶│───────▶│  readInfo()        │    │
 │        modals → useSaveItem ───────┼── POST/PUT ───▶│        │  writeInfo()       │──▶ profiles/<id>/info.json
 │        LoginFields ────────────────┼── /passwords ─▶│        │  login dedupe      │    │
 │        Budgeting ──────────────────┼── /user-info ─▶│        └─────────┬──────────┘    │
 │        Profile ────────────────────┼── /profile ───▶│                  │               │
 │        Profile's DataCard ─────────┼── /download, ─▶│                  │               │
 │                                    │   /import      │                  │               │
 └────────────────────────────────────┘                │                  ▼               │
                                                       │        lib/uploads.js ──────────▶ profiles/<id>/uploads/*
 next/image ◀──── public/ files, /uploads/<file> ──────┤                                  │
                                                       └──────────────────────────────────┘
```

Key properties:

- **No server components do data work.** Pages render empty and fetch JSON from the API in `useEffect`. The root layout is the only server component, and it only renders the shell.
- **Every data request is for the signed-in profile.** Which one that is lives on the server, in `private/router.json` ([§6](#profiles-privaterouterjson)), not in the request. infoStore and uploads ask [profiles.js](src/lib/profiles.js) for its folder each time.
- **The API is a thin shell over [infoStore.js](src/lib/infoStore.js).** All rules (login dedupe, logo saving, migrations, validation) live in the store.
- **Every request reads the whole file, and every write rewrites the whole file**, synchronously (`fs.readFileSync` / `fs.writeFileSync`). There's no cache and no lock (see [§19](#19-quirks-inconsistencies-and-gotchas)).
- **Derived data is computed on the client**: upcoming payments, totals, budget, and payment-method lists.

---

## 6. Data storage: profiles and `info.json`

### Profiles: `private/router.json`

```json
[
  { "name": "Alex", "id": "0b6c…", "current": true },
  { "name": "Sam", "id": "9f21…", "current": false }
]
```

- Each profile's data is in `private/profiles/<id>/`: an `info.json` (shaped as below) and an `uploads/` folder. `createProfile` makes the folder and `uploads/`; `info.json` is written the first time it's read.
- `id` is a `crypto.randomUUID()`. It's a folder name, so `readRouter()` keeps ids as strings (a hand-written `123` becomes `"123"`) and **skips entries whose id isn't `[A-Za-z0-9_-]+`**; they're dropped from the file at the next write.
- **At most one profile is `current`**: the signed-in one, whose folder every data request uses. If the file has several, only the first counts (and the rest are written back as `false`). When none is, no one is signed in: the client sends every URL to `/` and shows the profile picker ([§12](#profileproviderjsx)), and data routes throw.
- `name` is a string, trimmed on save, and never blank once set (`createProfile` and `renameCurrentProfile` refuse a blank name). It's `""` only for a profile migrated from an info.json that never had a name, and then the first-run popup asks for one. **The name lives only here**, not in `info.json`.
- There's no password: signing in is just making a profile `current`. Deleting a profile (only the signed-in one, from its Profile page) removes its entry and its whole folder, and leaves no one signed in.

### Top-level shape of `info.json`

```json
{
  "user-info": { "income-streams": [], "additional-expenses": [], "credit-scores": [], "credit-score-reminder": "", "tax-info": { … }, "fire": { … } },
  "bank accounts": [],
  "credit cards": [],
  "subscriptions": [],
  "loans": [],
  "loan groups": [],
  "investment accounts": [],
  "insurance": [],
  "utilities": [],
  "other expenses": [],
  "passwords": []
}
```

- Written with 2-space indentation and a trailing newline.
- `"user-info"` is **always the first key**. `withUserInfoFirst()` enforces this on every read and write, adding an empty one if it's missing.
- **Storage keys contain spaces** (`"bank accounts"`) while **URL slugs are kebab-case** (`bank-accounts`). `CATEGORY_KEYS` in infoStore maps one to the other:

| URL slug (`/api/<slug>`) | Storage key | Page |
|---|---|---|
| `bank-accounts` | `bank accounts` | `/accounts/bank-accounts` |
| `investment-accounts` | `investment accounts` | `/accounts/investing` |
| `credit-cards` | `credit cards` | `/expenses/credit-cards` |
| `subscriptions` | `subscriptions` | `/expenses/subscriptions` |
| `loans` | `loans` | `/expenses/loans` |
| `loan-groups` | `loan groups` | shown on `/expenses/loans` |
| `insurance` | `insurance` | `/expenses/insurance` |
| `utilities` | `utilities` | `/expenses/utilities` |
| `other-expenses` | `other expenses` | `/expenses/other` |

Files created before utilities, other expenses or loan groups existed have no key for them. That's fine: every store function reads a category with `info[key] || []`, and the key is written the first time a utility is added.

`passwords` and `user-info` are **not** categories. They have their own routes and aren't reachable through `/api/[category]`.

### Value conventions

- **Almost every field is a string**, including numbers, because form inputs hold strings: `"cost": "15.99"`, `"dueDate": "15"`, `"expYear": "2029"`. Code converts with `Number(...)` at the point of use.
- Empty fields are stored as `""`, not omitted. Each modal's `initialFormState` defines every key.
- Each item gets `id: crypto.randomUUID()` on the server when it's added.
- **Updates replace the whole item.** `PUT` sends the full form, and the server stores `{ ...updates, id }`; it doesn't merge with the old object.
- Exceptions to "strings only": `recurringInvestments`, `disbursements` and `contributions` are arrays, a subscription's or income stream's `paused` is a boolean, and additional expense amounts are real numbers.

### Item schemas

Every category item shares these fields:

| Field | Meaning |
|---|---|
| `id` | UUID, set by the server |
| `name` | User's label for it (optional; [`itemName()`](src/lib/itemNames.js) falls back to the platform name, then "Unnamed …", everywhere the item is shown) |
| *platform field* | `bank` / `broker` / `subscription` / `provider` (see table below) |
| `img` | The item's picture, **set by the server on every save** (see [§10](#10-logos-built-in-platforms-and-other-uploads)): the platform's built-in logo like `/banks/sofi.png`, an upload like `/uploads/my-bank-1a2b3c4d.png`, `""` for an Other platform with no upload, or for utilities the type icon. Only in transit from a form can it be a `data:` URL |
| `link` | URL opened by the card's **Open** button |
| `loginUsername`, `loginPassword` | Login for the platform (feeds the password manager) |
| `notes` | Free text, shown with `whitespace-pre-wrap` |

The **platform field** per category (`PLATFORM_FIELDS` in infoStore):

| Category | Platform field | Dropdown options |
|---|---|---|
| bank accounts | `bank` | `platforms.bank` |
| credit cards | `bank` | `platforms.bank` |
| subscriptions | `subscription` | `platforms.subscription` |
| loans | `provider` | banks + `platforms["loan-provider"]`, sorted |
| investment accounts | `broker` | `platforms.broker`, plus `platforms.bank` if type is CD |
| insurance | `provider` | `platforms.healthInsurance` if type is Health, else `platforms.insurance` |
| utilities | `provider` | **none**: a plain text field. Utilities can't upload a picture; their `img` is their type's icon |

Other expenses and loan groups have no platform field, picture or login, so they aren't in `PLATFORM_FIELDS`, and of the shared fields above only `id` and `name` apply (plus `link` for other expenses, `notes` for loan groups). Nothing about them reaches the Password Manager.

**Bank account** ([AddBankAccountModal.jsx](src/components/modals/AddBankAccountModal.jsx))

| Field | Values |
|---|---|
| `type` | `"Checking"` \| `"Savings"` \| `""` (radio buttons) |
| `routingNumber`, `accountNumber` | digits only |
| `apy` | decimal string, shown as `"<apy>%"` |
| `interestPaymentDate` | `"first"` \| `"last"` \| `""` (first or last day of the month) |
| `cardholder`, `cardNumber` (digits, any length), `cvc` (digits, any length), `pin` (4), `expMonth` (`"01"`–`"12"`), `expYear` | Debit card fields, **only shown for Checking** |

**Credit card** ([AddCreditCardModal.jsx](src/components/modals/AddCreditCardModal.jsx))

| Field | Values |
|---|---|
| `openMonth`, `openYear` | Open date (year list goes back 50 years); used for card age |
| `cardholder`, `cardNumber` (digits, any length), `cvc` (digits, any length), `expMonth`, `expYear` | |
| `creditLine` | digits only, whole dollars |
| `paymentMethod` | **bank account `id`** (plain id, *not* `debit:<id>`; see [§11](#11-cross-item-references)) |
| `dueDate` | `"1"`–`"28"`, day of the month ("Payment Due Day" in the form, with options shown as "1st of every month" … "28th of every month") |
| `statementClosingDays` | `"1"`–`"9"`, a single digit: the statement closes this many **business days** (Mon–Fri) after `dueDate` ("Statement Closing Day" in the form, typed into "_ business days after payment due day") |
| `annualFee` | decimal string (dollars); empty or `0` means no fee |
| `renewalMonth`, `renewalDay` | `"01"`–`"12"` and `"1"`–`"28"`, when the annual fee is charged each year. The form only shows them when `annualFee` is above 0 |
| `rewards` | multi-line text; **each line becomes a bullet** |
| `usage` | multi-line text; **each line becomes a chip** on the card and is searchable |

**Subscription** ([AddSubscriptionModal.jsx](src/components/modals/AddSubscriptionModal.jsx))

| Field | Values |
|---|---|
| `type` | `AI`, `Cloud Storage`, `Dating`, `Education`, `Entertainment`, `Food Delivery`, `Gaming`, `Gym`, `Health`, `Music`, `News`, `Productivity`, `Security`, `Shopping`, `Software`, `Streaming`, `Tech`, `Other` (`typesByType["subscription-type"]` in [Dropdown.jsx](src/components/dropdowns/Dropdown.jsx)); optional, and subscriptions saved before this field existed have none |
| `otherType` | free text, used when `type === "Other"` |
| `paymentMethod` | `"credit:<credit card id>"` \| `"debit:<bank account id>"` \| `""` |
| `cost` | decimal string |
| `billingCycle` | `"month"` (default) \| `"year"` |
| `billingMonth` | `"01"`–`"12"`, only used when yearly ("Renewal Month") |
| `billingDay` | `"1"`–`"28"` |
| `paused` | boolean, `false` by default; subscriptions saved before this field existed have none, which also means not paused. Set by the card's Pause / Resume button, not the form, which only carries it through a save. A paused subscription keeps all its details but costs nothing: it's left out of the page's totals, Home and Budgeting |

**Loan** ([AddLoanModal.jsx](src/components/modals/AddLoanModal.jsx))

| Field | Values |
|---|---|
| `type` | `Mortgage`, `Student Loans`, `Personal Loans`, `Business Loans`, `Auto Loan`, `Other` |
| `otherType` | free text, used when `type === "Other"` |
| `subsidy` | `"subsidized"` \| `"unsubsidized"` \| `""`. Only for federal student loans (`type === "Student Loans"` and `provider === "Federal Student Aid"`, `isFederalStudentLoan()` in [loans.js](src/lib/loans.js)). The form clears it as soon as the loan stops being one. Loans saved before this field existed have none |
| `repaymentStart` | `"YYYY-MM-DD"` \| `""`. Only for subsidized federal student loans (`isSubsidized()`, same file): the date the government stops paying the interest (end of school, grace period or deferment). Cleared by the form when the loan stops being subsidized |
| `amountLoaned`, `interestAmount`, `amountPaid`, `monthlyPayment` | decimal strings (dollars) |
| `interestRate` | decimal string (percent) |
| `purchasePrice`, `downPayment` | decimal strings (dollars). **Mortgages only** (`isMortgage()`), like the next three rows. Loans saved before these fields existed have none |
| `termYears`, `startDate` | loan length in years (decimal string), and `"YYYY-MM-DD"`, the date the **first payment** was due |
| `personalContribution` | decimal string: what the user pays toward `monthlyPayment` themselves. `""` means whatever `contributions` leave |
| `contributions` | array of `{ "id": "uuid (created in the browser)", "name": "Partner", "amount": "800" }`: the other people or ways that cover the monthly mortgage. Either value can be `""` |
| `paymentDay` | `"1"`–`"28"` |
| `paymentMethod` | **bank account `id`** the payments come from (plain id, like a credit card's; see [§11](#11-cross-item-references)) or `""`. Loans saved before this field existed have none |
| `disbursements` | array of `{ "id": "uuid (created in the browser)", "date": "YYYY-MM-DD", "amount": "5000" }`, any number of them. Either value can be `""`. Loans saved before this field existed have none. They don't change `amountLoaned` or amount remaining; the only calculation they feed is estimated interest, below |

Amount remaining = `amountLoaned + interestAmount − amountPaid` (`amountRemaining()` in [LoanInfo.jsx](src/components/info/LoanInfo.jsx)); it's `null` if `amountLoaned` is empty.

**Mortgages** work differently (all in [loans.js](src/lib/loans.js)):
- The form and card add Purchase Price, Down Payment, Loan Length, Start Date and the contributions, call `monthlyPayment` "Monthly Mortgage" and `amountPaid` "Principal Paid", and hide Amount Loaned, Interest Amount and Disbursements. Hidden values stay stored but are ignored, so there's no estimated interest and amount remaining is `amountBorrowed()` less the principal paid.
- `amountBorrowed()` is `purchasePrice − downPayment` (`null` without a price), never `amountLoaned`. The card shows it as Amount Loaned.
- **Principal paid** is `amountPaid` if it's entered, otherwise an estimate from `mortgageSchedule()`, so it stays current by itself. That's a standard fixed-rate schedule: `payment = P × r / (1 − (1 + r)^−n)`, with every payment due since `startDate` (today's included) assumed made on time. It also gives the scheduled payoff month, interest paid so far (shown only while principal is estimated) and total interest. It needs a price, rate and length, plus a start date for anything "so far", and doesn't handle extra payments or rate changes. `mortgageSchedule(loan, asOf)` takes another date than today, which is how `mortgageInterestInYear(loan, year)` gets a calendar year's interest for the Taxes page's Form 1098.
- `monthlyPayment` is the whole mortgage, but **only the user's part counts** in the Loans page totals, Home and Budgeting: `ownMonthlyPayment()`, which is `personalContribution`, or `monthlyPayment` less the contributions (at least 0) when that's empty. `mortgageCoverage()` also returns the `gap` no one covers, which the form and card point out.
- In a loan group, the group's payment replaces all of this, so the monthly fields and contributions are hidden.

Estimated interest (`estimatedInterest()` in the same file) is simple interest so far, on a 365-day year. It's display only: `interestAmount` is still typed in by hand, and amount remaining uses that.

```
rate         = interestRate / 100
accrues from = the disbursement's date, or repaymentStart if the loan is subsidized and that's later
counted      = each disbursement's amount, oldest first, stopping once they reach amountLoaned (no ceiling if it's empty)
dollar-days  = Σ counted × days since it accrues from  −  amountPaid × days since the first disbursement accrues from / 2
interest     = max(0, dollar-days) × rate / 365
```

Payments have no dates, so the `/ 2` treats `amountPaid` as coming off the balance evenly since interest started. It's `null` without an interest rate or at least one disbursement with both a date and an amount, and also for a subsidized loan with no `repaymentStart`. Disbursements dated in the future accrue nothing, and neither does a subsidized loan whose repayment starts in the future. Unsubsidized and every other loan accrue from the disbursement date. Capitalized interest isn't modeled.

**Loan group** ([AddLoanGroupModal.jsx](src/components/modals/AddLoanGroupModal.jsx), documented in [loans.js](src/lib/loans.js)). Several loans paid off with **one monthly payment**, such as federal student loans billed together. Its own category (`loan-groups`), but it has no page: it's shown and edited on the Loans page.

| Field | Values |
|---|---|
| `name` | optional; `itemName()` falls back to "Unnamed Group" |
| `loans` | array of **loan ids**, in the Loans page's order. Membership lives here, not on the loan, so saving a group never rewrites its loans |
| `monthlyPayment` | decimal string (dollars): the one payment that goes toward every loan in the group |
| `paymentDay` | `"1"`–`"28"` |
| `paymentMethod` | **bank account `id`** the payment comes from, or `""` |
| `notes` | free text |

- **A grouped loan's own `monthlyPayment`, `paymentDay` and `paymentMethod` are ignored** everywhere money is counted (Loans page Monthly Total, Home, Budgeting); the group's payment stands in for them. They stay stored, hidden in the loan's form, so taking the loan out of the group brings them back.
- **A loan is in at most one group.** The form greys out loans already in another group. If a hand-edited file lists one twice, the first group counts (`groupLoans()`).
- How the payment splits between the loans isn't modeled: amounts paid are still typed in per loan.
- `loanPayments(loans, groups)` is what Home and Budgeting use: one `{ id, name, img, monthlyPayment, paymentDay }` per group that still has a loan (its `img` is its first loan's that has one), then one per loan in no group. A group whose loans were all deleted pays nothing.

**Investment account** ([AddInvestmentAccountModal.jsx](src/components/modals/AddInvestmentAccountModal.jsx))

| Field | Values |
|---|---|
| `type` | `"Brokerage"` \| `"Roth IRA"` \| `"Traditional IRA"` \| `"401K"` \| `"HSA"` \| `"529 Plan"` \| `"Pension"` \| `"CD"` \| `"Crypto"` (the keys of `investmentTypes` in [investmentTypes.js](src/lib/investmentTypes.js)). Also decides which tax forms the account brings |
| *type-specific fields* | per `investmentTypes`, below. All are strings, `""` when empty; switching types keeps the others' values |
| `recurringInvestments` | array of recurring investments, below |

[investmentTypes.js](src/lib/investmentTypes.js) says how each type looks, and `investmentTypeInfo(type)` fills in the defaults (Brokerage's wording, also used with no type):

| Type | `broker` is called | Fields | Recurring ones are called, and buy |
|---|---|---|---|
| Brokerage | Broker | `ownership` | Investment: Stock |
| Roth IRA, Traditional IRA | Broker | `beneficiaries` | Investment: Stock or Fund |
| 401K | Provider | `employer`, `contributionType`, `beneficiaries` | Contribution: Fund |
| HSA | Provider | `hsaCoverage`, `beneficiaries` | Contribution: Fund |
| 529 Plan | Provider | `student`, `planState` | Contribution: Portfolio |
| Pension | Provider | `employer`, `monthlyBenefit`, `benefitStartYear`, `vestedDate`, `beneficiaries` | Contribution: nothing to name |
| CD | Bank (lists banks and brokers) | `depositAmount`, `apy`, `openDate`, `maturityDate`, `atMaturity` | None: the section only shows if it already has some, to remove them |
| Crypto | Exchange | `heldIn`, `walletAddress` | Investment: Coin, weekends included |

Recurring investment (documented in [recurringInvestments.js](src/lib/recurringInvestments.js)):

```json
{
  "id": "uuid (created in the browser)",
  "stock": "VOO (or a fund or coin, by account type)",
  "amount": "50",
  "frequency": "daily | weekly | biweekly | monthly",
  "dayOfWeek": "1-5 (Mon-Fri), for weekly and biweekly; crypto also 6 (Sat) and 0 (Sun)",
  "dayOfMonth": "1-28, for monthly",
  "startDate": "YYYY-MM-DD, for biweekly: anchors which weeks it runs",
  "bankAccount": "bank account id it's paid from"
}
```

**Insurance** ([AddInsuranceModal.jsx](src/components/modals/AddInsuranceModal.jsx))

| Field | Values |
|---|---|
| `type` | `Health`, `Auto`, `Life`, `Home`, `Other` |
| `otherType` | free text, used when `type === "Other"` |
| `paymentMethod` | `"credit:<id>"` \| `"debit:<id>"` \| `""` |
| `premium`, `billingCycle`, `billingMonth`, `billingDay` | same meaning as subscription `cost` / billing fields |
| *type-specific fields* | per `insuranceTypeFields`, below |

`insuranceTypeFields` drives both the form and the info card:

| Type | Fields (`key`: label) |
|---|---|
| Health | `planName`, `memberId`†, `groupNumber`†, `deductible`$, `outOfPocketMax`$, `copay`$ (Primary Care Copay) |
| Auto | `policyNumber`†, `vehicles`, `coverage` (Liability Only / Full Coverage), `deductible`$ |
| Life | `policyNumber`†, `lifePolicyType` (Term / Whole / Universal / Variable), `deathBenefit`$, `termEndYear` (4 digits), `beneficiaries` |
| Home | `policyNumber`†, `homePolicyType` (Homeowners / Renters / Condo), `propertyAddress`, `dwellingCoverage`$, `personalPropertyCoverage`$, `deductible`$ |
| Other | `policyNumber`†, `coverageAmount`$, `deductible`$ |

$ = `money` (decimal input with a `$` prefix, shown as whole dollars). † = `copyable` (click to copy). Fields with `options` render as a `<select>`; `digits` fields are numeric with a max length of 4.

**Every insurance item stores the union of all type fields**, mostly as `""`, because `initialFormState` includes all of them. Only the current type's fields are shown.

**Utility** ([AddUtilityModal.jsx](src/components/modals/AddUtilityModal.jsx))

| Field | Values |
|---|---|
| `provider` | free text (e.g. "Con Edison"); also the platform its saved login is grouped under |
| `type` | `Water`, `Energy`, `Gas`, `Internet`, `Phone`, `Cable TV`, `Trash`, `Other` |
| `otherType` | free text, used when `type === "Other"` |
| `cost`, `billingCycle`, `billingMonth`, `billingDay` | same meaning as the subscription billing fields ("Payment Month" / "Payment Day" in the form) |

There's no upload and no payment method. The server sets `img` to `utilityIcon(type)` from [logos.js](src/lib/logos.js):

| Type | Icon |
|---|---|
| Water | `/utilities/water.svg` |
| Energy | `/utilities/energy.svg` |
| Gas | `/utilities/gas.svg` |
| Internet | `/utilities/wifi.svg` |
| Phone | `/utilities/phone.svg` |
| Cable TV | `/utilities/tv.svg` |
| Trash | `/utilities/trash.svg` |
| Other, or none | `/utilities/utility.svg` (a plug) |

The icons are full-tile SVGs: a colored 48×48 square with a white line glyph, so they fill the rounded `.logo-tile` the same way the brand PNGs do. `next/image` serves `.svg` sources unoptimized automatically, so no `dangerouslyAllowSVG` config is needed.

**Other expense** ([AddOtherExpenseModal.jsx](src/components/modals/AddOtherExpenseModal.jsx))

| Field | Values |
|---|---|
| `name` | required; the form can't be saved without one |
| `category` | `Self-care`, `Health`, `Supplements`, `Home-care`, `Food`, `Clothing`, `Electronics`, `Entertainment`, `Gifts`, `Hobbies`, `Pets`, `Travel`, `Other`, or `""` (`typesByType["expense-category"]` in [Dropdown.jsx](src/components/dropdowns/Dropdown.jsx)) |
| `otherCategory` | free text, used when `category === "Other"` |
| `price` | decimal string (dollars), at most two decimal places (`onlyPrice` in formUtils) |
| `link` | URL; the table adds `https://` if it has no scheme |

### Saved login (`passwords[]`)

```json
{ "id": "uuid", "platform": "Chase", "username": "me", "password": "hunter2" }
```

See [§9](#9-saved-logins-the-password-system).

### Budgeting info, credit scores, tax info and FIRE (`user-info`)

```json
{
  "income-streams":      [ { "id": "uuid", "name": "Day job", "...": "see below" } ],
  "additional-expenses": [ { "Rent": 3500 }, { "Groceries": 600 } ],
  "credit-scores":       [ { "id": "uuid", "month": "10", "year": "2026", "score": "742" } ],
  "credit-score-reminder": "first",
  "tax-info":            { "filingStatus": "single", "birthDate": "2005-03-01", "residency": "citizen", "state": "NY", "...": "see below" },
  "fire":                { "status": true, "progress": [ "create-budget", "pay-rent-mortgage", "employer-match" ] }
}
```

Each additional expense is a **one-key object** `{ "<name>": <monthly amount> }`, with a real number amount that is ≥ 0. Order is preserved. Duplicate names are allowed because each entry is its own object.

**Income stream** ([AddIncomeStreamModal.jsx](src/components/modals/AddIncomeStreamModal.jsx), documented in [incomeStreams.js](src/lib/incomeStreams.js)). These stay in `user-info` rather than being a category, so they're saved with `PUT /api/user-info` and the modal doesn't use `useSaveItem`.

| Field | Values |
|---|---|
| `id` | UUID, created in the browser |
| `name` | required |
| `type` | `Full-time Job`, `Part-time Job`, `Contract`, `Freelancing`, `Gig Work`, `Other`, or `""` |
| `otherType` | free text, used when `type === "Other"` |
| `frequency` | `"weekly"` \| `"biweekly"` \| `"twice-monthly"` \| `"monthly"` \| `""` ("No set schedule", the default, for income paid out whenever) |
| `dayOfWeek` | `"1"`–`"5"` (Mon–Fri), for weekly and biweekly |
| `startDate` | `"YYYY-MM-DD"`, for biweekly: anchors which weeks it pays, same as a recurring investment |
| `dayOfMonth` | `"1"`–`"28"` or `"last"`, for monthly and twice-monthly |
| `secondDayOfMonth` | same values, for twice-monthly; must differ from `dayOfMonth` |
| `amountType` | `"paycheck"` (default) for a fixed paycheck, `"estimate"` for income that varies. Streams saved before this field existed have none, which reads as `"paycheck"` |
| `paycheckAmount` | decimal string, required for `"paycheck"`: what **one** paycheck pays, not the monthly total |
| `monthlyEstimate` | decimal string, required for `"estimate"`: what the user expects to make in a month. It's one value used for every month until they change it |
| `contribution401k` | decimal string, `0`–`100` or `""`: the percent of pay the user puts in a 401K. It's deducted from their income, so the amounts above are pay **before** it |
| `match401k` | decimal string, `0`–`100` or `""`: the employer matches the contribution dollar for dollar, up to this percent of pay. Shown for information, never deducted or counted as income |
| `paymentType` | `Direct Deposit`, `Check`, `Cash`, `Other`, or `""` |
| `otherPaymentType` | free text, used when `paymentType === "Other"` |
| `bankAccount` | **bank account `id`** the deposit goes to; only shown for Direct Deposit |
| `paused` | boolean, `false` by default; missing on streams saved before this field existed, which also means not paused. Set by the row's Pause / Resume button, not the form, which only carries it through a save. A paused stream keeps its details but is left out of Budgeting's income and Home. Taxes still counts it |

The form can't be saved without a name and an amount above 0 (or with the same day picked twice for `twice-monthly`, or a 401K percentage over 100, which `isIncomeStream` also rejects). The frequency and paydays are optional.

**Credit score** ([CreditScoreCard.jsx](src/components/CreditScoreCard.jsx), documented in [creditScores.js](src/lib/creditScores.js)). Like income streams, these live in `user-info` and are saved with `PUT /api/user-info`.

| Field | Values |
|---|---|
| `id` | UUID, created in the browser |
| `month` | `"01"`–`"12"` |
| `year` | four-digit string; the form offers the current year back 50 years (`pastYears`) |
| `score` | whole number `"300"`–`"850"` (FICO's range) |

- **At most one score per month.** Adding a month that already has one replaces it (`withScore`); the form's button reads **Update** then, with a hint under it.
- The list is kept **oldest first** (`sortScores`). The page sorts it again on load, so a hand-edited file still charts correctly.
- **`credit-score-reminder`** is `"first"`, `"last"` or `""` (no reminder; also what a missing key means). It's set with the Reminder picker on the FICO Score card and shows up on Home (see [Home](#home-srcapppagejs)).
- `isUserInfo` rejects the whole PUT (400) if the reminder isn't one of those three values, or if any entry has a bad month, a year that isn't four digits, or a score outside 300–850. Files from before credit scores existed have no `"credit-scores"`, which reads as `[]`; it's written the next time user-info is saved.

**Tax info** ([TaxInfoCard.jsx](src/components/TaxInfoCard.jsx), documented in [taxInfo.js](src/lib/taxInfo.js)). One object of facts that will later decide which U.S. tax forms the user needs. Every value is a string, `""` when not answered.

| Field | Values | What it's for |
|---|---|---|
| `filingStatus` | `single`, `married-joint`, `married-separate`, `head-of-household`, `surviving-spouse` | The 1040 filing status, and whether a spouse's info is needed |
| `birthDate` | `"YYYY-MM-DD"` | 65+ raises the standard deduction; under 24 matters for dependency and education credits |
| `residency` | `citizen`, `resident-alien`, `nonresident-alien` | A nonresident alien files 1040-NR instead of 1040 |
| `state` | two-letter code (50 states + `DC`) | Which state return, if any. `noWageTaxStates` lists the nine with no tax on wages |
| `claimedAsDependent` | `yes`, `no` | Limits the standard deduction and education credits, and rules out claiming dependents |
| `studentStatus` | `none`, `less-than-half-time`, `half-time`, `full-time` | Education credits (Form 8863) and 1098-T |
| `childrenUnder17` | whole number | Child Tax Credit (Schedule 8812). Always `""` when `claimedAsDependent` is `yes` |
| `otherDependents` | whole number | Credit for Other Dependents. Same rule |

- Self-employment isn't asked: it comes from income streams whose `type` is Freelancing, Contract or Gig Work.
- Files from before tax info existed have no `"tax-info"`, which reads as every field `""` (`normalizeTaxInfo`). `updateUserInfo` writes only the known keys, and **a PUT without `"tax-info"` keeps the saved one**, so a Budgeting or Credit Cards tab opened before it existed can't wipe it.
- `isUserInfo` rejects the whole PUT (400) if a choice isn't one of its values, the date isn't `YYYY-MM-DD`, or a count isn't digits (`isTaxInfo`).

**FIRE** ([FIRE Flowchart](#fire-flowchart-fire)): `"fire"` is `{ status, progress }`. `status` is whether the profile has turned the FIRE page on from its [Profile page](#profile-profile), `false` by default. It changes **only through `setFireStatus`** (`PUT /api/profile`): `PUT /api/user-info` ignores the `status` it's sent and keeps the saved one, so a page that loaded earlier can't switch it back. `progress` is the ids of the boxes in [fireFlowchart.json](src/data/fireFlowchart.json) the user has marked done, in chart order. Files without `"fire"` get one on read ([Migrations](#migrations-automatic-on-read)), **a PUT without it keeps the saved one**, and `isUserInfo` rejects the PUT (400) unless `status` is a boolean and `progress` a list of non-empty strings with no repeats (`isFire` in infoStore). Ids the chart no longer has are harmless and are dropped the next time progress is saved.

### Migrations (automatic, on read)

| Situation | Handled by | Effect |
|---|---|---|
| No `private/router.json` but a legacy `private/info.json` (from before profiles) | `migrateLegacyInfo()` in profiles.js (and `setup.js`) | Creates a profile with a new id, **signed in**, named after the file's old `"profile"` name (`""` if it had none). Writes the file to `profiles/<id>/info.json` without its `"profile"` key, moves everything in `private/uploads/` except its README into `profiles/<id>/uploads/`, then deletes the legacy file and folder |
| No `private/router.json` and no legacy file | `readRouter()` | Creates it as `[]` |
| The profile's `info.json` doesn't exist | `readInfo()` | Creates it with `DEFAULT_INFO` |
| No `"user-info"` | `withUserInfoFirst()` (and `setup.js`) | Adds an empty one, placed first |
| No `"passwords"` key | `addPasswordsKey()` | Builds `passwords` from every item's login, then writes the file |
| An income stream shaped `{ "<name>": <monthly amount> }` | `migrateIncomeStreams()` | Replaces it with a full stream with `frequency: "monthly"` and that amount as `paycheckAmount`, then writes the file. It has no `dayOfMonth` until it's next edited, so it counts in the budget but isn't on Home |
| An item in a `PLATFORM_FIELDS` category with no `img` | `migrateImages()` | Adds `img` right after its platform field (after `type` for utilities): the built-in logo, the type icon, or for an Other platform its old `customLogo` upload, moved from `public/<folder>/uploads/` to the profile's `uploads/` (`""` if there was none). Drops `customLogo`, then writes the file |
| No `"fire"` in `"user-info"` | `migrateFire()` (and `importInfo`, through `withFire()`) | Adds `{ status: false, progress }`, with the progress from the older `"fire-progress"` list if there is one, which it drops, then writes the file |

---

## 7. The server layer

Only three modules touch the filesystem, and they're imported **only by route handlers** (and each other).

### [src/lib/profiles.js](src/lib/profiles.js)

Owns `private/router.json` (see [§6](#profiles-privaterouterjson)). Paths come from `process.cwd()`, so **the server must be started from the project root**. Every function reads the file fresh and rewrites it whole.

| Export | Used by | Behavior |
|---|---|---|
| `listProfiles()` | `GET /api/profiles` | Every profile, normalized (see `readRouter` below) |
| `currentProfile()` | `GET /api/profile` | The signed-in profile, or `null` |
| `currentProfileDir()` | infoStore, uploads | `private/profiles/<current id>`. **Throws `No profile is signed in`** when no one is, so nothing is ever read or written for no one |
| `createProfile(name)` | `POST /api/profiles` | Trims the name, makes the folder and its `uploads/`, appends `{ name, id, current: true }` and un-currents every other profile. `null` if the name is blank |
| `signIn(id)` | `PUT /api/profiles/current` | Makes that profile the only current one; `null` if there's no such id |
| `signOut()` | `DELETE /api/profiles/current` | Sets every `current` to `false` |
| `renameCurrentProfile(name)` | `PUT /api/profile` | Trims and saves the signed-in profile's name; `null` if the name is blank or no one is signed in |
| `deleteCurrentProfile(name)` | `DELETE /api/profile` | Removes the signed-in profile from the file and `rm -rf`s its folder (info.json and uploads), leaving no one signed in. `name`, trimmed, must equal the profile's name (what the user typed to confirm); returns `false`, deleting nothing, if it doesn't or no one is signed in |

Internally, `readRouter()` creates the file (migrating a legacy `info.json`, see [Migrations](#migrations-automatic-on-read)) and normalizes each entry to `{ name, id, current }`: string ids, unsafe ids skipped, only the first `current` counted. Any other key is dropped at the next write.

### [src/lib/infoStore.js](src/lib/infoStore.js)

Path: `infoPath()`, which is `<currentProfileDir()>/info.json`, worked out on every read and write, so every function works on the signed-in profile (and throws if there isn't one).

Internal tables:

| Constant | Purpose |
|---|---|
| `DEFAULT_USER_INFO`, `DEFAULT_INFO` | Empty document shapes |
| `CATEGORY_KEYS` | URL slug → storage key |
| `PLATFORM_FIELDS` | storage key → the field naming the platform |

Internal helpers:

| Function | What it does |
|---|---|
| `infoPath()` | The signed-in profile's `info.json` |
| `readInfo()` | Creates the file if missing; parses it; puts user-info first; adds `passwords` if missing; migrates old income streams and adds missing `img`s |
| `writeInfo(info)` | `mkdir -p` the profile's folder, writes JSON with user-info first |
| `imageFor(key, item)` / `withImage(key, item)` | Work out `img` (see [§10](#10-logos-built-in-platforms-and-other-uploads)), saving a `data:` URL via `saveUpload`. `withImage` leaves categories outside `PLATFORM_FIELDS` (other expenses, loan groups) alone |
| `insertAfter(object, afterKey, key, value)` | Copy of `object` with `key` placed right after `afterKey`, so migrated items keep a readable key order |
| `migrateImages(info)` | See [Migrations](#migrations-automatic-on-read) |
| `loginOf(key, item)` | `{ platform: item[platformField], username: item.loginUsername, password: item.loginPassword }` |
| `sameLogin(a, b)` | All three of platform, username and password are equal |
| `saveLogin(info, login, replacing?)` | Adds or replaces a saved login (see [§9](#9-saved-logins-the-password-system)) |
| `itemsUsingLogin(info, login, excludeId?)` | Every item across all categories whose login equals `login` |
| `isAmountEntry`, `isIncomeStream`, `isUserInfo` | Validate the user-info shape (credit scores via `isCreditScore` from creditScores.js, tax info via `isTaxInfo` from taxInfo.js). `isUserInfo` also accepts old-style income streams, so older downloads can be imported |

Exports:

| Export | Used by | Behavior |
|---|---|---|
| `getCategoryKey(slug)` | internal | Throws `Unknown category: <slug>` for anything not in `CATEGORY_KEYS` |
| `listItems(slug)` | `GET /api/[category]` | The array, in stored order |
| `addItem(slug, item)` | `POST /api/[category]` | Assigns an id, sets `img` (saving an upload), appends, saves the login |
| `updateItem(slug, id, updates, loginMode)` | `PUT /api/[category]/[id]` | Full replace, plus the shared-password flow; returns `{ item }`, `{ item: null }` or `{ sharedWith }` |
| `deleteItem(slug, id)` | `DELETE /api/[category]/[id]` | Deletes its uploaded image, removes the item. **Doesn't** touch saved logins |
| `reorderItems(slug, ids)` | `PUT /api/[category]` | Rebuilds the array in `ids` order. **Items not listed in `ids` are dropped** |
| `getUserInfo()` / `updateUserInfo(v)` | `/api/user-info` | Update validates the shape, returns `null` if invalid |
| `setFireStatus(status)` | `PUT /api/profile` | Turns the FIRE page on or off (`fire.status`), keeping the progress |
| `currentProfileWithFire()` | `/api/profile`, `POST /api/profiles`, `PUT /api/profiles/current` | The signed-in profile's router.json entry plus `showFire`, its `fire.status`; `null` if no one is signed in |
| `importInfo(data)` | `POST /api/import` | Validates, then replaces everything (see [§8](#8-api-reference)) |
| `exportInfo()` | `GET /api/download` | Pretty JSON string of the whole file |
| `revealInfo()` | `POST /api/reveal-data` | Shows the profile's `info.json` in the computer's file manager, through `revealFile()` in [revealFile.js](src/lib/revealFile.js): `open -R` on macOS, `explorer /select` on Windows (both select the file), `xdg-open` on its folder elsewhere |
| `listLogins()` | `GET /api/passwords` | Saved logins, each with `img` (from the first item using it that has one) and `usedBy` attached |
| `updateLogin(id, {username, password})` | `PUT /api/passwords/[id]` | Rewrites the login on every item using it; merges duplicates |
| `deleteLogin(id)` | `DELETE /api/passwords/[id]` | Clears the login fields on every item using it, removes the saved login |

### [src/lib/uploads.js](src/lib/uploads.js)

| Export | Behavior |
|---|---|
Uploads live in the signed-in profile's `private/profiles/<id>/uploads/` (`uploadsDir()`, worked out on every call like `infoPath()`), which Next doesn't serve, so [src/app/uploads/[file]/route.js](src/app/uploads/[file]/route.js) serves them at `/uploads/<file>`: `readUpload`, then the bytes with their content type and `Cache-Control: private, max-age=31536000, immutable` (file names are never reused, and they carry a random suffix, so two profiles' uploads never share a URL), or `404`. That URL is what items store in `img`, and `next/image` optimizes it like any local image.

| Export | Behavior |
|---|---|
| `isPendingUpload(v)` | `true` if `v` is a string starting with `data:` |
| `isUpload(v)` | `true` if `v` matches `UPLOAD_PATH`, `^/uploads/[a-z0-9-]+\.(png\|jpg)$` |
| `saveUpload(name, dataUrl)` | Accepts only `data:image/(png\|jpeg);base64,…`. Decodes it, rejects anything over **5 MB**, checks the **magic bytes** (PNG signature or JPEG `FF D8 FF`, not just the MIME label), writes `<profile>/uploads/<slug(name) or "logo">-<8 hex>.<png\|jpg>` and returns `/uploads/<that file>` |
| `deleteUpload(img)` | Deletes only paths matching `UPLOAD_PATH`, so built-in logos and empty values are never touched |
| `readUpload(file)` | `{ bytes, contentType }`, or `null` if `file` isn't a bare `[a-z0-9-]+.(png\|jpg)` name (no slashes, so no path traversal) or doesn't exist |
| `moveLegacyUpload(publicPath)` | For the migration: moves an old `public/<folder>/uploads/<file>` into the profile's `uploads/` and returns `/uploads/<file>`, or `""` if it isn't one or the file is gone |

---

## 8. API reference

All routes live under `src/app/api`. Bodies are JSON. In Next 16, `params` is a **Promise** and is awaited in every handler.

| Method & path | Body / query | Success | Errors |
|---|---|---|---|
| `GET /api/:category` | | `200` array of items | unknown category → thrown → **500** |
| `POST /api/:category` | item fields (no id) | `201` saved item (with `id` and its `img`) | bad upload → **500** |
| `PUT /api/:category` | `{ "order": [id, …] }` | `200` reordered array | |
| `PUT /api/:category/:id` | full item; optional `?login=update-all\|new` | `200` saved item | `404` not found; **`409 { sharedWith: [names] }`** when a shared password changed and no `login` mode was given |
| `DELETE /api/:category/:id` | | `200 { ok: true }` (even if the id didn't exist) | |
| `GET /api/passwords` | | `200` `[{ id, platform, username, password, img, usedBy: [{ id, name, category }] }]` (`category` is the URL slug) | |
| `PUT /api/passwords/:id` | `{ username, password }` | `200` updated login | `404` |
| `DELETE /api/passwords/:id` | | `200 { ok: true }` | |
| `GET /api/user-info` | | `200` user-info object | |
| `PUT /api/user-info` | full user-info | `200` saved user-info | `400` invalid JSON or shape |
| `GET /api/profile` | | `200 { name, id, current, showFire }` for the signed-in profile (`showFire` is its info.json's `fire.status`), or `200 null` when no one is | |
| `PUT /api/profile` | `{ name?, showFire? }`, at least one | `200` the updated profile (name trimmed) | `400` invalid JSON, neither key, blank name, non-boolean `showFire`, or no one signed in |
| `DELETE /api/profile` | `{ name }`, the profile's name as typed to confirm | `200 { ok: true }`, with the profile and its data gone and no one signed in | `400` invalid JSON, a name that doesn't match, or no one signed in |
| `GET /api/profiles` | | `200 [{ name, id, current }]` | |
| `POST /api/profiles` | `{ name }` | `201` the new profile, now signed in | `400` invalid JSON or blank name |
| `PUT /api/profiles/current` | `{ id }` | `200` the profile, now the only current one | `400` invalid JSON; `404` no such id |
| `DELETE /api/profiles/current` | | `200 { ok: true }`, with no one signed in | |
| `GET /api/download` | | `200` file attachment `info.json`, `Cache-Control: no-store` | |
| `POST /api/import` | an entire info.json | `200 { ok: true }` | `400 Invalid JSON` / `400 Not an info.json file` |
| `POST /api/reveal-data` | | `200 { ok: true }` once the file manager has been started; takes nothing from the request | `500` if it couldn't be, or no one is signed in |
| `GET /api/keep-alive` | | `text/event-stream` that never ends | |
| `GET /uploads/:file` | | `200` the uploaded image (not under `/api`; see [§7](#srclibuploadsjs)) | `404` |

**With no one signed in**, every route that reads or writes info (`/api/:category…`, `passwords`, `user-info`, `download`, `import`, `reveal-data`, `/uploads/:file`) throws `No profile is signed in` → **500**. The client never calls them then, since [ProfileGate](#profileproviderjsx) doesn't render pages.

Static routes (`passwords`, `user-info`, `profile`, `profiles`, `download`, `import`, `reveal-data`, `keep-alive`) take precedence over the dynamic `[category]` segment.

`download`, `import` and `keep-alive` export `dynamic = "force-dynamic"`.

**Import validation** (`importInfo`): the data must be a plain object, contain **at least one category storage key** (e.g. `"bank accounts"`), have an array for every known list key that's present, and have a valid `user-info` if it's present. Import and download only cover the signed-in profile's `info.json`. A `"profile"` key (downloads from before profiles had one) is ignored, since the name lives in `router.json`. Missing lists become `[]`. If the file has no `passwords`, they're rebuilt from the items. Individual items are **not** validated.

---

## 9. Saved logins (the password system)

### Identity

A saved login is identified by the **triple (platform, username, password)**. "Platform" is the item's platform-field value, so a Chase login entered on a bank account is offered again on a Chase credit card or a loan from Chase. Two items "share a login" when all three values match.

### When logins are saved

- **On add** (`addItem`): if the item has a platform and at least a username or password, and the triple isn't already saved, a new saved login is appended.
- **On update** (`updateItem`): `saveLogin` runs with the new login, possibly *replacing* the old one (see below).
- **On import without a `passwords` key, or on the first read of an old file:** rebuilt from all items.

### Changing a password on an item

`updateItem` treats it as a **password change** when the old and new logins have the same platform, the same username, and both passwords are non-empty but different. Then:

1. It finds `sharing`: other items, in any category, that use the **old** login.
2. If any exist and the request had no `?login=` mode, **nothing is written**. The API returns `409 { sharedWith: [item names] }`.
3. [useSaveItem](src/components/useSaveItem.jsx) catches the 409 and renders `LoginChangePrompt` in place of the Save button: "*X and Y also use this login. Change the password for them too?*"
   - **Update Password Everywhere** → re-sends with `?login=update-all`. Every sharing item's `loginPassword` is updated, and the saved login gets the new password in place.
   - **Save as a New Login** → `?login=new`. Only this item changes; the new triple is saved as an additional login and the old one stays.
   - **Cancel** → hides the prompt.
4. With no sharing items, the old saved login is updated in place.

After `update-all` succeeds, `useSaveItem` re-fetches the current category and calls `onSaved` for each item, so other cards on the **same page** show the new password. Other categories pick it up the next time their page loads.

### `saveLogin` dedupe rules

| New triple already saved? | `replacing` given and found? | Result |
|---|---|---|
| yes | yes | Remove the replaced one (it merges into the existing identical one) |
| yes | no | Nothing |
| no | yes | Replaced entry gets the new password |
| no | no | Append a new saved login |

### Password Manager page operations

- **Edit** (`updateLogin`): sets username and password on the saved login **and on every item using it**. If that makes it identical to another saved login, the two are merged.
- **Delete** (`deleteLogin`): blanks `loginUsername` and `loginPassword` on every item using it, then removes it. The confirm dialog names the affected items.

### Orphans

Changing an item's **username or platform** (not just the password), or deleting an item, does **not** remove the old saved login. It stays in the manager with "Used by 0 items" / "No items use this login" until it's deleted by hand.

### In forms: [LoginFields.jsx](src/components/LoginFields.jsx)

- Fetches `/api/passwords` once on mount and filters to logins whose `platform` equals the form's current platform value.
- With **one** match: a single "Use your saved *Chase* login · username" button (it changes to "Using …" with a check once applied).
- With **several**: a dropdown listing each username with a masked password, plus an eye toggle to reveal them all.
- Choosing a saved login fills both inputs. The selected login is whichever saved login exactly matches the current username and password.
- The password input has its own show/hide toggle and uses `autoComplete="new-password"` so browsers don't autofill it.

---

## 10. Logos: built-in platforms and "Other" uploads

### Built-in platforms

[src/data/platforms.json](src/data/platforms.json) lists `{ name, image }` for each group:

| Group key | Count | Image folder |
|---|---|---|
| `bank` | 13 (American Express … Wells Fargo) | `/banks/` |
| `broker` | 3 (Fidelity, Robinhood, Vanguard) | `/investment/` |
| `insurance` | 11 (Allstate … USAA) | `/insurance/` |
| `healthInsurance` | 10 (Aetna … UnitedHealthcare) | `/insurance/health/` |
| `loan-provider` | 1 (Federal Student Aid) | `/loans/` |
| `subscription` | 20 (Amazon Prime … YouTube) | `/subscriptions/` |

[Dropdown.jsx](src/components/dropdowns/Dropdown.jsx) re-exports these as named lists. The rest of the app imports them from there:

```js
banks, brokers, subscriptions,
loanProviders            // banks + loan-provider, sorted by name
healthInsuranceProviders, insuranceProviders,
allInsuranceProviders    // health + other
insuranceProvidersFor(type)  // Health → health list, else the other list
```

### An item's picture: `img`

Every item in a category with a platform stores its picture in `img`, and **the server always sets it** (`imageFor` in infoStore), whatever the form sent:

1. Utilities → `utilityIcon(type)`.
2. A built-in platform → its logo from `builtInLogo(key, name)`, e.g. `"SoFi"` → `/banks/sofi.png`.
3. Otherwise (added through Other): a `data:` URL from the form is saved as an upload; an existing `/uploads/…` path is kept; anything else becomes `""`.

On update, if `img` changed, the previous upload is deleted (built-in paths are never deleted). Deleting an item deletes its upload. Other expenses have no `img`.

[logos.js](src/lib/logos.js) is shared by the server and the browser:

```js
builtInLogo(storageKey, name)  // PLATFORM_OPTIONS[storageKey] lookup; loans check banks + loan-provider,
                               // insurance checks both insurance lists so a type change keeps the logo
utilityIcon(type)              // the utility type icons
imageOf(items)                 // first item's img that has one; filter menus use it for an option's image
```

Pages and cards just show `item.img` (and `paymentAccount.img`, `method.img` for payment methods). Dropdown option lists still come from `platforms.json` through Dropdown.jsx.

A platform's **name is its key**. Items store the name string (e.g. `"Chase"`), not an id. Because `img` is stored, changing `platforms.json` (renaming a platform, moving its image, or adding a platform someone already added through Other) only reaches an existing item the next time it's saved.

### The "Other" flow

1. [LogoDropdown](src/components/dropdowns/LogoDropdown.jsx) always ends its list with **Other**, unless `allowOther={false}`. If your search found nothing, the search text carries over as the new platform's name, and the dropdown shows *Other · "search text"*.
2. In Other mode it shows an [ImageUploadButton](src/components/ui/ImageUploadButton.jsx) next to a name input.
3. The button opens [ImageUploadDialog](src/components/modals/ImageUploadDialog.jsx), which accepts drag-and-drop anywhere on the overlay or a file picker. It allows PNG/JPEG up to 5 MB, checked on the client, and reads the file into a **data URL**, stored in the form's `img` (the modals pass `customLogo={form.img}` to `Dropdown`).
4. On save, the server validates the data URL and writes it to the signed-in profile's `uploads/`. The item stores `/uploads/<file>`.
5. Picking a listed platform sets the form's `img` to `""` (the server then fills in the built-in logo). Switching from a listed platform to Other also clears it, so the old logo isn't shown as the upload.

Whether a saved item is in Other mode is inferred on open: if `value` is set but isn't one of the options, the dropdown starts in Other mode.

Filter menus show an option's image with `imageOf(items)`, and the Password Manager uses the `img` of the first item signed in with the login.

---

## 11. Cross-item references

Items point at each other **by id**, in three different formats:

| From | Field | Format | Points to | Picked with |
|---|---|---|---|---|
| Credit card | `paymentMethod` | `<bank account id>` | the bank account that pays the card | `Dropdown type="bank-account"` |
| Loan, Loan group | `paymentMethod` | `<bank account id>` | the bank account the payments come from (a grouped loan uses its group's) | `Dropdown type="bank-account"` |
| Recurring investment | `bankAccount` | `<bank account id>` | the account it's funded from | `Dropdown type="bank-account"` |
| Subscription, Insurance | `paymentMethod` | `credit:<card id>` or `debit:<bank account id>` | the card that's charged | `Dropdown type="payment-method"` |
| Loan group | `loans` | array of `<loan id>` | the loans its payment covers | checkboxes in `AddLoanGroupModal` |

- **Payment methods** ([getPaymentMethods.js](src/util/getPaymentMethods.js)) are credit cards **that have a `cardNumber`** plus bank accounts **that have a `cardNumber`** (their debit card), each with a "Credit" or "Debit" badge. `findPaymentAccount()` resolves the prefixed value back to the item and adds a `displayName` (its `itemName()`), which every Payment Method box shows.
- **No referential integrity:** deleting a bank account or card leaves dangling ids behind. The UI just omits the payment-method box, filter value or "from …" text when the lookup fails. Deleting a loan likewise leaves its id in its group's `loans`; `groupLoans()` ignores it, and the group form drops it, so the group's next save cleans it up. Deleting a group just ungroups its loans.
- The `bank-account` and `payment-method` dropdowns fetch their own data on mount, so each instance makes its own request.

---

## 12. The client shell: layout, nav, settings, theme

### [layout.js](src/app/layout.js) (the only server component)

```
<html data-theme? suppressHydrationWarning>
  <head><script> apply saved theme before first paint </script></head>
  <body>
    <KeepAlive/>
    <ToastProvider>
      <ProfileProvider>
        <NavBar/>
        <main max-w-4xl, centered, px-6 md:px-10>
          <ProfileGate>{page}</ProfileGate>   (or <ProfilePicker/> while signed out)
        </main>
        <NamePromptModal/>   (only while the profile has no name)
      </ProfileProvider>
    </ToastProvider>
```

Metadata: title "Finances Tracker", description "Track your finances in one place".

### [NavBar.jsx](src/components/NavBar.jsx)

Sticky header with a translucent blurred background. Items:

- **Home** → `/`
- **Accounts ▾** → Bank Accounts, Investing
- **Expenses ▾** → Credit Cards, Subscriptions, Loans, Insurance, Utilities, Other
- **Budgeting** → `/budgeting`
- **FIRE** → `/fire`, only when the profile has turned it on (`profile.showFire`, from the [Profile page](#profile-profile)); hidden while the profile loads
- **⚙ Settings** (right side)

**While no one is signed in, only ⚙ Settings shows** (the nav links are hidden; there's nowhere to go but the picker). They're hidden only once the profile is known to be `null`, not while it loads, so they don't flicker on every page load.

Menus close on an outside click or Escape. The active item gets the accent style; a menu is active when the path starts with `/accounts/` or `/expenses/`. `/accounts` and `/expenses` themselves have **no page**; they're only menu groupings.

### [SettingsMenu.jsx](src/components/SettingsMenu.jsx)

- **Signed in as *name*** (a label, not a link)
- **Profile** → `/profile`
- **Password Manager** → `/passwords`
- **Log Out** → `signOut()` from `useProfile()`, which lands on the profile picker at `/`.
- **Theme**: System / Light / Dark segmented control.

While no one is signed in, the menu shows only **Theme**: everything else belongs to a profile.

### Theme mechanics

- The choice is stored in `localStorage["theme"]` as `"light"` or `"dark"`; for System the key is removed.
- It's applied as `<html data-theme="light|dark">`; System removes the attribute.
- An inline `<script>` in `<head>` applies it **before first paint**, so there's no flash. `suppressHydrationWarning` on `<html>` covers the attribute mismatch.
- The CSS defines tokens three times: `:root` (light), `@media (prefers-color-scheme: dark) :root:not([data-theme="light"])` (system dark), and `:root[data-theme="dark"]` (forced dark). **When you change a dark token, update both dark blocks.**

### [ToastProvider.jsx](src/components/ToastProvider.jsx)

- `useToast()` → `showToast(text)`: shows a single pill at the top center for 1.8 s. A new toast replaces the current one; a `key` bump restarts the animation.
- `useCopyToClipboard()` → `(text, label) => …`: writes to the clipboard and toasts "*label* copied" or "Couldn't copy *label*".

### [ProfileProvider.jsx](src/components/ProfileProvider.jsx)

- Fetches `GET /api/profile` on mount (a failure toasts "Couldn't load your profile") and keeps it in context. It fetches again **whenever the window gains focus**, because the signed-in profile is server state: signing in or out in another tab changes it for this one too.
- `useProfile()` → `{ profile, saveProfile, createProfile, signIn, signOut, deleteProfile }`. `profile` is `undefined` while loading, `null` when no one is signed in, else `{ name, id, current, showFire }`. `saveProfile({ name, showFire })` changes either or both (`PUT /api/profile`), `createProfile(name)` (`POST /api/profiles`) and `signIn(id)` (`PUT /api/profiles/current`) switch to a profile, and `signOut()` (`DELETE /api/profiles/current`) and `deleteProfile(name)` (`DELETE /api/profile`) set it to `null`. Each stores and returns the result, or throws.
- **Signed out:** an effect `router.replace("/")`s from any other path, and `ProfileGate` (inside `<main>`) renders [ProfilePicker](src/components/ProfilePicker.jsx) instead of the page.
- **Signed in:** `ProfileGate` renders the page inside a `Fragment` **keyed by the profile's id**, so switching profiles remounts the page and its `useEffect`s fetch the new profile's data, with no reload. While the profile is loading (or failed to load) it renders nothing, so pages never fetch before there's a profile.
- **No name yet:** while the signed-in profile's `name` is `""` (only possible for a profile migrated from an info.json that never had a name), it renders [NamePromptModal](src/components/modals/NamePromptModal.jsx) over every page. The popup can't be closed, so nothing else can be used until a name is saved.

---

## 13. Anatomy of a category page

The six category pages (bank accounts, investing, credit cards, subscriptions, loans, insurance) all follow the same template. Learn one and you know them all.

```js
"use client";
function Things() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(false);
  // + any lookup data (bankAccounts, creditCards) for display
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [isRearrangeOpen, setIsRearrangeOpen] = useState(false);
  const [addModalKey, setAddModalKey] = useState(0);        // remount counters
  const [rearrangeModalKey, setRearrangeModalKey] = useState(0);

  useEffect(() => { fetch("/api/<slug>") … setLoaded(true) }, []);

  handleSaved(item)      // upsert into local state (also used after update-all)
  handleAddClick()       // editing = null, bump key, open
  handleEdit(item)       // editing = item, bump key, open
  handleDelete(id)       // DELETE, then remove locally; throws on failure
  handleReorder(ids)     // PUT { order }, replace local state with the response

  const filters = useUrlFilters(items, [...definitions]);
  const filtered = items.filter(i => filters.matches(i) && matchesSearch([...fields], search));

  return <>
    <PageHeader title count shownCount stats search filters onRearrange onAdd/>
    {loaded && none && <EmptyState/>}
    {some && noneMatch && <NoMatches/>}
    {filtered.map(i => <ThingInfo .../>)}
    <AddThingModal key={`add-${addModalKey}`} itemId={editingItem?.id} initialData={editingItem} .../>
    <RearrangeModal key={`rearrange-${rearrangeModalKey}`} items={items} getLabel .../>
  </>;
}
export default function Page() { return <Suspense><Things/></Suspense>; }  // useSearchParams needs it
```

Patterns worth knowing:

- **Key-bump remounting.** Modals keep their form in `useState(() => initial)`. Bumping the `key` before opening forces a fresh mount, so the form resets to the item being edited, or to blank. Modals call their hooks first and then `return null` when `!isOpen`, which keeps hook order stable.
- **Add and Edit use the same modal**, switched by `itemId`. The title, button label and Delete button depend on it.
- **`initialForm = { ...initialFormState, ...initialData }`**, so items saved before a field existed get that field's default when edited.
- **Dirty check on close.** `useSaveItem().requestClose` compares `JSON.stringify(form)` with `initialForm` and asks "Discard unsaved changes?". It runs on the X button, a backdrop click and Escape.
- **Delete** asks "Delete this item? This cannot be undone." Both the Edit modal and the Rearrange modal offer it.
- **Rearrange modal:** dragging a row anywhere but its delete button reorders a local copy (or focus its grip and press the up/down arrow keys). It's hand-written with pointer events (`SortableList`) and scrolls the modal near its edges. An item with `children` (a loan group) is one row that opens to a nested list, whose rows can't leave it, and has no delete button; **Done** sends the full order. Deleting from inside it happens **immediately**. Closing without Done discards the reorder, with no prompt.
- **The search box and Filter button appear only when count > 0.**
- **Forms are built from shared pieces** so they look the same everywhere: fields in the order Name → Type → Platform → Link → Login → the rest; `AffixInput` for any amount or rate (`$` / `%` inside the field); `NotesField` last; then `FormActions` (Delete + Add/Save Changes), rendered as `{prompt || <FormActions/>}`. A custom `Dropdown` goes in a `div`, not a `label`, since it's a group of buttons.

### [useSaveItem](src/components/useSaveItem.jsx)

`useSaveItem({ category, itemId, form, initialForm, onSaved, onDelete, onClose })` returns `{ save, remove, requestClose, submitting, prompt }`.

- `save(loginMode?)`: POSTs to `/api/<category>` for a new item or PUTs to `/api/<category>/<itemId>` for an existing one, appending `?login=<mode>` if a mode is given. A 409 stores `sharedWith`, which makes `prompt` render. On success it calls `onSaved`, then toasts "Added", "Saved" or "Saved everywhere", and closes. On failure it toasts "Couldn't save".
- Modals render `{prompt || <buttons/>}`.

### [useUrlFilters](src/components/useUrlFilters.jsx)

- Filters live in the URL query, e.g. `?bank=Chase&bank=SoFi&type=Checking`, so a filtered view can be bookmarked. It writes with `window.history.replaceState` (no navigation) and reads with `useSearchParams`.
- Each definition is `{ key, label, getValue(item), getImage?(value, itemsWithValue), sub? }`.
- **Options come only from values present in your own items**, with counts, sorted alphabetically.
- Matching is **case-insensitive** (`?bank=chase` works). Selections within a group are OR'd; groups are AND'd.
- `sub` (`{ key, getValue(item) }`, used only by Home) adds narrower options under each option, shown once that option is selected, e.g. `/?show=Expenses&type=Loans`. Each selected option is narrowed separately, so `?show=Expenses&show=Payments&type=Loans` is loans plus all payments. Sub-values do nothing unless their option is selected, and unselecting the option removes them from the URL.
- It returns `{ groups, toggle, clear, matches, activeCount }`, which [FilterMenu](src/components/ui/FilterMenu.jsx) renders as a checkbox menu with a count badge and a "Clear Filters" button.

Search (`matchesSearch` in formUtils) joins the given fields and does a case-insensitive substring match. An empty query matches everything.

---

## 14. Page-by-page reference

### Home: [src/app/page.js](src/app/page.js)

Everything coming up, soonest first. It fetches every category with dates, plus `user-info`, in parallel and builds one list:

| Source | Kind label | Date rule | Amount shown |
|---|---|---|---|
| Credit card | Credit card payment | next `dueDate` day | — |
| Credit card with a `dueDate` and `statementClosingDays` | Statement closing | `nextBusinessDaysAfter(dueDate, statementClosingDays)`, always a weekday | — |
| Credit card with an `annualFee` above 0 and a `renewalMonth` | Annual fee | next `renewalMonth`/`renewalDay` | `annualFee` |
| Subscription that isn't `paused` | Subscription payment | `nextBillingDate()`: monthly: next `billingDay`; yearly: next `billingMonth`/`billingDay`, or none (so it isn't listed) until a month is picked | `cost` |
| Bank account | Interest payment | next first or last day of the month (`interestPaymentDate`) | — |
| Loan group (with at least one loan) | Loan payment, named after the group, with its first loan's picture | next group `paymentDay` | group `monthlyPayment` |
| Loan in no group | Loan payment | next `paymentDay` | `monthlyPayment`, or just the user's part of a mortgage |
| Insurance | Insurance payment | same as subscription, using `premium` | `premium` |
| Utility | Utility payment | same as subscription | `cost` |
| Recurring investment | Recurring investment | `nextInvestmentDate()` | `amount` |
| Income stream with a payday that isn't `paused` | Paycheck (suitcase picture, links to Budgeting) | `nextPayday()` | `paycheckAmount` less the 401K contribution; — for estimated income, since a monthly estimate says nothing about one payout |
| `credit-score-reminder` set | Reminder: "Enter your FICO score" (gauge icon, links to Credit Cards) | `nextScoreReminder()`: the next first or last day of a month (today included) **whose score hasn't been entered yet**, so entering this month's score early moves it to next month | — |
| Always | Tax Day: "File your *<year before>* taxes" (file icon, links to [Taxes](#taxes-taxes)) | `nextTaxDay()` in [taxInfo.js](src/lib/taxInfo.js): April 15, moved to the next weekday when it falls on a weekend (`taxDay(year)`), this year's until it passes (today included), then next year's. Federal holidays such as D.C.'s Emancipation Day aren't accounted for | — |

Items with no computable date are dropped. The list is sorted by days until the payment, and each row (`PaymentRow`) links to its category page. Rows are split under headings by how far away they are (`SECTIONS`): **Next 7 Days**, **Within 30 Days** and **Later**, leaving out empty ones. The amount is on the right, before the pill, and money coming in is accent green with a `+`. The pill reads "Today", "Tomorrow" or "In N days", and is **accent-colored when ≤ 3 days away**. "Today" counts as upcoming.

A row with an `icon` (a component, used by the reminders) draws it in a neutral logo tile instead of an `image`.

It uses the standard `PageHeader` (title, "N total", search over name and kind, placeholder "Search...") and `EmptyState`. The **Filter** button (shown once there's something in the list) uses `useUrlFilters` with a `sub` filter. `show` (`showGroup`) picks **Payments** (money coming in: Income Streams and Interest Payments, listed in `INCOMING_TYPES`), **Reminders** (Credit Score and Taxes, listed in `REMINDER_TYPES`) or **Expenses** (every other row: Annual Fees, Credit Cards, Insurance, Investments, Loans, Subscriptions, Utilities). Selecting one offers those types underneath, stored as `type`. Each row's `type` comes from `buildPayments`, and only types with rows are offered.

### Bank Accounts: `/accounts/bank-accounts`

- Filters: Type, Bank. Search: name, bank, type.
- Card: subtitle is bank · masked account number; type chip; "Debit card expired" / "Debit card expires soon" danger chip (Checking only). Details: login, routing number (copyable), account number (revealable), APY, interest date, a **Debit Card** section (Checking only, if any field is filled), notes.

### Investing: `/accounts/investing` (API slug `investment-accounts`)

- Also loads bank accounts so it can show "from *Account*".
- Header stat: **Invested This Month** = the sum of `investedInMonth` over every recurring investment, i.e. each amount times the number of days it runs this calendar month (the same figure Budgeting uses).
- Filters: Broker, Type. Search: name, broker, type, **and every recurring investment's stock**.
- Card: type chip; the type's own fields; a **Recurring Investments** (or Contributions) section listing stock, schedule ("Every Monday", "Every other Friday", "15th of every month", "Every market day"), funding account and amount.
- The form edits recurring investments inline ([RecurringInvestmentFields](src/components/RecurringInvestmentFields.jsx)). Biweekly shows a **Next Investment** picker with the next two dates on the chosen weekday; whichever one you pick becomes `startDate`. Changing the weekday re-anchors `startDate` automatically (`withStartDate`).

### Credit Cards: `/expenses/credit-cards`

- Also loads bank accounts (for the payment method).
- Also loads `user-info`, for the FICO scores.
- Header stats: **Average Age**, the mean of the cards' ages in months, formatted as "N years, M months old"; **Total Credit Line**, the sum of `creditLine`; and **Total Annual Fees**, the sum of `annualFee`.
- Filters: Bank, Payment Method (bank account name). Search: name, bank, usage.
- Card: an expiry danger chip, then one chip per `usage` line. Details: login, open date with age, cardholder, card number and CVC (revealable), expiration, credit line, "Payments Due: 15th of every month", "Statement Closes: 3 business days after the payment due day", Annual Fee, "Annual Fee Renews: March 15th, every year" (both hidden when there's no fee), the Payment Method box, Rewards & Benefits bullets, notes.
- **FICO Score card** ([CreditScoreCard](src/components/CreditScoreCard.jsx)), **at the very top of the page, above the "Credit Cards" header**, with the header, search, filters and cards beneath it. It shows once user-info loads, even with no cards. Like an `InfoCard`, it's **collapsed by default** and clicking the header row (or its chevron) expands it, with the same `.expand` animation and `inert` collapsed body:
  - Header row (always shown): a gauge icon tile, "FICO Score", a subtitle of the rating and month ("Very Good · Nov 2026", from `scoreRating`: Poor < 580 ≤ Fair < 670 ≤ Good < 740 ≤ Very Good < 800 ≤ Exceptional) or "Track your score month by month" when there are none, a sparkline of the last 12 scores (faded out while expanded), and the latest score as the card's key stat with the change since the previous entry under it (green up, red down; "+12 since Oct 2026").
  - Expanded body: the chart, the form and History, below.
  - Chart: a hand-rolled SVG line (`--series-1`, 2px, with a 14% → 0 gradient wash under it) sized to its container with a `ResizeObserver`. X is **time-scaled by month**, so a skipped month leaves a wider gap. Y is the scores ±20, rounded out to 50s and clamped to 300–850, with hairline gridlines every 50 (100 when the range is over 300). Month labels are placed right to left from the latest, skipping any closer than 64px. Each score gets a dot with a surface ring (only the latest and hovered past 24 scores). Hovering anywhere snaps a crosshair and tooltip (month, score, rating, change) to the nearest month; when the chart has focus, ←/→ step through months.
  - Form: Month, Year, Score (digits only, 3 max; "FICO scores go from 300 to 850" for a 3-digit number outside that), and Add/Update. It defaults to this month.
  - **Reminder** picker (right of History): No reminder / First day of the month / Last day of the month, saved to `credit-score-reminder` right away (optimistic, like the scores), with "Next: Tue, Dec 1" beside it from `nextScoreReminder`.
  - **History (N)** toggles a newest-first list (month, score, change, rating, edit pencil, remove ✕), which is also the chart's table view. The pencil turns a row into Month, Year and Score inputs, like an additional expense on Budgeting: Enter or the check saves, Escape or the X cancels, and the check is disabled until the score is 300–850. An edit can move a score to another month; if that month already has one, a hint says it will be replaced (`handleEditScore` removes the edited entry, then `withScore` puts it back, keeping its id).
  - Saves are **optimistic** like Budgeting's lists: the page updates at once and rolls back with "Couldn't save" on failure. Removing a score has no confirm, the same as removing an additional expense.

### Subscriptions: `/expenses/subscriptions`

- Also loads credit cards and bank accounts.
- Stats: **Monthly Total** = sum of monthly-billed costs; **Yearly Total** = monthly × 12 + sum of yearly-billed costs. Both totals, and the "N total" count, leave out paused subscriptions, except that when a search or filter finds only paused ones (e.g. Status: Paused), the count is of those.
- Filters: Status (Active / Paused), Subscription, Type, Payment Method. Search: name, subscription, type label.
- Card: type tag; key stat "Monthly/Yearly Cost"; "Renews" row; Payment Method box.
- **Pausing.** The pause button before Edit (both show only while the card is expanded) saves the subscription with `paused: true` right away (`handleTogglePaused`). The card stays where it is in the list but is greyed out (`InfoCard`'s `muted`), with a "Paused" tag, its renewal row labeled "Renews When Resumed", and, once expanded, a green **Resume** button in place of the pause icon. It can still be opened, edited and rearranged, and its login stays in the Password Manager.

### Loans: `/expenses/loans`

- Also loads loan groups, and bank accounts (for the payment method).
- Stats: **Monthly Total** (sum of `monthlyPayment` over `loanPayments()`: each group's payment once, plus each ungrouped loan's), **Yearly Total** (× 12), **Total Debt** (sum of amount remaining). The count is loans only, not groups.
- Filters: Provider, Type, Payment Method (bank account name; a grouped loan counts under its group's account, `paymentMethodName`). Search: name, provider, type label, and the name of the loan's group.
- **Groups and ungrouped loans share one order** (`loanEntries()`): each group is one card ([LoanGroupInfo](src/components/info/LoanGroupInfo.jsx)) with its loans as rows inside it, placed where its first loan is in the stored `loans` list. No separate position is stored, so adding a loan from higher up the list to a group moves the group up to it. Groups with no loans go last. A group shows with whichever of its loans pass the search and filters; a group with no loans shows only while no filter is on and the search (if any) matches its name. The empty state shows only when there are no loans and no groups.
- Group card (its own layout, not an `InfoCard`): the first loan's picture, name, subtitle "N loans · *providers*", and the key stat, **total remaining**, summed over its loans that have an `amountLoaned`, with the percent paid and a bar for them all. Below is a shaded strip of the facts that are filled in: Monthly Payment, Payments Due, Payment Method (the bank account) and Estimated Interest (the sum of its loans' estimates). Then one row per loan, and the group's notes. It starts expanded; clicking the header hides or shows the rows and notes. Its totals always cover all of its loans; when the search or filters hide some, a line says "N more loans don't match".
- **New Group** (a secondary button left of Rearrange, via `PageHeader`'s `actions`, shown once there's a loan or group) opens [AddLoanGroupModal](src/components/modals/AddLoanGroupModal.jsx): Name, a checklist of every loan (logo, name and amount left; loans in another group are disabled and say "In *group*"), Monthly Payment (with a hint of what the ticked loans' own payments add up to), Payment Method (`Dropdown type="bank-account"`), Payment Day, Notes. The group card's pencil, shown while it's expanded, edits it; its Delete only ungroups the loans. In Rearrange a group is one row among the ungrouped loans, and opens to rearrange its own loans (its item has `children`); Done saves every loan id in order, each group's loans together. Empty groups aren't listed there.
- An ungrouped loan's card shows a **Payment Method** box (`LoanPaymentMethod` in [LoanInfo.jsx](src/components/info/LoanInfo.jsx)) after Payments Due; its form has a Payment Method dropdown between Monthly Payment and Payment Day.
- A grouped loan is a `nested` `InfoCard` row: its type and subsidy are the subtitle instead of chips. It leaves out Monthly Payment, Payments Due and Payment Method, since the group's strip shows them; its form shows **Paid With** "*group* · $X / mo" in place of those three fields.
- Card: key stat "Amount Remaining", with "N% paid" and a `ProgressBar` under it in the header (`paidShare()`: 1 − amount remaining ÷ everything owed, which is the amount loaned plus interest, or what was borrowed for a mortgage; the percent is rounded down, and rows inside a group leave both out); type chip (shows `otherType` for Other), plus a Subsidized/Unsubsidized chip for federal student loans that have one set. When expanded, the green box shows how the amount adds up: Amount Loaned, Interest Amount (with a `+` before its number), Amount Paid (with a `−` before its number), a total line, then Amount Remaining. With no `amountLoaned` there's no box, so Interest Amount and Amount Paid are plain detail rows instead. Below that, a **Disbursements** section listing each date and amount, oldest first, skipping rows left blank.
- An **Estimated Interest** row sits under Interest Rate ("$1,234.56 so far"), hidden when it can't be worked out (including a subsidized loan with no repayment start date) (see [§6](#6-data-storage-profiles-and-infojson)).
- The form shows a **Subsidized or Unsubsidized** select under Provider only when the type is Student Loans and the provider is Federal Student Aid. Changing either away clears it. Choosing Subsidized adds a **Repayment Start Date** picker beneath it, and the card shows it as a "Repayment Starts" row.
- The form edits disbursements inline ([LoanDisbursementFields](src/components/LoanDisbursementFields.jsx)), one row per disbursement with a native date picker.

### Insurance: `/expenses/insurance`

- Stats: same Monthly and Yearly Total rules as subscriptions, using `premium`.
- Filters: Type, Provider. Search: name, provider, type label.
- Form: switching between Health and non-Health **clears a listed provider** that doesn't fit the new type. A provider entered through Other is kept.

### Other Expenses: `/expenses/other` (API slug `other-expenses`)

The nav label is "Other"; the page title is "Other Expenses". It follows the [§13](#13-anatomy-of-a-category-page) template, except that it renders one [OtherExpensesTable](src/components/info/OtherExpensesTable.jsx) instead of a list of `InfoCard`s.

- Header stat: **Total**, the sum of `price`. Filter: Category. Search: name, category.
- Table columns: Name, Category, Price, Link (an **Open** button), and an edit pen.
- Prices are plain amounts with no date or billing cycle, so they **don't** count toward Budgeting or appear on Home.

### Utilities: `/expenses/utilities`

- Stats: same Monthly and Yearly Total rules as subscriptions, using `cost`.
- Filters: Type (each option shows its type icon), Provider. Search: name, provider, type label.
- Card: the type icon; subtitle is the provider; type chip (shows `otherType` for Other); key stat "Monthly/Yearly Cost"; "Payments Due" row.

### Profile picker: `/` while signed out

[ProfilePicker.jsx](src/components/ProfilePicker.jsx), rendered by `ProfileGate` in place of the page. It fetches `GET /api/profiles` and shows a `PageHeader` ("Choose a Profile", or "Welcome!" when there are none yet), then one card button per profile (an initial in an accent tile, and the name, or "Unnamed profile") that calls `signIn(id)`, and a **New Profile** card with a name field and **Create Profile** (disabled while blank), which calls `createProfile(name)`. Both disable everything while the request runs and toast "Couldn't sign in" / "Couldn't create profile" on failure. On success the provider's new profile replaces the picker with Home.

### Password Manager: `/passwords`

Reached from Settings, not the nav bar. Lists saved logins sorted by platform, then username. Each card shows the logo, username, "Used by N items", masked username and password, and a **Used By** list linking to each item's page. Edit and Delete work as described in [§9](#9-saved-logins-the-password-system). Filter: Platform. Search: platform, username, names of the items using it.

### Taxes: `/taxes`

[src/app/taxes/page.js](src/app/taxes/page.js). Not in the nav bar: it's reached from Home's Tax Day reminder. It predicts which tax forms the user will get or file for the **tax year before the next Tax Day** (`nextTaxDay().getFullYear() − 1`), so it switches to the next year once Tax Day passes.

- Header: "Taxes", described as "*<year>* tax year · due *<Tax Day>*".
- First, the **Tax Info** card ([TaxInfoCard](src/components/TaxInfoCard.jsx), `id="tax-info"`), with the fields in [§6](#budgeting-info-credit-scores-tax-info-and-fire-user-info) laid out two to a row: Filing Status, Date of Birth, Residency Status, State of Residence (with a "No state income tax on wages" hint for those states), Can Someone Claim You as a Dependent?, Student Status, and Children Under 17 / Other Dependents (whole numbers). Those last two are hidden, and cleared, when the answer to the dependent question is Yes. **Save Changes** is disabled until something changes; saving fetches the latest user-info again and PUTs it with only `"tax-info"` replaced, so budgeting changes from another tab aren't undone. It toasts "Tax info saved" or "Couldn't save". The page passes it the saved tax info and gets the new value back through `onSaved`, so the predictions below update as soon as it saves (not while typing).
- One card per group in `TAX_GROUPS` (taxes.json's `groups`: **Employment**, **Student Loans**, **Mortgage**, **Bank Interest**, **Investments**). Each lists its forms needed first, then maybe, then not needed (dimmed). Each row has the form's short name, its title, "From *<who sends it>*", one sentence on why, a status pill (**Needed** in accent, **Maybe**, **Not needed**), and under them its **conditions** (`ConditionList`): a green check for met, a neutral dash for unknown, a red X for unmet, each with a screen-reader label. A not-needed row dims everything but its conditions, since they say why. The row links to the page its data came from. A group with no forms shows its `empty` text and link from taxes.json.
- Loads bank accounts, loans, investment accounts and `user-info` on mount; everything else is worked out by `predictTaxForms()` in [taxForms.js](src/lib/taxForms.js). A footer says it's a prediction, not tax advice.

**Where the tax facts live.** Everything about the forms themselves is in [src/data/taxes.json](src/data/taxes.json), and taxForms.js only decides which apply. Its top-level keys:

| Key | What it holds |
|---|---|
| `thresholdsYear` | The tax year the thresholds were last checked for (2026) |
| `groups` | `[{ name, empty: { text, href, link } }]`, in page order |
| `incomeTypes` | Which income stream types are `employee`, `selfEmployed` and `gig` |
| `investmentTypes` | Which investment account types get which forms: `brokerage` (1099-B/1099-DIV), `crypto` (1099-DA) and `interest` (1099-INT, for CDs) |
| `forms` | One entry per form, keyed by id (`w2`, `1099-nec`, `1099-k`, `w2-or-1099`, `schedule-c`, `schedule-se`, `1098-e`, `student-loan-deduction`, `1098`, `1099-int`, `schedule-b`, `1099-b`, `1099-div`, `1099-da`, `form-8949`, `schedule-d`) |

Each form entry has `form` (short name), `title`, `group`, `issuer` (who sends it, `null` for one the user files), `sentBy` (deadline for sending it, `null` for filed forms), `attachTo` (what a filed form goes with), `reports` (what's on it), `conditions` (`{ "<id>": "<template>" }`, in display order: what must be true for the form to be needed), `threshold`, `href` (the page its data comes from), `irs` (the IRS's About page) and `reasons`: one template per outcome (`needed`, `maybe`, `notNeeded`, `notAllowed`, and 1098's `notStarted` and `paidOff`), filled in by `fill()`. `{threshold}`, `{sentBy}`, `{taxYear}` and `{from}` work in every template, conditions included; the rest are passed by the rule that uses it. A few have extras: `limit` and `notAllowedFor` (keyed `dependent` or a filing status) on the deduction, `federalFrom` on 1098-E, `holdings` on 1099-DIV, `fallbackGroup` on Schedule B, `investingHref` on 1099-INT (its link when a bank's only interest is from CDs).

`threshold` is `null`, a number, `{ "amount": …, "transactions": … }` for one with two conditions (1099-K), or `{ "<year>": amount }` for one that changed over time (1099-NEC: `{ "2025": 600, "2026": 2000 }`), where `thresholdFor()` uses the latest year up to the tax year. Every predicted form carries `issuer`, `sentBy`, `attachTo`, `reports` and `irs` from its entry, though the page doesn't show them yet.

The rules. A form is **listed** when the first column's data exists; its **conditions** (ids from taxes.json) are then checked as ✓ met, – unknown or ✗ unmet, and its status follows from them (`statusOf`): any ✗ makes it **not needed**, all ✓ makes it **needed**, anything else is **maybe**. The reason shown is the template named after the status unless the rule picks one:

| Form | Listed when | Conditions |
|---|---|---|
| W-2, one per income stream | `type` is in `incomeTypes.employee` (Full-time Job, Part-time Job) | `employee` ✓ · `paid` ✓ if it pays anything over the year, else – |
| 1099-NEC, one per stream | `type` is Contract or Freelancing | `contractor` ✓ · `overThreshold` ✗ if the stream's whole year is under $2,000 ($600 through 2025), else – |
| 1099-K / 1099-NEC, one per stream | `type` is in `incomeTypes.gig` (Gig Work) | `gig` ✓ · `overThreshold` ✗ under the 1099-NEC amount for the year, else – |
| W-2 or 1099 | Any other type, or none | `typeSet` – (so it stays a maybe: it's still income) |
| Schedule C | Any self-employed stream | `selfEmployed` ✓ |
| Schedule SE | Same | `selfEmployed` ✓ · `overThreshold` ✓ if the streams' yearly total is $400+, ✗ if it's under, – if they don't say an amount (expenses aren't tracked, so income stands in for profit) |
| 1098-E, one per `provider` | Any Student Loans loan | `hasLoans` ✓ · `madePayments` ✓ if one has `amountPaid` above 0, else ✗ · `overThreshold` – if paid, else ✗ |
| Schedule 1 (student loan interest deduction, up to $2,500; links to the Tax Info card) | Same loans | `paidInterest` – if any payments, else ✗ · `notDependent` from `claimedAsDependent` · `notMarriedSeparate` from `filingStatus` · `underIncomeLimit` – . Unanswered tax info is –, not ✗ |
| 1098, one per mortgage (the threshold applies to each) | Any Mortgage loan | `hasMortgage` ✓ · `started` ✗ if `startDate` is after the tax year, ✓ if it isn't or there's an `amountPaid`, else – · `overThreshold` ($600) ✓ or ✗ from `mortgageInterestInYear()`, – without a full schedule or if the principal entered covers the whole loan (`isMortgagePaidOff()`) |
| 1099-INT, one per `bank` (a CD's `broker` counts as its bank) | Bank accounts with an `apy` above 0, and investment accounts whose `type` is in `investmentTypes.interest` (CD); other accounts (and banks with none) aren't listed | `earnsInterest` ✓ · `overThreshold` ($10) – |
| 1099-B, one per `broker` | Accounts whose `type` is in `investmentTypes.brokerage` (Brokerage) | `taxableAccount` ✓ · `sold` – |
| 1099-DIV, one per `broker` | Same | `taxableAccount` ✓ · `overThreshold` ($10) –. The reason names the stocks in their recurring investments |
| 1099-DA, one per `broker` | Accounts whose `type` is in `investmentTypes.crypto` (Crypto) | `cryptoAccount` ✓ · `sold` – |
| Form 8949 | Any brokerage or crypto account | `taxableAccount` ✓ · `sold` – |
| Schedule D | Same | `taxableAccount` ✓ · `soldOrDistributions` – |
| Schedule B | Any 1099-INT or 1099-DIV (so not for crypto alone); under Bank Interest when there's a 1099-INT, otherwise Investments | `hasIncome` ✓ · `overThreshold` ($1,500) – |

Roth IRA, Traditional IRA, 401K, HSA, 529 Plan and Pension accounts get none of the investment forms: what happens inside them isn't reported until money is taken out.

The yearly income in the reasons is `yearlyIncome()`: `paidInMonth()` summed over the tax year's twelve months, as if paid all year at the current pay, before any 401K contribution. A `paused` stream is treated like any other, since pay from before the pause still needs its forms and there's no record of when it was paused. Bank accounts have no balance and loan payments have no dates, so 1099-INT and 1098-E can't be more than "maybe". Sales and dividends aren't tracked at all, so every investment form is "maybe".

### FIRE Flowchart: `/fire`

[src/app/fire/page.js](src/app/fire/page.js), in the nav bar right of Budgeting **once the profile turns it on** from the [Profile page](#profile-profile) (`fire.status` in `user-info`, off by default; the client reads it as `profile.showFire`). While it's off, `FirePage` renders only the title and a message linking to the Profile page, and `FireFlowchart` (everything below) isn't mounted, so nothing is fetched. A rebuild of version 4.3 of the r/financialindependence FIRE flow chart (by u/happyasianpanda, last updated 2023-10-02; the original is an image, linked from the page). The chart itself is static; the only thing it loads and saves is which boxes the user has marked done.

- Header ("Where to put each dollar next…"), then a card crediting the source, with its notes, a warning that its dollar figures are 2023's, and an **Original Chart** link. Then a row of chips linking to each section (`#<section id>`).
- One `.card` per section (Section 0–6), with a 4px top border in the original's color for that section (`SECTION_COLORS`: muted, then `--series-8` red, `--series-2` orange, `--series-7` purple, `--series-3` green, `--series-1` blue, red again). Sections are joined by arrows.
- **Everything the chart says is in [src/data/fireFlowchart.json](src/data/fireFlowchart.json)**: `source` (credit, dates, `figuresYear`, the image URL, notes) and `sections: [{ id, title, flow }]`. A `flow` is a list of blocks, drawn top to bottom with an arrow into each one after the first:
  - Every block has an **`id`**, unique across the chart. Progress is saved by id, so **never change or reuse an id**: renaming one silently un-marks that box for everyone.
  - `{ "type": "step", id, title, detail?, notes? }`: something to do.
  - `{ "type": "decision", id, title, detail?, notes?, branches }`: a question, outlined (2px) in the section's color with a diamond, and announced as "Question:" to screen readers. Each branch is `{ label, flow, goTo?, goToLabel? }`: its answer, the steps it leads to (`[]` when it just carries on), and optionally the `id` of a decision it jumps to, shown as a link that ends the branch ("Then ask again" with an up arrow when it loops back to its own question, e.g. moderate interest debt; "Skip to the ESPP question" from earned income).
  - `detail` and note `text` split into paragraphs on `\n`. `notes` (`[{ label, text }]`) are the original's dashed side boxes ("Special circumstance", "Special consideration", "Income limits", "Alongside"), drawn as dashed boxes inside the block.
- **How branches are drawn** (`Branches`): side by side, each drops from a line across the top, runs its flow, and rejoins the others on a line across the bottom (a branch with `goTo` doesn't rejoin), and the next block continues from there. A branch with no steps gets an `auto` column (just its label's width) and the rest share the space (`--branch-cols`). They go side by side only once **their own container** is wide enough, using Tailwind container queries (`@container`, `@md` / `@lg` / `@2xl` by how many branches have steps, `BRANCH_LAYOUTS`), so a question nested in a narrow branch stacks even on a wide screen. Stacked, each branch is a bordered panel headed by its answer, and an empty one says "Continue below".
- Every box gets `id="step-<id>"` (`scroll-mt-24` for the sticky nav; `target:` ring when jumped to).
- **Marking boxes done.** Every box is a toggle button (`aria-pressed`): clicking it marks it done, with an `--accent-soft` background, `--accent` border and a filled check in its corner, and clicking again undoes it. Questions can be marked too. The boxes are disabled until progress loads. Each section's header shows "*N* of *M* done", or a green **All done** pill, and a finished section's chip at the top gets a check. The page header shows **Done: *N* of 47** and, once anything is done, **Clear Progress** (asks first).
- Progress (`useFireProgress`, shared with the boxes through `ProgressContext`) is the profile's `fire.progress` ([§6](#budgeting-info-credit-scores-tax-info-and-fire-user-info)). It loads with user-info on mount ("Couldn't load your progress" on failure). A toggle shows at once; saves run **one at a time** (a promise queue), each fetching the latest user-info and PUTting it with only `fire.progress` replaced, like the Taxes page does. A failed save toasts "Couldn't save" and reloads what's saved.

### Profile: `/profile`

Reached from Settings, not the nav bar. A card with one **Name** field: the signed-in profile's name in `router.json`. It doesn't fetch on its own: it reads and saves through `useProfile()` from [ProfileProvider](#profileproviderjsx), so a name entered in the first-run popup shows up here right away (the card renders once the profile loads). The field holds a `draft` while edited and shows the saved name otherwise. **Save Changes** toasts "Profile saved" or "Couldn't save"; it's disabled while saving, while the name is blank ("A name is required" shows under it), and while the trimmed name matches the saved one.

Below it, a **FIRE Page** card with an on/off switch (`.switch`) for the signed-in profile's `showFire` (`fire.status` in its `info.json`). It saves right away through `saveProfile({ showFire })`, separately from the name, and toasts "FIRE page turned on" / "turned off" or "Couldn't save"; the nav bar's FIRE link appears or disappears at once, since both read the same context. Turning it off keeps `fire.progress`.

Then a **Your Data** card ([DataCard](src/components/DataCard.jsx)). The UI calls it "data"; the file itself is still `info.json`.

- **View My Data** opens [ViewDataModal](src/components/modals/ViewDataModal.jsx): the file's contents from `/api/download`, unmasked, in a scrolling `<pre>`, with an **Open File Location** button (`POST /api/reveal-data`; "Couldn't open file location" on failure).
- **Download Data** is a plain `<a href="/api/download" download>` plus a toast.
- **Import Data** is a hidden file input. It parses the JSON on the client (an invalid file shows a toast), shows a `confirm()` warning that everything will be replaced, POSTs to `/api/import`, then **reloads the page after 800 ms**, because pages only fetch on mount.

Last, a **Delete Profile** card. Deleting takes three confirmations:

1. The card's **Delete Profile** button opens [DeleteProfileModal](src/components/modals/DeleteProfileModal.jsx).
2. A warning that all the data will be lost, with a **Download Data** button (the same `/api/download` link as the Your Data card's), and Cancel / **Continue**.
3. A field to type the profile's name. **Delete Profile** stays disabled until the trimmed text equals the name exactly (case-sensitive), and the server checks it again.

On success it toasts "Profile deleted" and `deleteProfile` signs out, so the app goes to the profile picker at `/`.

### Budgeting: [src/app/budgeting/page.js](src/app/budgeting/page.js)

The title is "*<Current month>* Budgeting". It loads `user-info` and `getMonthlyExpenses()` (this month), and renders only its `PageHeader` title until both arrive. It also loads bank accounts, to name where direct deposits go.

- **Income Streams** and **Additional Expenses** cards, stacked with Income Streams on top. Income streams are added, edited and deleted through [AddIncomeStreamModal](src/components/modals/AddIncomeStreamModal.jsx). The Add button is in the card's top right corner, and the monthly total is below the streams, on the right (hidden when there are none). Each stream is a bordered row (same `--border-strong` as `.field`, no picture) showing only its name and what it pays this month after any 401K contribution. Clicking it expands it (`IncomeStreamRow`) to show the Edit button, its type, frequency (or "No set schedule"), next paycheck, paycheck or monthly estimate, 401K contribution and employer match this month (if it has a contribution), and how it's paid: a direct deposit's bank account in a `PaymentMethodCard`, otherwise a plain row with the payment type. The pause button before Edit saves the stream with `paused: true` right away (`toggleStreamPaused`), as on [Subscriptions](#subscriptions-expensessubscriptions): the row stays in place but turns grey and dashed with a "Paused" tag, still shows what it would pay, hides its next paycheck, and has a **Resume** button once expanded. Paused streams are left out of the total and the chart's income. Additional expenses are `name + $amount` rows added, removed and edited inline: the pencil turns a row into inputs, where Enter or the check saves and Escape or the X cancels. A row needs a name and an amount above 0, the same as adding one. Changes save immediately, **optimistically**, and roll back with a "Couldn't save" toast on failure.
- **From Your Accounts**: this month's per-item costs, grouped by Subscriptions, Loans, Insurance, Investments, Utilities and Annual Fees, each with a link to its page and its total. A category only appears if it has at least one item costing something this month, and the whole card is hidden when none do.
- **Donut chart** (hand-rolled SVG, `Donut` component) plus legend and stat tiles (Income, Spending, Net Cash Flow, which is green when positive and red and negative when spending is more than income). Under the tiles, a `ProgressBar` shows the percent of income spent, red when over budget; it's hidden with no income or while a category is open.
- **Opening a category on the chart.** The account categories (Subscriptions, Loans, Insurance, Investments, Utilities, Annual Fees) are `drillable`: clicking their slice, or their legend row (a button with a › chevron), sets `openCategory`. The ring then shows that category's items from `getMonthlyExpenses()` as shares of the category total, in list order; the tiles become **Total**, **Items** and **Share of Income** (or Spending); the center shows the category total and its share of income, or the hovered item and its share of the category. A header row above has **← All Spending** (back to the full budget), the category's swatch and name, and a ↗ link to its page. Additional expenses and Net Cash Flow are single amounts, so they don't open. Items take `ITEM_COLORS` (the categories' colors, then `ADDITIONAL_COLORS`, the same order as the full chart), so neighbors stay distinguishable. Switching views fades the chart in again (keyed wrapper) and clears the hover.

Calculation:

```
income    = Σ takeHomeInMonth(income stream that isn't paused)    // monthly estimate, or paycheck × paydays this month, less the 401K contribution
spending  = Σ subscriptions + loans + insurance + investments + utilities + annual fees (this month)  +  Σ additional expenses
leftOver  = income − spending
slices    = [Subscriptions, Loans, Insurance, Investments, Utilities, Annual Fees, …additional, Net Cash Flow (if > 0)]  (zero slices hidden)
ring size = max(income, spending)          // so over-budget fills the ring with spending
share %   = amount / (income > 0 ? income : spending)
```

Colors: the account categories use the fixed `--series-1..6` (newer categories took the next color, so older ones kept theirs: Utilities is `--series-5`, Annual Fees is `--series-6`). **Every additional expense gets its own slice and legend row; they're never merged.** They take `ADDITIONAL_COLORS` in order: `--series-7`, `--series-8`, then every series color again as two passes of `color-mix` with `--surface`, 18 colors in all, starting over past the last. Neighbors alternate between 45% and 90% strength in `TINT_ORDER`, and the second pass swaps which hues are which. That order and those strengths were chosen with a palette validator so adjacent slices stay easy to tell apart, in both themes and with color-vision deficiencies, so re-check it if you change them. Colors follow position in the list, so removing an expense shifts the ones after it. The Net Cash Flow slice is neutral (`--border-strong`), though its text is colored. Slices in the same group are separated by a 2-unit gap and different groups by an 8-unit gap. Every slice is drawn at least `MIN_SLICE` long, taking the room evenly from larger slices, so the ring can differ very slightly from the exact shares; the legend shows the real amounts. With more than `MAX_LEGEND_ROWS_BESIDE_CHART` (8) rows, the legend moves under the chart in two columns. Hovering a slice or legend row highlights it (thicker stroke, others dimmed) and shows it in the center. Otherwise the center shows Net Cash Flow (`--accent` green when positive, `--danger` red and negative when over budget), or Spending when there's no income.

---

## 15. Dates, schedules and money math

All date math uses **local time at midnight** (`startOfToday()`), so time zones don't shift days.

### [formUtils.js](src/lib/formUtils.js)

| Helper | Behavior |
|---|---|
| `nextOccurrence(day, month?)` | Next date, today included, on `day` this month or next month; with `month`, on that month and day this year or next year |
| `addBusinessDays(date, n)` | `date` moved forward `n` Mon–Fri days, so the result is always a weekday. Holidays aren't skipped |
| `nextBusinessDaysAfter(day, n)` | Next date, today included, that is `n` business days after a monthly `day`; checks last month's `day` too, since counting from it can still land on today or later |
| `nextInterestDate("first"\|"last")` | Next 1st of the month, or next last day of the month |
| `daysUntil(date)` / `formatDaysUntil(n)` | Whole days from today / "Today", "Tomorrow", "In N days" |
| `expiryStatus(m, y)` | `"expired"`, `"soon"` (≤ 60 days left) or `null`. A card is valid **through the end of** its expiry month |
| `accountAgeInMonths`, `formatMonthsAge`, `formatAccountAge` | Card age |
| `dueDates` | Days 1–**28** only, so every month has every option |
| `months`, `years` (current year to 2099), `pastYears` (current year back 50) | Select options |
| `formatCurrency(n, {cents})` | `$1,234.56` or `$1,234` |
| `formatNames([...])` | "A", "A and B", "A, B and C", "A, B and N others" |
| `onlyDigits`, `onlyDecimal` | Input sanitizers (one decimal point allowed) |
| `maskLast4` → `•••• 1234`; `maskAll` → `••••••` | Display masks |
| `groupFromRight` | Groups digits in 4s from the right, for card and account numbers. `stripSpacesOnCopy` removes the spaces again when copying |
| `matchesSearch`, `ordinal`, `interestPaymentOptions`, `inputClasses` (= `"field"`) | |

### [recurringInvestments.js](src/lib/recurringInvestments.js)

Only **weekends** are skipped, and not for crypto (`weekends` in investmentTypes.js): there `daily` is every day, Saturday and Sunday can be picked, and monthly dates don't move. That's why the functions take the account's type. Market holidays are not accounted for.

| Frequency | Runs on |
|---|---|
| `daily` | Every Monday–Friday |
| `weekly` | Every `dayOfWeek` |
| `biweekly` | `dayOfWeek` days that are a multiple of 14 days from `startDate` |
| `monthly` | `dayOfMonth`; if that's a Saturday it moves +2 days, if a Sunday +1, i.e. to the following Monday |

- `isInvestmentDay(inv, date, accountType)` is the core predicate.
- `nextInvestmentDate(inv, accountType)` scans the next 40 days; it returns `null` if the schedule is incomplete.
- `investedInMonth(inv, accountType, date)` = `amount × (number of run days in that calendar month)`. A weekly $50 investment can cost $200 or $250 depending on the month.
- `describeSchedule`, `allRecurringInvestments(accounts)` (flattens to `{investment, account}`), `holdingName` ("VOO", or "Contribution"), and `investmentName` ("VOO · My Roth IRA").
- `withStartDate(schedule)`, `nextMatchingDate(matches)` and `countInMonth(matches, date)` are generic, and income streams use them too.

### [incomeStreams.js](src/lib/incomeStreams.js)

Paydays are **not** moved for weekends or holidays: a stream set to the 15th pays on the 15th.

| Frequency | Pays on |
|---|---|
| `weekly`, `biweekly` | Same rules as recurring investments; `isPayday` calls `isInvestmentDay` directly, which is why streams share its field names |
| `twice-monthly` | `dayOfMonth` and `secondDayOfMonth` |
| `monthly` | `dayOfMonth` |

- `dayOfMonth` can be `"last"`, meaning the last day of that month.
- `nextPayday(stream)` returns `null` if the schedule is incomplete, which drops it from Home.
- `paidInMonth(stream, date)` is `monthlyEstimate` for estimated income, otherwise `paycheckAmount × (number of paydays in that calendar month)`. A biweekly stream pays 2 or 3 paychecks depending on the month. It's **before** any 401K contribution, which is what the Taxes page uses.
- `split401k(stream, pay)` splits one paycheck or a month's pay into `{ contribution, match, takeHome }`: `contribution = pay × contribution401k%`, `match = pay × min(contribution401k, match401k)%`, `takeHome = pay − contribution`. The IRS yearly limit isn't applied.
- `takeHomeInMonth(stream, date)` is the `takeHome` of `paidInMonth`, and is what Budgeting counts as income. The contribution isn't also a spending slice. A recurring investment on a 401K account still counts as spending, so entering the same contribution in both places deducts it twice.
- **A fixed paycheck with no payday filled in uses `TYPICAL_PAYCHECKS`** instead of counting: weekly × 4, biweekly × 2, twice-monthly × 2, monthly × 1, and no frequency × 1. That's how migrated streams keep their amount.
- **None of these helpers check `paused`**; Home and Budgeting filter paused streams out first.

### Monthly cost rules (Budgeting, via [getMonthlyExpenses.js](src/util/getMonthlyExpenses.js))

| Category | Counted this month as |
|---|---|
| Subscription, `paused` | 0 |
| Subscription, monthly | `cost` |
| Subscription, yearly | full `cost`, **only in its renewal month** (otherwise 0) |
| Utility | same as subscription (`billedCost` handles subscriptions, utilities and insurance) |
| Loan in no group | `monthlyPayment`, or just the user's part of a mortgage (`ownMonthlyPayment()`) |
| Loan group | the group's `monthlyPayment`, as one item named after the group (its loans' own payments aren't counted) |
| Insurance, monthly | `premium` |
| Insurance, yearly | full `premium`, **only in its renewal month** (otherwise 0) |
| Recurring investment | `investedInMonth` (actual run days this month) |
| Credit card annual fee | full `annualFee`, **only in its `renewalMonth`**, including after the renewal day has passed (otherwise 0) |

Items costing 0 this month are left out.

A yearly subscription (not paused), insurance policy or utility with a cost but no `billingMonth`, or a card with an annual fee but no `renewalMonth`, can't be placed in any month, so it's never counted. `getMonthlyExpenses()` returns those as `missingMonth` (`[{ id, name, href }]`), and Budgeting lists them under the chart as "Not counted", linking to their pages. Their forms show a hint under the empty month field too.

---

## 16. Component catalog

### Dropdowns: [src/components/dropdowns/](src/components/dropdowns/)

**`Dropdown`** is the single entry point. Choose its behavior with `type`:

| `type` | Renders | Value stored |
|---|---|---|
| `bank`, `broker`, `subscription`, `loan-provider`, `cd-provider`, `health-insurance-provider`, `insurance-provider` | `LogoDropdown` of built-in platforms + **Other** (`customLogo`, `onCustomLogoChange`: the form's `img`) | platform name |
| `bank-account` | `LogoDropdown` of *your* bank accounts, no Other | bank account id |
| `payment-method` | `LogoDropdown` of your cards (credit + debit), no Other | `credit:<id>` / `debit:<id>` |
| `insurance-type`, `investment-type`, `loan-type`, `utility-type`, `subscription-type`, `income-type`, `payment-type`, `expense-category` | `TypeDropdown`; choosing **Other** shows a text input (`otherValue`, `onOtherChange`) | type string |

Placeholders are generated from the type: "Select a bank", "Search loan providers...", "Enter broker name", "No bank accounts found". "An" is used before a/e/i/o only, so the result reads "Select a utility type". A platform dropdown's `label` replaces the type in them ("Select an exchange"). An unknown type throws.

**`LogoDropdown`** is a searchable button-plus-panel. Options are `{ name, image?, value?, detail?, keywords? }`; the search matches `name` and `keywords`. It closes on an outside click and autofocuses its search box.

**`TypeDropdown`** is a simple list. The types in Dropdown.jsx's `searchableTypes` (`subscription-type`, `loan-type`, `insurance-type`, `utility-type` and `expense-category`) also get a search box (`searchable`), with **Other** always last in the list, as in `LogoDropdown`: it shows *Other · "search text"*, and picking it fills in `otherValue` with that text. It exports `typeLabel(type, otherType)`, which returns `otherType` for Other.

### Info cards: [src/components/info/](src/components/info/)

`BankAccountInfo`, `CreditCardInfo`, `SubscriptionInfo`, `LoanInfo`, `InvestmentAccountInfo` and `InsuranceInfo` each map an item onto `InfoCard`. `LoanGroupInfo` has its own layout and renders `LoanInfo` rows; its strip of facts shows the payment method with the bank's logo. Shared rows:

| Component | Behavior |
|---|---|
| `DetailRow` | label/value row; **renders nothing if the value is empty**; optional click-to-copy |
| `RevealableDetailRow` | masked value + eye toggle; revealed values are grouped in 4s; click copies the raw value; manual copy strips spaces |
| `LoginDetailRow` | username and password side by side, **both masked**, each revealable and copyable |
| `PaymentMethodCard` | the "Payment Method" box with logo, name and masked number. `title` renames it, as for an income stream's "Paid By" |

### UI primitives: [src/components/ui/](src/components/ui/)

| Component | Notes |
|---|---|
| `InfoCard` | Logo tile, title, subtitle (or "—"; left out when it's the same as the title), chips (strings, or `{label, tone:"danger"}`), optional key `stat` `{label, value, caption, lines, progress}` shown in the header and again in the expanded body, where optional `lines` (`[{label, value}]`, the figures that add up to it) sit above it with a total line between, and optional `progress` (0–1) draws a `ProgressBar` under it in the header, **Open** link (`target=_blank`, `noopener`; `linkHref()` adds `https://` when it was typed without one), Edit pencil (with `action`, only while expanded), chevron. Clicking the header toggles it. The collapsed body is `inert`. If no detail rows render, CSS shows "No other details". `nested` makes it a compact borderless row for inside another card (used by loan groups), with an icon-only Open link. `muted` greys the card out (`data-muted`), and `action` is an extra button before Edit; both are used by subscriptions, for pausing |
| `Modal` | Backdrop + panel; X, backdrop click and **Escape** close it. Without `onClose` there's no X and neither backdrop nor Escape closes it (used by `NamePromptModal`). A module-level **stack** makes Escape close only the innermost modal. Locks body scroll while open. `wide` makes the panel `max-w-3xl` instead of `max-w-md` |
| `PauseButton` | The Pause icon (with a tooltip), or a green **Resume** button when `paused`. Used by subscription cards and income stream rows |
| `PageHeader` | A title row at least as tall as a button (so every title sits at the same height) with the buttons on its right, then the optional `description`, then the non-empty stats as outlined `StatTile`s, always in three columns. Optional `actions` (extra buttons placed before the rest, e.g. Loans' New Group), Rearrange + Add buttons (each only when its handler is passed), search + filter row (only when `searchable`, which defaults to count > 0; Subscriptions passes it because its count leaves out paused ones; `searchPlaceholder` defaults to "Search *title*..."), then "N total" below that row: `shownCount`, how many items match the search and filters (`count` stays the full number, so the search row doesn't vanish when nothing matches), with the same `3` spacing above it, below it and between cards |
| `StatTile` | A small label over a figure, with an optional `tone` (`positive`, `danger`). Filled inside a card (Budgeting), `outlined` straight on the page (`PageHeader`) |
| `ProgressBar` | A thin `.progress` bar filled to `share` (0–1, clamped), accent or `tone="danger"`. Hidden from screen readers, so always write the figure beside it |
| `FormActions` | Form footer: Delete (when `isEditing` and `onDelete` is passed) + primary "Add" / "Save Changes"; optional `disabled` and a `hint` under them |
| `AffixInput` | A `.field` input with `prefix` (e.g. `$`) or `suffix` (e.g. `%`) drawn inside it. `$` inputs get the placeholder `0.00` and `%` ones `0` unless given another; other props go to the `<input>`, `className` to the wrapper |
| `NotesField` | The Notes textarea `form-section` at the bottom of a form |
| `FilterMenu` | Renders `useUrlFilters` groups, with an option's `sub` options indented under it once it's selected |
| `SearchInput` / `NoMatches` | Escape or X clears; "No matches for “…”." or "No matches for these filters." |
| `EmptyState` | "No *noun* yet." + "Add Your First" (only with `onAdd`), or `children` as the message (Home, Password Manager) |
| `DetailSection` / `NotesSection` | Titled block; notes keep line breaks |
| `OtherExpensesTable` | The table on the Other Expenses page, the only category not shown as `InfoCard`s. Lives in `components/info/` |
| `ImageUploadButton` | Square tile showing the current logo, with a hover tooltip |
| `icons.jsx` | Inline SVG icons (Lucide-style paths): ChevronDown, Pencil, ArrowUpRight, Plus, X, ArrowUpDown, ArrowUp, ArrowDown, Key, Check, Gear, Download, Search, Filter, Upload, Image, Trash, Eye, EyeOff, User (Settings' Profile item), LogOut, Gauge (the FICO Score card), FileText (Home's Tax Day reminder), Minus (the Taxes page's unknown conditions), ArrowLeft and ChevronRight (Budgeting's chart), FolderOpen (Open File Location). Every dropdown trigger uses ChevronDown |

### Other modals: [src/components/modals/](src/components/modals/)

| Modal | Notes |
|---|---|
| `Add*Modal` | One per category (`AddLoanGroupModal` included); see [§6](#6-data-storage-profiles-and-infojson) for fields. Validation is **soft**: a debit card PIN ≠ 4 digits shows an error after blur but **doesn't block saving**. Card numbers and CVCs take digits of any length, since American Express uses 15 and 4 |
| `AddIncomeStreamModal` | Opened from Budgeting. Unlike the category modals, validation is **hard** (Save stays disabled until there's a name and an amount, because the budget needs them), and saving goes through the page's `onSave` / `onDelete` |
| `RearrangeModal` | See [§13](#13-anatomy-of-a-category-page) |
| `EditLoginModal` | Password Manager edit/delete; "Changes also apply to …" |
| `ImageUploadDialog` | Rendered with `createPortal` into `document.body` so it sits above the form that opened it |
| `ViewDataModal` | The contents of `info.json` and Open File Location, from the Profile page. Mounted only while open, so it fetches the latest data each time |
| `DeleteProfileModal` | Steps 2 and 3 of deleting a profile (see [Profile](#profile-profile)): a `step` of `"warning"` then `"name"`. It can be closed (Cancel, X, Escape, backdrop) at either step, except while the delete request is running |
| `NamePromptModal` | The "Welcome!" popup, rendered by `ProfileProvider` while the signed-in profile has no name (a profile migrated from an unnamed info.json; new profiles always get a name from the picker). It passes no `onClose`, so it can't be dismissed; **Continue** stays disabled until the name isn't blank, and on success the provider's new profile unmounts it |

---

## 17. Styling system

Everything is in [globals.css](src/app/globals.css): design tokens, then a `@layer components` block of semantic classes. Components use those classes plus Tailwind utilities, often with arbitrary values such as `bg-[var(--surface-hover)]`.

**Tokens**: `--background`, `--surface`, `--surface-hover`, `--border`, `--border-strong`, `--foreground`, `--muted`, `--accent` (green), `--accent-hover`, `--accent-soft`, `--accent-contrast`, `--danger`, `--danger-soft`, `--ring`, `--overlay`, `--shadow`, `--shadow-lg`, `--select-chevron` (the native `<select>` arrow, an SVG data URI stroked in `--muted`, so it's redefined in each theme block), and chart colors `--series-1..8` (fixed order, chosen to be distinguishable with color-vision deficiencies). `@theme inline` exposes some as Tailwind colors (`text-muted`, `bg-surface`, `text-accent`, …) and fonts (`font-sans`, `font-mono`).

**Component classes**:

| Group | Classes |
|---|---|
| Buttons | `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.icon-btn`, `.link-btn`, `.text-link` (a link inside a sentence) |
| Forms | `.switch` with a `.switch-thumb` inside (a `role="switch"` button, styled by `aria-checked`), `.field` (inputs, selects, textareas, and dropdown triggers; `select.field` hides the browser arrow and draws `--select-chevron` so it matches the custom dropdowns), `.field-label` (small uppercase), `.field-error`, `.field-hint`, `.form-section` (top border, used for groups like "Debit Card Info" and "Notes") |
| Surfaces | `.pill` (a status at the right of a row, colored by its user), `.empty-note` (dashed message in an empty card section; a whole empty page uses `EmptyState`), `.card` (with a `rise-in` entry animation), `.logo-tile` (40×40, with a hairline outline so white logos read as tiles), `.progress` (`ProgressBar`), `.upload-tile`, `.drop-zone`, `.chip`, `.chip-danger`, `.tooltip` (shown on `.group:hover`) |
| Overlays | `.modal-backdrop`, `.modal-panel`, `.dropdown-panel`, `.dropdown-item`, `.toast` |
| Cards | `.card[data-muted="true"]` (greyed out, dashed border; a `.link-btn` with `.card-action` keeps its color), `.card-actions` (the header buttons shown while expanded), `.expand` (grid-rows 0fr→1fr animation via `data-open`), `.detail-row`, `.login-row`, `.detail-label`, `.detail-section` (`DetailSection`; its spacing depends on what comes before it), `.detail-list` (a `<ul>` in one), `.key-stat*`, `.copyable`, `.card-body:empty::before` |

Design rules stated in the CSS comments:
- **Accent color marks data in only one place**: the key stat on a card, along with its progress bar. The exceptions are the FIRE Flowchart, where it marks the boxes the user has done, and money in the user's favor: incoming amounts on Home, and Budgeting's positive net cash flow and income-spent bar.
- **Danger chips are only for warnings**, such as a card about to expire.

Animations: `fade-in`, `pop-in`, `toast-in`, `rise-in`.

---

## 18. Security and privacy model

The data model is "it's my own machine." Be aware of what that means:

- **Everything is plaintext** in each `private/profiles/<id>/info.json`, including passwords, full card numbers, CVCs, PINs, account and routing numbers. There's no encryption at rest.
- **Profiles aren't a security boundary.** There are no passwords: anyone at the machine can sign in to any profile, and every profile's files sit side by side in `private/profiles/`.
- **Only this computer can connect.** `npm run dev` and `npm start` pass `-H localhost`, so the server listens on the loopback interface only. Without the flag Next.js listens on every interface (`0.0.0.0`) and other devices on the network could open the app. Keep the flag, and don't start the server with a bare `npx next dev`.
- **Other websites can't use the API.** [proxy.js](src/proxy.js) runs before every `/api` route and answers **403** unless the `Host` is `localhost`, `127.0.0.1` or `[::1]` (so a domain pointed at this computer doesn't work), `Sec-Fetch-Site` is `same-origin`, `none` (a typed address) or missing, and any `Origin` matches the host. Other ports on localhost count as other sites. Opening the app under any other hostname needs it added to `LOCAL_HOSTNAMES`. `/uploads` isn't covered.
- **No authentication on the API.** Any program on this computer that can reach the server's port can read all data (`GET /api/download`), overwrite it (`POST /api/import`), or stop the server.
- **Download Data exports everything**, including passwords, as a plain file, and **View My Data** shows it all unmasked on screen.
- **Masking is cosmetic.** Values are masked in the UI, but the full values are in the API responses and in browser memory.
- `private/router.json` and `private/profiles/` are **git-ignored** (and so are the legacy `private/info.json` and `private/uploads/`, in case someone pulls this version before the app has migrated them). Keep it that way, and never commit a real `info.json`.
- Uploads are restricted: PNG/JPEG only, verified by magic bytes, ≤ 5 MB, and written only to the signed-in profile's `uploads/` with server-generated filenames. `/uploads/:file` only serves bare `[a-z0-9-]+.(png|jpg)` names from that folder, so there's no path traversal from user input. Profile ids from requests are only used after they're found in `router.json`, whose ids must be `[A-Za-z0-9_-]+`.
- External links open with `rel="noopener noreferrer"`.
- `next/font/google` self-hosts the fonts, so the browser makes no third-party requests at runtime.

---

## 19. Quirks, inconsistencies and gotchas

Things that surprise people, collected in one place. Some are deliberate trade-offs; some are candidates for cleanup.

**Data layer**
- **No locking**: every write is read-modify-write of the whole file. Two writes landing at the same moment could lose one. That's fine for one user clicking, but don't add background writers without addressing it.
- **Unknown categories cause a 500, not a 404**, because `getCategoryKey` throws and route handlers don't catch it. The same goes for a rejected upload (the client shows "Couldn't save").
- **`PUT /api/:category` with an incomplete `order` deletes the missing items.**
- `DELETE` returns `ok` even for ids that don't exist.
- Imported items aren't validated. The upload files themselves aren't part of Download/Import, so an import on another machine can reference uploads that don't exist there.
- `img` is stored, not derived, so edits to `platforms.json` only reach an item when it's next saved (see [§10](#10-logos-built-in-platforms-and-other-uploads)).
- `process.cwd()` decides where data lives, so the server must start from the project root.
- **The signed-in profile is server-wide**, not per tab. Signing in to another profile in one tab switches every tab; the others catch up the next time their window gains focus (ProfileProvider refetches then). Until then, a background tab that saves would be saving into the newly signed-in profile.
- Data routes called while signed out **500** rather than 401 (`currentProfileDir()` throws and route handlers don't catch it).
- Only the signed-in profile can be deleted. To delete another, sign in to it first.
- **Budgeting and the Credit Cards page both save the whole `user-info`.** Each sends its own copy with its list changed, so with both open in two tabs, saving in one can undo a change made in the other since it loaded. Tax info on the Taxes page and FIRE progress are safer: they re-fetch before saving, but Budgeting and Credit Cards can still undo a tax info or FIRE progress change made after they loaded. The FIRE page's on/off status can't be undone this way.

**Hidden stale fields**
- Switching a bank account from Checking to Savings **hides** the debit fields but doesn't clear them. If `cardNumber` stays filled, the account still appears as a **payment method**.
- Switching insurance type keeps the old type's fields (hidden). Switching billing from yearly to monthly keeps `billingMonth`. Clearing a credit card's `annualFee` keeps `renewalMonth` and `renewalDay`, which is why Home, Budgeting and the card all check for a fee first. Putting a loan in a group hides its own `monthlyPayment`, `paymentDay` and `paymentMethod` without clearing them. Changing an income stream's frequency keeps the old schedule fields, changing its payment type keeps `bankAccount`, and switching between a fixed paycheck and an estimate keeps the other amount, which is why anything reading `paycheckAmount` checks `isEstimated` first.

**Inconsistent conventions**
- Credit card and loan (and loan group) `paymentMethod` is a **bare bank account id**, while subscription and insurance `paymentMethod` is **`credit:`/`debit:`-prefixed**. They're different dropdown types under the same field name.
- Monthly recurring investments on a weekend move to the following Monday (except crypto), while paydays never move.
- Saved logins for utilities show the utility's **type icon** in the Password Manager, because the login takes its picture from an item's `img`.
- The Investing page lives at `/accounts/investing`, but its API slug is `investment-accounts`.
- Indentation: 2 spaces in `src/app/*` pages, 4 spaces in components, lib and api routes.

**Validation limits**
- Day-of-month pickers only go to **28**.
- Recurring investments ignore market holidays.

**UI behavior**
- Pages fetch once on mount. After Import, the app reloads the page to pick up the new data. Switching profiles doesn't need a reload: `ProfileGate` remounts the page.
- After "Update Password Everywhere", only the **current page's** items refresh in place.
- The `bank-account` and `payment-method` dropdowns fetch independently per instance; a form with several recurring investments makes several requests.
- Saved logins aren't cleaned up when items change username or platform or are deleted.

---

## 20. Recipes: how to extend the app

### Add a built-in platform (bank, broker, subscription, …)

1. Add the logo PNG to the right `public/` folder (e.g. `public/subscriptions/notion.png`).
2. Add `{ "name": "Notion", "image": "/subscriptions/notion.png" }` to the matching group in [platforms.json](src/data/platforms.json).

New items get the logo in `img` when saved. Existing items with that name (added through Other) keep their old `img` until they're edited and saved; their upload is deleted then.

### Add a field to an existing category

1. Add it to `initialFormState` in that category's `Add*Modal` (old items pick up the default when edited).
2. Add the input. Use `inputClasses`, `.field-label`, `AffixInput` for amounts and rates, and `onlyDigits` / `onlyDecimal` as needed.
3. Show it in the matching `*Info` component (`DetailRow` hides empty values for free).
4. If it affects totals, dates or the budget, update the page stats, Home's `buildPayments`, or `getMonthlyExpenses`.

### Add an insurance type or type field

Edit `insuranceTypeFields` in [AddInsuranceModal.jsx](src/components/modals/AddInsuranceModal.jsx). The form, the info card and the stored field set all derive from it. For a new **type**, also add it to `typesByType["insurance-type"]` in [Dropdown.jsx](src/components/dropdowns/Dropdown.jsx).

### Add a loan type

Add it to `typesByType["loan-type"]` in Dropdown.jsx.

### Add an investment account type

Add it to `investmentTypes` in [investmentTypes.js](src/lib/investmentTypes.js), with its fields and wording; the form, card and dropdown follow. If it's taxed while the money stays in it, also add it to the matching list in `investmentTypes` in [taxes.json](src/data/taxes.json).

### Change the FIRE flowchart

Edit [fireFlowchart.json](src/data/fireFlowchart.json); the page draws whatever is there (see [FIRE Flowchart](#fire-flowchart-fire)). A question can have 1–3 branches (`BRANCH_LAYOUTS` has no layout for more). Every block needs a new, unique `id`; keep the existing ones, since saved progress uses them. A `goTo` must name a decision's `id`, or the branch just rejoins. When the original publishes new limits, update the figures and `source.figuresYear`.

### Add or change a tax form

Thresholds, deadlines and wording are all in [taxes.json](src/data/taxes.json): edit the form's entry. When a threshold changes for a new tax year, add that year to its `{ "<year>": amount }` map instead of overwriting the old one. A new form needs an entry in `forms` plus a rule in [taxForms.js](src/lib/taxForms.js) that calls `predicted("<key>", taxYear, { checks, ... })`, with `checks` giving `"met"`, `"unknown"` or `"unmet"` for every one of its conditions (a missing one throws, as does a status with no matching reason). Adding a condition to an existing form means adding its check to that rule too; a new group needs an entry in `groups`, which the page renders in order.

### Add a whole new category

1. **Store** ([infoStore.js](src/lib/infoStore.js)): add it to `DEFAULT_INFO` and `CATEGORY_KEYS`, plus `PLATFORM_FIELDS` if it has a platform (that also gives its items an `img`; Other Expenses has none). Add its name rule to [itemNames.js](src/lib/itemNames.js), keyed by the API slug.
2. **Logos**: put its built-in logos in a new `public/<folder>/`, and add its storage key to `PLATFORM_OPTIONS` in [logos.js](src/lib/logos.js). Uploads need nothing: they all go to the profile's `uploads/`.
3. **Setup**: add it to `defaultInfo` in [scripts/setup.js](scripts/setup.js).
4. **Platforms**: add a group to `platforms.json`, export it from `Dropdown.jsx`, and add an `optionsByType` entry.
5. **UI**: create `AddXModal` (copy one; use `useSaveItem`, `LoginFields`, `Dropdown`, `AffixInput`, `NotesField`, `FormActions`), `XInfo` (use `InfoCard`, with `itemName()` as the title), and `src/app/<group>/<slug>/page.js` (copy one; follow [§13](#13-anatomy-of-a-category-page)).
6. **Nav**: add a link in `menus` in [NavBar.jsx](src/components/NavBar.jsx).
7. **Password Manager**: add it to `categoryLabels` and `categoryPaths` in [passwords/page.js](src/app/passwords/page.js).
8. **Home / Budgeting**, if it has dates or costs: extend `buildPayments` in [page.js](src/app/page.js) and `getMonthlyExpenses` plus `CATEGORIES` in budgeting.
9. **Import**: nothing to do. `importInfo` reads list keys from `DEFAULT_INFO` and `CATEGORY_KEYS`.

### Add a new `Dropdown` type

Add it to `optionsByType` for platform lists, to `typesByType` for simple type lists, or as a new branch like `bank-account` for user data. Then add the type to the comment list above `Dropdown`.

---

## 21. Conventions

- **Client components by default.** Pages are `"use client"` and fetch from `/api` in `useEffect`. Server-only code (anything that imports `fs`) stays in `src/lib/profiles.js`, `src/lib/infoStore.js`, `src/lib/uploads.js` and `src/lib/revealFile.js`, and is imported only by route handlers.
- **`src/lib`** holds the store plus pure helpers usable anywhere. **`src/util`** holds small client fetch wrappers and lookups.
- **Platforms are referenced by name; items are referenced by id.** Show an item's name with `itemName(category, item)`, never a hand-written `name || "Unnamed …"`, so it's called the same on every screen.
- **Store strings from forms**; convert with `Number()` where needed.
- **Every form field gets a default** in `initialFormState`.
- **Comments explain *why* or describe a data shape**, in plain sentences, above the function or constant. Match that density; don't narrate obvious code.
- **Use semantic CSS classes** (`.btn`, `.field`, `.card`, …) and tokens (`var(--…)`) rather than raw colors, so dark mode keeps working.
- **Laptop and desktop only.** Don't add phone layouts, screen-size breakpoints (`sm:`, `md:`) or touch handling. FIRE's container queries stay: they're for questions nested in narrow branches, not small screens.
- **Page layout**: section cards (Budgeting, Taxes, Profile, FIRE) use `p-5`, `gap-6` between them and an `h2` in `font-semibold`; lists of items use `p-4` cards with `gap-3`. Filled boxes inside a card (key stat, payment method, stat tiles) are `rounded-xl`; bordered rows are `rounded-lg`. Labels and buttons are in Title Case, statuses and hints in sentence case, and empty messages read "No … yet."
- **Forms**: `gap-4` between fields and between two side by side, `gap-1` between a label and its field, and `text-sm` for radio labels. A hint that's a full sentence ends in a period; a fragment or a `.field-error` doesn't. Search placeholders end in "…", not "...".
- **User-visible feedback goes through toasts**; destructive actions go through `window.confirm`.
- **Before using a Next.js API, check the bundled docs** in `node_modules/next/dist/docs/` (see [AGENTS.md](AGENTS.md)).
