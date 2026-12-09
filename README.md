# Lil Champs Kids School — staff panel (Vercel + Realtime Database)

This folder is an independent GitHub repository and Vercel project. Use **one shared Realtime Database** with the public repo: `lilchamps-2c3d5-default-rtdb`. No Firebase Authentication setup and no Firestore are required. Staff credentials are verified on the Vercel server, never in browser code.

## Deploy through GitHub

1. Import `database.seed.json` **once** at the empty database root and publish `database.rules.json` in Firebase Realtime Database → Rules. The same files are included in both repos for convenience; do NOT import twice or overwrite existing school data. Rules deliberately deny direct browser read/write. Never set them to `true`.
2. Push only this folder as its own repo via Git, respecting `.gitignore`. Create a separate Vercel project for it. Node **22.x**, Framework **Other**, Build **npm run build**, Output **vercel-static**. Keep the supplied `vercel.json` rewrites and included function files.
3. Add the following in **both** Vercel projects (identical database/settings):

   ```dotenv
   SCHOOL_BACKEND=realtime
   SCHOOL_MODE=production
   FIREBASE_PROJECT_ID=lilchamps-2c3d5
   FIREBASE_DATABASE_URL=https://lilchamps-2c3d5-default-rtdb.firebaseio.com
   FIREBASE_STORAGE_BUCKET=lilchamps-2c3d5.firebasestorage.app
   SITE_ORIGIN=https://YOUR-PUBLIC-DOMAIN
   ADMIN_ORIGIN=https://YOUR-ADMIN-DOMAIN
   FIREBASE_SERVICE_ACCOUNT_JSON=<complete PRIVATE service-account JSON>
   ```

   Origins must be exact, distinct HTTPS domains without trailing slashes. Unconfigured Vercel preview URLs are intentionally refused. The service account comes from Firebase Project settings → Service accounts, must match this project, and stays in Vercel server environments only. Never commit a service-account file, put it in `VITE_*`, or share it in chat. Public SDK settings are already configured in `src/shared/firebase.ts`.
4. Add these **ONLY in the staff Vercel project**:

   ```dotenv
   SCHOOL_ADMIN_EMAIL=<your administrator email>
   SCHOOL_ADMIN_PASSWORD_HASH=<salted scrypt hash, not plaintext>
   ```

   In the parent workstation folder, the requested account's hash is in the PRIVATE `.local/vercel-admin.env`. Copy its two values into Vercel; do **not** copy that file into this repo or Firebase import JSON. The requested short password works with that hash but is not recommended for an internet-facing account. Prefer a new unique passphrase of at least 12 characters.

   To generate a fresh hash offline, run `node tools/admin-secret.mjs` from the parent workstation folder in a private terminal. It prompts without echoing input and creates an ignored `.local/vercel-admin.env`; if an older file exists, preserve it first. Keep both Vercel project owners' accounts secured with MFA even though the school website itself does not use Firebase Auth.
5. Redeploy both projects. Open `https://YOUR-ADMIN-DOMAIN/admin`. First successful server initialization creates/synchronizes the admin membership atomically from the server-only hash. Changing that hash/email and redeploying ends old administrator sessions. Password reset does not send an email; update the private Vercel setting.

## Local independent build

```sh
npm ci
npm run build
npm run release:check
```

These do not deploy or contact the live database. Do not deploy the old ignored `hosting`/`release` artifacts, and do not use the retired Firebase Hosting/Functions instructions.

## Security and publishing checks

- Random opaque sessions are stored hashed in the shared RTDB. Cookies are HTTPS-only, HttpOnly, host-scoped and SameSite. Same-origin and CSRF checks, current staff roles/revocations and persistent login/intake limits are enforced server-side.
- Public `/admin` and private APIs return 404; staff cannot serve the public database projection through the wrong panel. No password hash/session/intake data is included in public API responses.
- Publish a test notice, then check the public `/notices` URL. Draft changes alone are not public. Unpublish and verify removal. Open public tabs refresh on focus and every 60 seconds.
- Privacy text must be reviewed and published (`page`, slug `privacy`), a privacy version configured and admissions opened before real form intake. The seed keeps forms closed and does not invent notices, videos or family records.
- Enquiries normalize Indian mobile numbers, preserve guardian consent and enter the same database's private staff inbox.

The supplied `.school-photos` contains only processed WebP derivatives. They are bundled privately and served through publication/withdrawal checks. Before public launch confirm school/guardian permission. New uploads require private Firebase Storage, the included deny-all `storage.rules`, a configured scanner and a separate authorized reviewer; unavailable scanning fails closed. Vercel upload limit: **4 MiB**. No raw student documents or video-file uploads are supported.

The RTDB metadata store is capped at **4 MiB** and uses whole-envelope conditional revision retries for a small school, not an unlimited high-volume archive. Review database usage, IAM, billing, backups, restore and retention before collecting real data. The code/build being ready does not mean the live project has been deployed or independently security-certified.
