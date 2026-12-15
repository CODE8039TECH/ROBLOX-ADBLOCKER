(() => {
  const config = window.RAB_CONFIG || {};
  // This is a GitHub Pages project site, so retain its repository path even if
  // an older cached config.js is served briefly after deployment.
  const configuredBase = String(config.basePath || "").trim();
  const inferredProjectBase = window.location.hostname.endsWith("github.io") &&
    window.location.pathname.startsWith("/ROBLOX-ADBLOCKER/") ? "/ROBLOX-ADBLOCKER" : "";
  const cleanBase = (configuredBase || inferredProjectBase).replace(/\/$/, "");
  const routeMap = {
    home: "/",
    download: "/download/",
    pricing: "/pricing/",
    activate: "/activate/",
    account: "/account/",
    admin: "/admin/",
    privacy: "/privacy/",
    terms: "/terms/"
  };
  const routeUrl = (route) => `${cleanBase}${routeMap[route] || "/"}`;
  const apiUrl = (path) => `${String(config.apiBaseUrl || "").replace(/\/$/, "")}${path}`;
  const hasApi = () => Boolean(String(config.apiBaseUrl || "").trim());
  const hasReleases = () => Boolean(String(config.githubReleasesUrl || "").trim());

  document.querySelectorAll("[data-route]").forEach((link) => {
    const route = link.getAttribute("data-route");
    link.setAttribute("href", routeUrl(route));
    if (routeMap[route] && window.location.pathname.replace(/\/$/, "") === routeUrl(route).replace(/\/$/, "")) {
      link.setAttribute("aria-current", "page");
    }
  });

  document.querySelectorAll("[data-release-link]").forEach((link) => {
    const repoUrl = String(config.githubRepositoryUrl || "https://github.com/CODE8039TECH/ROBLOX-ADBLOCKER").replace(/\/$/, "");
    const releasesUrl = String(config.githubReleasesUrl || `${repoUrl}/releases`).trim();
    // The release page always exists as a destination, even before binaries are published.
    // Do not render a fake/disabled download button when no installer exists.
    link.href = releasesUrl;
    link.classList.remove("is-disabled");
    link.removeAttribute("aria-disabled");
    link.removeAttribute("tabindex");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  });

  document.querySelectorAll("[data-repository-link]").forEach((link) => {
    if (config.githubRepositoryUrl) {
      link.href = config.githubRepositoryUrl;
      link.classList.remove("is-disabled");
      link.removeAttribute("aria-disabled");
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    } else {
      link.href = routeUrl("download");
      link.classList.add("is-disabled");
      link.setAttribute("aria-disabled", "true");
    }
  });

  const mobileToggle = document.querySelector(".mobile-menu-toggle");
  const nav = document.querySelector(".site-nav");
  if (mobileToggle && nav) {
    mobileToggle.addEventListener("click", () => {
      const open = mobileToggle.getAttribute("aria-expanded") === "true";
      mobileToggle.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("is-open", !open);
    });
    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
      mobileToggle.setAttribute("aria-expanded", "false");
      nav.classList.remove("is-open");
    }));
  }

  document.querySelectorAll("[data-year]").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });

  const apiStatus = document.querySelector("[data-api-status]");
  if (apiStatus) {
    apiStatus.textContent = hasApi() ? "API URL configured" : "Backend not connected yet";
    apiStatus.classList.toggle("status-live", hasApi());
  }

  const message = (node, text, type = "info") => {
    if (!node) return;
    node.textContent = text;
    node.className = `form-message ${type}`;
    node.hidden = false;
  };
  const jsonRequest = async (path, options = {}) => {
    const response = await fetch(apiUrl(path), {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  };

  // Admin console: administrator token is entered by the operator and held only in memory.
  // It is never saved to localStorage, cookies, or shipped in the website source.
  const adminForm = document.querySelector("#admin-auth-form");
  const adminTokenInput = document.querySelector("#admin-token");
  const adminPanel = document.querySelector("#admin-panel");
  const adminAuthMessage = document.querySelector("#admin-auth-message");
  let adminToken = "";

  const adminRequest = (path, options = {}) => jsonRequest(path, {
    ...options,
    headers: { Authorization: `Bearer ${adminToken}`, ...(options.headers || {}) }
  });

  const renderAdminKeys = (keys) => {
    const output = document.querySelector("#generated-keys");
    const list = document.querySelector("#generated-key-list");
    if (!output || !list) return;
    list.replaceChildren();
    keys.forEach((key) => {
      const item = document.createElement("li");
      const code = document.createElement("code");
      code.textContent = key;
      const copy = document.createElement("button");
      copy.className = "button button-small button-secondary";
      copy.type = "button";
      copy.textContent = "Copy";
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(key); copy.textContent = "Copied"; }
        catch { copy.textContent = "Select to copy"; }
      });
      item.append(code, copy);
      list.append(item);
    });
    output.hidden = keys.length === 0;
  };

  const loadAdminLicenses = async () => {
    const tbody = document.querySelector("#license-table-body");
    const status = document.querySelector("#admin-table-message");
    if (!tbody) return;
    try {
      const data = await adminRequest("/api/v1/admin/licenses");
      tbody.replaceChildren();
      (data.licenses || []).forEach((license) => {
        const tr = document.createElement("tr");
        const values = [license.id, new Date(license.createdAt).toLocaleString(), license.status];
        values.forEach((value) => {
          const td = document.createElement("td");
          td.textContent = String(value ?? "—");
          tr.append(td);
        });
        const actionCell = document.createElement("td");
        if (license.status !== "revoked") {
          const button = document.createElement("button");
          button.className = "button button-small button-danger";
          button.type = "button";
          button.textContent = "Revoke";
          button.addEventListener("click", async () => {
            if (!window.confirm("Revoke this license? The activated app will stop validating.")) return;
            button.disabled = true;
            try {
              await adminRequest("/api/v1/admin/licenses/revoke", {
                method: "POST", body: JSON.stringify({ licenseId: license.id })
              });
              await loadAdminLicenses();
              message(status, "License revoked.", "success");
            } catch (error) {
              button.disabled = false;
              message(status, error.message, "error");
            }
          });
          actionCell.append(button);
        } else {
          actionCell.textContent = "—";
        }
        tr.append(actionCell);
        tbody.append(tr);
      });
      message(status, `${(data.licenses || []).length} license records loaded. Full keys are never shown again after generation.`, "success");
    } catch (error) {
      message(status, error.message, "error");
    }
  };

  if (adminForm) {
    adminForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!hasApi()) return message(adminAuthMessage, "Set apiBaseUrl in assets/js/config.js and deploy the Worker first.", "error");
      const candidate = adminTokenInput.value.trim();
      if (!candidate) return message(adminAuthMessage, "Enter your server-side admin API token.", "error");
      adminToken = candidate;
      const button = adminForm.querySelector("button[type='submit']");
      button.disabled = true;
      try {
        await adminRequest("/api/v1/admin/licenses");
        adminPanel.hidden = false;
        adminTokenInput.value = "";
        message(adminAuthMessage, "Admin access verified for this page session. Closing or refreshing the page clears it.", "success");
        await loadAdminLicenses();
      } catch (error) {
        adminToken = "";
        message(adminAuthMessage, error.message, "error");
      } finally { button.disabled = false; }
    });
  }

  const generateForm = document.querySelector("#generate-license-form");
  if (generateForm) {
    generateForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const count = Number(new FormData(generateForm).get("count"));
      const button = generateForm.querySelector("button[type='submit']");
      const status = document.querySelector("#admin-generate-message");
      button.disabled = true;
      try {
        const data = await adminRequest("/api/v1/admin/licenses/generate", {
          method: "POST", body: JSON.stringify({ count })
        });
        renderAdminKeys(data.keys || []);
        message(status, "Keys generated. Copy and store them now: their full values cannot be retrieved again.", "success");
        await loadAdminLicenses();
      } catch (error) { message(status, error.message, "error"); }
      finally { button.disabled = false; }
    });
  }

  const logoutButton = document.querySelector("#admin-logout");
  if (logoutButton) logoutButton.addEventListener("click", () => {
    adminToken = "";
    if (adminPanel) adminPanel.hidden = true;
    if (adminTokenInput) adminTokenInput.value = "";
    renderAdminKeys([]);
    message(adminAuthMessage, "Admin session cleared from this page.", "info");
  });

  // The v1 activation screen deliberately does not collect or consume keys in a browser.
  // One-time keys must be redeemed by the signed desktop client, not a random browser tab.
})();
