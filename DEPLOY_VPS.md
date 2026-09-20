# CodeMarket production deployment on an OVHcloud VPS

This runbook prepares the repository for Docker Compose deployment. It does not
connect to a VPS, change DNS, stop Render/Clever Cloud, or mutate the current
production database.

## 1. Audited architecture

The repository is a monorepo with independent npm applications:

- `codemarket-backend`: NestJS, Prisma and MySQL; Node 22-compatible.
- `codemarket-frontend`: Next.js 15, React 19 and Socket.IO client.
- `codemarket-zalo-miniapp`: Vite/Zalo Mini App, deployed through Zalo CLI rather than as a VPS service.

The backend listens on port `3001` and has liveness/readiness endpoints at
`/api/health/live` and `/api/health/ready`. The frontend listens on `3000`.
Socket.IO uses the `/chat` namespace and the standard `/socket.io/` transport
path. The backend starts durable workers in-process: user email delivery, admin
notification delivery, shop activity fanout, R2 cleanup and seller transaction
release. The Compose file intentionally runs one backend replica so these
process-local workers do not multiply database pressure.

Redis is not used by the repository and is not included. Uploaded images,
product files, chat images and dispute attachments use the Cloudflare R2 driver
in production; no application upload volume is created.

## 2. Files

- `codemarket-backend/Dockerfile.production`: multi-stage NestJS/Prisma image.
- `codemarket-frontend/Dockerfile.production`: multi-stage Next.js standalone image.
- `codemarket-backend/.dockerignore` and `codemarket-frontend/.dockerignore`.
- `production/docker-compose.yml`: MySQL, migration job, backend, frontend and Nginx.
- `production/nginx/default.conf`: frontend/API/WebSocket reverse proxy.
- `production/nginx/tls.conf.example`: reviewed Origin CA TLS server template;
  certificates remain outside Git.
- `production/.env.production.example`: names-only production configuration template.
- `production/.gitignore`: protects VPS env files, TLS material and database dumps.

The frontend uses Next.js `output: "standalone"`. Its `NEXT_PUBLIC_*` values
are build-time values and must be supplied when `docker compose build` runs.
Backend values are runtime values supplied through `env_file`; secrets are not
copied into either image.

## 3. Network and ports

| Component | Container port | Host-published port | Network |
|---|---:|---:|---|
| Nginx | 80 | 80 | edge + internal |
| Frontend | 3000 | none | internal |
| Backend | 3001 | none | internal + egress |
| MySQL | 3306 | none | internal |

The base configuration publishes HTTP port 80 only because no origin
certificate belongs in Git. Cloudflare should terminate public TLS and use
Full (strict) mode with a manually installed Cloudflare Origin CA certificate.
The backend also joins an unexposed egress bridge so provider calls such as
Google OAuth, R2, SMTP and PayOS can reach the Internet; the database remains
on the isolated internal network and no backend port is published to the host.
Before production cutover, copy `production/nginx/tls.conf.example` to
`production/nginx/tls.conf`, mount it and the certificate directory read-only,
and publish `443:443`.

Nginx routes `phodev.xyz` and `www.phodev.xyz` to Next.js and
`api.phodev.xyz` to NestJS. It forwards `Host`, `X-Real-IP`,
`X-Forwarded-For` and `X-Forwarded-Proto`, and supports Socket.IO upgrade
headers and long-lived connections.

## 4. VPS preparation

Run these steps as an administrative user on the VPS. Keep the repository at
`/opt/codemarket/repo` and deployment files at
`/opt/codemarket/repo/production` so the relative Compose build contexts remain
valid.

```bash
sudo apt update
sudo apt install -y ca-certificates curl git openssh-client rsync
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"
sudo mkdir -p /opt/codemarket/backups /opt/codemarket/repo
sudo chown -R "$USER":"$USER" /opt/codemarket
```

Log out and back in after the Docker group change. Do not configure host swap
from this repository; monitor memory first and add swap using the VPS provider
procedure only if operations require it.

## 5. Production environment

```bash
cd /opt/codemarket/repo/production
cp .env.production.example .env.production
chmod 600 .env.production
${EDITOR:-vi} .env.production
```

Required values include:

- `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`.
- `DATABASE_URL` pointing to the Docker hostname `mysql`, with a URL-encoded password.
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `COOKIE_DOMAIN`.
- `FRONTEND_URL`, `BACKEND_URL`, `ALLOWED_ORIGINS` and `CORS_ORIGIN`.
- PayOS credentials and production return/cancel/webhook URLs.
- R2 account, endpoint, bucket, access key, secret key and public image URL.
- SMTP host, user, password and sender.
- All required `NEXT_PUBLIC_*` values, including `https://api.phodev.xyz/api` and `https://phodev.xyz`.

Keep optional OpenAI, Messenger, Google and Zalo-related values empty or
disabled unless those integrations are deliberately enabled. Never put a
server secret in a `NEXT_PUBLIC_*` variable.

## 6. Build and first start

Validate interpolation before starting anything:

```bash
cd /opt/codemarket/repo/production
docker compose --env-file .env.production -f docker-compose.yml config
docker compose --env-file .env.production -f docker-compose.yml build --pull
```

Start MySQL and wait for its health check:

```bash
docker compose --env-file .env.production -f docker-compose.yml up -d mysql
docker compose --env-file .env.production -f docker-compose.yml ps
```

Run migrations using the dedicated one-shot image. This uses `prisma migrate
deploy`; it never uses `migrate dev`, `db push` or `migrate reset`:

```bash
docker compose --env-file .env.production -f docker-compose.yml run --rm backend-migrate
```

Start application services after the migration succeeds:

```bash
docker compose --env-file .env.production -f docker-compose.yml up -d --no-deps backend frontend nginx
docker compose --env-file .env.production -f docker-compose.yml ps
```

The backend and frontend run as the unprivileged `node` user. Containers use
`restart: unless-stopped`; the migration job is intentionally one-shot.

## 7. Health checks and smoke tests

Run from the VPS first:

```bash
curl -fsS -H 'Host: api.phodev.xyz' http://127.0.0.1/api/health/live
curl -fsS -H 'Host: api.phodev.xyz' http://127.0.0.1/api/health/ready
docker compose --env-file .env.production -f docker-compose.yml logs --tail=200 backend frontend nginx mysql
```

Then validate through Cloudflare hostnames:

```bash
curl -fsS https://phodev.xyz/
curl -fsS https://api.phodev.xyz/api/health/live
```

Before switching PayOS webhook DNS, test authentication, R2 image/file upload,
SMTP delivery, Socket.IO chat, Messenger webhook verification, payment status
polling and one controlled PayOS sandbox/low-risk payment.

## 8. Database migration from the current external production MySQL

This repository does not perform this migration automatically. Keep the current
Render/Clever Cloud database untouched until the VPS is validated.

### Source backup

During an approved maintenance/read-only window on the current provider:

```bash
mysqldump --single-transaction --routines --triggers --hex-blob \
  --default-character-set=utf8mb4 \
  --set-gtid-purged=OFF \
  -h <source-host> -P <source-port> -u <source-user> -p \
  <source-database> > codemarket-source.sql
sha256sum codemarket-source.sql
```

Transfer the dump over an authenticated channel, verify its checksum, and keep
the source dump offline with restricted permissions. Do not paste credentials
into shell history or this repository.

### Restore into the VPS MySQL container

```bash
cat codemarket-source.sql | \
  docker compose --env-file .env.production -f docker-compose.yml exec -T mysql \
  sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'
```

Validate `utf8mb4` charset/collation, row counts, critical payment/order tables,
the `_prisma_migrations` table and the read-only incident audit before starting
the backend. Run the migration job only for forward migrations that are pending.
Never edit historical migration files or reset the database.

### Final delta and rollback

For low downtime, keep the old service running, put checkout/payment writes in
an approved maintenance/read-only mode, capture the final delta or final dump,
restore it to the VPS, validate, then switch Cloudflare DNS. Keep the old
service available throughout observation. If validation fails, switch DNS back
to the old service; do not reverse financial rows manually. Database rollback
means restoring a verified backup/snapshot, not running down migrations.

## 9. Updates

```bash
cd /opt/codemarket/repo
git fetch --prune origin
git checkout main
git pull --ff-only

cd production
docker compose --env-file .env.production -f docker-compose.yml config
docker compose --env-file .env.production -f docker-compose.yml build --pull
docker compose --env-file .env.production -f docker-compose.yml up -d mysql
docker compose --env-file .env.production -f docker-compose.yml run --rm backend-migrate
docker compose --env-file .env.production -f docker-compose.yml up -d --no-deps backend frontend nginx
docker compose --env-file .env.production -f docker-compose.yml ps
```

Take a database backup before every migration or release that changes schema.
Do not run `docker compose down -v`; the named MySQL volume is the persistent
database and must survive application updates.

## 10. Backup, restore and disk checks

```bash
mkdir -p /opt/codemarket/backups
docker compose --env-file .env.production -f docker-compose.yml exec -T mysql \
  sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --hex-blob "$MYSQL_DATABASE"' \
  | gzip > "/opt/codemarket/backups/codemarket-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"

df -h / /var/lib/docker
docker system df
```

Restore only during an approved maintenance window after stopping application
writes and confirming the target backup checksum:

```bash
gunzip -c /opt/codemarket/backups/<backup>.sql.gz | \
  docker compose --env-file .env.production -f docker-compose.yml exec -T mysql \
  sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'
```

Clean unused images only after confirming the currently running image IDs:

```bash
docker image prune
```

Do not use `docker volume prune` on this host.

## 11. Security review

- Only Nginx is host-published; backend, frontend and MySQL use the internal Docker network.
- MySQL 3306, backend 3001 and frontend 3000 are not published.
- No host networking is used.
- Secrets are runtime env values and are not copied into images.
- Final application images use the unprivileged `node` user.
- Cloudflare should proxy DNS and use Full (strict) with an Origin CA certificate.
- Do not commit `.env.production`, certificates, private keys, dumps or backups.
- Keep Swagger/admin routes protected by the application auth model; do not expose debug tooling separately.
- Set `NODE_ENV=production`, review CORS origins and configure trusted proxy behavior only behind the intended Nginx/Cloudflare chain.
- Docker's default JSON log driver is not a long-term retention system; configure host-level rotation or a log collector before high traffic.
- The audited dependency install currently reports npm audit findings (including
  high/critical transitive issues) and deprecated packages. Do not run
  `npm audit fix --force` as part of deployment; schedule a lockfile-backed
  dependency upgrade and retest the application.

## 12. Manual VPS actions still required

1. Provision Ubuntu 26.04 LTS, Docker and firewall rules allowing only 80/443 and administrative SSH.
2. Clone the repository at `/opt/codemarket/repo`.
3. Create and protect `.env.production` from the example.
4. Install Cloudflare Origin CA certificate/key outside Git. Copy
   `nginx/tls.conf.example` to `nginx/tls.conf`, add these read-only mounts to
   the Nginx service, and publish `443:443` before cutover:

   ```yaml
   ports:
     - "80:80"
     - "443:443"
   volumes:
     - ./nginx/tls.conf:/etc/nginx/conf.d/tls.conf:ro
     - /etc/codemarket/tls:/etc/nginx/tls:ro
   ```

   Store the files as `/etc/codemarket/tls/origin.crt` and
   `/etc/codemarket/tls/origin.key`, with the key readable only by root.
5. Create a backup of the current external MySQL and perform the approved restore/cutover procedure.
6. Configure Cloudflare DNS, SSL mode, DNS TTL and PayOS webhook target.
7. Run smoke tests and keep the old deployment available through the observation window.

## 13. Deliberately unchanged

No production database was reset, migrated, repaired or deleted. No credentials
were rotated. No DNS, Render, Clever Cloud or VPS operation was performed. The
Zalo Mini App remains a separately deployed Zalo artifact. Redis was not added
because the audited repository does not use it.
