# ADR 0001 : stack technique du lot 1

Date : 29/11/2026. Statut : proposé. Révision 1 (29/11/2026) : Spring Boot 4.1 au lieu de Spring Boot 3, validé par le porteur du projet.

## Contexte
Le document d'architecture d'origine (août 2023) prévoit des microservices Spring, Java 11, Angular et Ionic. Le périmètre du lot 1 (IAM, organisation, catalogue, tarification, simulation Auto) ne justifie pas la complexité opérationnelle de microservices, et Java 11 est ancien pour un nouveau projet.

## Décision
- **Backend** : Java 21, Spring Boot 4.1 (4.1.1 au démarrage du projet), Spring MVC (pas de WebFlux, car l'accès aux données est bloquant), Spring Data JPA, Flyway, PostgreSQL 16.
- **Architecture** : monolithe modulaire. Un module par domaine, vérifié par Spring Modulith 2.1. Un schéma PostgreSQL par module, aucun accès croisé entre schémas.
- **Build** : Maven.
- **API** : contrat OpenAPI écrit avant l'implémentation, erreurs au format RFC 9457 (Problem Details) avec un code d'erreur stable.
- **Back office web** : React, TypeScript, Vite.
- **Mobile** : React Native avec Expo.
- **Local** : Docker Compose (PostgreSQL, backend, back office).

## Écarts par rapport au document d'origine
| Document d'origine | Choix | Raison |
|---|---|---|
| Java 11 | Java 21 | Version à jour avec support long terme |
| Spring Boot 3 (première version de cet ADR) | Spring Boot 4.1 | Spring Boot 3.5, dernière 3.x, n'a plus de correctifs open source depuis le 30/06/2026. 4.1 est maintenue jusqu'à juillet 2027 environ ; prévoir la montée en 4.2 |
| Microservices, Eureka, Config | Monolithe modulaire | Équipe et exploitation réduites au départ |
| Spring WebFlux | Spring MVC | Accès JDBC bloquant |
| Angular | React | Choix du projet |
| Ionic | React Native (Expo) | Choix du projet |
| Kafka, orchestrateur | Non repris dans ce lot | Pas de flux asynchrone ni de saga avant les contrats et paiements |

## Conséquences
- Les modules communiquent par interfaces Java publiques et par événements internes, ce qui permet d'extraire un service plus tard.
- Aucun appel direct entre tables de modules différents.
- Le choix React / React Native s'écarte du document d'architecture : à valider avec l'équipe qui maintiendra le code.
- Spring Boot 4 apporte Jackson 3 (packages `tools.jackson.*`, annotations inchangées en `com.fasterxml.jackson.annotation`), des starters par technologie (`spring-boot-starter-webmvc`, `spring-boot-starter-flyway`) et Testcontainers 2 (`org.testcontainers.postgresql`). Les exemples écrits pour Spring Boot 3 ne s'appliquent pas tels quels.
- Deux rôles PostgreSQL : un propriétaire, utilisé par Flyway seulement, et un rôle applicatif limité au DML. C'est ce qui permet d'interdire `UPDATE` et `DELETE` sur le journal d'audit.
