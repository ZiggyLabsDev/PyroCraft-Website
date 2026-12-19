const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../vote/vote.js"), "utf8");

async function setup(initialVotes, resetZones = []) {
  let now = Date.parse("2026-03-01T22:30:00Z");
  class ClockDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
    toLocaleTimeString() {
      return this.toISOString();
    }
  }
  const values = new Map();
  if (initialVotes)
    values.set("pyrocraft_voted_links", JSON.stringify(initialVotes));
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const timers = new Map();
  let nextTimer = 0;
  const cards = [
    "voteTopG",
    "votePlanetMinecraft",
    "voteMinecraftServerList",
    "voteMinecraftServers",
    "voteMinecraftBuzz",
  ].map((id) => {
    const originalNode = { cloneNode: () => ({ textContent: "Vote →" }) };
    const arrow = {
      textContent: "Vote →",
      cloneNode: () => ({ childNodes: [originalNode] }),
      replaceChildren: (...nodes) => {
        arrow.textContent = nodes.map((node) => node.textContent).join("");
      },
    };
    const card = { id, arrow, style: {}, href: true, disabled: false };
    card.getAttribute = (name) =>
      name === "data-external-link"
        ? id
        : name === "aria-disabled" && card.disabled
          ? "true"
          : null;
    card.hasAttribute = (name) => name === "href" && card.href;
    card.querySelector = () => arrow;
    card.addEventListener = (event, listener) => {
      card.click = listener;
    };
    return card;
  });
  const resetTimes = resetZones.map((tz) => ({
    textContent: `Midnight ${tz}`,
    getAttribute: () => tz,
  }));
  const document = {
    querySelectorAll: (selector) =>
      selector === ".update-preview[data-external-link]"
        ? cards
        : selector === "time[data-reset-tz]"
          ? resetTimes
          : [],
    getElementById: () => null,
  };
  vm.runInNewContext(source, {
    window: {
      pyroTextReady: Promise.resolve({
        page: {
          messages: { voted: "Voted ✓", localTime: "{original} ({time})" },
        },
        format: (template, values) =>
          template.replace(/\{(\w+)\}/g, (_, key) => values[key]),
      }),
    },
    document,
    localStorage: storage,
    Date: ClockDate,
    console,
    setTimeout: (callback, delay) => {
      const id = ++nextTimer;
      timers.set(id, { callback, due: now + delay });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
  });
  await new Promise(setImmediate);
  return {
    cards,
    storage,
    resetTimes,
    setTime: (time) => {
      now = Date.parse(time);
    },
    runTimers: () => {
      for (const [id, timer] of timers) {
        if (timer.due <= now) {
          timers.delete(id);
          timer.callback();
        }
      }
    },
  };
}

test("vote resets are calculated at click time and disabled links are ignored", async () => {
  const { cards, storage, setTime } = await setup();
  setTime("2026-03-01T23:30:00Z");
  for (const card of cards.slice(0, 4)) card.click({ defaultPrevented: false });
  cards[4].href = false;
  cards[4].click({ defaultPrevented: false });
  cards[4].href = true;
  cards[4].disabled = true;
  cards[4].click({ defaultPrevented: false });
  cards[4].disabled = false;
  cards[4].click({ defaultPrevented: true });
  const votes = JSON.parse(storage.getItem("pyrocraft_voted_links"));
  assert.equal(votes.voteTopG, Date.parse("2026-03-02T05:30:00Z"));
  assert.equal(votes.votePlanetMinecraft, Date.parse("2026-03-02T05:00:00Z"));
  assert.equal(
    votes.voteMinecraftServerList,
    Date.parse("2026-03-02T23:00:00Z"),
  );
  assert.equal(votes.voteMinecraftServers, Date.parse("2026-03-02T00:00:00Z"));
  assert.equal(votes.voteMinecraftBuzz, undefined);
});

test("local reset displays use the next reset and refresh at midnight", async () => {
  const { resetTimes, setTime, runTimers } = await setup(null, [
    "ET",
    "CET",
    "UTC",
  ]);
  assert.deepEqual(
    resetTimes.map((el) => el.textContent),
    [
      "Midnight ET (2026-03-02T05:00:00.000Z)",
      "Midnight CET (2026-03-01T23:00:00.000Z)",
      "Midnight UTC (2026-03-02T00:00:00.000Z)",
    ],
  );
  setTime("2026-03-08T05:00:00Z");
  runTimers();
  assert.deepEqual(
    resetTimes.map((el) => el.textContent),
    [
      "Midnight ET (2026-03-09T04:00:00.000Z)",
      "Midnight CET (2026-03-08T23:00:00.000Z)",
      "Midnight UTC (2026-03-09T00:00:00.000Z)",
    ],
  );
});

test("Planet Minecraft resets at midnight Eastern across DST transitions", async () => {
  const { cards, storage, setTime } = await setup();
  const cases = [
    ["2026-01-15T12:00:00Z", "2026-01-16T05:00:00Z"],
    ["2026-07-15T12:00:00Z", "2026-07-16T04:00:00Z"],
    ["2026-03-07T12:00:00Z", "2026-03-08T05:00:00Z"],
    ["2026-03-08T05:00:00Z", "2026-03-09T04:00:00Z"],
    ["2026-10-31T12:00:00Z", "2026-11-01T04:00:00Z"],
    ["2026-11-01T04:00:00Z", "2026-11-02T05:00:00Z"],
    ["2026-11-01T03:59:59Z", "2026-11-01T04:00:00Z"],
  ];
  for (const [click, reset] of cases) {
    setTime(click);
    cards[1].click({ defaultPrevented: false });
    const votes = JSON.parse(storage.getItem("pyrocraft_voted_links"));
    assert.equal(votes.votePlanetMinecraft, Date.parse(reset), click);
  }
});

test("existing 24-hour Planet Minecraft cooldowns migrate to Eastern midnight once", async () => {
  const oldExpiry = Date.parse("2026-03-02T22:00:00Z");
  const { cards, storage } = await setup({ votePlanetMinecraft: oldExpiry });
  let votes = JSON.parse(storage.getItem("pyrocraft_voted_links"));
  assert.equal(votes.votePlanetMinecraft, Date.parse("2026-03-02T05:00:00Z"));
  assert.equal(votes.planetResetVersion, 1);
  assert.equal(cards[1].arrow.textContent, "Voted ✓");
  const secondLoad = await setup(votes);
  votes = JSON.parse(secondLoad.storage.getItem("pyrocraft_voted_links"));
  assert.equal(votes.votePlanetMinecraft, Date.parse("2026-03-02T05:00:00Z"));
});

test("vote indicator clears when the cooldown expires", async () => {
  const { cards, storage, setTime, runTimers } = await setup();
  cards[0].click({ defaultPrevented: false });
  assert.equal(cards[0].arrow.textContent, "Voted ✓");
  setTime("2026-03-02T03:30:00Z");
  cards[0].click({ defaultPrevented: false });
  setTime("2026-03-02T04:30:00Z");
  runTimers();
  assert.equal(cards[0].arrow.textContent, "Voted ✓");
  setTime("2026-03-02T09:30:00Z");
  runTimers();
  assert.equal(cards[0].arrow.textContent, "Vote →");
  assert.equal(cards[0].style.opacity, "");
  assert.equal(
    JSON.parse(storage.getItem("pyrocraft_voted_links")).voteTopG,
    undefined,
  );
});
