# Merko — uy serveri (Coolify) uchun
FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=1
RUN npm run build

FROM node:20-slim
WORKDIR /app
# curl — Coolify health check uchun (yangi versiya tayyor bo'lmaguncha eskisi ishlab turadi)
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 TZ=Asia/Tashkent
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Yashirin source map'lar (ochiq emas) — Merko IT agenti brauzer xatolarini aniq fayl/qatorga bog'laydi
COPY --from=build /app/.next/sourcemaps ./.next/sourcemaps
COPY --from=build /app/public ./public
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=40s --retries=5 CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
