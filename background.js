const ALARM_NAME = "tabReloadAlarm";

// listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
	if (message.action === "start") {
		startReloading(message.tabId, message.minSeconds, message.maxSeconds);
	} else if (message.action === "stop") {
		stopReloading();
	}
});

async function startReloading(tabId, minSeconds, maxSeconds) {
	// stop any existing alarm
	await stopReloading();

	// store state in chrome.storage so it persists even if service worker restarts
	await chrome.storage.local.set({
		currentTabId: tabId,
		minSeconds: minSeconds,
		maxSeconds: maxSeconds,
		isActive: true,
	});

	console.log(
		`Started reloading tab ${tabId} with interval ${minSeconds}-${maxSeconds}s`,
	);

	// schedule first reload
	await scheduleNextReload();
}

async function stopReloading() {
	// clear any existing alarm
	await chrome.alarms.clear(ALARM_NAME);

	await chrome.storage.local.set({
		isActive: false,
		currentTabId: null,
	});

	console.log("Stopped reloading");

	// notify popup
	chrome.runtime.sendMessage({ action: "stopped" }).catch(() => {
		// popup might be closed, ignore error
	});
}

async function scheduleNextReload() {
	const state = await chrome.storage.local.get([
		"isActive",
		"minSeconds",
		"maxSeconds",
		"currentTabId",
	]);

	if (!state.isActive || !state.currentTabId) {
		console.log("Not active or no tab, skipping schedule");
		return;
	}

	const randomSeconds =
		Math.floor(Math.random() * (state.maxSeconds - state.minSeconds + 1)) +
		state.minSeconds;

	console.log(`Next reload in ${randomSeconds} seconds`);

	// notify popup of next reload time
	chrome.runtime
		.sendMessage({
			action: "nextReload",
			seconds: randomSeconds,
		})
		.catch(() => {
			// popup might be closed, ignore error
		});

	// create alarm that will fire after randomSeconds
	// delayInMinutes accepts fractional values (e.g., 0.5 = 30 seconds)
	await chrome.alarms.create(ALARM_NAME, {
		delayInMinutes: randomSeconds / 60,
	});

	console.log(
		`Alarm created for ${randomSeconds} seconds (${randomSeconds / 60} minutes)`,
	);
}

// listen for alarm to fire
chrome.alarms.onAlarm.addListener(async (alarm) => {
	if (alarm.name !== ALARM_NAME) {
		return;
	}

	console.log("Alarm fired, reloading tab");

	const state = await chrome.storage.local.get(["currentTabId", "isActive"]);

	if (!state.isActive || !state.currentTabId) {
		console.log("Not active anymore, stopping");
		return;
	}

	// leload the tab
	try {
		// check if tab still exists
		const tab = await chrome.tabs.get(state.currentTabId);

		// reload the tab
		await chrome.tabs.reload(state.currentTabId);
		console.log("Tab reloaded successfully");

		// schedule next reload
		await scheduleNextReload();
	} catch (error) {
		console.error("Error reloading tab:", error);
		// tab probably doesn't exist anymore
		await stopReloading();
	}
});

// listen for tab removal to stop reloading if the tab is closed
chrome.tabs.onRemoved.addListener(async (tabId) => {
	const state = await chrome.storage.local.get(["currentTabId"]);

	if (tabId === state.currentTabId) {
		console.log("Monitored tab was closed");
		await stopReloading();
	}
});

// clean up on extension startup
chrome.runtime.onStartup.addListener(async () => {
	console.log("Extension started, cleaning up any old state");
	await chrome.storage.local.set({ isActive: false });
	await chrome.alarms.clear(ALARM_NAME);
});

// clean up when extension is installed/updated
chrome.runtime.onInstalled.addListener(async () => {
	console.log("Extension installed/updated, cleaning up");
	await chrome.storage.local.set({ isActive: false });
	await chrome.alarms.clear(ALARM_NAME);
});
