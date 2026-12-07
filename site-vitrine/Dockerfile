# Site vitrine : fichiers statiques servis par nginx (utilisateur non root, port 8080).
FROM nginxinc/nginx-unprivileged:1.30.8-alpine
# Correctifs de sécurité Alpine (openssl, brotli…) parus depuis la publication de l'image.
USER root
RUN apk upgrade --no-cache
USER 101
# Modèle : l'image remplace ${WALLOO_URL_APP} au démarrage (lien « Se connecter »).
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/securite.conf /etc/nginx/snippets/securite.conf
COPY index.html styles.css /usr/share/nginx/html/
COPY fonts /usr/share/nginx/html/fonts
COPY images /usr/share/nginx/html/images
COPY medias /usr/share/nginx/html/medias
ENV WALLOO_URL_APP=http://localhost:8082
EXPOSE 8080
