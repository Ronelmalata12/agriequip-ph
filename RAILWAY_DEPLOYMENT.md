# AgriEquip PH on Railway

Deploy the existing Node + SQLite app as one service. The UI, API routes, and authentication stay together on the same HTTPS origin. The root Dockerfile builds the React/Vite frontend and runs the existing backend; no new application dependencies are required.

## Required service settings

| Setting | Value |
| --- | --- |
| GitHub repository | `Ronelmalata12/agriequip-ph` |
| Deployment branch | `main` |
| Root directory | Repository root |
| Builder | Dockerfile (automatically detected) |
| Frontend build | `npm ci`, then `npm run build` (in the Docker build stage) |
| Start | `node server/index.mjs --production` (Docker CMD; equivalent to `npm start`) |
| Health check | `/api/health` |
| Replicas | **1** (one writable SQLite volume) |
| Persistent volume mount | `/data` |
| Automatic deploys | Enabled for `main` |

Do not override Docker's build with a static-site builder or serve only `dist`: the API and database require the Node process. SPA navigation already falls back to `dist/index.html`; unknown API endpoints remain JSON errors.

## Variables

The Dockerfile supplies `NODE_ENV=production`, `HOST=0.0.0.0`, `COOKIE_SECURE=true`, and `DATABASE_PATH=/data/agriequip.sqlite`. Leave `PORT` unset so Railway assigns its dynamic listening port.

Configure the following securely in Railway before the first deployment:

- `ADMIN_EMAIL`: your administrator email.
- `ADMIN_PASSWORD`: a unique private password, 8–128 characters. Use a sealed Railway variable; never place it in GitHub, a Docker build argument, or logs.
- `APP_ORIGIN`: the exact generated public HTTPS origin, with no trailing slash (for example `https://your-service.up.railway.app`). Update it if the public domain changes.

Use the generated domain's target port matching Railway's injected `PORT`. Health checks do not require login. Authentication uses HttpOnly cookies; secure cookies require the public HTTPS URL.

## Data preservation

Attach the persistent volume **before deploying**. Database tables and uploaded equipment photos are stored inside `/data/agriequip.sqlite`; WAL files also live in `/data`. Never replace an existing database or re-seed an existing Railway volume to deploy code changes. Keep one replica and configure volume backups in Railway.

Local `data/`, `.env`, caches, and credentials are excluded from both Git and Docker build context. A fresh cloud volume starts a separate database with the existing fictional sample catalog and the configured first administrator. Local accounts and rentals are not automatically uploaded. A migration of existing records must be planned and explicitly authorized separately; use a SQLite-consistent backup rather than copying an active database file alone.

## CLI and MCP

Official Windows installation:

```powershell
npm.cmd install --global @railway/cli
railway login
railway whoami
railway list
```

Inspect existing projects first and link the correct one; do not create a second AgriEquip project if one already exists. GitHub being connected to your Railway account does not by itself authenticate the CLI.

Railway's official MCP connection can be configured after CLI login:

```powershell
railway mcp install --agent codex
```

Reconnect/restart the MCP client after configuration. `railway mcp` uses the CLI's existing login. Installing the MCP configuration is optional when deployment is already handled through the CLI.

## Release checklist

1. Confirm local `main` matches `origin/main` and the working tree contains only intended changes.
2. Run `npm test` (includes production build) and `npm run lint`.
3. Inspect Railway project, subscription/credits, GitHub source, variables, volume, and existing deployments before changing resources. Obtain approval before paid provisioning.
4. Connect the GitHub repository's `main` branch and enable automatic deploys.
5. Deploy, monitor build/runtime logs, and wait for `/api/health` to return HTTP 200.
6. Open the public HTTPS domain. Verify login and registration, equipment search, farmer rental submission, administrator approval, farmer confirmation, pickup and return, navigation, and responsive layouts. Use clearly identified test records; do not alter existing operational rentals.
7. Confirm a restart retains those test records and authentication works with secure cookies.

## Future releases

Commit and push to `main`. Railway's connected service automatically builds the Dockerfile and deploys that commit. Check deployment health and logs before calling the release successful. GitHub Pages does not host this backend. Changing a secret or domain is done through Railway, not by committing credentials.


## Verified deployment — December 8, 2026

- Website: https://agriequip-ph-production.up.railway.app
- Railway project: https://railway.com/project/205d79bb-473c-4a47-a5a0-6be129a94951
- Workspace: the CLI-authorized Railway account (a different browser account may not see this project).
- Production service: `agriequip-ph`, connected to `Ronelmalata12/agriequip-ph`, branch `main`.
- Runtime: Node 24, listening on `0.0.0.0` with Railway's injected port (8080 on the verified deployment).
- Storage: one 500 MB persistent volume mounted at `/data`; one app replica.
- Idle sleeping is enabled to conserve trial credits. The first request after sleeping can take longer.
- The account was confirmed to have an active trial and $5 credit balance; no subscription upgrade was performed. Railway rejected a custom $5 usage hard limit because its minimum nonzero hard limit is $10; that setting was left unchanged. Trial credit exhaustion stops services. Volume backups are unavailable on this account's current trial limits; export consistent backups before trial expiration. Railway's trial retention policy applies.
- Cloud administrator credentials are stored only in the local Git-ignored `.env.railway.local` file and Railway variables. Local prototype passwords are not cloud passwords. Do not share or commit that file.
- Railway CLI 5.78.0 was installed at `C:/Users/lance/Documents/Codex/tools/railway/railway.cmd` and authenticated. Use `& "C:/Users/lance/Documents/Codex/tools/railway/railway.cmd" status` from this repository if `railway` is not on PATH.
- Official Railway MCP was configured for Codex using the absolute installed executable path; restart/reconnect Codex to load it. Deployment itself was completed through the authenticated CLI.

Public verification passed for HTTPS, API health, SPA routing, secure session cookies, administrator login, farmer registration/login, equipment images/catalog, past-date rejection, inclusive pricing, request submission, admin approval, farmer confirmation, pickup, return, status history, logout, and role restrictions. Browser checks covered the live admin dashboard/transactions/equipment management and the farmer catalog/search/rental history, desktop sidebar, tablet navigation, and phone bottom navigation at 320 and 390 CSS pixels. One fictional account and a completed rental labeled DEPLOYMENT VERIFICATION were retained; existing local records were untouched.


### GitHub author approval

The connected branch is `main` and pushes trigger Railway deployments. Railway flagged commit author `Ronelmalata12` as an external contributor because the CLI-authorized Railway account is linked to a different GitHub identity. The verified release was approved individually; contributor protection was not disabled. Until `Ronelmalata12` is recognized as a member/linked identity of this Railway workspace, future deployments can pause in `NEEDS_APPROVAL` and must be approved in Railway. Account linking must be completed by the account owner; no paid upgrade or workspace invitation was made by the deployment agent.
