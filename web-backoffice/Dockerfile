# Construction puis service statique par nginx (utilisateur non root, port 8080).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.30.8-alpine
# Correctifs de sécurité Alpine (openssl, brotli…) parus depuis la publication de l'image.
USER root
RUN apk upgrade --no-cache
USER 101
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/securite.conf /etc/nginx/snippets/securite.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
