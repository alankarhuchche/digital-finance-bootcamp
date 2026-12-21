# Deployment Runbook — Digital Finance Bootcamp on Cloud Run

**Honest caveat before you start**: this runbook was written without being
able to actually run `docker`, `mvn`, or `gcloud` in the environment that
produced it — none of those tools were available there. Every command below
is written carefully against documented syntax, but **this is the first real
test of the backend build and the deployment path**. If something errors,
copy the exact output back and it can be debugged from there — better to
find issues now than guess blindly in advance.

---

## 0. Prerequisites

- A GCP project, with billing enabled (Cloud Run, Artifact Registry, and
  Firestore all have free tiers generous enough that a low-traffic personal
  project should cost close to nothing — but billing must still be *enabled*
  to use them)
- `gcloud` CLI installed and authenticated (`gcloud auth login`)
- Docker installed and running locally
- The Gmail App Password from Phase 2C's contact form setup
  (`myaccount.google.com/apppasswords`)

Set these once, used throughout:

```bash
export PROJECT_ID="your-gcp-project-id"
export REGION="europe-west2"   # London — lowest latency from the UK; change if you'd rather pick another
export REPO_NAME="digital-finance-bootcamp"
export SERVICE_NAME="digital-finance-bootcamp"

gcloud config set project "$PROJECT_ID"
```

---

## 1. Enable the required APIs

```bash
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  firestore.googleapis.com \
  secretmanager.googleapis.com
```

---

## 2. Create the Firestore database

The visit counter needs a Firestore database in **Native mode** (not
Datastore mode — they're different products under one name). If this
project has never used Firestore before:

```bash
gcloud firestore databases create --location="$REGION" --type=firestore-native
```

If a database already exists for this project, this step is a no-op (you'll
get an error saying one already exists — that's fine, skip ahead).

---

## 3. Store the Gmail App Password in Secret Manager

Don't pass this as a plain environment variable — it's the one genuinely
sensitive credential in this whole app.

```bash
echo -n "your-16-character-app-password" | \
  gcloud secrets create mailer-password --data-file=-
```

If you ever need to rotate it later:

```bash
echo -n "your-new-app-password" | \
  gcloud secrets versions add mailer-password --data-file=-
```

---

## 3b. Store the Gemini API key in Secret Manager

If not already done, create the secret and add the key as the first version:

```bash
gcloud secrets create gemini-api-key --replication-policy="automatic"

printf "YOUR_GEMINI_API_KEY" | \
  gcloud secrets versions add gemini-api-key --data-file=-
```

To rotate the key later:

```bash
printf "NEW_GEMINI_API_KEY" | \
  gcloud secrets versions add gemini-api-key --data-file=-
```

The Cloud Run deploy command (step 7) references this as
`--set-secrets="GEMINI_API_KEY=gemini-api-key:latest"`.

**Important**: the Cloud Run service account also needs IAM permission to
read the secret (see step 8b below). Without this, `--set-secrets` will
fail at deploy time with a permission error, even if the secret exists.

---

## 3c. Put a ceiling on what the Gemini key can spend

The server limits chat questions itself (see the note under step 7), but it
counts in memory, so those limits are approximate. Only Google Cloud can stop
the spending. These steps were checked against Google's documentation on
21 December 2026.

**A spend cap stops Gemini calls.** In the console, open **Billing > Budgets &
alerts** for the billing account and create a budget:

1. Define: choose **Spend cap enforcement**, not *Alerts only*, and name it.
2. Scope: this project and the service **Gemini API**.
3. Amount: a monthly figure below the most you would accept. Google enforces
   the cap from estimated costs, not instantly, and bills any overage.
4. Finish. Google emails at 50%, 80% and 100% of the figure.

Once the cap is reached, Gemini calls from this project pause until the 1st
of the next month, and the robot tells readers it can't answer. To resume
sooner, edit the budget and choose **Lift spend cap**. This needs the Billing
Account Administrator role. Google AI Studio's **Spend** page offers a similar
cap, marked experimental. Source:
[Manage spend cap budgets](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps).

**A budget alert warns but stops nothing.** Create a second budget, choose
**Alerts only**, scope it to the whole project, enter a monthly amount, keep
the email thresholds and finish. Google states that an alerts-only budget does
not cap spending, and its emails can arrive hours after the cost. Source:
[Create, edit, or delete budgets and budget alerts](https://docs.cloud.google.com/billing/docs/how-to/budgets).

**A lower request quota is optional, and Google may not offer it.** Google
documents lowering a quota under **IAM & Admin > Quotas & System Limits**:
filter by **Service** (Generative Language API), tick the quota, choose
**Edit**, enter the **New value**, then **Done** and **Submit request**. The
same page says Google AI Studio manages Gemini API quotas separately and that
quota overrides are not available for every service, so the Gemini API may not
accept a lower value. Source:
[View and manage quotas](https://docs.cloud.google.com/docs/quotas/view-manage).

---

## 4. Create an Artifact Registry repository

This is where the built Docker image actually lives.

```bash
gcloud artifacts repositories create "$REPO_NAME" \
  --repository-format=docker \
  --location="$REGION" \
  --description="Digital Finance Bootcamp container images"
```

Authenticate Docker to push there:

```bash
gcloud auth configure-docker "${REGION}-docker.pkg.dev"
```

---

## 5. Build the image

**Run this from the repo root** — the Dockerfile needs both `frontend/` and
`backend/` in its build context, which only works if Docker's build context
is the top-level folder:

```bash
cd digital-finance-bootcamp

export IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/${SERVICE_NAME}:latest"

docker build -f backend/Dockerfile -t "$IMAGE" .
```

This runs all three Dockerfile stages: Vite builds the frontend, Maven
builds the Quarkus backend with that frontend embedded as static resources,
then a slim JRE image is produced for runtime. **This is the actual first
test of whether the backend compiles at all** — if `mvn package` fails
inside this build, the error will show here. Common things to check if it
does:

- Quarkus BOM version in `pom.xml` (`quarkus.platform.version`) — pinned to
  `3.27.1`; if that exact patch version doesn't exist by the time you build,
  bump it to whatever the current 3.27.x patch is
- Quarkiverse Google Cloud Services BOM version
  (`quarkus.google-cloud-services.version`) — same idea, check
  [the releases page](https://github.com/quarkiverse/quarkus-google-cloud-services/releases)
  if the pinned version is stale

## 6. Push it

```bash
docker push "$IMAGE"
```

---

## 7. Deploy to Cloud Run

```bash
gcloud run deploy "$SERVICE_NAME" \
  --image="$IMAGE" \
  --region="$REGION" \
  --platform=managed \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=2 \
  --memory=512Mi \
  --set-env-vars="GCP_PROJECT_ID=${PROJECT_ID},MAILER_USERNAME=your-gmail@gmail.com,GEMINI_MODEL=gemini-2.5-flash" \
  --set-secrets="MAILER_PASSWORD=mailer-password:latest,GEMINI_API_KEY=gemini-api-key:latest"
```

> **`GEMINI_MODEL`** is a non-sensitive env var (a model name, not a secret), so it goes in
> `--set-env-vars`, not `--set-secrets`. The default is `gemini-2.5-flash`. If Google
> deprecates that model, update this flag and redeploy — no Secret Manager change needed.

Notes on the flags:
- `--allow-unauthenticated` — this is a public bootcamp site, so it needs to
  be reachable without a Google login
- `--min-instances=0` — scale to zero when nobody's visiting, which is the
  entire cost-saving point of Cloud Run for a low-traffic personal project
- `--max-instances=2` — a cheap safety cap so a traffic spike (or an abuse
  attempt) can't silently run up an unbounded bill
- `--set-secrets` — pulls the Gmail App Password from Secret Manager at
  runtime rather than baking it into an env var anyone with read access to
  the service config could see

> **Chat limits.** The server gives each caller address 30 questions per
> 10 minutes (one every 20 seconds once the 30 are used), and each running
> copy makes at most 500 Gemini calls per UTC day. Over either limit the robot
> tells the reader when to try again. To change them, add
> `CHAT_VISITOR_QUESTIONS`, `CHAT_VISITOR_WINDOW_MINUTES` or
> `CHAT_DAILY_QUESTIONS` to `--set-env-vars`. Each copy counts on its own and
> starts from zero after a restart, so with `--max-instances=2` the daily
> figure can be reached more than once a day. The spend cap in step 3c is the
> hard stop. `CHAT_FORWARDED_FOR_POSITION` says where the caller's address sits
> in `X-Forwarded-For`. Leave it at 1 unless a load balancer or other proxy is
> put in front of the service.

If the deploy succeeds, `gcloud` prints a **Service URL** — that's the live
site.

> **Port note**: Cloud Run defaults to routing traffic to port 8080 unless
> you pass `--port` to override it. The Dockerfile hardcodes
> `QUARKUS_HTTP_PORT=8080` to match that default. If you ever add `--port`
> with a different value, also add `QUARKUS_HTTP_PORT=<that value>` to
> `--set-env-vars` so they stay in sync — otherwise Cloud Run will route to
> a port Quarkus isn't actually listening on, and the service will look
> broken even though it deployed successfully.

---

## 8. Grant Cloud Run access to Firestore

The Cloud Run service runs as a service account, and that account needs
permission to read/write Firestore for the visit counter to work.

**Simplest path**: by default, Cloud Run uses the project's default compute
service account, which often already has broad Editor-level access in a
personal project — if so, this step is already satisfied and the counter
will just work.

**More correct path** (recommended once this is more than a quick test):
create a dedicated, narrowly-scoped service account instead of relying on
the broad default:

```bash
gcloud iam service-accounts create dfl-bootcamp-runner \
  --display-name="Digital Finance Bootcamp Cloud Run runner"

gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:dfl-bootcamp-runner@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/datastore.user"

gcloud run services update "$SERVICE_NAME" \
  --region="$REGION" \
  --service-account="dfl-bootcamp-runner@${PROJECT_ID}.iam.gserviceaccount.com"
```

`roles/datastore.user` is enough for Firestore read/write — nothing broader
is needed for what this app does.

---

## 8b. Grant Cloud Run access to Secret Manager secrets

The service account also needs permission to read the secrets wired via
`--set-secrets`. If you used a dedicated service account in step 8, grant it
access to each secret explicitly:

```bash
# Gemini API key
gcloud secrets add-iam-policy-binding gemini-api-key \
  --member="serviceAccount:dfl-bootcamp-runner@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

# Mailer password
gcloud secrets add-iam-policy-binding mailer-password \
  --member="serviceAccount:dfl-bootcamp-runner@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

If you are using the **default compute service account** (the simpler path
from step 8), it typically already has broad enough access — but if `--set-secrets`
fails at deploy time with a permission error, run the above commands substituting
the default compute account:
`$(gcloud iam service-accounts list --filter="displayName:Compute Engine" --format="value(email)")`

---

## 9. Verify it actually works

Visit the Service URL from step 7 and check, in order:

1. **The module index loads** and lists all 18 modules
2. **The visit counter increments** — refresh the page a couple of times,
   the number should go up (confirms Firestore access is actually working,
   not just that the page renders)
3. **Open a module, tap "Mark module complete," go back** — the progress
   bar should move (this is pure `localStorage`, so it'll work even if
   Firestore is misconfigured — a failing counter doesn't mean progress
   tracking is broken too, they're independent)
4. **Open a topic and click the robot at the bottom right.** Type a short
   question about the topic and check that a relevant answer appears. If the
   Gemini key is not wired, the robot doesn't invite questions, and answers
   "I can’t answer questions here yet" if asked.
5. **Submit the contact form** with a real email of your own as the
   "reply-to" field, and check that the email actually arrives at
   `alankarhuchche@gmail.com` — this is the one part of the whole app that
   depends on a third-party credential (the Gmail App Password) working
   correctly end to end
6. **Optional: check that the chat limit can't be dodged** with a made-up
   address. Set `SERVICE_URL` to the Service URL from step 7. Each of these
   61 questions claims a different address in `X-Forwarded-For`. Only the
   questions the server answers reach Gemini, which costs a few US cents:

   ```bash
   for i in $(seq 1 61); do curl -s -o /dev/null -w "%{http_code} " -H "Content-Type: application/json" -H "X-Forwarded-For: 198.51.100.$i" -d '{"moduleId":"forms-of-money","question":"What is this page about?"}' "$SERVICE_URL/api/chat"; done; echo
   ```

   Expect a run of `200`s, then `429`s. The first `429` usually comes after 30
   to 40 questions, because the allowance refills one question every 20
   seconds while the loop runs, and later if two copies of the server share
   the requests. If all 61 come back `200`, run the loop again at once.
   Another run of only `200`s means the server is counting the made-up
   addresses: check `CHAT_FORWARDED_FOR_POSITION` and what sits in front of
   the service.

If the counter shows "unavailable" specifically, that's almost always
either the Firestore database not existing yet (step 2) or the service
account lacking `datastore.user` (step 8) — check those two first.

---

## 10. Optional: a custom domain

If you want this at something nicer than the auto-generated
`*.run.app` URL:

```bash
gcloud run domain-mappings create \
  --service="$SERVICE_NAME" \
  --domain="your-domain.com" \
  --region="$REGION"
```

This will output DNS records to add at your domain registrar. Propagation
and SSL certificate provisioning can take anywhere from a few minutes to a
few hours.

---

## What's deliberately not in this runbook

- **CI/CD** (Cloud Build triggers on a git push) — not set up; every deploy
  above is manual. Worth adding later if iterating frequently, not needed
  for an initial deploy.
- **Cloud SQL/Postgres** — not used anywhere; the counter is Firestore-only,
  per the cost decision made during planning.
- **CI/CD pipeline** — every deploy above is manual; Cloud Build triggers
  on git push are worth adding later if iterating frequently.

## If something goes wrong

Bring back the **exact** error output, not a paraphrase — Quarkus, Maven,
and `gcloud` errors are usually specific enough to diagnose precisely from
the real text, and a summary often strips out the detail that matters.
