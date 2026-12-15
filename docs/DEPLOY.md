# Deploying Little Moments (India, lowest cost, no domain)

This guide is for a first deployment by someone new to AWS. Follow it top to bottom.
Each step says **where** to click and **what success looks like**. It takes about 2–3 hours.

---

## The plan in one picture

```
 Your phone / browser
        │  https://<static IP>   (free Let's Encrypt certificate for the IP, no domain needed)
        ▼
 ┌────────────────────── Amazon Lightsail, Mumbai: 1 GB server ──────────────────────┐
 │  Caddy (HTTPS + web app) ──▶ API + worker ──▶ PostgreSQL (all text data)         │
 │                                         └──▶ Redis (background job queue)        │
 └─────────────────────────────────────────────┬──────────────────────────────────────┘
                                               │ private, signed links only
                                               ▼
                       Amazon S3, Mumbai: photos, videos, voice notes + DB backups
```

- **Server:** one Lightsail "1 GB" server in Mumbai (`ap-south-1`) runs everything except
  media files.
- **Media:** photos, videos and voice notes go straight from the phone to a **private** S3 bucket.
  The server hands out short-lived signed links, and nobody can browse the bucket.
- **Builds happen on your Mac.** The server is too small to build the app, so
  `scripts/release.sh` builds it on your Mac and copies the result over.

### What it costs (approximate)

| Item | USD / month |
|---|---|
| Lightsail 1 GB Linux, including public IPv4, static IP, 40 GB SSD and 1 TB transfer in Mumbai | 7.00 |
| Lightsail automatic snapshots (last 7 days) | ~0.50–1.00 |
| S3 storage in Mumbai, for ~20 GB of media plus backups | ~0.50–1.00 |
| **Total before tax** | **~8–9** |

- **In rupees:** about **₹850–1,000 a month**. AWS India bills Indian accounts in INR and adds 18% GST.
- **Exchange rate:** varies, so check the AWS Billing page after the first month.
- **Free offers:** new AWS accounts usually get free credits, and Lightsail sometimes runs a
  free-months offer. Check the Lightsail pricing page.
- **Why not the cheaper plans?**
  - The 512 MB plan (US$5) is too small for the database, API and image processing together.
  - EC2 costs more for the same size, because the IP address (~US$3.65 a month), the disk and
    the server are all billed separately.

### How your data is kept safe

| Risk | Protection |
|---|---|
| Someone intercepts your connection | HTTPS everywhere, and S3 rejects any non-HTTPS request (bucket policy) |
| Someone guesses a photo link | The bucket is private, with Block Public Access on. Links are signed and expire after 15 minutes. |
| A photo is deleted or overwritten by mistake | S3 **versioning** keeps old versions for 90 days |
| The server's key leaks | That key can't delete backups or old versions, and can't change bucket settings |
| The database is corrupted or deleted | Nightly backups: 7 on the server, 30 daily + 12 monthly in S3 |
| The whole server dies | Daily Lightsail snapshots (last 7), plus the S3 backups |
| Losing the AWS account itself | MFA on root, and upgrading from the Free plan before it expires. Optional: a weekly copy of everything to your Mac (`scripts/backup-to-mac.sh`), currently not used |
| Someone breaks into the server | SSH with a key only and open only to your IP, automatic security updates, and the database is never exposed to the internet |
| A surprise bill | An AWS budget alert emails you |
| Someone takes over your AWS account | MFA on the root user |

---

## Step 1: Protect your AWS account (10 min)

1. **Turn on MFA for the root user.** Sign in as root → top-right account name →
   **Security credentials** → **Assign MFA device** → Authenticator app (Google Authenticator,
   Microsoft Authenticator or similar).
2. **Set up a budget alert.** Search for **Budgets** → **Create budget** → *Use a template* →
   **Monthly cost budget** → amount **12 USD** → your email → Create. AWS emails you if the
   month's spending heads past it.

✅ **Done when:** "MFA: assigned" shows on the root user, and the budget is listed.

## Step 2: Remove the old EC2 server (5 min)

The EC2 server `littleMoments` has no data on it and costs more than Lightsail. Remove it so
you aren't billed for both.

1. **EC2** console → choose the region that server is in (top-right).
2. **Instances** → tick `littleMoments` → **Instance state → Terminate** → confirm.
3. **Elastic IPs** (left menu): if any are listed, **Actions → Release**. Unused ones cost money.
4. **Volumes** (left menu): delete any volume with the state *available*.

✅ **Done when:** the instance shows *Terminated*, and there are no Elastic IPs or available volumes left.

## Step 3: Create the Lightsail server in Mumbai (10 min)

1. Open **Lightsail** (search "Lightsail" in the AWS console) → **Create instance**.
2. **Location:** **Mumbai (ap-south-1)**, zone A.
3. **Platform:** Linux/Unix → **OS Only** → **Ubuntu 24.04 LTS** (or the newest *LTS* listed).
4. **SSH key pair:** **Change SSH key pair → Create new** → name it `littlemoments` → **Download**.
   On your Mac, move the downloaded file into place:
   ```bash
   mkdir -p ~/.ssh && mv ~/Downloads/littlemoments*.pem ~/.ssh/littlemoments-lightsail.pem
   chmod 400 ~/.ssh/littlemoments-lightsail.pem
   ```
5. **Plan:** "Dual-stack", **US$7 / 1 GB RAM / 2 vCPU / 40 GB SSD**.
6. **Name:** `littlemoments` → **Create instance**.

✅ **Done when:** the instance shows **Running** after 1–2 minutes.

## Step 4: Static IP, firewall and snapshots (10 min)

1. **Static IP:** Lightsail → **Networking** → **Create static IP** → Mumbai → attach to
   `littlemoments` → Create. Write the IP down. This is your app's address, for example
   `13.234.x.x`. It's free while attached and never changes.
2. **Firewall:** instance → **Networking** tab → *IPv4 Firewall*:
   - Edit **SSH (22)** → tick **Restrict to IP address** → enter your current IP
     (Google "what is my ip") → also tick **Allow Lightsail browser SSH** → Save.
   - **HTTP (80)** should already be there. Leave it, because Let's Encrypt needs it.
   - **Add rule → HTTPS (443)**, for any IP → Save.
   - Do the same in the *IPv6 Firewall* section, or delete its SSH rule.
3. **Automatic snapshots:** instance → **Snapshots** tab → **Automatic snapshots: On** → time
   **21:30 UTC** (03:00 IST). Lightsail keeps the last 7.

✅ **Done when:** the static IP shows as attached, the firewall lists 22 (your IP only), 80 and
443, and automatic snapshots are on.

> If SSH stops working one day with "Operation timed out", your home IP has changed. Repeat step 4.2.

## Step 5: Create the private S3 bucket for media (15 min)

1. Open **S3**. Switch the region (top-right) to **Asia Pacific (Mumbai) ap-south-1** → **Create bucket**.
   - **Name:** something unique, such as `littlemoments-media-<random-numbers>`. Write it down.
   - **Block all public access:** leave it **ON**.
   - **Bucket Versioning:** **Enable**.
   - **Default encryption:** leave as SSE-S3. Files are encrypted at rest.
   - → **Create bucket**.
2. Open the bucket → **Permissions** tab:
   - **Bucket policy → Edit:** paste
     [`infrastructure/aws/bucket-policy.json`](../infrastructure/aws/bucket-policy.json),
     replace `YOUR-BUCKET` (twice) with your bucket name → Save. This rejects non-HTTPS access.
   - **CORS → Edit:** paste [`infrastructure/aws/bucket-cors.json`](../infrastructure/aws/bucket-cors.json),
     replace `YOUR-STATIC-IP` with your static IP → Save. This lets the web app upload.
3. **Management** tab → **Create lifecycle rule** three times:

   | Rule name | Scope (prefix) | Action |
   |---|---|---|
   | `db-backups-daily-30d` | `backups/db/daily/` | Expire current versions after **30** days |
   | `db-backups-monthly-1y` | `backups/db/monthly/` | Expire current versions after **365** days |
   | `old-versions-90d` | whole bucket (tick the acknowledgement) | Permanently delete noncurrent versions after **90** days; delete expired delete markers; delete incomplete multipart uploads after **7** days |

✅ **Done when:** the bucket shows "Bucket and objects not public", versioning is Enabled, and the bucket has 1 policy, 1 CORS rule and 3 lifecycle rules.

## Step 6: Two access keys, each with only the permissions it needs (10 min)

Lightsail servers can't use AWS roles, so the server uses an access key. That key is limited:
it can add and remove app files, but it can't delete backups or old versions, and it can't
change the bucket.

1. **IAM** → **Users** → **Create user** `littlemoments-server`. Leave console access unticked → Next →
   *Attach policies directly* → don't tick anything → Create.
   Open the user → **Add permissions → Create inline policy → JSON** → paste
   [`infrastructure/aws/iam-server-policy.json`](../infrastructure/aws/iam-server-policy.json)
   with `YOUR-BUCKET` replaced (3 times) → name it `littlemoments-s3` → Create.
   → **Security credentials → Create access key** → *Application running outside AWS* → Create.
   **Copy both values into your password manager now**, because the secret is shown only once.
2. *(Optional, only if you want the weekly copy on your Mac)* Repeat for user `littlemoments-mac-backup`, using
   [`infrastructure/aws/iam-mac-backup-policy.json`](../infrastructure/aws/iam-mac-backup-policy.json).
   It's read-only and used only for the weekly copy to your Mac.

✅ **Done when:** `littlemoments-server` exists with one inline policy and one access key, and both values are in your password manager.

> **Never** paste these keys into chat, email, Slack or a git commit.

## Step 7: Prepare the server and your Mac (20 min)

**On your Mac**, in the project folder:
```bash
cp .env.release.example .env.release
open -e .env.release      # fill in SERVER_IP and SSH_KEY (the BACKUP_* values are optional)
```

**Prepare the server.** This command runs on your Mac and sends the setup script over SSH:
```bash
ssh -i ~/.ssh/littlemoments-lightsail.pem ubuntu@<STATIC_IP> 'sudo bash -s' < scripts/server/setup-server.sh
```
The first time, type `yes` when asked about the server's fingerprint. The script:
- sets the time zone to India
- turns on automatic security updates
- adds 2 GB of swap
- switches SSH to keys only
- installs Docker
- schedules the 02:00 IST database backup

✅ **Done when:** it ends with `Done. Docker …, swap 2G.`

**Copy the app over without starting it** (the first build takes 15–30 minutes):
```bash
bash scripts/release.sh --no-deploy
```

**Create the server's settings file.** Log in to the server:
```bash
ssh -i ~/.ssh/littlemoments-lightsail.pem ubuntu@<STATIC_IP>
cd /opt/littlemoments
cp .env.production.example .env.production && chmod 600 .env.production
openssl rand -hex 32     # copy the output → POSTGRES_PASSWORD
openssl rand -hex 48     # copy the output → JWT_ACCESS_SECRET
nano .env.production     # fill in PUBLIC_IP, the two secrets, S3_BUCKET and the littlemoments-server keys
```
In nano, save with **Ctrl+O, Enter**, and exit with **Ctrl+X**. Then save a copy of the whole file in
your password manager. Without it, restoring a backup is much harder.

## Step 8: Go live

From your Mac:
```bash
bash scripts/release.sh
```

✅ **Done when:** it prints `https://<STATIC_IP> is up and healthy.` Open `https://<STATIC_IP>`
in your browser. There should be a padlock and no warning. Create your account.

**Check the backups work.** On the server:
```bash
bash /opt/littlemoments/scripts/backup-db.sh
```
It should print `Saved …` and `Copied to s3://…/backups/db/daily/`.

## Step 9: One-time restore drill (plus an optional weekly copy)

- **Optional, every week, on your Mac:** `bash scripts/backup-to-mac.sh` downloads any new photos,
  videos and database backups to `~/LittleMomentsBackup`. It needs the read-only
  `littlemoments-mac-backup` key from step 6. Not used for now.
- **Once, before you rely on the app, do a restore drill:** upload a test photo, run
  `backup-db.sh`, then restore that dump. The restore command is at the top of
  [`scripts/server/backup-db.sh`](../scripts/server/backup-db.sh). Check the photo is still there.
  A backup you haven't restored isn't proven yet.

---

## Everyday tasks

| I want to… | Run |
|---|---|
| Release a new version | On the Mac: `bash scripts/release.sh` (it backs up the DB first) |
| Publish a new Android build on the website | On the Mac: `bash scripts/publish-apk.sh` (uploads the newest Expo build to `https://<STATIC_IP>/downloads/little-moments.apk`) |
| Copy everything to my Mac (optional) | On the Mac: `bash scripts/backup-to-mac.sh` |
| Log in to the server | `ssh -i ~/.ssh/littlemoments-lightsail.pem ubuntu@<STATIC_IP>` |

On the server, first run `cd /opt/littlemoments && C="docker compose -f docker-compose.prod.yml --env-file .env.production"`. Then:

| I want to… | Run |
|---|---|
| See what's running | `$C ps` |
| See API logs | `$C logs -f --tail=100 api` |
| See HTTPS / certificate logs | `$C logs --tail=100 web` |
| Restart the app | `$C restart api` |
| Stop everything (data is kept) | `$C stop` |

> ⚠️ **Never run** `docker compose down -v`, `docker volume rm` or `docker volume prune` on the
> server. They delete the database.

## Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `ssh: … Operation timed out` | Your home IP changed. Update the SSH rule (step 4.2). |
| `Permission denied (publickey)` | Wrong key file, or its permissions: `chmod 400 ~/.ssh/littlemoments-lightsail.pem` |
| Browser shows a certificate warning | Caddy couldn't get the IP certificate. Run `$C logs web`. Usually port 80 or 443 is missing from the Lightsail firewall, or `PUBLIC_IP` is wrong. |
| `/api/v1/health` returns 503 | Usually S3: wrong bucket name, region or keys in `.env.production`. Check `$C logs api`. |
| API restarts with "Invalid configuration" | A value in `.env.production` is missing or wrong. The log names it. |
| Photos won't upload from the browser | The bucket's CORS rule must contain exactly `https://<STATIC_IP>` |
| Build on the Mac fails with "Cannot connect to the Docker daemon" | Start Docker Desktop |

## Using the phone app

Build the phone app with `EXPO_PUBLIC_API_URL=https://<STATIC_IP>/api/v1`
(see `apps/mobile/README.md`). The browser version needs nothing extra.

## If you add a domain later

Set the domain's DNS to the static IP. In `infrastructure/docker/caddy/Caddyfile.prod`, change the
site address to the domain and remove the `tls { … }` block. In `docker-compose.prod.yml`, set the API's
`CORS_ORIGINS` to `https://<domain>`. Add the domain to the bucket's CORS rule, then run `release.sh`.
No data moves.
