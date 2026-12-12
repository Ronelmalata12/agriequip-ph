# AgriEquip PH

A responsive React + TypeScript application with a Node.js backend and a persistent SQLite database. Farmers and administrators sign in through the same website. Your account determines your workspace; the layout adapts automatically to desktop, tablet, and phone screens.

## Start on your computer

Requirements: **Node.js 24 LTS** and npm. No separate MySQL, Laragon, or database installation is needed.

In the VS Code terminal, open the project folder and run:

```powershell
cd C:\Users\lance\agriequip-ph
npm.cmd install
```

For a fresh clone, run `git clone https://github.com/Ronelmalata12/agriequip-ph.git` first, then enter the downloaded folder.

Before the first run, copy the example configuration:

```powershell
Copy-Item .env.example .env
```

Open `.env` and replace `ADMIN_PASSWORD` with your own private password (8-128 characters). Keep `ADMIN_EMAIL=admin@agriequip.ph` or choose your own email. Never commit `.env`.

```powershell
npm.cmd run dev
```

This starts both the API and Vite. Open the URL Vite prints, normally **http://localhost:5173**. Stop both servers with **Ctrl+C**. If you skip `.env` on a new development database, the server prints a random administrator password once in the terminal; save it privately.

## Sign in and use the app

- **Farmer:** choose **New farmer? Create an account**. Enter a name, Philippine mobile number, barangay, farm location, and password. The mobile number is the sign-in identifier. A changed profile contact number becomes the new sign-in identifier.
- **Administrator:** sign in with the configured administrator email and password. Administrator accounts cannot be created through public registration.
- **Different accounts:** open a fresh tab for each account and sign in separately. Refresh keeps the account for that tab, and signing out affects that tab. A duplicated tab may inherit the original tab's session. Accounts share the same rental database.
- **Existing prototype data:** old localStorage records and presentation accounts are not imported. They lack verified account ownership. They remain untouched in browser storage. New server accounts and requests start independently.

Farmers search/filter the catalog, view details, choose rental dates and pickup/delivery, review the estimate, and submit a request. Administrators approve or reject it. The farmer confirms an approved booking in My Rentals. Administrators record pickup checks to mark it Active, then return checks to mark it Completed. Cancellations and rejections require a reason; status history is retained.

Both selected dates count: December 8 through December 9 is **2 days**. Rental dates use the Philippine calendar. The backend validates dates, calculates prices from the current listing, and prevents conflicting approvals. Pending requests do not reserve equipment. The original listing and price are preserved in each submitted request.

## Test on a real phone

Connect the phone and computer to the same trusted Wi-Fi network:

```powershell
npm.cmd run dev -- --host 0.0.0.0
```

Open the Network URL printed by Vite, such as `http://192.168.1.20:5173`, on the phone. If Windows prompts, allow the development server on your private network. Both devices use the computer's backend and database. Keep the computer and servers running. The backend itself remains bound to localhost; Vite proxies API requests. Do not use this development command as public hosting.

## Production build and run

```powershell
npm.cmd run build
npm.cmd start
```

Open **http://127.0.0.1:3001**. Node serves both the built website and the API. Set `HOST`, `PORT`, and `DATABASE_PATH` in `.env` as needed. For public hosting, use a Node 24 host with persistent disk, HTTPS through a reverse proxy, `APP_ORIGIN=https://your-domain`, and `COOKIE_SECURE=true`. Keep the backend accessible only to that proxy. Back up the database using SQLite's backup tools, or stop the server before copying the entire `data` folder, including any WAL files.

**GitHub Pages alone cannot run this backend.** A static Pages deployment will not provide accounts or shared rental data. Do not upload the database, environment file, or private passwords to GitHub. `npm run preview` previews the frontend only and still needs a running backend; use `npm start` for the complete built app.

## Files to edit first

- `src/App.tsx`: shared login, server connection, and role-based workspace.
- `src/components/farmer/FarmerWorkspace.tsx`: farmer screens and navigation.
- `src/components/admin/AdminDashboard.tsx`: administrator pages and rental review.
- `src/Responsive.css`, `src/Farmer.css`, `src/Login.css`: responsive layout and styling.
- `src/lib/apiStore.ts`: API calls, loading/errors, shared server state, and polling.
- `server/app.mjs`: authenticated API, roles, rental workflow, price and availability checks.
- `server/database.mjs`: SQLite tables, password hashing, and initial sample catalog.
- `server/validation.mjs`: authoritative field, date, and handover validation.
- `src/data/equipment.ts`: fictional starting catalog, used only when a database is first created. Edit existing listings through Equipment Management after that.

The database is stored in `data/agriequip.sqlite`. Accounts, rentals, equipment edits, owner records, uploaded equipment images, profiles, and read notifications survive browser refresh and server restart. Only the language preference remains in localStorage. Updates poll every 3 seconds while the page is visible, and refresh on focus. Farmers receive their own rental records and a redacted reserved-date list; administrators can review all requests.

## Administrator password recovery

Set the intended administrator email and a new private `ADMIN_PASSWORD` in `.env`, then run locally:

```powershell
npm.cmd run admin:password
```

This intentionally changes that administrator's password and revokes existing administrator sessions. Changing `.env` alone does not reset an existing account. There is no public email/SMS password-reset service yet.

## Validation

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

The Node integration test uses a temporary database and separate HTTP cookie sessions. It covers registration, login/logout, access control, rental privacy, date validation, inclusive prices, tampered prices, concurrent overlapping approvals, farmer confirmation, required pickup/return checks, rejection/cancellation reasons, owner/listing changes, photo validation, notification isolation, cross-origin rejection, and persistence after restart. It does not modify your application's database.

Browser checks covered farmer registration, search and category filters, availability, request review/submission, administrator review/approval, and layouts at 320, 390, 768, and 1440 CSS pixels. These are browser viewport checks; physical phone testing is still useful.

## Current limits

The core rental workflow now uses a real backend. The starting inventory and owner records are fictional samples, with generated equipment images. Replace them with verified listings and accurate contact information before actual operations. Online payments, identity/phone verification, email/SMS/push delivery, password recovery by email, and delivery tracking are not integrated. Notifications are in-app updates. Public deployment, operational policies, monitoring, and backups still need to be configured for your host.
