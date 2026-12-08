# SP-35 Blue Smart Pantry & Meal Planner

## CS 4850 – Senior Project

**Section:** 02  
**Semester:** Fall 2026  
**Professor:** Professor Perry

## Project Description

Smart Pantry & Meal Planner is a project designed to help users keep track of the food they have, plan meals, and reduce food waste.

The project includes features for pantry inventory, recipe suggestions, expiration tracking, meal planning, and grocery lists.

## Team Members

- Elijah Rigdon – Developer
- Colin Creech – Documentation / Testing
- Ryan Kurz – Team Lead / Documentation
- James Forbes – Developer

## Main Features

- Pantry inventory
- Recipe suggestions
- Expiration tracking
- Weekly meal planning
- Grocery lists
- Barcode/product information

## Project Website

[Smart Pantry & Meal Planner Website](https://ryankurz0303.github.io/SP-35-Smart-Pantry/)

## Project Repository

[GitHub Repository](https://github.com/ryankurz0303/SP-35-Smart-Pantry)

## Project Documents

The project documents are available in this repository, including the Project Plan, Requirements, Design, Development Document, and Software Test Plan and Report.

## Application overview

A mobile app that helps people manage their food at home: track what is in the pantry and when it expires, find recipes that use what they already have, plan the week's meals, and build a grocery list from that plan.

The application has two parts (the PDFs, `index.html` and photos at the root are the project documents and website):

| Folder | Contents |
|---|---|
| [`smart-pantry/`](smart-pantry/) | The mobile app: React Native with Expo SDK 54 (JavaScript). Also runs in a web browser for development. |
| [`backend/`](backend/) | The REST API: Node.js + Express 5, with a MySQL database. |

## Current features

All of the following are implemented and covered by automated tests:

- **Accounts:** sign up, sign in, sign out. The session is restored when the app restarts. Each user only ever sees their own data.
- **Pantry:** add, edit and delete items (name, quantity, unit, category, optional expiration date), with search and category filters.
- **Expiration tracking:** days left are calculated from the phone's local date. Expired items and items expiring within 3 days are highlighted and sorted first.
- **Dashboard:** your name, pantry count, expiring count, unchecked grocery count, and today's planned meals.
- **Barcode scanning:** scan a UPC/EAN barcode with the camera, or type the number. The product is looked up in [Open Food Facts](https://world.openfoodfacts.org) and pre-fills the Add Item form. Expiration dates are never filled in automatically.
- **Recipe Finder:** recipe ideas from [Spoonacular](https://spoonacular.com/food-api) based on your pantry, plus text search and filters (Quick, Vegetarian, Low Cal). Recipe details show ingredients and steps. Load More pages through results without wasting API quota.
- **Meal planner:** a real weekly calendar. Assign a recipe or a custom meal to breakfast, lunch or dinner on any day, edit or remove meals, and move between weeks. Recipes can also be added from the Recipe Finder.
- **Grocery list:** add, edit and delete items and tick them off; ticks are saved. **Generate Grocery List from Plan** compares planned recipe ingredients with your pantry quantities (only when units can be compared reliably). Items whose units can't be compared are flagged for you to confirm. Items you added manually are never changed.

## Technology stack

| Layer | Technology |
|---|---|
| Mobile app | Expo SDK 54, React Native 0.81, React 19, JavaScript |
| App libraries | `expo-camera` (barcode scanning), `expo-secure-store` (session token), `@expo/vector-icons` |
| Backend | Node.js 20.19+, Express 5 (ES modules), `mysql2`, `cors`, `express-rate-limit` |
| Database | MySQL 8.0.19 or newer |
| External APIs | Open Food Facts (no key), Spoonacular (free API key) |
| Testing | Jest + `jest-expo` (app), Node's built-in test runner (backend), ESLint (`eslint-config-expo`) |

## Architecture

```
┌──────────────────────┐      HTTPS/HTTP + JSON       ┌───────────────────────┐      SQL      ┌──────────┐
│  Expo app            │  ─────────────────────────▶  │  Express API          │  ──────────▶  │  MySQL   │
│  (phone / web)       │   Authorization: Bearer ...  │  backend/ (port 3000) │               │          │
└──────────────────────┘                              └───────────┬───────────┘               └──────────┘
                                                                  │  server-side only (keys stay here)
                                                     ┌────────────┴────────────┐
                                                     │ Open Food Facts │ Spoonacular │
                                                     └─────────────────────────┘
```

- The app never talks to Open Food Facts or Spoonacular directly, so the Spoonacular API key never leaves the server.
- Backend layers: `routes/` (URLs and middleware) → `controllers/` (input validation) → `services/` (business logic and SQL) → `db/pool.js`.
- **Authentication:**
  - Passwords are hashed with scrypt.
  - Sign-in returns a random bearer token. Only its SHA-256 hash is stored in the `sessions` table.
  - Every protected query is filtered by the signed-in user's id.

## Project structure

```
smart-pantry/              Expo app
  App.js                   Session restore + bottom tab navigation
  src/screens/             Login, Dashboard, Pantry, Recipes, Meal Planner, Grocery
  src/components/          Forms and bottom sheets (barcode scanner, item forms, recipe details, meal editor)
  src/api.js               Fetch wrapper (backend URL, token, timeouts, errors)
  src/auth.js              Sign in/up/out and secure token storage
  src/__tests__/           Jest tests
backend/
  server.js                Starts the HTTP server
  src/                     app.js, config/, routes/, controllers/, services/, middleware/, utils/, db/
  db/create_database.sql   Creates the database and a least-privilege MySQL user (run once as admin)
  db/migrations/           Schema, applied in order by npm run db:migrate
  db/seed.js               Optional fictional demo account (npm run db:seed)
  test/                    API and service tests
```

## Required software

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org/) **20.19.4 or newer** (LTS recommended) with npm
- [MySQL Server 8.0.19+](https://dev.mysql.com/downloads/mysql/) and, optionally, [MySQL Workbench](https://dev.mysql.com/downloads/workbench/)
- To use a phone: the **Expo Go** app (supporting SDK 54) from the App Store / Google Play
- Optional: Android Studio (Android emulator) or Xcode (iOS simulator, macOS only)

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/ryankurz0303/SP-35-Smart-Pantry.git
cd SP-35-Smart-Pantry
```

### 2. Create the MySQL database and user

1. Open [`backend/db/create_database.sql`](backend/db/create_database.sql) and replace `CHANGE_ME_to_a_strong_password` with a password of your own.
2. Run the file **once** as a MySQL admin user (e.g. `root`):
   - **MySQL Workbench:** open your local connection, then *File → Open SQL Script*, select the file, and click the ⚡ (Execute) button.
   - **Command line:** `mysql -u root -p < backend/db/create_database.sql`

This creates the `smart_pantry` database and a `smart_pantry_app` user that can only access that database. Each developer creates their own local database and password; never share or commit them.

### 3. Install and configure the backend

```bash
cd backend
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Edit `backend/.env`:

| Variable | Required | Description |
|---|---|---|
| `DB_PASSWORD` | yes | The password you set in step 2 |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_NAME` | defaults work | `127.0.0.1`, `3306`, `smart_pantry_app`, `smart_pantry` |
| `SPOONACULAR_API_KEY` | for recipes | Free key from the [Spoonacular console](https://spoonacular.com/food-api/console#Dashboard). Without it, everything except the Recipe Finder (and planning Spoonacular recipes) works. |
| `OPEN_FOOD_FACTS_USER_AGENT` | for barcodes | `SmartPantry/1.0 (your-email@example.com)`: Open Food Facts requires a contact address. |
| `CORS_ORIGINS` | defaults work | Browser origins allowed to call the API (the Expo web dev server). Phones don't need this. |
| `PORT`, `HOST`, `NODE_ENV`, `DB_CONNECTION_LIMIT` | defaults work | `3000`, `0.0.0.0` (reachable on your Wi-Fi), `development`, `10` |
| `OPEN_FOOD_FACTS_BASE_URL` | optional | Set to `https://world.openfoodfacts.net` to use their staging server |
| `SEED_DEMO_PASSWORD` | for `db:seed` | A password of your choice (8-128 characters) for the local demo account |

The app itself needs no configuration. [`smart-pantry/.env.example`](smart-pantry/.env.example) documents the one optional override, `EXPO_PUBLIC_API_URL`. Never put passwords or API keys in the app: anything starting with `EXPO_PUBLIC_` is built into the app bundle.

### 4. Create the tables

From `backend/`:

```bash
npm run db:migrate    # applies db/migrations/*.sql in order (safe to re-run)
npm run db:check      # verifies the connection and lists the tables
npm run db:seed       # optional: fictional demo account with sample data
```

The seed needs `SEED_DEMO_PASSWORD` set in `backend/.env`; sign in as `demo@example.com` with that password. Re-running the seed recreates only that account.

### 5. Run the backend

```bash
cd backend
npm run dev           # restarts on file changes; use npm start for a plain run
```

Check it at <http://localhost:3000/api/health>. You should see `{"status":"ok", ... "database":"up"}`.

### 6. Install and run the app

In a **second terminal**:

```bash
cd smart-pantry
npm install
npx expo start
```

Then:

- **Phone:** scan the QR code with Expo Go (Android) or the Camera app (iOS).
- **Web browser:** press `w`.
- **Emulator / simulator:** press `a` (Android) or `i` (iOS).

Keep both terminals running while you use the app.

## Connecting a phone or emulator

- The app automatically uses the computer running `npx expo start` as the backend host (`http://<computer's LAN IP>:3000`).
- **Physical phone:** the phone and computer must be on the **same Wi-Fi**. Allow Node.js through your firewall for port 3000. On Windows, accept the *Windows Defender Firewall* prompt, including on *Public* networks if your Wi-Fi is set to Public. School and guest networks often block device-to-device traffic. If so, use a phone hotspot, or run `npx expo start --tunnel` for the app and set `EXPO_PUBLIC_API_URL` to a backend URL the phone can reach.
- **Android emulator:** if the app can't reach the server, create `smart-pantry/.env` with `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000` and restart Expo.
- **iOS simulator:** works with the default settings.
- **Barcode scanning** needs a real phone camera. Simulators can't scan, but manual barcode entry works everywhere.

## Testing

```bash
# Backend: needs MySQL running and migrations applied
cd backend
npm test

# App
cd smart-pantry
npm test
npm run lint
npx expo-doctor
```

- The backend tests start the API in-process and use your configured MySQL database. They create temporary `test-…@example.test` users and delete them afterwards, so your own data isn't touched.
- Open Food Facts and Spoonacular are replaced by stubs in the tests, so no API quota is used.
- Some features still need checking by hand on a phone. See the [manual test checklist](#manual-test-checklist).

### Manual test checklist

1. Sign up, add a few pantry items (one expiring tomorrow), then check the Dashboard counts.
2. Close the app completely and reopen it. You should still be signed in.
3. Pantry → **Scan Barcode**: allow the camera and scan a packaged food (or type `3017620422003`). Check the pre-filled form, add an expiration date, and save.
4. Deny camera permission once and check that manual entry still works.
5. Recipes (needs `SPOONACULAR_API_KEY`): search, try the filters, Load More, open a recipe, then **Add to Meal Plan**.
6. Planner: change weeks, plan a meal on another day, edit it, remove it, then **Generate Grocery List from Plan**.
7. Grocery: tick items, reopen the app (ticks stay), edit an item flagged **Check amount**, and add a manual item.

## Troubleshooting

| Problem | Fix |
|---|---|
| App says *Can't reach the server* | Start the backend (`npm run dev`). Check that the phone and computer are on the same Wi-Fi, that the firewall allows port 3000, and that <http://localhost:3000/api/health> works on the computer. |
| `EADDRINUSE` / port 3000 in use | The backend is already running in another terminal; stop it with Ctrl + C or use that one. |
| `ER_ACCESS_DENIED_ERROR` | `DB_USER` / `DB_PASSWORD` in `backend/.env` don't match the user created in step 2. |
| `Table ... doesn't exist` | Run `npm run db:migrate` in `backend/`. |
| `Origin ... not allowed by CORS` (web only) | Add that browser origin (e.g. `http://192.168.1.20:8081`) to `CORS_ORIGINS` in `backend/.env` and restart the backend. |
| Recipe Finder: *not set up on the server* | Add `SPOONACULAR_API_KEY` to `backend/.env` and restart the backend. |
| Recipe Finder: *daily limit has been reached* | The Spoonacular free plan has a daily quota; it resets the next day. |
| Expo Go says the project is incompatible | Update Expo Go; this project uses SDK 54. |
| Camera doesn't open | Allow camera access for Expo Go in the phone's Settings, or type the barcode number instead. |
| Port 8081 in use | Another `npx expo start` is running; stop it or accept the offered alternative port. |

## Current limitations

- No push notifications for expiring food yet.
- No password reset or email verification.
- Pantry items are matched to recipe ingredients by name ("olive oil" matches "oil"), so used/missing counts can be slightly off.
- Grocery generation uses each recipe's full ingredient amounts; it does not scale by servings.
- One meal per slot (breakfast, lunch, dinner) per day. From the Recipe Finder you can plan the next 7 days; any day can be planned from the Planner tab.
- Planned Spoonacular recipes are stored in the database. Check Spoonacular's terms before any public deployment.
- API response caches are kept in server memory and cleared on restart.
- In the web browser, the session token is stored in `localStorage`, which is less secure than SecureStore on phones. Barcode scanning is most reliable on phones.
- No production deployment setup (hosting, HTTPS, app store builds).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, commit and pull request workflow.
