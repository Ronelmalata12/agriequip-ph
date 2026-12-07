# Build the Vite frontend with the same Node major used by the SQLite backend.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig*.json ./
COPY public ./public
COPY src ./src
RUN npm run build

# The backend uses Node built-ins; frontend build tools stay out of this image.
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    COOKIE_SECURE=true \
    DATABASE_PATH=/data/agriequip.sqlite
COPY package.json ./
COPY server ./server
COPY src/data/equipment.ts ./src/data/equipment.ts
COPY --from=build /app/dist ./dist
RUN mkdir -p /data
# Railway provides PORT. Attach a persistent Railway volume at /data.
CMD ["node", "server/index.mjs", "--production"]
