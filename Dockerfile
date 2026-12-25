# Greenleaf Bistro — single service (API + built frontend + Postgres)
# Stage 1: build the React frontend
FROM oven/bun:1 AS web-build
WORKDIR /app
COPY package.json bun.lock ./
COPY src ./src
COPY public ./public
COPY index.html vite.config.ts tsconfig.json ./
RUN bun install --frozen-lockfile && bun run build

# Stage 2: runtime — Bun API serving dist/
FROM oven/bun:1
WORKDIR /app
ENV NODE_ENV=production
COPY package.json bun.lock ./
COPY server/package.json server/bun.lock ./server/
RUN bun install --frozen-lockfile --cwd server && bun install --frozen-lockfile
COPY server ./server
COPY --from=web-build /app/dist ./dist
EXPOSE 4000
CMD ["sh", "-c", "bun server/src/db/migrate.ts && bun server/src/seed.ts && bun server/src/index.ts"]
