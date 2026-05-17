const minSecondsInput = document.getElementById("minSeconds");
const maxSecondsInput = document.getElementById("maxSeconds");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const statusDiv = document.getElementById("status");
const nextReloadDiv = document.getElementById("nextReload");

// load saved settings
chrome.storage.local.get(["minSeconds", "maxSeconds", "isActive"], (result) => {
	if (result.minSeconds) minSecondsInput.value = result.minSeconds;
	if (result.maxSeconds) maxSecondsInput.value = result.maxSeconds;

	updateUI(result.isActive || false);
});

startBtn.addEventListener("click", async () => {
	const minSeconds = parseInt(minSecondsInput.value);
	const maxSeconds = parseInt(maxSecondsInput.value);

	if (minSeconds < 1 || maxSeconds < 1) {
		alert("Please enter values greater than 0");
		return;
	}

	if (minSeconds > maxSeconds) {
		alert("Minimum seconds must be less than or equal to maximum seconds");
		return;
	}

	// get current tab
	const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

	// send message to background script
	chrome.runtime.sendMessage({
		action: "start",
		minSeconds: minSeconds,
		maxSeconds: maxSeconds,
		tabId: tab.id,
	});

	// save settings
	chrome.storage.local.set({
		minSeconds: minSeconds,
		maxSeconds: maxSeconds,
		isActive: true,
	});

	updateUI(true);
});

stopBtn.addEventListener("click", () => {
	chrome.runtime.sendMessage({ action: "stop" });

	chrome.storage.local.set({ isActive: false });

	updateUI(false);
});

function updateUI(isActive) {
	if (isActive) {
		startBtn.disabled = true;
		stopBtn.disabled = false;
		statusDiv.textContent = "Active - Reloading current tab";
		statusDiv.className = "status active";
	} else {
		startBtn.disabled = false;
		stopBtn.disabled = true;
		statusDiv.textContent = "Inactive";
		statusDiv.className = "status inactive";
		nextReloadDiv.textContent = "";
	}
}

// listen for updates from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
	if (message.action === "nextReload") {
		nextReloadDiv.textContent = `Next reload in ${message.seconds} seconds`;
	} else if (message.action === "stopped") {
		updateUI(false);
	}
});
