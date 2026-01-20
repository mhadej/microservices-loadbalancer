# Microservices Load Balancer & Failover Demo

## Problem

Jak system reaguje na awarię poszczególnych instancji backendu? Czy ruch jest automatycznie przekierowywany na zdrowe serwisy? Jak obserwować failover w metrykach?

## Rozwiązanie

System z trzema instancjami Flask API za load balancerem Traefik. Traefik robi health-checki co 2 sekundy i automatycznie wyłącza niedostępne instancje. Frontend umożliwia ręczne trigger'owanie scenariuszy Kill/Revive. Prometheus zbiera metryki, Grafana je wizualizuje.

## Stack

- **Traefik 2.x** – load balancer (port 80, dashboard 8080)
- **Flask** (3 instancje) – API (porty 5001-5003, endpoints: /api/data, /api/kill, /api/revive, /metrics)
- **Nginx** – frontend panel (port 3000)
- **Prometheus** – metryki (port 9090)
- **Grafana** – dashboardy (port 3001, admin/admin)
- **Docker Compose** – orkiestracja

## Uruchomienie

```bash
docker compose up --build -d
```

Dostęp:

- Frontend: http://localhost:3000
- Traefik: http://localhost:8080
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3001 (admin/admin)

## Użytkowanie

**Frontend (localhost:3000):**

- Karty pokazują status każdej instancji
- **Kill** – wyłącza instancję (503), Traefik wyłącza z puli
- **Revive** – przywraca instancję do puli
- **Test API / Stress Test** – generuje ruch, log pokazuje rozkład między instancje

**Grafana (localhost:3001):**

- Query `api_service_status` – wizualny status każdej instancji (1/0)
- Query `rate(api_requests_total[1m]) by (service)` – rozkład ruchu między instancje
- Query `rate(api_requests_total{status="503"}[1m])` – błędy podczas awarii

Klikaj Kill/Revive na froncie i obserwuj zmiany na dashboardzie Grafany.
