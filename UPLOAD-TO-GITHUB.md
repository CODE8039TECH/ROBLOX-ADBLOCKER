# Upload this project to your existing GitHub repository

This ZIP contains a top-level `ROBLOX-ADBLOCKER-FULL-PROJECT` folder. Copy **the contents inside that folder** into the root of your existing `ROBLOX-ADBLOCKER` repository. Do not upload the ZIP itself.

## Recommended with GitHub Desktop

1. Extract this ZIP.
2. Open your existing cloned `ROBLOX-ADBLOCKER` repository folder.
3. Copy every file and folder inside `ROBLOX-ADBLOCKER-FULL-PROJECT` into that repository folder. Allow folder merges and file replacement.
4. Open GitHub Desktop and review the changed files.
5. Commit with message `Update website account, platform logos and favicons`.
6. Push to `main` and wait for the GitHub Pages deployment.

## Important configuration

`assets/js/config.js` is already set for this exact project site:

```js
basePath: "/ROBLOX-ADBLOCKER",
githubRepositoryUrl: "https://github.com/CODE8039TECH/ROBLOX-ADBLOCKER"
```

Do not change `basePath` to an empty string while hosting at `https://code8039tech.github.io/ROBLOX-ADBLOCKER/`.

## Account login status

The account page contains email/password registration and login, Google OAuth, Microsoft OAuth (Supabase provider `azure`), email confirmation and password recovery. **Real accounts will not work until a Supabase project is created and configured.** Follow `SUPABASE_AUTH_SETUP.md`. Only the Supabase project URL and publishable/anon key belong in the public `assets/js/config.js`. Never publish service-role keys, OAuth client secrets or database credentials.

## Download button status

The Windows/Linux platform logos are included. The download buttons intentionally remain disabled until you build, test and publish actual desktop installers in GitHub Releases and set `githubReleasesUrl` in `assets/js/config.js`. This ZIP does not contain a Windows or Linux blocker application.

## Backend status

The Cloudflare Worker + D1 files are a starter for the PRO license API. They are not deployed by GitHub Pages. Follow the Cloudflare steps in `README.md` before using license generation or administration.
