FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# better-sqlite3 và sharp có sẵn bản cho từng chip. Không có --ignore-scripts thì npm đòi biên dịch lại better-sqlite3.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# Bản build chỉ có JavaScript, nên dựng bằng chip của máy đang build dù image dành cho chip khác.
FROM --platform=$BUILDPLATFORM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5290 \
    DATA_DIR=/data SITE_DIR=/data/public/site OUTBOX_DIR=/outbox BACKUP_DIR=/backups \
    NPM_CONFIG_CACHE=/tmp/npm NPM_CONFIG_UPDATE_NOTIFIER=false
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
COPY --from=build /app/build ./build
USER 1000:1000
EXPOSE 5290
# exec để lệnh dừng tới thẳng Node.
CMD ["sh", "-c", "node scripts/migrate.ts && exec node server.ts"]
