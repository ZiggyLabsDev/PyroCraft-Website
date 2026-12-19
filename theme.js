(() => {
  const themeKey = "pyrocraft-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  let preference = "system";
  let storageError = false;

  try {
    const saved = localStorage.getItem(themeKey);
    if (["system", "dark", "light"].includes(saved)) preference = saved;
  } catch (error) {
    console.warn("Could not read display preferences.", error);
    storageError = true;
  }

  function applyTheme() {
    document.documentElement.dataset.theme =
      preference === "system"
        ? systemTheme.matches
          ? "dark"
          : "light"
        : preference;
    document.documentElement.style.colorScheme =
      document.documentElement.dataset.theme;
  }

  function reportStorageError() {
    window.pyroTextReady
      .then(({ shared }) => {
        let message = document.querySelector("#preference-error");
        if (!message) {
          message = document.createElement("p");
          message.id = "preference-error";
          message.className = "preference-error";
          message.setAttribute("role", "status");
          document.body.append(message);
        }
        message.textContent = shared.general.preferenceError;
      })
      .catch(() => {});
  }

  function savePreference(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      console.warn("Could not save display preference.", error);
      reportStorageError();
    }
  }

  applyTheme();
  systemTheme.addEventListener("change", () => {
    if (preference === "system") applyTheme();
  });

  document.addEventListener("DOMContentLoaded", () => {
    const menus = [...document.querySelectorAll(".switcher-menu")];
    const hoverCapable = window.matchMedia("(hover: hover)");
    for (const menu of menus) {
      const summary = menu.querySelector("summary");
      let pinned = false;
      const close = () => {
        pinned = false;
        menu.open = false;
      };

      menu.addEventListener("pointerenter", (event) => {
        if (hoverCapable.matches && event.pointerType === "mouse")
          menu.open = true;
      });
      menu.addEventListener("pointerleave", (event) => {
        if (
          event.pointerType === "mouse" &&
          !pinned &&
          !menu.querySelector(":focus-visible")
        )
          menu.open = false;
      });
      summary.addEventListener("click", (event) => {
        event.preventDefault();
        pinned = !pinned;
        menu.open = pinned;
        if (pinned)
          menus
            .filter((other) => other !== menu)
            .forEach((other) => {
              other.dispatchEvent(new Event("close-switcher"));
            });
      });
      menu.addEventListener("close-switcher", close);
      menu.addEventListener("focusout", (event) => {
        if (!menu.contains(event.relatedTarget) && !menu.matches(":hover"))
          close();
      });
      menu.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && menu.open) {
          event.preventDefault();
          close();
          summary.focus();
        }
      });
      document.addEventListener("pointerdown", (event) => {
        if (!menu.contains(event.target)) close();
      });
    }
    document.querySelectorAll(".theme-switch input").forEach((input) => {
      input.checked = input.value === preference;
      input.addEventListener("change", () => {
        preference = input.value;
        applyTheme();
        savePreference(themeKey, preference);
        document.querySelectorAll(".theme-switch input").forEach((option) => {
          option.checked = option.value === preference;
        });
      });
    });
    if (storageError) reportStorageError();
  });
})();
