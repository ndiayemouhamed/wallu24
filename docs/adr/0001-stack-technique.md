# ADR 0001 : stack technique du lot 1

Date : 29/11/2026. Statut : proposé.

## Contexte
Le document d'architecture d'origine (août 2023) prévoit des microservices Spring, Java 11, Angular et Ionic. Le périmètre du lot 1 (IAM, organisation, catalogue, tarification, simulation Auto) ne justifie pas la complexité opérationnelle de microservices, et Java 11 est ancien pour un nouveau projet.

## Décision
- **Backend** : Java 21, Spring Boot 3, Spring MVC (pas de WebFlux, car l'accès aux données est bloquant), Spring Data JPA, Flyway, PostgreSQL.
- **Architecture** : monolithe modulaire. Un module par domaine, vérifié par Spring Modulith. Un schéma PostgreSQL par module, aucun accès croisé entre schémas.
- **Build** : Maven.
- **API** : contrat OpenAPI écrit avant l'implémentation, erreurs au format RFC 9457 (Problem Details) avec un code d'erreur stable.
- **Back office web** : React, TypeScript, Vite.
- **Mobile** : React Native avec Expo.
- **Local** : Docker Compose (PostgreSQL, backend, back office).

## Écarts par rapport au document d'origine
| Document d'origine | Choix | Raison |
|---|---|---|
| Java 11 | Java 21 | Version à jour avec support long terme |
| Microservices, Eureka, Config | Monolithe modulaire | Équipe et exploitation réduites au départ |
| Spring WebFlux | Spring MVC | Accès JDBC bloquant |
| Angular | React | Choix du projet |
| Ionic | React Native (Expo) | Choix du projet |
| Kafka, orchestrateur | Non repris dans ce lot | Pas de flux asynchrone ni de saga avant les contrats et paiements |

## Conséquences
- Les modules communiquent par interfaces Java publiques et par événements internes, ce qui permet d'extraire un service plus tard.
- Aucun appel direct entre tables de modules différents.
- Le choix React / React Native s'écarte du document d'architecture : à valider avec l'équipe qui maintiendra le code.
