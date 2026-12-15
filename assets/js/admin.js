(async () => {
  const config = window.RAB_CONFIG || {};
  const root = document;
  const statusBox = root.querySelector("#admin-status");
  const signin = root.querySelector("#admin-signin");
  const denied = root.querySelector("#admin-denied");
  const deniedText = root.querySelector("#admin-denied-text");
  const dashboard = root.querySelector("#admin-dashboard");
  const usersBody = root.querySelector("#role-users-body");
  const actionMessage = root.querySelector("#role-action-message");
  const setStatus = (message, kind = "info") => {
    statusBox.textContent = message;
    statusBox.className = `notice ${kind === "error" ? "notice-error" : "notice-info"}`;
    statusBox.hidden = false;
  };
  const showMessage = (message, kind = "info") => {
    actionMessage.textContent = message;
    actionMessage.className = `form-message ${kind}`;
    actionMessage.hidden = false;
  };
  const hideMessage = () => { actionMessage.hidden = true; };
  const roleClass = (role) => role === "OWNER" ? "role-owner" : role === "ADMIN" ? "role-admin" : "role-user";
  const dateText = (value) => value ? new Date(value).toLocaleDateString() : "—";
  const makeCell = (text) => {
    const td = document.createElement("td");
    td.textContent = String(text ?? "");
    return td;
  };
  const makeBadge = (role) => {
    const badge = document.createElement("span");
    badge.className = `role-badge ${roleClass(role)}`;
    badge.textContent = role;
    return badge;
  };

  const url = String(config.supabaseUrl || "").trim();
  const key = String(config.supabasePublishableKey || "").trim();
  if (!url || !key) {
    setStatus("The Supabase website configuration is missing. Configure the Project URL and Publishable key in assets/js/config.js.", "error");
    return;
  }

  let supabase;
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    supabase = createClient(url, key, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } });
  } catch {
    setStatus("Could not load the account service. Check your internet connection and Supabase configuration.", "error");
    return;
  }

  async function invoke(action, extra = {}) {
    const { data, error } = await supabase.functions.invoke("manage-user-roles", { body: { action, ...extra } });
    if (error) {
      let message = error.message || "Role service request failed.";
      try {
        const body = await error.context?.json?.();
        if (body?.error) message = body.error;
      } catch { /* use the SDK error message */ }
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function loadUsers(actorRole) {
    usersBody.replaceChildren();
    const loading = document.createElement("tr");
    const cell = makeCell("Loading accounts…");
    cell.colSpan = 5;
    loading.append(cell);
    usersBody.append(loading);
    const data = await invoke("list-users");
    const users = Array.isArray(data.users) ? data.users : [];
    usersBody.replaceChildren();
    if (!users.length) {
      const row = document.createElement("tr");
      const empty = makeCell("No registered accounts were found.");
      empty.colSpan = 5;
      row.append(empty);
      usersBody.append(row);
      return;
    }
    for (const user of users) {
      const row = document.createElement("tr");
      row.append(makeCell(user.username));
      const idCell = makeCell(user.userId);
      idCell.className = "role-user-id";
      row.append(idCell);
      row.append(makeCell(dateText(user.createdAt)));
      const roleCell = document.createElement("td");
      roleCell.append(makeBadge(user.role));
      row.append(roleCell);
      const actionCell = document.createElement("td");
      if (actorRole === "OWNER" && user.role !== "OWNER") {
        const select = document.createElement("select");
        select.className = "form-select role-select";
        select.setAttribute("aria-label", `New role for ${user.username}`);
        for (const optionValue of ["USER", "ADMIN"]) {
          const option = document.createElement("option");
          option.value = optionValue;
          option.textContent = optionValue;
          option.selected = optionValue === user.role;
          select.append(option);
        }
        const save = document.createElement("button");
        save.type = "button";
        save.className = "button button-primary button-small role-save";
        save.textContent = "Save";
        save.addEventListener("click", async () => {
          save.disabled = true;
          hideMessage();
          try {
            await invoke("set-role", { targetUserId: user.userId, newRole: select.value });
            showMessage(`${user.username}'s role was updated to ${select.value}.`, "success");
            await loadUsers(actorRole);
          } catch (error) {
            showMessage(error.message || "Could not update this account role.", "error");
            save.disabled = false;
          }
        });
        actionCell.append(select, save);
      } else if (user.role === "OWNER") {
        const protectedText = document.createElement("span");
        protectedText.className = "small-print";
        protectedText.textContent = "Protected owner";
        actionCell.append(protectedText);
      } else {
        const viewText = document.createElement("span");
        viewText.className = "small-print";
        viewText.textContent = "View only";
        actionCell.append(viewText);
      }
      row.append(actionCell);
      usersBody.append(row);
    }
    if (users.length >= 200) showMessage("Showing the latest 200 profiles. Pagination can be added when needed.", "info");
  }

  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const user = sessionData.session?.user;
    if (!user) {
      signin.hidden = false;
      setStatus("You are not signed in.");
      return;
    }

    const roleData = await invoke("my-role");
    const role = String(roleData.role || "USER").toUpperCase();
    const username = user.user_metadata?.username || user.email?.split("@")[0] || "Account";
    root.querySelector("#admin-current-user").textContent = username;
    root.querySelector("#admin-current-email").textContent = user.email || "";
    const topBadge = root.querySelector("#admin-current-role");
    topBadge.className = `role-badge ${roleClass(role)}`;
    topBadge.textContent = role;

    if (role !== "OWNER" && role !== "ADMIN") {
      denied.hidden = false;
      deniedText.textContent = `Your account has the USER role. Only OWNER and ADMIN accounts can open this console.`;
      setStatus("Administration access denied.", "error");
      return;
    }

    dashboard.hidden = false;
    setStatus(`Authenticated as ${role}. Permissions were verified by the private Supabase function.`);
    if (role !== "OWNER") {
      root.querySelector("#role-action-heading").textContent = "Access";
      root.querySelector("#role-edit-note").textContent = "ADMIN accounts can view account records but cannot promote, demote, or change any role.";
    }
    await loadUsers(role);
  } catch (error) {
    setStatus(error.message || "The role service is not available. Run the role migration and deploy manage-user-roles.", "error");
  }

  root.querySelector("#refresh-users")?.addEventListener("click", async () => {
    const role = root.querySelector("#admin-current-role")?.textContent || "USER";
    hideMessage();
    try { await loadUsers(role); showMessage("Account list refreshed.", "success"); }
    catch (error) { showMessage(error.message, "error"); }
  });
  root.querySelector("#admin-signout")?.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) showMessage(error.message, "error");
    else window.location.href = "../account/";
  });
})();
