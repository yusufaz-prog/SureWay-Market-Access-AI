/* SureWay Market Access AI — Authentication & Role Management */
(() => {
  "use strict";

  const API = "https://sureway-market-access-api-mvp.onrender.com";
  const TK = "surewayAuthToken";
  const UK = "surewayAuthUser";

  const PUBLIC_ROLES = [
    ["driver", "Driver"],
    ["truck_owner", "Truck Owner"],
    ["cargo_owner", "Cargo Owner"],
    ["sme", "SME"],
    ["fuel_station", "Fuel Station"],
    ["manufacturer", "Manufacturer"],
    ["buyer", "Buyer"],
    ["farmer", "Farmer"]
  ];

  let user = {};
  let roleCatalog = PUBLIC_ROLES;

  const $ = id => document.getElementById(id);
  const token = () => sessionStorage.getItem(TK) || "";

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);

  async function api(path, method = "GET", payload) {
    const headers = { Accept: "application/json" };

    if (payload !== undefined)
      headers["Content-Type"] = "application/json";

    if (token())
      headers.Authorization = "Bearer " + token();

    const response = await fetch(API + path, {
      method,
      headers,
      ...(payload !== undefined
        ? { body: JSON.stringify(payload) }
        : {})
    });

    const raw = await response.text();
    let data = {};

    try { data = raw ? JSON.parse(raw) : {}; }
    catch { data = { message: raw }; }

    if (!response.ok)
      throw new Error(data.message || `API error ${response.status}`);

    return data;
  }

  function unwrap(data) {
    return data?.user || data?.data?.user || data?.data || data;
  }

  function saveSession(data) {
    if (!data?.token)
      throw new Error("Backend did not return a JWT token.");

    sessionStorage.setItem(TK, data.token);
    user = data.user || {};
    sessionStorage.setItem(UK, JSON.stringify(user));
  }

  function logout() {
    sessionStorage.removeItem(TK);
    sessionStorage.removeItem(UK);
    user = {};
    draw();
  }

  function memberships() {
    const list = Array.isArray(user.roles) ? user.roles : [];

    return list.map(r => typeof r === "string"
      ? { role: r, status: "approved" }
      : r
    );
  }

  function roleName(role) {
    return PUBLIC_ROLES.find(r => r[0] === role)?.[1]
      || String(role || "Member");
  }

  function activeRole() {
    return user.activeRole || "";
  }

  function statusName(status) {
    return String(status || "pending").toLowerCase();
  }

  async function refreshAccount() {
    const [me, roles] = await Promise.all([
      api("/api/auth/me"),
      api("/api/auth/roles")
    ]);

    user = unwrap(me);
    sessionStorage.setItem(UK, JSON.stringify(user));

    const catalog = roles.roles || roles.data?.roles ||
      roles.data || roles;

    if (Array.isArray(catalog)) {
      roleCatalog = catalog.map(r =>
        Array.isArray(r) ? r :
        typeof r === "string" ? [r, roleName(r)] :
        [r.value || r.role || r.name,
         r.label || r.displayName || r.name || r.role]
      ).filter(r => r[0]);
    }

    draw();
  }

  function draw() {
    const access = $("swaAccess");
    const account = $("swaAccount");

    if (!access || !account) return;

    if (!token()) {
      access.hidden = false;
      account.hidden = true;
      return;
    }

    access.hidden = true;
    account.hidden = false;

    const roles = memberships();
    const active = activeRole();

    const approved = roles.filter(r =>
      statusName(r.status) === "approved" ||
      statusName(r.status) === "active"
    );

    const pending = roles.filter(r =>
      statusName(r.status) === "pending"
    );

    account.innerHTML = `
      <div class="swa-card">
        <h2>Welcome, ${esc(user.fullName || "SureWay member")}</h2>

        <p>Account status: Authenticated</p>
        <p>Active role:
          <b>${esc(roleName(active) || "Not assigned")}</b>
        </p>

        <h3>Your role memberships</h3>

        <div id="swaRoleList">
          ${roles.length ? roles.map(r => `
            <div class="swa-role">
              <b>${esc(roleName(r.role))}</b>
              <span class="swa-status">
                ${esc(statusName(r.status))}
              </span>
              ${r.role === active ? " · Active" : ""}
            </div>
          `).join("") :
          "<p>No role memberships returned yet.</p>"}
        </div>

        <h3>Switch active role</h3>
        <label>
          Approved role
          <select id="swaActiveRole">
            ${approved.map(r => `
              <option value="${esc(r.role)}"
                ${r.role === active ? "selected" : ""}>
                ${esc(roleName(r.role))}
              </option>
            `).join("")}
          </select>
        </label>

        <button id="swaActivate" type="button"
          ${approved.length ? "" : "disabled"}>
          Activate selected role
        </button>

        <h3>Request another role</h3>
        <label>
          Select role
          <select id="swaRequestedRole">
            ${roleCatalog.map(r => `
              <option value="${esc(r[0])}">
                ${esc(r[1])}
              </option>
            `).join("")}
          </select>
        </label>

        <button id="swaRequestRole" type="button">
          Request role
        </button>

        <p id="swaRoleMessage" role="status"></p>

        <button id="swaRefresh" type="button">
          Refresh account
        </button>

        <button id="swaLogout" type="button">
          Sign out
        </button>
      </div>
    `;

    $("swaLogout").onclick = logout;

    $("swaRefresh").onclick = async () => {
      try {
        await refreshAccount();
        roleMessage("Account refreshed.", true);
      } catch (e) {
        roleMessage(e.message, false);
      }
    };

    $("swaActivate").onclick = activateRole;
    $("swaRequestRole").onclick = requestRole;
  }

  function roleMessage(message, success) {
    const el = $("swaRoleMessage");
    if (!el) return;

    el.textContent = message;
    el.style.color = success ? "#19d6a0" : "#ff7777";
  }

  async function activateRole() {
    const role = $("swaActiveRole").value;
    if (!role) return;

    try {
      $("swaActivate").disabled = true;

      const result = await api(
        "/api/auth/roles/active",
        "PATCH",
        { role }
      );

      if (result.user) user = result.user;
      else await refreshAccount();

      sessionStorage.setItem(UK, JSON.stringify(user));
      draw();
      roleMessage("Active role updated successfully.", true);

    } catch (e) {
      roleMessage(e.message, false);
    } finally {
      if ($("swaActivate"))
        $("swaActivate").disabled = false;
    }
  }

  async function requestRole() {
    const role = $("swaRequestedRole").value;

    try {
      $("swaRequestRole").disabled = true;

      await api(
        "/api/auth/roles/request",
        "POST",
        { role }
      );

      await refreshAccount();
      roleMessage(
        "Role request submitted. Await approval before using it.",
        true
      );

    } catch (e) {
      roleMessage(e.message, false);
    } finally {
      if ($("swaRequestRole"))
        $("swaRequestRole").disabled = false;
    }
  }

  function init() {
    if ($("swaAuth")) return;

    const style = document.createElement("style");

    style.textContent = `
      #swaAuth {
        max-width:1180px;
        margin:16px auto;
        padding:0 16px;
        color:#eaf6ff;
      }
      #swaAuth .swa-card {
        background:linear-gradient(145deg,#0a2b45,#061f37);
        border:1px solid rgba(82,215,245,.28);
        border-radius:18px;
        padding:20px;
      }
      #swaAuth h2 {color:#f2fbff}
      #swaAuth h3 {color:#65ddf5;margin-top:24px}
      #swaAuth p {color:#a9c5d8}
      #swaAuth label {
        display:block;
        margin:12px 0;
        color:#dcecf6;
        font-weight:700;
      }
      #swaAuth input,#swaAuth select {
        width:100%;
        padding:12px;
        margin-top:6px;
        box-sizing:border-box;
        background:#06172b;
        color:#eefaff;
        border:1px solid rgba(104,177,215,.35);
        border-radius:10px;
      }
      #swaAuth button {
        padding:12px 17px;
        margin:8px 6px 8px 0;
        border:0;
        border-radius:10px;
        font-weight:700;
        cursor:pointer;
        background:linear-gradient(100deg,#19d6a0,#16a8df);
        color:#031b2d;
      }
      #swaAuth button:disabled {opacity:.5}
      #swaAuth .swa-role {
        display:flex;
        justify-content:space-between;
        gap:12px;
        flex-wrap:wrap;
        padding:12px;
        margin:8px 0;
        border:1px solid rgba(82,215,245,.2);
        border-radius:10px;
        background:#08243d;
      }
      #swaAuth .swa-status {
        color:#19d6a0;
        text-transform:capitalize;
      }
      #swaLogin,#swaRegister {margin-top:15px}
      #swaAuth [hidden] {display:none!important}
      #swaAuth .swa-tabs {
        display:flex;
        gap:8px;
      }
      #swaAuth .swa-tabs button {
        background:#103653;
        color:#bceeff;
      }
      #swaAuth .swa-msg {
        margin-top:12px;
        padding:10px;
      }
      @media(max-width:600px) {
        #swaAuth {padding:0 12px}
        #swaAuth .swa-card {padding:15px}
      }
    `;

    document.head.appendChild(style);

    const box = document.createElement("section");
    box.id = "swaAuth";

    box.innerHTML = `
      <div class="swa-card">
        <div id="swaAccount" hidden></div>

        <div id="swaAccess">
          <h2>SureWay Account Access</h2>
          <p>Create your account or sign in.</p>

          <div class="swa-tabs">
            <button id="swaLoginTab" type="button">
              Sign in
            </button>
            <button id="swaRegTab" type="button">
              Create account
            </button>
          </div>

          <form id="swaLogin">
            <label>Phone number or email
              <input id="swaIdentity" required autocomplete="username">
            </label>

            <label>Password
              <input id="swaPass" type="password"
                required autocomplete="current-password">
            </label>

            <button type="submit">Sign in securely</button>
          </form>

          <form id="swaRegister" hidden>
            <label>Full name
              <input id="swaName" required>
            </label>

            <label>Phone number
              <input id="swaPhone" type="tel" required>
            </label>

            <label>Email (optional)
              <input id="swaEmail" type="email">
            </label>

            <label>Role
              <select id="swaRole">
                ${PUBLIC_ROLES.map(r =>
                  `<option value="${r[0]}">${r[1]}</option>`
                ).join("")}
              </select>
            </label>

            <label>State
              <input id="swaState">
            </label>

            <label>LGA
              <input id="swaLga">
            </label>

            <label>Address
              <input id="swaAddress">
            </label>

            <label>Password (minimum 8 characters)
              <input id="swaNewPass" type="password"
                minlength="8" required>
            </label>

            <button type="submit">Create SureWay account</button>
          </form>

          <div id="swaMessage" class="swa-msg"
            role="status" aria-live="polite"></div>
        </div>
      </div>
    `;

    const header = document.querySelector("header");
    if (header) header.insertAdjacentElement("afterend", box);
    else document.body.prepend(box);

    const msg = (text, ok) => {
      $("swaMessage").textContent = text;
      $("swaMessage").style.color = ok ? "#19d6a0" : "#ff7777";
    };

    function tab(login) {
      $("swaLogin").hidden = !login;
      $("swaRegister").hidden = login;
    }

    $("swaLoginTab").onclick = () => tab(true);
    $("swaRegTab").onclick = () => tab(false);

    $("swaLogin").onsubmit = async e => {
      e.preventDefault();

      const b = e.currentTarget.querySelector("button");
      b.disabled = true;

      try {
        const identity = $("swaIdentity").value.trim();
        const payload = { password: $("swaPass").value };

        if (identity.includes("@"))
          payload.email = identity.toLowerCase();
        else
          payload.phone = identity;

        saveSession(await api("/api/auth/login", "POST", payload));
        await refreshAccount();
        msg("Signed in successfully.", true);

      } catch (error) {
        msg(error.message, false);
      } finally {
        b.disabled = false;
      }
    };

    $("swaRegister").onsubmit = async e => {
      e.preventDefault();

      const b = e.currentTarget.querySelector("button");
      b.disabled = true;

      try {
        const payload = {
          fullName: $("swaName").value.trim(),
          phone: $("swaPhone").value.trim(),
          email: $("swaEmail").value.trim() || undefined,
          password: $("swaNewPass").value,
          role: $("swaRole").value,
          state: $("swaState").value.trim() || undefined,
          lga: $("swaLga").value.trim() || undefined,
          address: $("swaAddress").value.trim() || undefined
        };

        saveSession(await api(
          "/api/auth/register",
          "POST",
          payload
        ));

        await refreshAccount();
        msg("Account created successfully.", true);

      } catch (error) {
        msg(error.message, false);
      } finally {
        b.disabled = false;
      }
    };

    draw();

    if (token()) {
      refreshAccount().catch(error => {
        console.warn("SureWay account refresh:", error.message);
        roleMessage(error.message, false);
      });
    }
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else
    init();

})();
