# Version web de l'application mobile (react-native-web), servie par nginx (non root, port 8080).
# L'API est relayée sous /api : une seule origine, pas de CORS.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN EXPO_PUBLIC_API_URL=/api npx expo export --platform web --output-dir dist

FROM nginxinc/nginx-unprivileged:1.31-alpine
# Correctifs de sécurité Alpine (openssl, brotli…) parus depuis la publication de l'image.
USER root
RUN apk upgrade --no-cache
USER 101
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/securite.conf /etc/nginx/snippets/securite.conf
# Sentry : DSN, environnement et version donnés au démarrage (docker compose) ; vides = désactivé.
COPY docker/sentry.conf.template /etc/nginx/templates/sentry.conf.template
ENV SENTRY_DSN="" SENTRY_ENVIRONMENT="" SENTRY_RELEASE=""
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
