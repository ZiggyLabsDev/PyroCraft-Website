(() => {
  const script = document.currentScript;
  const languageKey = "pyrocraft-language";
  let language = "en";
  let storageError = false;
  try {
    const saved = localStorage.getItem(languageKey);
    if (["en", "nl"].includes(saved)) language = saved;
  } catch (error) {
    console.warn("Could not read language preference.", error);
    storageError = true;
  }
  const pagePath = script.dataset.pageText.replace(
    /(^|\/)en-/,
    `$1${language}-`,
  );
  const pageUrl = new URL(pagePath, script.src);
  const sharedUrl = new URL(`${language}-shared.json`, script.src);
  const domReady = new Promise((resolve) => {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", resolve, { once: true });
    } else {
      resolve();
    }
  });

  function reportStorageError() {
    let message = document.querySelector("#language-preference-error");
    if (!message) {
      message = document.createElement("p");
      message.id = "language-preference-error";
      message.className = "preference-error";
      message.setAttribute("role", "alert");
      document.body.append(message);
    }
    message.textContent =
      "Language preference could not be saved in this browser.";
  }

  domReady.then(() => {
    document.documentElement.lang = language;
    const inputs = document.querySelectorAll(".language-switch input");
    document.querySelectorAll(".language-menu summary").forEach((summary) => {
      summary.dataset.language = language.toUpperCase();
    });
    inputs.forEach((input) => {
      input.checked = input.value === language;
      input.addEventListener("change", () => {
        if (!["en", "nl"].includes(input.value) || input.value === language)
          return;
        try {
          localStorage.setItem(languageKey, input.value);
        } catch (error) {
          console.warn("Could not save language preference.", error);
          inputs.forEach((option) => {
            option.checked = option.value === language;
          });
          reportStorageError();
          return;
        }
        window.location.reload();
      });
    });
    if (storageError) reportStorageError();
  });

  async function readJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} returned ${response.status}`);
    return response.json();
  }

  function resolveCatalog(value, common) {
    if (Array.isArray(value))
      return value.map((item) => resolveCatalog(item, common));
    if (!value || typeof value !== "object") return value;
    if (Object.hasOwn(value, "$ref")) {
      const { $ref: key, prefix = "", suffix = "" } = value;
      if (
        Object.keys(value).some(
          (name) => !["$ref", "prefix", "suffix"].includes(name),
        ) ||
        typeof key !== "string" ||
        typeof prefix !== "string" ||
        typeof suffix !== "string" ||
        !Object.hasOwn(common, key) ||
        typeof common[key] !== "string"
      ) {
        throw new Error(`Invalid shared text reference: ${key}`);
      }
      return prefix + common[key] + suffix;
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        resolveCatalog(item, common),
      ]),
    );
  }

  window.pyroTextReady = Promise.all([
    readJson(pageUrl),
    readJson(sharedUrl),
    domReady,
  ])
    .then(([pageCatalog, sharedCatalog]) => {
      const common = sharedCatalog.common;
      if (!common || typeof common !== "object" || Array.isArray(common))
        throw new Error("Missing shared text");
      const page = resolveCatalog(pageCatalog, common);
      const shared = resolveCatalog(sharedCatalog, common);
      const walker = document.createTreeWalker(
        document.documentElement,
        NodeFilter.SHOW_COMMENT,
      );
      while (walker.nextNode()) {
        const match = /^i18n:(t\d+)$/.exec(walker.currentNode.data);
        if (!match) continue;
        const node = walker.currentNode.nextSibling;
        if (
          !node ||
          node.nodeType !== Node.TEXT_NODE ||
          typeof page.text[match[1]] !== "string"
        ) {
          throw new Error(`Missing page text: ${match[1]}`);
        }
        if (node.data !== page.text[match[1]]) node.data = page.text[match[1]];
      }
      document.querySelectorAll("[data-i18n-attrs]").forEach((element) => {
        const attributes = JSON.parse(element.dataset.i18nAttrs);
        for (const [attribute, key] of Object.entries(attributes)) {
          if (typeof page.attributes[key] !== "string")
            throw new Error(`Missing page attribute: ${key}`);
          element.setAttribute(attribute, page.attributes[key]);
        }
      });
      document.querySelectorAll("[data-i18n-text]").forEach((element) => {
        const key = element.dataset.i18nText;
        if (typeof page.text[key] !== "string")
          throw new Error(`Missing page text: ${key}`);
        element.textContent = page.text[key];
      });
      document.querySelectorAll("[data-i18n-shared]").forEach((element) => {
        const key = element.dataset.i18nShared;
        if (typeof shared.common[key] !== "string")
          throw new Error(`Missing shared text: ${key}`);
        element.textContent = shared.common[key];
      });
      const format = (template, values) =>
        template.replace(/\{(\w+)\}/g, (match, key) => {
          if (!Object.hasOwn(values, key))
            throw new Error(`Missing text parameter: ${key}`);
          return String(values[key]);
        });
      return { page, shared, format };
    })
    .catch(async (error) => {
      console.error("Could not load site text.", error);
      await domReady;
      const message = document.createElement("p");
      message.className = "preference-error";
      message.setAttribute("role", "alert");
      message.textContent =
        "Site text could not be loaded. Please reload the page.";
      document.body.prepend(message);
      throw error;
    });
  // Some pages only contain static text and do not otherwise consume the promise.
  window.pyroTextReady.catch(() => {});
})();
