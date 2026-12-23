
function show(enabled, useSettingsInsteadOfPreferences) {
    const button = document.querySelector("button.open-preferences");

    button.textContent = useSettingsInsteadOfPreferences
        ? "Open Safari Settings…"
        : "Open Safari Preferences…";

    if (typeof enabled === "boolean") {
        document.body.classList.toggle("state-on", enabled);
        document.body.classList.toggle("state-off", !enabled);
    } else {
        document.body.classList.remove("state-on", "state-off");
    }
}

function openPreferences() {
    webkit.messageHandlers.controller.postMessage("open-preferences");
}

document.querySelector("button.open-preferences")
    .addEventListener("click", openPreferences);
