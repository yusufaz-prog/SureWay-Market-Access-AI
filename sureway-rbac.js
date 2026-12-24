(() => {
  "use strict";

  const ROLE_WORKSPACES = {
    driver: "driver",
    truck_owner: "truck-owner",
    cargo_owner: "cargo",
    sme: "smes",
    fuel_station: "fuel",
    manufacturer: "manufacturer",
    buyer: "buyer",
    farmer: "farmer",
    admin: "admin"
  };

  const TAB_PERMISSIONS = {
    onboard: Object.keys(ROLE_WORKSPACES),
    insights: Object.keys(ROLE_WORKSPACES),
    driver: ["driver"],
    "truck-owner": ["truck_owner"],
    cargo: ["cargo_owner"],
    smes: ["sme"],
    fuel: ["fuel_station"],
    manufacturer: ["manufacturer"],
    buyer: ["buyer"],
    farmer: ["farmer"],
    admin: ["admin"]
  };

  const normalize = value =>
    String(value || "").trim().toLowerCase()
      .replace(/[\s-]+/g, "_");

  function activeRole() {
    return normalize(
      document.getElementById("swaActiveRole")?.value
    );
  }

  function createWorkspace(id, heading, description) {
    if (document.getElementById(id)) return;

    const section = document.createElement("section");
    section.id = id;
    section.className = "tab";

    const card = document.createElement("div");
    card.className = "card";

    const title = document.createElement("h2");
    title.textContent = heading;

    const message = document.createElement("p");
    message.className = "muted";
    message.textContent = description;

    card.append(title, message);
    section.appendChild(card);

    (document.querySelector("main") || document.body)
      .appendChild(section);
  }

  function prepareWorkspaces() {
    createWorkspace(
      "driver",
      "Driver Dashboard",
      "Manage your driver profile, assignments, routes and verification."
    );

    createWorkspace(
      "truck-owner",
      "Fleet Management",
      "Manage your trucks, drivers, availability and fleet operations."
    );

    createWorkspace(
      "buyer",
      "Buyer Dashboard",
      "Manage procurement requests, suppliers and purchases."
    );

    createWorkspace(
      "farmer",
      "Farmer Dashboard",
      "Manage agricultural products, availability and marketplace orders."
    );
  }

  function updateNavigation(role) {
    document.querySelectorAll("#nav button[data-tab]")
      .forEach(button => {
        const tab = button.dataset.tab;
        const permitted = TAB_PERMISSIONS[tab];

        if (permitted) {
          button.hidden = !permitted.includes(role);
        }
      });
  }

  function routeToRole(role) {
    const normalized = normalize(role);
    const workspace = ROLE_WORKSPACES[normalized];

    if (!workspace) {
      console.warn("Unknown SureWay role:", role);
      return;
    }

    updateNavigation(normalized);

    if (typeof window.showTab === "function") {
      window.showTab(workspace, null);
    }
  }

  function installRouter() {
    prepareWorkspaces();

    const originalShowTab = window.showTab;

    if (typeof originalShowTab === "function" &&
        !originalShowTab.__swaProtected) {

      const protectedShowTab = function(tabId, button) {
        const role = activeRole();
        const permitted = TAB_PERMISSIONS[tabId];

        if (permitted && !permitted.includes(role)) {
          console.warn(
            "SureWay: workspace access denied:",
            tabId
          );
          return false;
        }

        return originalShowTab.apply(this, arguments);
      };

      protectedShowTab.__swaProtected = true;
      window.showTab = protectedShowTab;
    }

    const activateButton =
      document.getElementById("swaActivate");

    if (activateButton && !activateButton.dataset.rbacWrapped) {
      const originalHandler = activateButton.onclick;

      if (typeof originalHandler === "function") {
        activateButton.onclick = async function(event) {
          await originalHandler.call(this, event);

          const message =
            document.getElementById("swaRoleMessage")
              ?.textContent || "";

          if (/successfully/i.test(message)) {
            routeToRole(activeRole());
          }
        };

        activateButton.dataset.rbacWrapped = "true";
      }
    }

    const role = activeRole();
    if (role) routeToRole(role);
  }

  window.SureWayRBAC = {
    routeToRole,
    prepareWorkspaces,
    getRoleWorkspaces: () => ({ ...ROLE_WORKSPACES })
  };

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      installRouter,
      { once: true }
    );
  } else {
    installRouter();
  }
})();
