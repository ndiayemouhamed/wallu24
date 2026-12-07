# Site vitrine : fichiers statiques servis par nginx (utilisateur non root, port 8080).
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
# Modèle : l'image remplace ${WALLOO_URL_APP} au démarrage (lien « Se connecter »).
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/securite.conf /etc/nginx/snippets/securite.conf
COPY index.html styles.css /usr/share/nginx/html/
COPY fonts /usr/share/nginx/html/fonts
COPY images /usr/share/nginx/html/images
COPY medias /usr/share/nginx/html/medias
ENV WALLOO_URL_APP=http://localhost:8082
EXPOSE 8080
