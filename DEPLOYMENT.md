# Deployment Guide

Step-by-step deployment instructions for Flood Finder.
Written so a high schooler can follow along.

## Prerequisites

You need:
1. A Google account
2. A computer with Node.js 18+ installed ([download](https://nodejs.org))
3. A Mapbox account (free at [mapbox.com](https://www.mapbox.com))
4. A credit card for Firebase Blaze plan (you get generous free tier)

## Part 1: Firebase Project Setup

### Step 1: Create a Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com)
2. Click "Add project"
3. Name it `flood-finder` (or whatever you like)
4. Disable Google Analytics (not needed for MVP)
5. Click "Create project"

### Step 2: Enable Firestore

1. In the Firebase console, click "Firestore Database" in the left sidebar
2. Click "Create database"
3. Choose "Start in production mode"
4. Select a region close to you (e.g., `us-east1` for Florida)
5. Click "Enable"

### Step 3: Enable Authentication

1. Click "Authentication" in the sidebar
2. Click "Get started"
3. Click "Email/Password" under Sign-in providers
4. Toggle "Enable" on
5. Click "Save"

### Step 4: Create an admin user

1. In Authentication, click "Add user"
2. Enter your admin email and a strong password
3. Click "Add user"
4. Copy the User UID — you'll need it next

### Step 5: Set admin custom claim

You need to mark this user as an admin. Open a terminal:

```bash
# Install Firebase CLI if not already
npm install -g firebase-tools

# Login to Firebase
firebase login

# Set admin claim using the Firebase Admin SDK
# Replace YOUR_UID with the UID from Step 4
firebase functions:shell
```

In the shell, run:
```js
const admin = require('firebase-admin');
admin.auth().setCustomUserClaims('YOUR_UID', { admin: true }).then(() => {
  console.log('Admin claim set!');
  process.exit(0);
});
```

Alternatively, create a one-time script:
```bash
# From project root
node -e "
const admin = require('firebase-admin');
admin.initializeApp();
admin.auth().setCustomUserClaims('YOUR_UID', { admin: true })
  .then(() => console.log('Done'))
  .catch(console.error);
"
```

### Step 6: Get your Firebase config

1. In Firebase console, click the gear icon > "Project settings"
2. Scroll down to "Your apps" and click the web icon (`</>`)
3. Register an app named "flood-finder-web"
4. Copy the `firebaseConfig` object — you'll need these values for the frontend `.env.local`

### Step 7: Upgrade to Blaze plan

1. In Firebase console, click "Upgrade" at the bottom of the sidebar
2. Select the Blaze plan (pay-as-you-go)
3. This is required for Cloud Functions deployment

## Part 2: Deploy Cloud Functions

### Step 1: Configure the project

```bash
cd Flood_Finder

# Make sure firebase CLI knows your project
firebase use --add
# Select your project and give it alias "default"
```

### Step 2: Set environment variables

```bash
# Set webhook secret (choose a long random string)
firebase functions:config:set webhook.secret="YOUR_RANDOM_SECRET_HERE"

# Or if using HMAC:
firebase functions:config:set webhook.hmac_secret="YOUR_HMAC_SECRET"
firebase functions:config:set webhook.use_hmac="true"
```

For Firebase Functions v2 / environment variables:
```bash
# Alternative: set as environment variables in .env file
# Create functions/.env:
echo 'WEBHOOK_SECRET=your-secret-here' > functions/.env
```

### Step 3: Install dependencies and build

```bash
cd functions
npm install
npm run build
cd ..
```

### Step 4: Deploy functions

```bash
firebase deploy --only functions
```

After deployment, Firebase will show you the function URLs. Note the `ingestTts` URL — it looks like:
```
https://us-central1-YOUR-PROJECT.cloudfunctions.net/ingestTts
```

### Step 5: Deploy Firestore rules and indexes

```bash
firebase deploy --only firestore:rules
firebase deploy --only firestore:indexes
```

## Part 3: Deploy Frontend to Vercel

### Step 1: Push code to GitHub

Make sure all your code is committed and pushed to GitHub.

### Step 2: Connect to Vercel

1. Go to [vercel.com](https://vercel.com) and sign up with GitHub
2. Click "Add New" > "Project"
3. Import your GitHub repository
4. Set the **Root Directory** to `frontend`
5. Framework Preset: Next.js (auto-detected)

### Step 3: Set environment variables in Vercel

In the Vercel project settings, add these environment variables:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | From Firebase config (Step 6 of Part 1) |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `your-project.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `your-project-id` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | `your-project.appspot.com` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | From Firebase config |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | From Firebase config |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Your Mapbox public token |
| `NEXT_PUBLIC_USE_EMULATORS` | `false` |

### Step 4: Deploy

Click "Deploy" — Vercel builds and deploys automatically.

Your app is now live at `https://your-project.vercel.app`!

## Part 4: Configure The Things Stack Webhook

### Step 1: In The Things Stack console

1. Go to your TTS application
2. Click "Integrations" > "Webhooks"
3. Click "Add webhook"
4. Choose "Custom webhook"

### Step 2: Configure the webhook

| Setting | Value |
| --- | --- |
| Webhook ID | `flood-finder` |
| Webhook format | `JSON` |
| Base URL | `https://us-central1-YOUR-PROJECT.cloudfunctions.net/ingestTts` |
| Downlink API key | Your webhook secret (same as `WEBHOOK_SECRET`) |

### Step 3: Enable uplink messages

Under "Enabled event types", check:
- **Uplink message** (this is the main one)

Optionally also enable:
- Join accept (to know when devices join)
- Downlink queued/sent/failed (for debugging)

### Step 4: Headers

Add a custom header:
- **Header name:** `X-Downlink-Apikey`
- **Header value:** Your webhook secret

### Step 5: Test it

1. Power on a sensor device
2. Wait for it to send an uplink
3. Check the TTS webhook delivery log for a 200 response
4. Check your Flood Finder map — you should see a pin appear!

## Part 5: Configure Firestore TTL (Optional)

Firestore supports automatic TTL deletion based on a timestamp field.

1. Go to Firebase console > Firestore
2. Click "TTL policies" (or use the CLI)
3. Add a TTL policy on `readings/{deviceId}/points` collection group:
   - Field: `_ttl`
   - Collection group: `points`
4. Add another on `alerts/{deviceId}/events`:
   - Field: `_ttl`
   - Collection group: `events`

```bash
# Or via gcloud CLI:
gcloud firestore fields ttls update _ttl \
  --collection-group=points \
  --enable-ttl \
  --project=YOUR_PROJECT_ID

gcloud firestore fields ttls update _ttl \
  --collection-group=events \
  --enable-ttl \
  --project=YOUR_PROJECT_ID
```

The `cleanupOldData` Cloud Function also runs daily as a fallback.

## Troubleshooting

### "Permission denied" on Firestore reads
- Make sure your admin user has the `admin: true` custom claim set
- Sign out and sign back in after setting the claim

### Webhook returns 401
- Check that the `X-Downlink-Apikey` header matches your `WEBHOOK_SECRET` env var
- Check Cloud Functions logs: `firebase functions:log`

### Map shows no pins
- Check browser console for Mapbox token errors
- Verify `NEXT_PUBLIC_MAPBOX_TOKEN` is set correctly
- Check that simulator/devices are sending data

### Emulators won't start
- Make sure no other process is using ports 4000, 5001, 8080, 9099
- Try: `lsof -i :8080` to find conflicting processes
