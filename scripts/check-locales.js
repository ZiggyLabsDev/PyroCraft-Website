const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const ignored = new Set([".git", "node_modules"]);

function pages(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory())
      return ignored.has(entry.name)
        ? []
        : pages(path.join(directory, entry.name));
    return entry.name === "index.html"
      ? [path.join(directory, entry.name)]
      : [];
  });
}

function compareCatalogs(english, dutch, location) {
  if (
    typeof english !== typeof dutch ||
    Array.isArray(english) !== Array.isArray(dutch) ||
    english === null ||
    dutch === null
  ) {
    throw new Error(`${location}: catalog types differ`);
  }
  if (typeof english === "string") {
    const placeholders = (value) =>
      [...value.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(",");
    if (placeholders(english) !== placeholders(dutch))
      throw new Error(`${location}: placeholders differ`);
  } else if (typeof english === "object") {
    const keys = Object.keys(english).sort();
    if (keys.join("\0") !== Object.keys(dutch).sort().join("\0"))
      throw new Error(`${location}: catalog keys differ`);
    if (
      Object.hasOwn(english, "$ref") &&
      keys.some((key) => english[key] !== dutch[key])
    ) {
      throw new Error(`${location}: shared references differ`);
    }
    for (const key of keys)
      compareCatalogs(english[key], dutch[key], `${location}.${key}`);
  } else if (english !== dutch) {
    throw new Error(`${location}: unexpected non-text value`);
  }
}

function validateReferences(value, common, location) {
  if (!value || typeof value !== "object") return;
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
      throw new Error(`${location}: invalid shared reference ${key}`);
    }
    return;
  }
  for (const [key, item] of Object.entries(value))
    validateReferences(item, common, `${location}.${key}`);
}

const shared = JSON.parse(
  fs.readFileSync(path.join(root, "en-shared.json"), "utf8"),
);
const dutchShared = JSON.parse(
  fs.readFileSync(path.join(root, "nl-shared.json"), "utf8"),
);
compareCatalogs(shared, dutchShared, "nl-shared.json");
for (const [label, catalog] of [
  ["en-shared.json", shared],
  ["nl-shared.json", dutchShared],
]) {
  if (
    !catalog.common ||
    typeof catalog.common !== "object" ||
    Array.isArray(catalog.common) ||
    Object.values(catalog.common).some((value) => typeof value !== "string")
  ) {
    throw new Error(`${label}: invalid common text`);
  }
  validateReferences(catalog, catalog.common, label);
}

for (const file of pages(root)) {
  const html = fs.readFileSync(file, "utf8");
  if (!html.trim()) continue;
  const catalogPath = html.match(/data-page-text="([^"]+)"/)?.[1];
  if (!catalogPath) throw new Error(`${file}: missing page catalog`);
  const catalog = JSON.parse(
    fs.readFileSync(path.join(root, catalogPath), "utf8"),
  );
  const dutchPath = catalogPath.replace(/(^|\/)en-/, "$1nl-");
  if (dutchPath === catalogPath)
    throw new Error(`${file}: invalid English catalog path`);
  const dutch = JSON.parse(fs.readFileSync(path.join(root, dutchPath), "utf8"));
  compareCatalogs(catalog, dutch, dutchPath);
  validateReferences(catalog, shared.common, catalogPath);
  validateReferences(dutch, dutchShared.common, dutchPath);
  const textKeys = [
    ...Array.from(html.matchAll(/<!--i18n:(t\d+)-->/g), (match) => match[1]),
    ...Array.from(
      html.matchAll(/data-i18n-text="(t\d+)"/g),
      (match) => match[1],
    ),
  ];
  const sharedKeys = Array.from(
    html.matchAll(/data-i18n-shared="([^"]+)"/g),
    (match) => match[1],
  );
  for (const key of sharedKeys) {
    if (typeof shared.common[key] !== "string")
      throw new Error(`${file}: missing shared text ${key}`);
  }
  const attributeKeys = Array.from(
    html.matchAll(/data-i18n-attrs="([^"]+)"/g),
    (match) => {
      const mapping = JSON.parse(
        match[1].replaceAll("&quot;", '"').replaceAll("&amp;", "&"),
      );
      return Object.values(mapping);
    },
  ).flat();

  for (const [label, keys, values] of [
    ["text", textKeys, catalog.text],
    ["attributes", attributeKeys, catalog.attributes],
  ]) {
    if (!values || new Set(keys).size !== keys.length)
      throw new Error(`${file}: duplicate or missing ${label} keys`);
    if (keys.length !== Object.keys(values).length)
      throw new Error(`${file}: unmatched ${label} entries`);
    for (const key of keys) {
      if (
        typeof values[key] !== "string" &&
        (!values[key] ||
          typeof values[key] !== "object" ||
          !Object.hasOwn(values[key], "$ref"))
      ) {
        throw new Error(`${file}: missing ${label} entry ${key}`);
      }
    }
  }
  console.log(`OK ${path.relative(root, file)}`);
}
