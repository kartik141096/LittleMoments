# Deploying Little Moments to production

One small server runs everything except media files, which live in AWS S3:

| Piece | Where | Notes |
|---|---|---|
| HTTPS, web app, `/api/*` routing | `web` container (Caddy) | Free Let's Encrypt certificate, renewed automatically |
| API and background worker | `api` container | Built from `infrastructure/docker/backend.Dockerfile` |
| Database | `postgres` container, `postgres-data` volume | Nightly backups to the server and S3 |
| Queues | `redis` container | Append-only file, so it survives restarts |
| Photos, videos, voice notes | AWS S3 bucket | Private; phones and browsers upload through signed URLs |

Files: `docker-compose.prod.yml`, `infrastructure/docker/web.Dockerfile`,
`infrastructure/docker/caddy/Caddyfile.prod`, `.env.production.example`, `scripts/deploy.sh`,
`scripts/backup-db.sh`.

> **Never run `docker compose down -v` or `docker volume prune` on the server.** Both delete the database.

---

## 1. One-time AWS setup

### 1.1 Fixed IP address
EC2 gives the instance a new public IP every time it stops and starts. To keep it fixed:
EC2 console → **Elastic IPs** → **Allocate** → **Associate** with the instance.
It's free while it's attached to a running instance.

### 1.2 Security group (inbound rules)
| Port | Source | Why |
|---|---|---|
| 80 TCP | 0.0.0.0/0 | Let's Encrypt checks and redirect to HTTPS |
| 443 TCP | 0.0.0.0/0 | The site |
| 443 UDP | 0.0.0.0/0 | Optional: HTTP/3 |
| 22 TCP | **My IP** only | SSH. Update it when your home IP changes. |

Don't open 5432 (Postgres) or 6379 (Redis). They're only reachable inside Docker.

### 1.3 S3 bucket for media
1. S3 → **Create bucket**, in the same region as the server (for example `us-east-1`).
   Keep **Block all public access** turned on.
2. Turn on **Bucket Versioning**, so a deleted or overwritten file can be recovered.
3. **Permissions → CORS** (lets the web app upload directly). Replace the domain:
   ```json
   [
     {
       "AllowedOrigins": ["https://yourname.duckdns.org"],
       "AllowedMethods": ["GET", "PUT", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```
4. Optional, to keep costs down: add a **Lifecycle rule** on prefix `backups/` that expires
   objects after 30 days, plus one that deletes noncurrent versions after 30 days.

### 1.4 Give the server access to the bucket (IAM role, recommended)
The server reaches S3 through an **IAM role attached to the instance**, so no access keys are
stored on it. Leave `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` empty in `.env.production`.

1. IAM → Roles → **Create role** → trusted entity **AWS service → EC2**.
2. Skip the managed policies, name it `littlemoments-ec2`, create it, then **Add permissions →
   Create inline policy → JSON** (replace `YOUR-BUCKET`):
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
         "Resource": "arn:aws:s3:::YOUR-BUCKET" },
       { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
         "Resource": "arn:aws:s3:::YOUR-BUCKET/*" }
     ]
   }
   ```
3. EC2 → the instance → **Actions → Security → Modify IAM role** → choose `littlemoments-ec2`.
4. **Let Docker containers reach the role.** Containers are one network hop further from the
   instance metadata service, so its hop limit must be 2:
   EC2 → the instance → **Actions → Instance settings → Modify instance metadata options** →
   IMDSv2 **Required**, **Metadata response hop limit: 2** → Save.
   If you skip this, the API's health check fails on storage and backups can't reach S3.

**Alternative:** create an IAM *user* with the same policy and an access key ("Application running
outside AWS"), then set **both** `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`. Access keys don't
expire, so rotate them now and then.

### 1.5 DuckDNS
At duckdns.org, set your subdomain's IP to the Elastic IP. With an Elastic IP it never
changes, so no updater script is needed.

---

## 2. One-time server setup (Ubuntu)

```bash
# Run docker without sudo (log out and back in afterwards)
sudo usermod -aG docker ubuntu

# The code must be a git clone so deploy.sh can pull updates
ls -a /opt/littlemoments | grep -x .git || echo "Not a git clone: re-clone the repo here"
sudo chown -R ubuntu:ubuntu /opt/littlemoments

# Settings and secrets
cd /opt/littlemoments
cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 32   # paste as POSTGRES_PASSWORD
openssl rand -hex 48   # paste as JWT_ACCESS_SECRET
nano .env.production   # fill in DOMAIN, ACME_EMAIL, S3_REGION, S3_BUCKET, BACKUP_S3_BUCKET
```

Check that the server has swap (`free -h`). Building the web app needs about 2 GB of memory in
total, and the server already has a `/swapfile`.

**Keep a copy of `.env.production` somewhere safe off the server, such as a password manager.**
Without `POSTGRES_PASSWORD` and `JWT_ACCESS_SECRET`, a restored backup is much harder to use.

---

## 3. Deploy (first time and every update)

```bash
bash /opt/littlemoments/scripts/deploy.sh
```

It backs up the database, pulls the code, builds, applies migrations, restarts, and checks
`https://DOMAIN/api/v1/health`. The first build takes 10 minutes or more.

Then open `https://yourname.duckdns.org`.

**Phone app:** build it with `EXPO_PUBLIC_API_URL=https://yourname.duckdns.org/api/v1`
(see `apps/mobile/README.md`).

---

## 4. Backups

Schedule the nightly database backup (2am server time):
```bash
( crontab -l 2>/dev/null; echo "0 2 * * * bash /opt/littlemoments/scripts/backup-db.sh >> /var/log/littlemoments-backup.log 2>&1" ) | crontab -
sudo touch /var/log/littlemoments-backup.log && sudo chown ubuntu /var/log/littlemoments-backup.log
```

What's protected:
- **Database:** 14 nightly dumps on the server, with each one also copied to `s3://BUCKET/backups/db/`.
- **Media:** stored in S3 (11 nines of durability), with versioning to undo deletions.
- **Server disk:** optional. Set up an EBS snapshot schedule in EC2 → Lifecycle Manager (daily, keep 7).

**Test a restore at least once**, before you rely on it. See the comment at the top of
`scripts/backup-db.sh`.

---

## 5. Day-to-day commands

```bash
cd /opt/littlemoments
C="docker compose -f docker-compose.prod.yml --env-file .env.production"
$C ps                        # what's running
$C logs -f --tail=100 api    # API logs
$C logs --tail=100 web       # Caddy / certificate logs
$C restart api               # restart the API
$C stop                      # stop everything (data is kept)
```

## 6. Troubleshooting

| Symptom | Likely cause |
|---|---|
| SSH times out | Your IP changed. Set the port 22 rule's source to **My IP**. |
| Site times out | Instance stopped, DuckDNS pointing to an old IP, or ports 80/443 not open |
| Certificate error / Caddy logs show ACME failures | DuckDNS doesn't point to this server yet, or port 80 is blocked |
| `/api/v1/health` returns 503 | Check `$C logs api`. Usually a wrong bucket name or region, the IAM role isn't attached, or the metadata hop limit is still 1 (step 1.4). |
| API exits at startup with "Invalid configuration" | A value in `.env.production` is missing or invalid. The log lists which. |
| Web build killed during `expo export` | Out of memory. Check the swap with `free -h`. |
