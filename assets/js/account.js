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
  const usernameInput = $("#account-username");
  const identifierInput = $("#account-identifier");
  const identifierLabel = $("#identifier-label");
  const identifierHelp = $("#identifier-help");
  const passwordInput = $("#account-password");
  const confirmPasswordInput = $("#confirm-password");
  const privacyConsent = $("#privacy-consent");
  const termsConsent = $("#terms-consent");
  const submitButton = $("#email-submit");
  const modeButtons = [...document.querySelectorAll("[data-auth-mode]")];
  let mode = "signup";
  let recoveryActive = false;
  let supabase = null;

  const LEGAL_VERSIONS = { privacy: "2026-12-15", terms: "2026-12-15" };
  const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const setMessage = (node, text, type = "info") => {
    if (!node) return;
    node.textContent = text;
    node.className = `form-message ${type}`;
    node.hidden = false;
  };
  const clearMessage = (node) => { if (node) node.hidden = true; };
  const setBusy = (button, busy, label) => {
    if (!button) return;
    button.disabled = busy;
    if (busy) {
      button.dataset.originalLabel = button.textContent;
      if (label) button.textContent = label;
    } else if (button.dataset.originalLabel) {
      button.textContent = button.dataset.originalLabel;
      delete button.dataset.originalLabel;
    }
  };

  const friendlyError = (error) => {
    const text = String(error?.message || error?.error_description || "");
    if (/username.*(already|taken|exists)|duplicate key.*username/i.test(text)) return "That username is already taken. Choose another one.";
    if (/invalid login credentials|invalid username or password/i.test(text)) return "Email/username or password is incorrect.";
    if (/email not confirmed/i.test(text)) return "Please confirm your email using the link we sent you.";
    if (/user already registered/i.test(text)) return "An account may already exist for this email. Try signing in instead.";
    if (/password should be at least/i.test(text)) return "Your password does not meet the minimum length requirement.";
    if (/rate limit|too many requests/i.test(text)) return "Too many attempts. Please wait a little before trying again.";
    if (/function.*(not found|does not exist)|404/i.test(text)) return "Username sign-in is not deployed yet. The site owner must deploy the private login-with-username function.";
    if (/invalid api key|no api key found/i.test(text)) return "The Supabase publishable key in the website configuration is incorrect.";
    if (/failed to fetch|networkerror|load failed/i.test(text)) return "Cannot reach the account service. Check the Supabase project URL and your internet connection.";
    return text || "Something went wrong. Please try again.";
  };

  const accountRedirectUrl = () => {
    const base = String(config.basePath || "").replace(/\/$/, "");
    return `${window.location.origin}${base}/account/`;
  };

  function hasRequiredLegalConsent() {
    return Boolean(privacyConsent?.checked && termsConsent?.checked);
  }

  function createLegalAcceptanceRecord() {
    return {
      privacy_policy_accepted: true,
      privacy_policy_version: LEGAL_VERSIONS.privacy,
      terms_of_service_accepted: true,
      terms_of_service_version: LEGAL_VERSIONS.terms
    };
  }

  function requireLegalConsent() {
    if (hasRequiredLegalConsent()) return true;
    setMessage(authMessage, "Please tick both boxes to acknowledge the Privacy Policy and agree to the Terms of Service before creating an account.", "error");
    const firstUnchecked = !privacyConsent?.checked ? privacyConsent : termsConsent;
    firstUnchecked?.focus();
    return false;
  }

  function setMode(nextMode) {
    mode = nextMode === "login" ? "login" : "signup";
    const isSignup = mode === "signup";
    $("#account-form-title").textContent = isSignup ? "Create your account" : "Welcome back";
    $("#account-form-description").textContent = isSignup
      ? "Choose a unique username and create an account with your email address."
      : "Sign in using your email address or username.";
    $("#username-row").hidden = !isSignup;
    $("#confirm-password-row").hidden = !isSignup;
    $("#legal-consent").hidden = !isSignup;
    $("#login-extra-actions").hidden = isSignup;

    usernameInput.required = isSignup;
    identifierInput.type = isSignup ? "email" : "text";
    identifierInput.inputMode = isSignup ? "email" : "text";
    identifierInput.autocomplete = isSignup ? "email" : "username";
    identifierInput.placeholder = isSignup ? "you@example.com" : "Email address or username";
    identifierLabel.textContent = isSignup ? "Email address" : "Email or username";
    identifierHelp.hidden = isSignup;
    passwordInput.autocomplete = isSignup ? "new-password" : "current-password";
    passwordInput.placeholder = isSignup ? "At least 8 characters" : "Your password";
    passwordInput.minLength = isSignup ? 8 : 1;
    confirmPasswordInput.required = isSignup;
    privacyConsent.required = isSignup;
    termsConsent.required = isSignup;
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
    const name = metadata.username || metadata.display_name || (user.email ? user.email.split("@")[0] : "Account");
    $("#profile-name").textContent = name;
    $("#profile-email").textContent = user.email || "Email not provided";
    $("#profile-avatar").textContent = String(name).trim().charAt(0).toUpperCase() || "R";
    $("#profile-provider").textContent = "Email and password";
    $("#profile-created").textContent = user.created_at ? new Date(user.created_at).toLocaleDateString() : "—";
    $("#profile-id").textContent = user.id;
    const roleNode = $("#profile-role");
    const adminRow = $("#profile-admin-row");
    if (roleNode) roleNode.textContent = "Checking…";
    if (adminRow) adminRow.hidden = true;
    if (supabase && roleNode) {
      supabase.functions.invoke("manage-user-roles", { body: { action: "my-role" } })
        .then(({ data, error }) => {
          if (error || !data?.role) {
            roleNode.textContent = "Role setup pending";
            return;
          }
          const role = String(data.role).toUpperCase();
          roleNode.textContent = role;
          roleNode.className = `role-badge ${role === "OWNER" ? "role-owner" : role === "ADMIN" ? "role-admin" : "role-user"}`;
          if (adminRow) adminRow.hidden = role !== "OWNER" && role !== "ADMIN";
        })
        .catch(() => { roleNode.textContent = "Role setup pending"; });
    }
  }

  modeButtons.forEach((button) => button.addEventListener("click", () => setMode(button.dataset.authMode)));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage(authMessage);
    const isSignup = mode === "signup";
    if (isSignup && !requireLegalConsent()) return;

    if (!supabase) {
      setMessage(authMessage, "Account service setup is not finished yet. Your details were not sent or saved. The site owner must configure Supabase before registration or sign-in can work.", "info");
      return;
    }

    const identifier = identifierInput.value.trim();
    const password = passwordInput.value;
    if (!identifier || !password) return setMessage(authMessage, "Enter your email/username and password.", "error");

    if (isSignup) {
      const username = usernameInput.value.trim();
      if (!USERNAME_PATTERN.test(username)) return setMessage(authMessage, "Username must be 3–20 characters and contain only letters, numbers, or underscores.", "error");
      if (["admin", "administrator", "support", "roblox", "robloxadblocker", "system", "root"].includes(username.toLowerCase())) return setMessage(authMessage, "That username is reserved. Please choose another one.", "error");
      if (!EMAIL_PATTERN.test(identifier)) return setMessage(authMessage, "Enter a valid email address.", "error");
      if (password.length < 8) return setMessage(authMessage, "Use a password with at least 8 characters.", "error");
      if (password !== confirmPasswordInput.value) return setMessage(authMessage, "The passwords do not match.", "error");
    }

    setBusy(submitButton, true, isSignup ? "Creating account…" : "Signing in…");
    try {
      if (isSignup) {
        const username = usernameInput.value.trim();
        const legalAcceptance = createLegalAcceptanceRecord();
        const { data, error } = await supabase.auth.signUp({
          email: identifier.toLowerCase(),
          password,
          options: {
            emailRedirectTo: accountRedirectUrl(),
            data: { username, display_name: username, ...legalAcceptance }
          }
        });
        if (error) throw error;
        if (data.session) {
          setMessage(authMessage, "Your account has been created and you are signed in.", "success");
        } else {
          setMessage(authMessage, "Account created. Check your email and click the confirmation link before signing in.", "success");
        }
      } else if (EMAIL_PATTERN.test(identifier)) {
        const { error } = await supabase.auth.signInWithPassword({ email: identifier.toLowerCase(), password });
        if (error) throw error;
        setMessage(authMessage, "Signed in successfully.", "success");
      } else {
        const { data, error } = await supabase.functions.invoke("login-with-username", {
          body: { username: identifier, password }
        });
        if (error) throw error;
        if (!data?.access_token || !data?.refresh_token) throw new Error("Username sign-in returned an invalid session. Please try again.");
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token
        });
        if (sessionError) throw sessionError;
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
    if (!supabase) return setMessage(authMessage, "Password recovery is not available until the account service is connected.", "info");
    const email = identifierInput.value.trim();
    if (!EMAIL_PATTERN.test(email)) {
      identifierInput.focus();
      return setMessage(authMessage, "Enter the email address linked to your account to receive a password-reset link.", "info");
    }
    const button = $("#forgot-password");
    button.disabled = true;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.toLowerCase(), { redirectTo: accountRedirectUrl() });
      if (error) throw error;
      setMessage(authMessage, "If an account exists for that email, a password-reset link will be sent.", "success");
    } catch (error) {
      setMessage(authMessage, friendlyError(error), "error");
    } finally { button.disabled = false; }
  });

  $("#recovery-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!supabase) return;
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
    setMode("signup");
    return;
  }

  try {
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

    const callbackParams = new URLSearchParams(window.location.search);
    const callbackHash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const callbackError = callbackParams.get("error_description") || callbackHash.get("error_description") || callbackParams.get("error") || callbackHash.get("error");
    if (callbackError && !data.session?.user) setMessage(authMessage, callbackError, "error");
  } catch (error) {
    setMessage(authMessage, `Could not initialize account services: ${friendlyError(error)}`, "error");
  }
})();
