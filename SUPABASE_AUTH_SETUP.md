# ROBLOX ADBLOCKER — Account authentication setup

The account page now supports:

- Email + password sign-up
- Email + password sign-in
- Email confirmation after registration (recommended)
- Password reset by email
- Google OAuth sign-in
- Microsoft OAuth sign-in through Supabase's **Azure** provider
- Signed-in account details and sign-out

The account page is a static GitHub Pages frontend. **Real accounts will not work until a Supabase project and providers are configured.** The website code contains only a Supabase project URL and public publishable/anon key. Never put a `service_role` key, database password, or OAuth client secret in GitHub.

## 1. Create a Supabase project

1. Open https://supabase.com/dashboard and create a project.
2. In **Project Settings → API** (or the project's API keys page), copy the Project URL and the `Publishable key` (or legacy `anon` key).
3. In `assets/js/config.js`, set:

   ```js
   supabaseUrl: "https://YOUR-PROJECT-REF.supabase.co",
   supabasePublishableKey: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
   ```

4. Do not copy the `service_role` key. The publishable/anon key is intended for browser use; access to private data must be protected by policies.

## 2. Set the website URL allowlist

In Supabase Dashboard → **Authentication → URL Configuration**:

- Site URL:
  `https://code8039tech.github.io/ROBLOX-ADBLOCKER/`
- Add this exact Redirect URL:
  `https://code8039tech.github.io/ROBLOX-ADBLOCKER/account/`

The account page sends users back to that URL after OAuth, email confirmation, and password reset. If you also test locally, add the exact local account URL separately (for example `http://127.0.0.1:5500/account/`).

## 3. Enable email/password accounts

In **Authentication → Sign In / Providers → Email**:

- Enable Email provider and allow new users to sign up.
- Keep email confirmation enabled for production.
- Configure a custom SMTP provider before public launch so verification and recovery emails are reliably delivered and branded. Review your provider's sending limits.
- Customize the confirmation and password-reset email templates with ROBLOX ADBLOCKER branding.

## 4. Enable Google sign-in

1. Open Google Cloud Console and create an OAuth 2.0 Web application.
2. In Supabase Authentication → Providers → Google, copy the callback URL shown by Supabase.
3. Add that callback URL to the Google OAuth client's **Authorized redirect URIs**. It will look like:
   `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
4. Copy the Google Client ID and Client Secret into the Supabase Google provider settings and enable the provider.
5. Keep the client secret in Supabase only. Never put it in `config.js` or GitHub.

## 5. Enable Microsoft sign-in

1. Open Microsoft Entra admin center / Azure portal → App registrations → New registration.
2. Select supported account types appropriate for your users (for a consumer app, include personal Microsoft accounts as needed).
3. Add a Web redirect URI equal to the Supabase callback URL:
   `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
4. Create a client secret and copy the Application (client) ID and secret into Supabase Authentication → Providers → Azure.
5. Set the Azure Tenant URL in Supabase as required by its provider settings. For personal + work/school Microsoft accounts, use the common tenant endpoint if supported by your provider configuration.
6. Enable the Azure provider. The website requests the `email` scope, which Supabase requires for this provider.

The button labelled **Continue with Microsoft** calls Supabase provider `azure`.

## 6. Deploy and test

1. Commit and push the updated `account/index.html`, `assets/css/style.css`, `assets/js/account.js`, `assets/js/config.js`, and this guide.
2. Wait for GitHub Pages to deploy.
3. Open:
   `https://code8039tech.github.io/ROBLOX-ADBLOCKER/account/`
4. Test email registration with an email address you control. Confirm the email, then sign in.
5. Test password reset.
6. Test Google and Microsoft sign-in after the provider setups above are complete.
7. Test on a private/incognito browser and on mobile.

## 7. Account and licensing relationship

This update creates Supabase Auth accounts. The existing Cloudflare Worker + D1 license API remains separate. It does **not** yet attach a redeemed PRO license to a website account, nor does it create a customer billing portal. That integration should be implemented server-side after authentication is working. Do not trust a user ID sent by the browser alone; verify Supabase access tokens on the backend before associating licenses with an account.

## Troubleshooting

- **“Authentication is not connected yet”**: `supabaseUrl` or `supabasePublishableKey` is still blank, or the updated config has not deployed.
- **Redirect URL not allowed**: add the exact `/ROBLOX-ADBLOCKER/account/` URL in Supabase URL Configuration.
- **Google/Microsoft button returns provider error**: provider is not enabled or the callback URI/client credentials do not match.
- **Email confirmation does not arrive**: check spam and SMTP/provider settings; check Supabase Auth logs.
- **Password recovery returns to the wrong page**: check Site URL and the allowed account redirect URL.
