# syntax=docker/dockerfile:1
# Contexte de build : racine du dépôt (docker-compose.yml), pour embarquer les référentiels de docs/.
FROM maven:3.10.0-eclipse-temurin-27 AS build
WORKDIR /src/backend
COPY backend/pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp dependency:go-offline
COPY docs/rbac /src/docs/rbac
COPY docs/catalogue /src/docs/catalogue
COPY docs/tarification /src/docs/tarification
COPY backend/src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -DskipTests package \
 && cp target/walloo24-backend-*.jar /app.jar

FROM eclipse-temurin:21-jre
# Correctifs de shadow-utils publiés après la construction de l'image de base (CVE-2026-150246).
RUN apt-get update \
 && apt-get install -y --no-install-recommends --only-upgrade passwd login.defs \
 && rm -rf /var/lib/apt/lists/*
RUN useradd --system --uid 10001 walloo
USER walloo
COPY --from=build /app.jar /opt/walloo/app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/opt/walloo/app.jar"]
