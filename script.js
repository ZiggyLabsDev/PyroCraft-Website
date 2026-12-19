const siteRoot = new URL(".", document.currentScript.src);
window.pyroTextReady
  .then(({ shared, format }) => {
    const text = shared.dashboard;
    const copyAddressButtons = document.querySelectorAll(".copy-address");
    const openInfoButtons = document.querySelectorAll(".open-info");
    const closeInfoButton = document.querySelector("#close-info");
    const infoModal = document.querySelector("#info-modal");
    const brandLogo = document.querySelector("#brand-logo");
    const easterEgg = document.querySelector("#easter-egg");
    const statsUrl = new URL("data/stats.json", siteRoot);
    const workerStatsUrl =
      "https://pyrocraft-stats-worker.ziggylabsdev.workers.dev/stats";

    function renderRestartTime() {
      const restartTime = document.querySelector("#restart-time");
      const countdown = document.querySelector("#restart-countdown");

      if (!restartTime && !countdown) return;

      const TIME_ZONE = "America/Denver";
      const RESTART_HOUR = 20; // 8 PM Mountain Time

      const mountainDateFormatter = new Intl.DateTimeFormat("en-US", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });

      const mountainDateTimeFormatter = new Intl.DateTimeFormat("en-US", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      });

      const localTimeFormatter = new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      });

      // Get date/time components in a specified time zone.
      function getParts(formatter, date) {
        return Object.fromEntries(
          formatter
            .formatToParts(date)
            .map(({ type, value }) => [type, Number(value)]),
        );
      }

      // Convert a Mountain Time calendar date and hour
      // into an actual UTC timestamp.
      function mountainTimeToUTC(year, month, day, hour) {
        const wallClockUTC = Date.UTC(year, month - 1, day, hour);

        const parts = getParts(
          mountainDateTimeFormatter,
          new Date(wallClockUTC),
        );

        const mountainAsUTC = Date.UTC(
          parts.year,
          parts.month - 1,
          parts.day,
          parts.hour,
          parts.minute,
          parts.second,
        );

        const offset = mountainAsUTC - wallClockUTC;

        return new Date(wallClockUTC - offset);
      }

      // Find the next upcoming daily restart.
      function getNextRestart(now) {
        const today = getParts(mountainDateFormatter, now);

        let restart = mountainTimeToUTC(
          today.year,
          today.month,
          today.day,
          RESTART_HOUR,
        );

        // If today's restart has passed, use tomorrow's.
        if (restart <= now) {
          const tomorrow = new Date(
            Date.UTC(today.year, today.month - 1, today.day + 1),
          );

          restart = mountainTimeToUTC(
            tomorrow.getUTCFullYear(),
            tomorrow.getUTCMonth() + 1,
            tomorrow.getUTCDate(),
            RESTART_HOUR,
          );
        }

        return restart;
      }

      let nextRestart = getNextRestart(new Date());

      // Display the restart time in the visitor's time zone.
      function updateDisplay() {
        const now = new Date();

        // Recalculate after a restart passes.
        if (now >= nextRestart) {
          nextRestart = getNextRestart(now);
        }

        if (restartTime) {
          restartTime.textContent = format(text.localTime, {
            time: localTimeFormatter.format(nextRestart),
          });
        }

        if (countdown) {
          const remaining = Math.max(0, nextRestart.getTime() - now.getTime());

          const hours = Math.floor(remaining / 3_600_000);
          const minutes = Math.floor((remaining % 3_600_000) / 60_000);
          const seconds = Math.floor((remaining % 60_000) / 1_000);

          countdown.textContent = format(text.countdown, { hours, minutes });
        }
      }

      // Update immediately.
      updateDisplay();

      // Prevent duplicate intervals if called again.
      clearInterval(renderRestartTime.timer);

      renderRestartTime.timer = setInterval(updateDisplay, 1000);
    }

    const elements = {
      serverAddress: document.querySelector("#server-address"),
      serverStatus: document.querySelector("#server-status"),
      serverStatusDot: document.querySelector("#server-status-dot"),
      serverVersion: document.querySelector("#server-version"),
      statsFreshness: document.querySelector("#stats-freshness"),
      playersLabel: document.querySelector("#players-label"),
      onlineCount: document.querySelector("#online-count"),
      uptimeValue: document.querySelector("#uptime-value"),
      uptimeDetail: document.querySelector("#uptime-detail"),
      uptimeProgress: document.querySelector("#uptime-progress"),
      uptimePeriod: document.querySelector("#uptime-period"),
      playerList: document.querySelector("#player-list"),
      chartLine: document.querySelector("#chart-line"),
      chartArea: document.querySelector("#chart-area"),
      chartPoints: document.querySelector("#chart-points"),
      chartYLabels: document.querySelector("#chart-y-labels"),
      chartScroll: document.querySelector("#chart-scroll"),
      chartSvg: document.querySelector("#chart-svg"),
      chartLatest: document.querySelector("#chart-latest"),
      chartLabels: document.querySelector("#chart-labels"),
      chartStats: document.querySelector("#chart-stats"),
      chartEmpty: document.querySelector("#chart-empty"),
      historyFreshness: document.querySelector("#history-freshness"),
    };

    function formatChartTime(timestamp) {
      return new Date(timestamp).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
    }

    function formatChartTick(timestamp, includeDay) {
      const date = new Date(timestamp);
      if (!includeDay) return formatChartTime(date);
      return `${date.toLocaleDateString([], { weekday: "short" })} ${formatChartTime(date)}`;
    }

    // Control points share each endpoint's y, so the curve never overshoots the data.
    function smoothPath(coords) {
      if (coords.length === 1) return `M${coords[0][0]} ${coords[0][1]}`;
      return coords.reduce((path, [x, y], index) => {
        if (index === 0) return `M${x} ${y}`;
        const [prevX, prevY] = coords[index - 1];
        const midX = ((prevX + x) / 2).toFixed(1);
        return `${path} C${midX} ${prevY} ${midX} ${y} ${x} ${y}`;
      }, "");
    }

    let chartState = null;

    function setupChartHover() {
      const svg = elements.chartLine?.ownerSVGElement;
      const wrap = svg?.closest(".chart-wrap");
      if (!svg || !wrap) return;
      const guide = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "line",
      );
      guide.setAttribute("class", "chart-guide");
      guide.setAttribute("y1", "20");
      guide.setAttribute("y2", "200");
      guide.style.display = "none";
      svg.appendChild(guide);
      const tip = document.createElement("div");
      tip.className = "chart-tooltip";
      tip.hidden = true;
      wrap.appendChild(tip);

      const hide = () => {
        guide.style.display = "none";
        tip.hidden = true;
      };
      svg.addEventListener("pointermove", (event) => {
        if (!chartState) return hide();
        const rect = svg.getBoundingClientRect();
        const wrapRect = wrap.getBoundingClientRect();
        const pointerX =
          ((event.clientX - rect.left) / rect.width) * chartState.width;
        let nearest = 0;
        chartState.xs.forEach((x, index) => {
          if (
            Math.abs(x - pointerX) < Math.abs(chartState.xs[nearest] - pointerX)
          )
            nearest = index;
        });
        const point = chartState.pointsData[nearest];
        const x = chartState.xs[nearest];
        const y = chartState.ys[nearest];
        guide.setAttribute("x1", x);
        guide.setAttribute("x2", x);
        guide.style.display = "";
        const players = Number(point.players);
        const date = new Date(point.time);
        tip.innerHTML = `<strong>${escapeHtml(format(players === 1 ? text.player : text.players, { count: players }))}</strong><span>${date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })} · ${formatChartTime(point.time)}</span>${point.online === false ? `<span>${escapeHtml(text.serverOffline)}</span>` : ""}`;
        tip.hidden = false;
        const left =
          rect.left - wrapRect.left + (x / chartState.width) * rect.width;
        tip.style.left = `${Math.min(Math.max(left, tip.offsetWidth / 2), wrapRect.width - tip.offsetWidth / 2)}px`;
        tip.style.top = `${rect.top - wrapRect.top + (y / 220) * rect.height}px`;
      });
      svg.addEventListener("pointerleave", hide);
      elements.chartScroll?.addEventListener("scroll", () => {
        hide();
        const scroll = elements.chartScroll;
        if (chartState && Math.abs(scroll.scrollWidth - chartState.width) < 1) {
          chartState.rightOffset =
            (scroll.scrollWidth - scroll.clientWidth - scroll.scrollLeft) /
            scroll.scrollWidth;
        }
      });
    }

    function renderChart(history, now = Date.now(), preserveScroll = false) {
      const scroll = elements.chartScroll;
      const rightOffset =
        preserveScroll && chartState ? chartState.rightOffset : 0;
      const duration = 96 * 60 * 60 * 1000;
      const startTime = now - duration;
      const pointsData = Array.isArray(history)
        ? history
            .filter((point) => {
              const time = Date.parse(point.time);
              return (
                typeof point.players === "number" &&
                Number.isFinite(point.players) &&
                Number.isFinite(time) &&
                time >= startTime &&
                time <= now
              );
            })
            .sort(
              (first, second) =>
                Date.parse(first.time) - Date.parse(second.time),
            )
        : [];
      if (!pointsData.length || !elements.chartLine) {
        chartState = null;
        elements.chartLine?.removeAttribute("d");
        elements.chartArea?.removeAttribute("d");
        if (elements.chartPoints) elements.chartPoints.replaceChildren();
        if (elements.chartYLabels) elements.chartYLabels.replaceChildren();
        if (elements.chartLatest)
          elements.chartLatest.textContent = text.noOnline;
        if (elements.chartLabels) elements.chartLabels.replaceChildren();
        if (elements.chartStats) elements.chartStats.replaceChildren();
        if (elements.chartEmpty) {
          elements.chartEmpty.textContent = text.noActivity;
          elements.chartEmpty.hidden = false;
        }
        return;
      }
      elements.chartEmpty.hidden = true;
      const width = elements.chartSvg.getBoundingClientRect().width;
      if (!width) return;
      elements.chartSvg.setAttribute("viewBox", `0 0 ${width} 220`);
      const chartTop = 30;
      const baseline = 200;
      const chartHeight = baseline - chartTop;
      const peakPlayers = Math.max(
        ...pointsData.map((point) => Number(point.players)),
        1,
      );
      const maxPlayers = peakPlayers + (peakPlayers % 2);
      if (elements.chartYLabels) {
        elements.chartYLabels.replaceChildren(
          ...[maxPlayers, maxPlayers / 2, 0].map((value) => {
            const label = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "text",
            );
            label.setAttribute("x", "8");
            const y = baseline - (value / maxPlayers) * chartHeight;
            label.setAttribute("y", String(y + 4));
            label.textContent = Number.isInteger(value)
              ? String(value)
              : value.toFixed(1);
            return label;
          }),
        );
      }
      const coords = pointsData.map((point) => {
        const x = ((Date.parse(point.time) - startTime) / duration) * width;
        const y = baseline - (Number(point.players) / maxPlayers) * chartHeight;
        return [Number(x.toFixed(1)), Number(y.toFixed(1))];
      });
      const points = coords.map(([x, y]) => `${x} ${y}`);
      const line = smoothPath(coords);
      chartState = {
        pointsData,
        endTime: now,
        width,
        rightOffset,
        xs: coords.map(([x]) => x),
        ys: coords.map(([, y]) => y),
      };
      elements.chartLine.setAttribute("d", line);
      elements.chartLine.classList.add("chart-draw");
      elements.chartArea?.setAttribute(
        "d",
        `${line} L${coords.at(-1)[0]} ${baseline} L${coords[0][0]} ${baseline} Z`,
      );
      if (elements.chartPoints) {
        elements.chartPoints.replaceChildren(
          ...points.map((point, index) => {
            const [cx, cy] = point.split(" ");
            const circle = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "circle",
            );
            circle.setAttribute("cx", cx);
            circle.setAttribute("cy", cy);
            circle.setAttribute("r", index === points.length - 1 ? "5" : "3");
            circle.setAttribute("class", "chart-point");
            return circle;
          }),
        );
      }
      if (elements.chartLatest) {
        const latestPlayers = Number(pointsData.at(-1).players);
        elements.chartLatest.textContent = format(text.lastSample, {
          count: latestPlayers,
        });
      }
      if (elements.chartLabels) {
        elements.chartLabels.replaceChildren(
          ...Array.from({ length: 9 }, (_, index) => {
            const label = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "text",
            );
            label.setAttribute("x", String((width * index) / 8));
            label.setAttribute("y", "217");
            label.setAttribute(
              "text-anchor",
              index === 0 ? "start" : index === 8 ? "end" : "middle",
            );
            label.textContent = formatChartTick(
              startTime + (duration * index) / 8,
              true,
            );
            return label;
          }),
        );
      }
      if (elements.chartStats) {
        const counts = pointsData.map((point) => Number(point.players));
        const average =
          counts.reduce((sum, value) => sum + value, 0) / counts.length;
        elements.chartStats.innerHTML = `<span>${escapeHtml(text.peak)} <strong>${Math.max(...counts)}</strong></span><span>${escapeHtml(text.average)} <strong>${average.toFixed(1)}</strong></span><span>${escapeHtml(text.low)} <strong>${Math.min(...counts)}</strong></span>`;
      }
      scroll.scrollLeft =
        scroll.scrollWidth - scroll.clientWidth - rightOffset * width;
    }

    function renderPlayers(players = [], onlineCount = null) {
      if (!elements.playerList || !Array.isArray(players) || !players.length) {
        if (elements.playerList) {
          elements.playerList.textContent =
            onlineCount === 0 ? text.noPlayers : text.namesUnavailable;
          elements.playerList.className = "activity-list empty-state";
        }
        return;
      }
      elements.playerList.className = "activity-list";

      const visiblePlayers = players.slice(0, 5);
      const remainingPlayers = Math.max(players.length - 5, 0);

      elements.playerList.innerHTML = `
		${visiblePlayers
      .map(
        (player) => `
			<div class="activity-item player-row">
				<p>
					<strong>${escapeHtml(player.name)}</strong>
					<span>${escapeHtml(player.location || text.exploring)}</span>
				</p>
				<i class="online-dot"></i>
			</div>
		`,
      )
      .join("")}

		${
      remainingPlayers > 0
        ? `
			<div class="plus-more" id="plus-more">
				${escapeHtml(format(text.morePlayers, { count: remainingPlayers }))}
			</div>
		`
        : ""
    }
	`;
    }

    function escapeHtml(value) {
      return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
    }

    function calculateUptime(history) {
      const checks = history || [];
      if (!checks.length) return null;
      return {
        percent: Number(
          (
            (checks.filter((point) => point.online !== false).length /
              checks.length) *
            100
          ).toFixed(1),
        ),
        detail: format(checks.length === 1 ? text.oneCheck : text.checks, {
          count: checks.length,
        }),
        period: format(text.lastChecks, { count: checks.length }),
      };
    }

    async function fetchJsonWithTimeout(url, label) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok)
          throw new Error(`${label} returned ${response.status}`);
        return await response.json();
      } finally {
        clearTimeout(timeout);
      }
    }

    async function fetchLiveStatus(address) {
      const s = await fetchJsonWithTimeout(
        `https://api.mcstatus.io/v2/status/java/${encodeURIComponent(address)}`,
        "Live status",
      );
      if (typeof s.online !== "boolean")
        throw new Error("Invalid live status response");
      return {
        online: s.online,
        version: s.version?.name_clean || s.version?.name || null,
        players: {
          online: s.online
            ? Number.isFinite(s.players?.online)
              ? s.players.online
              : null
            : 0,
          max: s.players?.max ?? null,
          list: (s.players?.list || []).map((player) => ({
            name: player.name_clean || player.name_raw || player.name,
            initial: (player.name_clean || player.name || "?")
              .charAt(0)
              .toUpperCase(),
            color: "orange",
            location: text.onlineNow,
          })),
        },
      };
    }

    async function fetchWorkerStats() {
      const stats = await fetchJsonWithTimeout(workerStatsUrl, "Stats Worker");
      if (
        stats?.dataState !== "live" ||
        !Array.isArray(stats.history) ||
        !Number.isFinite(Date.parse(stats.updatedAt)) ||
        typeof stats.serverAddress !== "string" ||
        typeof stats.online !== "boolean" ||
        !stats.players ||
        typeof stats.players !== "object"
      ) {
        throw new Error("Stats Worker returned invalid data");
      }
      return stats;
    }

    async function loadStats() {
      try {
        let stats;
        let usingSnapshot = false;
        try {
          stats = await fetchWorkerStats();
        } catch (error) {
          console.warn(
            "Stats Worker unavailable; using saved stats snapshot.",
            error,
          );
          usingSnapshot = true;
          const response = await fetch(statsUrl, { cache: "no-store" });
          if (!response.ok) throw new Error("Saved stats snapshot unavailable");
          stats = await response.json();
          if (!stats || !Array.isArray(stats.history))
            throw new Error("Invalid saved stats snapshot");
        }
        if (elements.historyFreshness) {
          const updatedAt = new Date(stats.updatedAt);
          const timestamp = Number.isFinite(updatedAt.getTime())
            ? updatedAt.toLocaleString()
            : text.timeUnavailable;
          elements.historyFreshness.textContent = format(text.historyTime, {
            description: usingSnapshot
              ? text.savedSnapshot
              : text.historyUpdated,
            time: timestamp,
          });
        }
        let checkedAt = stats.updatedAt;
        let isLive = false;
        if (stats.serverAddress) {
          try {
            const live = await fetchLiveStatus(stats.serverAddress);
            const history = [...(stats.history || [])];
            if (Number.isFinite(live.players.online))
              history.push({
                time: new Date().toISOString(),
                players: live.players.online,
                online: live.online,
              });
            stats = {
              ...stats,
              ...live,
              version: live.version || stats.version,
              history,
            };
            checkedAt = new Date().toISOString();
            isLive = true;
          } catch (error) {
            console.warn(
              "Live status failed; using the last saved check.",
              error,
            );
          }
        }
        const statusClass =
          stats.online === true
            ? "status-online"
            : stats.online === false
              ? "status-offline"
              : "status-unknown";
        if (elements.serverStatus)
          elements.serverStatus.textContent =
            stats.online === true
              ? isLive
                ? text.serverOnline
                : text.lastOnline
              : stats.online === false
                ? isLive
                  ? text.serverOffline
                  : text.lastOffline
                : text.statusUnavailable;
        if (elements.serverStatusDot)
          elements.serverStatusDot.className = statusClass;
        if (elements.playersLabel)
          elements.playersLabel.textContent = isLive
            ? text.onlineNow
            : text.lastPlayers;
        if (elements.serverVersion)
          elements.serverVersion.textContent = stats.version
            ? format(text.javaVersion, { version: stats.version })
            : text.javaEdition;
        const versionNumber = stats.version?.match(/\d+(?:\.\d+)+/)?.[0];
        if (versionNumber)
          document.querySelectorAll(".join-version").forEach((element) => {
            element.textContent = format(text.joinVersion, {
              version: versionNumber,
            });
          });
        if (elements.statsFreshness) {
          const checkedDate = new Date(checkedAt);
          elements.statsFreshness.textContent =
            (Number.isFinite(checkedDate.getTime())
              ? format(text.lastChecked, { time: checkedDate.toLocaleString() })
              : text.lastCheckUnavailable) +
            (usingSnapshot ? text.snapshotSuffix : "");
        }
        const online = Number.isFinite(stats.players?.online)
          ? stats.players.online
          : null;
        const max = Number.isFinite(stats.players?.max)
          ? stats.players.max
          : null;
        if (elements.onlineCount)
          elements.onlineCount.textContent =
            online === null
              ? text.unavailable
              : max === null
                ? `${online}`
                : `${online} / ${max}`;
        const uptime = stats.uptime || calculateUptime(stats.history);
        if (
          elements.uptimeValue &&
          elements.uptimeDetail &&
          elements.uptimeProgress &&
          elements.uptimePeriod &&
          Number.isFinite(uptime?.percent)
        ) {
          elements.uptimeValue.innerHTML = `${uptime.percent}<span class="stat-unit">%</span>`;
          elements.uptimeDetail.textContent =
            uptime.detail || text.uptimeHistory;
          elements.uptimeProgress.style.width = `${Math.min(uptime.percent, 100)}%`;
          elements.uptimePeriod.textContent = uptime.period || "--";
        } else if (
          elements.uptimeValue &&
          elements.uptimeDetail &&
          elements.uptimeProgress &&
          elements.uptimePeriod
        ) {
          elements.uptimeValue.textContent = text.collecting;
          elements.uptimeDetail.textContent = text.waiting;
          elements.uptimeProgress.style.width = "0%";
          elements.uptimePeriod.textContent = "--";
        }
        renderPlayers(stats.players?.list, online);
        renderChart(stats.history);
      } catch (error) {
        console.warn("Could not load server stats.", error);
        if (elements.serverStatus)
          elements.serverStatus.textContent = text.statusUnavailable;
        if (elements.serverStatusDot)
          elements.serverStatusDot.className = "status-unknown";
        if (elements.statsFreshness)
          elements.statsFreshness.textContent = text.serverDataError;
        if (elements.playerList)
          elements.playerList.textContent = text.playerDataError;
        if (elements.chartEmpty)
          elements.chartEmpty.textContent = text.activityDataError;
        if (elements.historyFreshness)
          elements.historyFreshness.textContent = text.historyError;
      }
    }

    loadStats();
    setupChartHover();
    if (elements.chartScroll && typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => {
        if (chartState)
          renderChart(chartState.pointsData, chartState.endTime, true);
      }).observe(elements.chartScroll);
    }
    renderRestartTime();

    copyAddressButtons.forEach((button) =>
      button.addEventListener("click", async () => {
        const joinSection = button.closest(".join-section");
        const address = joinSection?.querySelector(
          ".server-address strong",
        )?.textContent;
        if (
          !address ||
          address === text.loadingAddress ||
          address === text.addressUnavailable
        )
          return;
        const feedback = joinSection.querySelector(".copy-feedback");
        try {
          await navigator.clipboard.writeText(address);
          button.textContent = text.addressCopied;
          button.setAttribute("aria-label", text.addressCopiedLabel);
          if (feedback) feedback.textContent = text.copySuccess;
        } catch (error) {
          console.warn("Could not copy server address.", error);
          if (feedback) feedback.textContent = text.copyError;
        }
        window.setTimeout(() => {
          button.textContent = text.copyAddress;
          button.setAttribute("aria-label", text.copyAddressLabel);
        }, 1600);
      }),
    );

    let activeInfoButton = null;
    function setInfoModal(open) {
      if (!infoModal) return;
      infoModal.hidden = !open;
      document.body.classList.toggle("modal-open", open);
      if (open) closeInfoButton?.focus();
      else activeInfoButton?.focus();
    }

    openInfoButtons.forEach((button) =>
      button.addEventListener("click", () => {
        activeInfoButton = button;
        setInfoModal(true);
      }),
    );
    closeInfoButton?.addEventListener("click", () => setInfoModal(false));
    infoModal?.addEventListener("click", (event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.hasAttribute("data-close-info")
      )
        setInfoModal(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && infoModal && !infoModal.hidden)
        setInfoModal(false);
      if (event.key === "Tab" && infoModal && !infoModal.hidden) {
        const focusable = [
          ...infoModal.querySelectorAll(
            "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
          ),
        ].filter((element) => element.getClientRects().length > 0);
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!first) return;
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            !infoModal.contains(document.activeElement))
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last ||
            !infoModal.contains(document.activeElement))
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    let logoClickCount = 0;
    let logoClickTimer;
    let easterEggTimer;

    brandLogo?.addEventListener("click", (event) => {
      logoClickCount += 1;
      window.clearTimeout(logoClickTimer);
      logoClickTimer = window.setTimeout(() => {
        logoClickCount = 0;
      }, 1200);
      if (logoClickCount !== 5 || !easterEgg) return;
      event.preventDefault();
      logoClickCount = 0;
      easterEgg.textContent = text.easterEgg;
      easterEgg.hidden = false;
      easterEgg.classList.add("is-visible");
      window.clearTimeout(easterEggTimer);
      easterEggTimer = window.setTimeout(() => {
        easterEgg.classList.remove("is-visible");
        easterEggTimer = window.setTimeout(() => {
          easterEgg.hidden = true;
        }, 220);
      }, 10000);
    });
  })
  .catch((error) =>
    console.error("Could not initialize dashboard text.", error),
  );
