/*
 * Public website configuration.
 * Safe to publish: Supabase URL + publishable/anon key are public client values.
 * NEVER put a Supabase service_role key, database password, OAuth client secret,
 * Cloudflare admin token, or license-signing secret in this file.
 */
window.RAB_CONFIG = {
  // GitHub Pages project-site path.
  basePath: "/ROBLOX-ADBLOCKER",

  // Cloudflare license API (configure separately when deployed).
  apiBaseUrl: "",
  githubReleasesUrl: "",
  githubRepositoryUrl: "https://github.com/CODE8039TECH/ROBLOX-ADBLOCKER",

  // Supabase Auth: paste your Project URL and publishable key (or legacy anon key).
  // Leave blank until the Supabase project and OAuth providers are configured.
  supabaseUrl: "",
  supabasePublishableKey: ""
};
