document.addEventListener("DOMContentLoaded", () => {
	// 1. Convert Midnight CET / UTC to the visitor's local time
	const formatLocalMidnight = (tz) => {
		const now = new Date();
		// CET is UTC+1 (23:00 UTC the previous day = 00:00 CET)
		const utcHour = tz === "CET" ? 23 : 0;
		const targetDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), utcHour, 0, 0));

		return targetDate.toLocaleTimeString([], {
			hour: "numeric",
			minute: "2-digit",
			timeZoneName: "short"
		});
	};

	document.querySelectorAll("time[data-reset-tz]").forEach((el) => {
		const tz = el.getAttribute("data-reset-tz");
		const localTime = formatLocalMidnight(tz);
		el.textContent = `${el.textContent} (${localTime} your time)`;
	});

	// 2. Track clicked vote links in localStorage
	const STORAGE_KEY = "pyrocraft_voted_links";
	const savedVotes = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
	const nowMs = Date.now();

	const getNextResetMs = (linkId) => {
		const now = new Date();
		if (linkId === "voteTopG") return nowMs + 6 * 60 * 60 * 1000; // +6 hours
		if (linkId === "votePlanetMinecraft") return nowMs + 24 * 60 * 60 * 1000; // +24 hours

		// Next Midnight CET (23:00 UTC) or Midnight UTC (00:00 UTC)
		const resetHour = linkId === "voteMinecraftServerList" ? 23 : 0;
		const nextReset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), resetHour, 0, 0));
		if (nextReset.getTime() <= nowMs) {
			nextReset.setUTCDate(nextReset.getUTCDate() + 1);
		}
		return nextReset.getTime();
	};

	document.querySelectorAll(".update-preview[data-external-link]").forEach((card) => {
		const id = card.getAttribute("data-external-link");
		const arrow = card.querySelector(".update-arrow");

		// Mark as voted if cooldown hasn't expired
		if (savedVotes[id] && savedVotes[id] > nowMs) {
			card.style.opacity = "0.65";
			if (arrow) arrow.innerHTML = "Voted ✓";
		} else {
			delete savedVotes[id];
		}

		card.addEventListener("click", () => {
			savedVotes[id] = getNextResetMs(id);
			localStorage.setItem(STORAGE_KEY, JSON.stringify(savedVotes));
			card.style.opacity = "0.65";
			if (arrow) arrow.innerHTML = "Voted ✓";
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
				copyBtn.textContent = "Copied! ✓";
				setTimeout(() => {
					copyBtn.textContent = "Copy Username";
				}, 2000);
			} catch {
				ignInput.select();
				document.execCommand("copy");
			}
		});
	}


	localStorage.setItem(STORAGE_KEY, JSON.stringify(savedVotes));
});
