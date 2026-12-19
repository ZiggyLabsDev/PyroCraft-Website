window.pyroTextReady
  .then(({ page, format }) => {
    const text = page.messages;
    const easternFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const easternParts = (time) =>
      Object.fromEntries(
        easternFormatter
          .formatToParts(new Date(time))
          .filter((part) => part.type !== "literal")
          .map((part) => [part.type, Number(part.value)]),
      );
    const getEasternResetMs = (nowMs) => {
      const today = easternParts(nowMs);
      const nextDate = Date.UTC(today.year, today.month - 1, today.day + 1);
      // 05:00 UTC is at or after Eastern midnight, including DST transition days.
      const estimate = nextDate + 5 * 60 * 60 * 1000;
      const local = easternParts(estimate);
      const offset =
        Date.UTC(
          local.year,
          local.month - 1,
          local.day,
          local.hour,
          local.minute,
          local.second,
        ) - estimate;
      return nextDate - offset;
    };

    const getNextMidnightMs = (tz, nowMs) => {
      if (tz === "ET") return getEasternResetMs(nowMs);
      const now = new Date(nowMs);
      const resetHour = tz === "CET" ? 23 : 0;
      const nextReset = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate(),
          resetHour,
          0,
          0,
        ),
      );
      if (nextReset.getTime() <= nowMs) {
        nextReset.setUTCDate(nextReset.getUTCDate() + 1);
      }
      return nextReset.getTime();
    };

    document.querySelectorAll("time[data-reset-tz]").forEach((el) => {
      const tz = el.getAttribute("data-reset-tz");
      const original = el.textContent;
      const updateTime = () => {
        const now = Date.now();
        const reset = getNextMidnightMs(tz, now);
        const localTime = new Date(reset).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
          timeZoneName: "short",
        });
        el.textContent = format(text.localTime, { original, time: localTime });
        setTimeout(updateTime, reset - now);
      };
      updateTime();
    });

    // Track clicked vote links in localStorage
    const STORAGE_KEY = "pyrocraft_voted_links";
    const savedVotes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const nowMs = Date.now();
    if (savedVotes.planetResetVersion !== 1) {
      if (Number.isFinite(savedVotes.votePlanetMinecraft)) {
        savedVotes.votePlanetMinecraft = getEasternResetMs(
          savedVotes.votePlanetMinecraft - 24 * 60 * 60 * 1000,
        );
      }
      savedVotes.planetResetVersion = 1;
    }

    const getNextResetMs = (linkId) => {
      const now = Date.now();
      if (linkId === "voteTopG") return now + 6 * 60 * 60 * 1000;
      const tz =
        linkId === "votePlanetMinecraft"
          ? "ET"
          : linkId === "voteMinecraftServerList"
            ? "CET"
            : "UTC";
      return getNextMidnightMs(tz, now);
    };

    document
      .querySelectorAll(".update-preview[data-external-link]")
      .forEach((card) => {
        const id = card.getAttribute("data-external-link");
        const arrow = card.querySelector(".update-arrow");
        const originalArrow = arrow?.cloneNode(true);
        let resetTimer;

        const showVote = () => {
          clearTimeout(resetTimer);
          const remaining = savedVotes[id] - Date.now();
          if (!(remaining > 0)) {
            delete savedVotes[id];
            card.style.opacity = "";
            if (arrow && originalArrow) {
              arrow.replaceChildren(
                ...[...originalArrow.childNodes].map((node) =>
                  node.cloneNode(true),
                ),
              );
            }
            localStorage.setItem(STORAGE_KEY, JSON.stringify(savedVotes));
            return;
          }
          card.style.opacity = "0.65";
          if (arrow) arrow.textContent = text.voted;
          resetTimer = setTimeout(showVote, remaining);
        };

        if (savedVotes[id] && savedVotes[id] > nowMs) {
          showVote();
        } else {
          delete savedVotes[id];
        }

        card.addEventListener("click", (event) => {
          if (
            event.defaultPrevented ||
            !card.hasAttribute("href") ||
            card.getAttribute("aria-disabled") === "true"
          )
            return;
          savedVotes[id] = getNextResetMs(id);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(savedVotes));
          showVote();
        });
      });

    // 3. Save & Copy Minecraft Username
    const IGN_KEY = "pyrocraft_saved_ign";
    const ignInput = document.getElementById("mc-ign-input");
    const copyBtn = document.getElementById("copy-ign-btn");

    if (ignInput && copyBtn) {
      // Restore saved username if present
      const savedIgn = localStorage.getItem(IGN_KEY);
      if (savedIgn) ignInput.value = savedIgn;

      // Save as they type (strip spaces since MC usernames have none)
      ignInput.addEventListener("input", () => {
        ignInput.value = ignInput.value.replace(/\s+/g, "");
        localStorage.setItem(IGN_KEY, ignInput.value);
      });

      copyBtn.addEventListener("click", async () => {
        const username = ignInput.value.trim();
        if (!username) {
          ignInput.focus();
          return;
        }
        try {
          await navigator.clipboard.writeText(username);
          copyBtn.textContent = text.copied;
          setTimeout(() => {
            copyBtn.textContent = text.copyUsername;
          }, 2000);
        } catch {
          ignInput.select();
          document.execCommand("copy");
        }
      });
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedVotes));
  })
  .catch((error) => console.error("Could not initialize vote text.", error));
