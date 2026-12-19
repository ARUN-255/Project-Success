# Automated Backups & Restore Guide

PostgreSQL backups use compressed custom format (`pg_dump -Fc`), verified with `pg_restore --list`, uploaded to the configured S3/R2 bucket under the `backups/` prefix, and rotated to keep the last **14 local dumps**.

## 1. Run a manual backup first

On the server as `deploy`:

```bash
cd ~/Project-Success
chmod +x scripts/backup-db.sh scripts/restore-db.sh scripts/test-restore.sh
./scripts/backup-db.sh
```

The script:
- Reads `DB_USER`, `DB_NAME`, `R2_BUCKET`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `STORAGE_REGION`, and `STORAGE_ENDPOINT` (or `R2_ACCOUNT_ID`) from `.env` without printing their values.
- Writes a timestamped `.dump` file to `$HOME/backups/postgres/` (`chmod 600`).
- Verifies the file is non-empty and `pg_restore --list` returns a valid TOC.
- Uploads the dump to `s3://<bucket>/backups/<filename>`.
- Deletes older local dumps beyond the newest 14 files.
- Exits non-zero on any failure.

Note: Ensure the AWS CLI (`aws`) is installed on the host (`sudo apt-get update && sudo apt-get install -y awscli`).

## 2. Install the nightly cron job (02:30 IST)

Only install the cron job **after** a manual `./scripts/backup-db.sh` run succeeds.

Check the server timezone or force IST inside cron. With `CRON_TZ=Asia/Kolkata` (or converting `02:30 IST` = `21:00 UTC`):

```cron
30 2 * * * TZ=Asia/Kolkata /bin/bash -lc 'cd /home/deploy/Project-Success && ./scripts/backup-db.sh >> /home/deploy/backup-db.log 2>&1'
```

If the server system clock is UTC and your `cron` daemon does not honor `CRON_TZ`, use `0 21 * * *` (21:00 UTC = 02:30 IST):

```cron
0 21 * * * /bin/bash -lc 'cd /home/deploy/Project-Success && ./scripts/backup-db.sh >> /home/deploy/backup-db.log 2>&1'
```

Install via `crontab -e`, then verify with `crontab -l`.

## 3. Manual S3 lifecycle policy (delete after 30 days)

In the AWS S3 console (or Cloudflare R2 lifecycle settings for your bucket):
1. Open the bucket configured in `R2_BUCKET`.
2. Go to **Management → Lifecycle rules → Create lifecycle rule**.
3. Rule name: `expire-postgres-backups-30d`.
4. Filter scope: **Limit the scope using one or more filters** → Prefix: `backups/`.
5. Action: **Expire current versions of objects** after **30 days**.
6. Save the rule.

## 4. Restore into a new empty database

Always test or recover into a **new, empty database** first and verify row counts before pointing any application at it.

```bash
cd ~/Project-Success

# Restore from a local dump file into a brand-new database named mybus_restore_test
CREATE_DB=1 ./scripts/restore-db.sh \
  "$HOME/backups/postgres/mybus_YYYY-MM-DD_HH-MM-SS.dump" \
  mybus_restore_test
```

`restore-db.sh`:
1. Validates the dump TOC with `pg_restore --list`.
2. Creates the target database if `CREATE_DB=1`.
3. Runs `pg_restore --no-owner --no-acl --exit-on-error`.
4. Prints exact row counts for every table in `public`.

To download an older dump from S3 first:

```bash
aws s3 cp "s3://<bucket>/backups/mybus_YYYY-MM-DD_HH-MM-SS.dump" /tmp/restore.dump
chmod 600 /tmp/restore.dump
CREATE_DB=1 ./scripts/restore-db.sh /tmp/restore.dump mybus_restore_test
```

When finished verifying, drop only the temporary verification database:

```bash
docker compose -f docker-compose.prod.yml exec postgres \
  dropdb -U mybus mybus_restore_test
rm -f /tmp/restore.dump
```

## 5. Local restore round-trip test

With Docker running locally (never touches production):

```bash
./scripts/test-restore.sh
```

Expected final output: `PASS: Backup and restore verified cleanly (college=2, student=3).`
