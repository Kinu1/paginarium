FROM node:24-bookworm-slim AS base-api
WORKDIR /app/api
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY api/package.json api/package-lock.json ./

FROM base-api AS dependencias-api
RUN npm ci --include=dev --no-fund

FROM dependencias-api AS compilacao-api
COPY api/prisma ./prisma
COPY api/prisma.config.ts api/tsconfig.json ./
COPY shared /app/shared
COPY api/src ./src
RUN npm run build

FROM dependencias-api AS migracoes
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client && rm -rf /var/lib/apt/lists/*
COPY api/prisma ./prisma
COPY api/prisma.config.ts ./
COPY infra/postgres-runtime*.sql /app/infra/
USER node
CMD ["npm", "run", "migrate"]

FROM base-api AS servidor
ENV NODE_ENV=production
RUN npm ci --omit=dev --no-fund
COPY --from=compilacao-api /app/api/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]

FROM node:24-bookworm-slim AS compilacao-web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --include=dev --no-fund
COPY web ./
COPY shared /app/shared
RUN npm run build

FROM servidor AS entrega
ENV SERVE_WEB=true
COPY --from=compilacao-web /app/web/dist ./public
