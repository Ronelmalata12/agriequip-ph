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
