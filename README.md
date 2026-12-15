# ROBLOX ADBLOCKER — website + licensing backend starter

A responsive, light-theme static website designed for GitHub Pages, plus a separate Cloudflare Worker + D1 starter for secure PRO license administration and one-time activation.

> **Important product status:** This repository contains the website and a licensing backend starter. It does **not** contain the Windows/Linux ad-filtering desktop client. Do not advertise a filtering feature as working until the client has been implemented and compatibility-tested against Roblox. Roblox is a trademark of its owner; this is an independent third-party project and is not affiliated with Roblox Corporation.

## Included pages

- `/` — home
- `/download/` — Windows 10/11 and Linux download status / GitHub Releases link
- `/pricing/` — Free and planned lifetime PRO editions
- `/activate/` — explains single-use license redemption; does not collect keys in a browser
- `/account/` — email/password registration and sign-in, Google/Microsoft OAuth, password recovery, account overview (requires Supabase Auth configuration)
- `/admin/` — operator console to generate and revoke license codes
- `/privacy/` — privacy policy starter draft (owner must complete before launch)
- `/terms/` — terms of use starter draft (owner must complete before launch)

All pages are static HTML/CSS/JavaScript and can be hosted on GitHub Pages. The download page includes Windows and Linux SVG platform marks, plus browser favicon files (SVG, PNG, ICO and Apple touch icon). The admin page is only an interface; security is enforced by the Worker.

## License code format and one-time behavior

Keys use eight groups of four characters:

`XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`

The generator uses 32 random characters from an alphabet that omits easily confused characters (`I`, `O`, `0`, `1`). Each key contains 160 bits of randomness.

A successful redemption:

1. Hashes the submitted license key on the server using HMAC-SHA-256 and a secret Worker key.
2. Inserts one activation row for that license. The database enforces one activation per license with a `UNIQUE` constraint.
3. A database trigger marks the license as redeemed in the same database operation.
4. Returns a separate random activation token to the client once.
5. The desktop app stores the token and installation identifier securely and uses `/api/v1/license/validate` for future checks.

**After successful redemption, the original PRO key is permanently unusable for another redemption.** The active installation continues to work using its activation token. A token copied along with an installation identifier may be copied by a determined user; this is software installation binding, not unbreakable hardware DRM. The app should use the operating system's secure credential store where available.

A key can be revoked from the admin panel. Revocation causes future activation-token validation to fail.

## 1. Publish the website with GitHub Pages

1. Create a GitHub repository, for example `ROBLOX-ADBLOCKER`.
2. Upload the contents of this folder to the repository root (the `index.html` file must be at the root).
3. Open **Settings → Pages** in the repository and select **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. Wait for GitHub Pages to publish the website.
5. Edit `assets/js/config.js`:
   - This project is already configured for your GitHub Pages project site: `https://code8039tech.github.io/ROBLOX-ADBLOCKER/` with `basePath: "/ROBLOX-ADBLOCKER"`. Keep that value for this repository. Only use an empty base path if you later move the site to `https://USERNAME.github.io/` or a custom domain at its root.
   - Set `githubRepositoryUrl` to the real repository URL.
   - After publishing a release, set `githubReleasesUrl` to `https://github.com/USERNAME/ROBLOX-ADBLOCKER/releases/latest`.
6. Commit and push the changes. The download buttons remain disabled until a releases URL is configured.

The site has no build step and no npm dependencies.

## 2. Configure website accounts (Supabase Auth)

Follow [`SUPABASE_AUTH_SETUP.md`](SUPABASE_AUTH_SETUP.md) to enable email/password accounts, Google OAuth, Microsoft OAuth, email confirmation, and password recovery. The frontend needs only the public Supabase project URL and publishable/anon key. Keep all service-role keys and OAuth client secrets out of the repository.

The account system is separate from the existing Cloudflare license API until a later server-side integration verifies Supabase users and links PRO licenses to their account IDs.

## 3. Deploy the license API (Cloudflare Worker + D1)

You need a Cloudflare account and Node.js/npm installed on your development computer.

1. Open a terminal in the `worker` folder and run:

   ```bash
   npm install
   npx wrangler login
   npx wrangler d1 create roblox-adblocker-licenses
   ```

2. Cloudflare prints a D1 `database_id`. Replace `REPLACE_WITH_YOUR_D1_DATABASE_ID` in `worker/wrangler.toml` with that ID.
3. Apply the migration:

   ```bash
   npx wrangler d1 migrations apply roblox-adblocker-licenses --remote
   ```

4. Set two secrets. Use long, randomly generated values (at least 32 random bytes each):

   ```bash
   npx wrangler secret put ADMIN_API_TOKEN
   npx wrangler secret put KEY_HASH_SECRET
   ```

   Keep both values private. Never add them to `config.js`, HTML, JavaScript, GitHub, screenshots, or chat messages. `ADMIN_API_TOKEN` authorizes license administration. `KEY_HASH_SECRET` protects stored hashes of license keys, installation IDs, and activation tokens.

5. In `worker/wrangler.toml`, set `ALLOWED_ORIGINS` to the exact site origin. For a project site, the origin is still `https://USERNAME.github.io` (the repository path is not part of the origin). For a custom domain, use that domain's origin, such as `https://example.com`. Do not use `*`.
6. Deploy:

   ```bash
   npx wrangler deploy
   ```

7. Copy the deployed Worker URL (for example `https://roblox-adblocker-license-api.YOUR-SUBDOMAIN.workers.dev`) into `apiBaseUrl` in `assets/js/config.js` and push the site update.
8. Check `https://YOUR-WORKER-URL/health` for `{ "ok": true, ... }`.

### Cloudflare security hardening before selling licenses

- Configure Cloudflare rate limiting/WAF rules for `/api/v1/license/redeem` and `/api/v1/license/validate`.
- Protect `/admin/` with Cloudflare Access or another strong identity-aware access layer. The admin token is a second layer, not a replacement for operator authentication.
- Use a separate, strong, randomly generated admin token and rotate it if exposed.
- Restrict Worker CORS to the exact website origin. Native desktop clients may not send an Origin header; the API still authenticates activations by license/token.
- Monitor Worker logs for abuse, but never log raw license keys, activation tokens, or the admin token.
- Back up D1 data and test restore/revocation procedures before taking payments.
- Add payment processing only after publishing clear terms, refund policy, privacy notice, and support contact. Never store payment card data yourself.

## 4. API routes

### Public desktop-client routes

`POST /api/v1/license/redeem`

```json
{
  "licenseKey": "XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX",
  "installationId": "random-installation-id-generated-by-the-client",
  "platform": "windows"
}
```

On first successful redemption, returns an `activationToken`. The original key cannot be redeemed again. The desktop client must store the token securely and never display or log it.

`POST /api/v1/license/validate`

```json
{
  "activationToken": "token-returned-on-first-redemption",
  "installationId": "same-random-installation-id"
}
```

Validation succeeds only for the installation that redeemed the key and only while the license remains unrevoked.

### Admin routes

All admin routes require `Authorization: Bearer ADMIN_API_TOKEN`.

- `GET /api/v1/admin/licenses` — list metadata; plaintext keys are never returned.
- `POST /api/v1/admin/licenses/generate` with `{ "count": 5 }` — generate 1–25 keys; full codes are returned once.
- `POST /api/v1/admin/licenses/revoke` with `{ "licenseId": "..." }` — revoke a license.

The admin page asks for the admin token and keeps it in page memory only. Closing or refreshing the page clears it. For a public commercial service, put Cloudflare Access in front of `/admin/` as well.

## 5. Architecture notes and limitations

- GitHub Pages hosts only the public static site. It cannot safely store admin secrets or a private license database.
- Cloudflare Worker handles API requests; D1 stores license records and activations.
- The database stores HMAC hashes of license keys and activation tokens, not their plaintext values.
- License keys are generated with cryptographic randomness and have 160 bits of entropy.
- The database enforces one activation per license, including simultaneous redemption attempts.
- The browser activation page intentionally does not redeem keys. Redemption belongs in the signed desktop client, where an installation ID and secure token storage can be managed.
- The installation ID is a software-generated identifier, not a guaranteed unspoofable hardware fingerprint.
- The API starter does not include payment handling, email delivery, an end-user account portal, a support-ticket system, or a full desktop app.
- A static website alone cannot provide secure authentication. Do not implement admin password checks in front-end JavaScript.

## Project layout

```text
.
├── index.html
├── assets/
│   ├── css/style.css
│   ├── js/config.js
│   ├── js/site.js
│   ├── js/account.js
│   ├── favicon.svg
│   ├── favicon-16.png
│   ├── favicon-32.png
│   ├── favicon.ico
│   ├── apple-touch-icon.png
│   └── icons/
│       ├── windows.svg
│       ├── linux.svg
│       └── README.md
├── download/index.html
├── pricing/index.html
├── activate/index.html
├── account/index.html
├── SUPABASE_AUTH_SETUP.md
├── admin/index.html
├── privacy/index.html
├── terms/index.html
└── worker/
    ├── migrations/0001_init.sql
    ├── src/index.js
    ├── package.json
    └── wrangler.toml
```
