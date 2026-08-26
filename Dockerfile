FROM node:22-alpine AS base

# ── Dependencies ──────────────────────────────────────────────────────────────
FROM base AS deps
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app

# npm and package-lock.json are the single reproducible package contract.
COPY package.json package-lock.json ./
RUN npm ci

# ── Build ─────────────────────────────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma client without contacting a database.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build npx prisma generate

# Build Next.js (uses standalone output defined in next.config.ts)
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    JWT_SECRET=build-only-secret-with-at-least-32-bytes \
    APP_PUBLIC_ORIGIN=https://portfolio.example \
    ALLOW_REGISTRATION=false \
    npm run build

# ── Production ────────────────────────────────────────────────────────────────
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=7505
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Install prisma globally to use in entrypoint (matching project version)
RUN npm install -g prisma@7.8.0

# Copy standalone build output
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.runtime.config.mjs ./prisma.runtime.config.mjs

# Dependencies for runner
RUN apk add --no-cache su-exec postgresql17-client

# Create and setup entrypoint
COPY entrypoint.sh ./
COPY scripts/db-backup.sh scripts/db-restore-smoke.sh ./scripts/
RUN chmod +x entrypoint.sh scripts/db-backup.sh scripts/db-restore-smoke.sh

EXPOSE 7505

# Run as root for the migration entrypoint, then su-exec to nextjs.
ENTRYPOINT ["./entrypoint.sh"]
