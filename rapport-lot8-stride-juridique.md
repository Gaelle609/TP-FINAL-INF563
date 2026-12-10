# LOT 8 — Analyse de sécurité, STRIDE et conformité juridique

## 1. Périmètre
Application : BendSkin Go
Architecture : application Next.js, API REST, MongoDB, authentification JWT et paiement Mobile Money simulé.
Analyses : ESLint, Semgrep, npm audit, tests API, fuzzing et OWASP ZAP.

## 2. Analyse STRIDE

| Menace | Risque | Constat et preuve |
|---|---|---|
| Spoofing | Usurpation d'identité | Secret JWT faible et absence d'expiration. Tests API JWT en échec. |
| Tampering | Modification non autorisée | Contrôle d'accès insuffisant sur la lecture des courses. |
| Repudiation | Contestation d'opérations | Journal applicatif conservé en mémoire ; traçabilité durable non démontrée. |
| Information Disclosure | Divulgation de données | Mot de passe en clair et téléphone complet dans les journaux ; accès indu aux courses d'autres utilisateurs. |
| Denial of Service | Indisponibilité | Résultats de performance préoccupants au Lot 7 ; absence de preuve d'une attaque DoS réussie. |
| Elevation of Privilege | Élévation de privilèges | Validation des rôles JWT à renforcer ; exploitation non démontrée par les tests réalisés. |

## 3. Résultats des analyses techniques

### ESLint
- 41 erreurs relevées.
- Ces erreurs signalent des problèmes de qualité et de robustesse ; elles ne constituent pas toutes des vulnérabilités.

### Semgrep
- 5 alertes :
  - fichier .env.local contenant des informations sensibles ;
  - deux références GitHub Actions non épinglées sur des SHA ;
  - Dockerfile sans utilisateur non privilégié ;
  - alerte sur reset-demo.mjs considérée comme faux positif potentiel à vérifier.

### npm audit
- 15 vulnérabilités au total : 10 modérées, 1 élevée et 4 critiques.
- En production : 3 vulnérabilités, dont 1 modérée, 1 élevée et 1 critique.
- Les corrections automatiques proposées impliquent des mises à niveau majeures potentiellement incompatibles. Aucun correctif forcé n'a été appliqué.

### Tests API et fuzzing
- 24 tests d'injection et de validation fuzz réussis.
- 2 tests de protection de la route du journal réussis.
- Des tests ont confirmé l'accès indu à des courses par des utilisateurs non autorisés.
- Les tests JWT ont révélé un secret faible et l'absence d'expiration.
- Le test de confidentialité a révélé la présence du mot de passe en clair dans le journal.
- Un jeton malformé est rejeté avec une réponse 401.

### OWASP ZAP
- Version : 2.17.0.
- Cible : http://localhost:3001.
- 49 URL découvertes.
- 0 alerte élevée.
- 2 alertes moyennes :
  - Content Security Policy (CSP) Header Not Set ;
  - Missing Anti-clickjacking Header.
- 2 alertes faibles :
  - X-Powered-By Header Information Disclosure ;
  - X-Content-Type-Options Header Missing.
- Scan Spider et analyse passive uniquement ; aucun scan actif réalisé.

## 4. Analyse de la loi camerounaise n°2024/017 du 23 décembre 2024

Références pertinentes :
- Article 2 : champ d'application de la loi.
- Article 9 : consentement et exceptions prévues par la loi.
- Article 10 : licéité et loyauté du traitement.
- Article 11 : finalités déterminées, explicites et légitimes.
- Article 13 : durée de conservation limitée à la période nécessaire.
- Article 14 : information claire et transparente.
- Article 15 : confidentialité et protection des données.
- Article 21 : informations à fournir aux personnes concernées.
- Article 22 : notification des violations de données.
- Articles 24 et 25 : confidentialité, mesures techniques et organisationnelles et prévention des accès non autorisés.
- Article 27 : sécurité, disponibilité et vérification a posteriori des accès et opérations.
- Article 29 : registre des activités de traitement.
- Articles 37 à 43 : droits des personnes concernées, notamment effacement, accès, rectification et portabilité.

## 5. Écarts et risques constatés

1. Le mot de passe est journalisé en clair : risque majeur de confidentialité.
2. Un utilisateur peut accéder à des courses qui ne lui appartiennent pas : défaut de contrôle d'accès.
3. Le secret JWT est faible et les jetons ne comportent pas d'expiration.
4. La journalisation ne démontre pas une traçabilité durable et vérifiable des accès.
5. La présence d'un téléphone complet dans les journaux expose des données personnelles.
6. La politique d'information, les finalités et les durées de conservation ne sont pas documentées dans les éléments examinés.
7. Le registre des traitements, les sauvegardes et les procédures de gestion des violations restent à vérifier.
8. Les alertes ZAP relatives aux en-têtes HTTP indiquent un durcissement de sécurité nécessaire.

## 6. Recommandations

- Ne jamais journaliser les mots de passe ou les secrets.
- Masquer les numéros de téléphone et limiter les données inscrites dans les journaux.
- Appliquer un contrôle d'autorisation à chaque lecture de course.
- Utiliser un secret JWT fort, externe au code, et définir une expiration.
- Valider strictement les rôles et les permissions.
- Configurer les en-têtes CSP, anti-clickjacking et nosniff ; supprimer X-Powered-By.
- Définir des durées de conservation et une politique d'effacement.
- Documenter les traitements, les destinataires, les mesures de sécurité et les procédures de notification.
- Vérifier les dépendances vulnérables et planifier les mises à niveau compatibles.

## 7. Conclusion

Les analyses révèlent des faiblesses importantes concernant la confidentialité,
l'authentification et le contrôle d'accès. Les tests d'injection réalisés sont
encourageants, mais ne suffisent pas à démontrer la sécurité globale de
l'application.

La conformité à la loi n°2024/017 n'est pas démontrée à ce stade.
Une vérification organisationnelle, documentaire et juridique complémentaire
est nécessaire. Les résultats présentés correspondent au périmètre des tests
effectivement réalisés.

## 8. Source officielle

Présidence de la République du Cameroun :
https://www.prc.cm/files/2b/9f/21/1055fa3c2251b4c4248fd301f584daaf.pdf

Rapports techniques :
- rapport-eslint.json
- rapport-semgrep.json
- rapport-npm-audit.json
- rapport-zap.html
- rapport-zap-synthese.txt
