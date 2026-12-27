FROM oven/bun:1.4.2 AS build

WORKDIR /app

# Copy workspace manifests and shared sources together.
COPY . .

RUN bun install --frozen-lockfile --filter @manuscript/backend

WORKDIR /app/backend

RUN DATABASE_URL="postgresql://superuser:superpassword@localhost:5432/manuscript_tea?schema=public" bun run prisma:generate

FROM oven/bun:1.4.2 AS production-dependencies

WORKDIR /app

COPY . .

RUN bun install --frozen-lockfile --production --filter @manuscript/backend

FROM oven/bun:1.4.2 AS runtime

WORKDIR /app

COPY --from=build /app/package.json /app/bun.lock /app/bunfig.toml ./
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/packages/contracts ./packages/contracts
COPY --from=build /app/backend ./backend

WORKDIR /app/backend

ENV NODE_ENV=production

USER bun

CMD ["bun", "src/index.ts"]
