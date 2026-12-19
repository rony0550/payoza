# ---------------------------------------------------------------------------
# Payoza production image
# Build:  docker build -t payoza \
#           --build-arg VITE_SUPABASE_URL=... \
#           --build-arg VITE_SUPABASE_ANON_KEY=... .
# Run:    docker run -p 3000:3000 --env-file .env payoza
# ---------------------------------------------------------------------------

# ---- Stage 1: build (client bundle + bundled server) ----
FROM oven/bun:1 AS builder
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .

# Vite inlines the browser Supabase config at build time, so it must be
# present while `vite build` runs.
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_ANON_KEY=""
ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY}

RUN bun run build

# ---- Stage 2: runtime ----
FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/server.js ./server.js
COPY --from=builder /app/dist ./dist

EXPOSE 3000
CMD ["node", "server.js"]
