(async () => {
  const config = window.RAB_CONFIG || {};
  const supabaseUrl = String(config.supabaseUrl || "").trim();
  const supabaseKey = String(config.supabasePublishableKey || "").trim();
  const configured = Boolean(supabaseUrl && supabaseKey);

  const $ = (selector) => document.querySelector(selector);
  const authCard = $("#auth-card");
  const sessionCard = $("#account-session");
  const recoveryCard = $("#password-recovery");
  if (!authCard || !sessionCard || !recoveryCard) return;

  const authMessage = $("#auth-message");
  const form = $("#email-auth-form");
  const emailInput = $("#account-email");
  const passwordInput = $("#account-password");
  const displayNameInput = $("#display-name");
  const confirmPasswordInput = $("#confirm-password");
  const submitButton = $("#email-submit");
  const modeButtons = [...document.querySelectorAll("[data-auth-mode]")];
  let mode = "signup";
  let recoveryActive = false;
  let supabase = null;

  const setMessage = (node, text, type = "info") => {
    if (!node) return;
    node.textContent = text;
    node.className = `form-message ${type}`;
    node.hidden = false;
  };
  const clearMessage = (node) => {
    if (node) node.hidden = true;
  };
  const setBusy = (button, busy, label) => {
    if (!button) return;
    button.disabled = busy;
    if (label) {
      if (busy) {
        button.dataset.originalLabel = button.textContent;
        button.textContent = label;
      } else if (button.dataset.originalLabel) {
        button.textContent = button.dataset.originalLabel;
        delete button.dataset.originalLabel;
      }
    }
  };
  const friendlyError = (error) => {
    const text = String(error?.message || "");
    if (/invalid login credentials/i.test(text)) return "Email or password is incorrect.";
    if (/email not confirmed/i.test(text)) return "Please confirm your email using the link we sent you.";
    if (/user already registered/i.test(text)) return "An account may already exist for this email. Try signing in instead.";
    if (/password should be at least/i.test(text)) return "Your password does not meet the minimum length requirement.";
    if (/rate limit/i.test(text)) return "Too many attempts. Please wait a little before trying again.";
    return text || "Something went wrong. Please try again.";
  };
  const accountRedirectUrl = () => {
    const base = String(config.basePath || "").replace(/\/$/, "");
    return `${window.location.origin}${base}/account/`;
  };

  function setMode(nextMode) {
    mode = nextMode === "login" ? "login" : "signup";
    const isSignup = mode === "signup";
    $("#account-form-title").textContent = isSignup ? "Create your account" : "Welcome back";
    $("#account-form-description").textContent = isSignup
      ? "Join ROBLOX ADBLOCKER using your email address."
      : "Sign in to your ROBLOX ADBLOCKER account.";
    $("#display-name-row").hidden = !isSignup;
    $("#confirm-password-row").hidden = !isSignup;
    $("#login-extra-actions").hidden = isSignup;
    passwordInput.autocomplete = isSignup ? "new-password" : "current-password";
    passwordInput.placeholder = isSignup ? "At least 8 characters" : "Your password";
    passwordInput.minLength = isSignup ? 8 : 1;
    confirmPasswordInput.required = isSignup;
    submitButton.textContent = isSignup ? "Create account" : "Sign in";
    modeButtons.forEach((button) => {
      const selected = button.dataset.authMode === mode;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
    });
    clearMessage(authMessage);
  }

  function showSignedOut() {
    authCard.hidden = false;
    sessionCard.hidden = true;
    recoveryCard.hidden = true;
  }

  function showSession(user) {
    authCard.hidden = true;
    sessionCard.hidden = false;
    recoveryCard.hidden = true;
    const metadata = user.user_metadata || {};
    const name = metadata.display_name || metadata.full_name || metadata.name || (user.email ? user.email.split("@")[0] : "Account");
    const provider = user.app_metadata?.provider || user.identities?.[0]?.provider || "email";
    const providerLabel = ({ azure: "Microsoft", google: "Google", email: "Email and password" })[provider] || provider;
    $("#profile-name").textContent = name;
    $("#profile-email").textContent = user.email || "Email not provided";
    $("#profile-avatar").textContent = String(name).trim().charAt(0).toUpperCase() || "R";
    $("#profile-provider").textContent = providerLabel;
    $("#profile-created").textContent = user.created_at ? new Date(user.created_at).toLocaleDateString() : "—";
    $("#profile-id").textContent = user.id;
  }

  async function startOAuth(provider) {
    if (!supabase) return;
    const button = provider === "google" ? $("#google-signin") : $("#microsoft-signin");
    setBusy(button, true, "Opening sign-in…");
    clearMessage(authMessage);
    try {
      const options = { redirectTo: accountRedirectUrl() };
      if (provider === "azure") {
        options.scopes = "email";
        options.queryParams = { prompt: "select_account" };
      }
      const { error } = await supabase.auth.signInWithOAuth({ provider, options });
      if (error) throw error;
    } catch (error) {
      setMessage(authMessage, friendlyError(error), "error");
      setBusy(button, false);
    }
  }

  modeButtons.forEach((button) => button.addEventListener("click", () => setMode(button.dataset.authMode)));
  $("#google-signin").addEventListener("click", () => startOAuth("google"));
  $("#microsoft-signin").addEventListener("click", () => startOAuth("azure"));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage(authMessage);
    if (!supabase) {
      setMessage(authMessage, "Account services are not configured yet. Follow SUPABASE_AUTH_SETUP.md, then add the Supabase project URL and publishable key to assets/js/config.js.", "error");
      return;
    }
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email || !password) return setMessage(authMessage, "Enter your email address and password.", "error");
    if (mode === "signup") {
      if (password.length < 8) return setMessage(authMessage, "Use a password with at least 8 characters.", "error");
      if (password !== confirmPasswordInput.value) return setMessage(authMessage, "The passwords do not match.", "error");
    }

    setBusy(submitButton, true, mode === "signup" ? "Creating account…" : "Signing in…");
    try {
      if (mode === "signup") {
        const displayName = displayNameInput.value.trim();
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: accountRedirectUrl(),
            data: displayName ? { display_name: displayName } : {}
          }
        });
        if (error) throw error;
        if (data.session) {
          setMessage(authMessage, "Your account has been created and you are signed in.", "success");
        } else {
          setMessage(authMessage, "Account created. Check your email and click the confirmation link before signing in.", "success");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setMessage(authMessage, "Signed in successfully.", "success");
      }
    } catch (error) {
      setMessage(authMessage, friendlyError(error), "error");
    } finally {
      setBusy(submitButton, false);
    }
  });

  $("#forgot-password").addEventListener("click", async () => {
    clearMessage(authMessage);
    if (!supabase) return setMessage(authMessage, "Account services are not configured yet.", "error");
    const email = emailInput.value.trim();
    if (!email) {
      emailInput.focus();
      return setMessage(authMessage, "Enter your email address first, then select Forgot your password.", "info");
    }
    const button = $("#forgot-password");
    button.disabled = true;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: accountRedirectUrl() });
      if (error) throw error;
      setMessage(authMessage, "If an account exists for that email, a password-reset link will be sent.", "success");
    } catch (error) {
      setMessage(authMessage, friendlyError(error), "error");
    } finally { button.disabled = false; }
  });

  $("#recovery-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = $("#new-password").value;
    const confirmation = $("#new-password-confirm").value;
    const status = $("#recovery-message");
    if (password.length < 8) return setMessage(status, "Use a password with at least 8 characters.", "error");
    if (password !== confirmation) return setMessage(status, "The passwords do not match.", "error");
    const button = $("#save-password-button");
    setBusy(button, true, "Updating password…");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setMessage(status, "Your password has been updated. You can continue using your account.", "success");
      $("#recovery-form").reset();
    } catch (error) {
      setMessage(status, friendlyError(error), "error");
    } finally { setBusy(button, false); }
  });

  $("#signout-button").addEventListener("click", async () => {
    const button = $("#signout-button");
    const status = $("#signout-message");
    if (!supabase) return;
    setBusy(button, true, "Signing out…");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setMessage(status, "You have been signed out.", "success");
    } catch (error) {
      setMessage(status, friendlyError(error), "error");
    } finally { setBusy(button, false); }
  });

  if (!configured) {
    $("#auth-not-configured").hidden = false;
    document.querySelectorAll("#social-auth button, #email-auth-form button").forEach((button) => { button.disabled = true; });
    $("#forgot-password").disabled = true;
    setMode("signup");
    return;
  }

  try {
    // Load the Supabase client only when account authentication has been configured.
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    });
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        recoveryActive = true;
        authCard.hidden = true;
        sessionCard.hidden = true;
        recoveryCard.hidden = false;
        return;
      }
      if (recoveryActive && event === "SIGNED_OUT") recoveryActive = false;
      if (session?.user) showSession(session.user);
      else if (!recoveryActive) showSignedOut();
    });
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session?.user) showSession(data.session.user);
    else if (!recoveryActive) showSignedOut();
    setMode("signup");
  } catch (error) {
    setMessage(authMessage, `Could not initialize account services: ${friendlyError(error)}`, "error");
  }
})();
