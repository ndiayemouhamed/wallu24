# Version web de l'application mobile (react-native-web), servie par nginx (non root, port 8080).
# L'API est relayée sous /api : une seule origine, pas de CORS.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN EXPO_PUBLIC_API_URL=/api npx expo export --platform web --output-dir dist

FROM nginxinc/nginx-unprivileged:1.30-alpine
# Correctifs parus depuis la publication de l'image : paquets Alpine (openssl, brotli…) et nginx,
# pris dans le dépôt officiel nginx.org (clé vérifiée comme dans l'image officielle).
USER root
RUN set -eux; \
    KEY_SHA512="e09fa32f0a0eab2b879ccbbc4d0e4fb9751486eedda75e35fac65802cc9faa266425edf83e261137a2f4d16281ce2c1a5f4502930fe75154723da014214f0655"; \
    wget -qO /tmp/nginx_signing.rsa.pub https://nginx.org/keys/nginx_signing.rsa.pub; \
    echo "$KEY_SHA512 */tmp/nginx_signing.rsa.pub" | sha512sum -c -; \
    mv /tmp/nginx_signing.rsa.pub /etc/apk/keys/; \
    apk upgrade --no-cache -X "https://nginx.org/packages/alpine/v$(grep -oE '^[0-9]+\.[0-9]+' /etc/alpine-release)/main"; \
    rm /etc/apk/keys/nginx_signing.rsa.pub; \
    nginx -v
USER 101
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/securite.conf /etc/nginx/snippets/securite.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
