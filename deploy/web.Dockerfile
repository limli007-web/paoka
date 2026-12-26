# 網頁版：建置靜態檔，由 Caddy 提供。建置目錄是專案根目錄。
FROM node:22-slim AS build
WORKDIR /app
ENV CI=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app ./
RUN npx expo export --platform web --output-dir /dist

FROM caddy:2
COPY --from=build /dist /srv
COPY deploy/Caddyfile /etc/caddy/Caddyfile
