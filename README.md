# Project-Success (College Bus Tracking System)

[![CI](https://github.com/ARUN-255/Project-Success/actions/workflows/ci.yml/badge.svg)](https://github.com/ARUN-255/Project-Success/actions/workflows/ci.yml)

Monorepo for the Bronzera Labs College Bus Tracking System.

## Prerequisites
- Java 17+
- Docker & `docker-compose`
- Node.js 18+

## 1. Environment Setup
Copy `.env.example` to `.env` and fill in your local values (including `POSTGRES_PASSWORD` and `REDIS_PASSWORD`):

    cp .env.example .env

## 2. Start Postgres & Redis
From the repo root (`Project-Success/`):

    sudo docker-compose up -d

- PostgreSQL 16 binds to `127.0.0.1:5433` (`mybus`)
- Redis 7 binds to `127.0.0.1:6379` (protected by `REDIS_PASSWORD` from `.env`)

## 3. Run the Backend

    cd Backend
    export JWT_SECRET=$(openssl rand -base64 48)
    SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run

- **Local profile (`local`):** When `spring.mail.username` is blank, 6-digit OTP codes are printed in the backend log as `[LOCAL OTP] <code>` (code only, never the email address). In production (`prod`), missing mail config returns HTTP `503`.
- **Swagger UI:** `http://localhost:8080/swagger-ui.html`

## Folder Map
- `Backend/` — Spring Boot 4 / Java 17 REST API + Flyway migrations
- `My Bus Tracker/` — Driver mobile app (React Native + TypeScript)
- `My College Bus/` — Student mobile app (React Native + TypeScript)
- `My Bus Admin/` — College transport admin web portal (React + Vite)
- `Bronzera Admin Control/` — Bronzera Labs super-admin portal (React + Vite)
