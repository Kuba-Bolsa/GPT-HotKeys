# GPT Hotkeys

**Your models. Your shortcuts.**

Switch ChatGPT models and reasoning levels instantly using custom keyboard shortcuts in Safari.

![Platform](https://img.shields.io/badge/platform-macOS-black)
![Browser](https://img.shields.io/badge/browser-Safari-006CFF)
![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **Custom keyboard shortcuts** — assign shortcuts to individual models and reasoning levels.
- **Adaptive reasoning slider** — choose from the available levels for each model, in a light or dark glass-style settings panel.
- **Instant switching** — change models without manually opening the model picker.
- **Automatic model discovery** — detect available models and reasoning configurations directly from ChatGPT.
- **Language-independent operation** — designed to work regardless of the ChatGPT interface language.
- **Non-disruptive switching** — a brief centered confirmation displays the new model and reasoning level after a verified change, without opening the model picker in the direct path.
- **Automatic fallback** — use DOM-based interaction if direct model switching fails.
- **Focus preservation** — keep your current draft and typing focus.
- **Persistent preferences** — save your shortcut configurations locally.
- **No external backend** — no additional accounts, API keys or subscription required.

## How it works

GPT Hotkeys reads the available model configurations from ChatGPT's internal React component state.

When a configured keyboard shortcut is pressed, the extension attempts to switch the model and reasoning level directly through the application's existing selection mechanisms.

If direct switching fails, an alternative DOM-based mechanism attempts to complete the operation.

The extension does not provide access to models unavailable under your ChatGPT account or subscription.

## Installation

### Build from source

Requirements:

- macOS
- Safari
- Xcode
- An Apple account for local code signing

Clone the repository:

```bash
git clone https://github.com/Kuba-Bolsa/GPT-HotKeys.git
cd GPT-HotKeys
```

Open the Xcode project:

```bash
open GPT-HotKeys.xcodeproj
```

1. Select your development team under **Signing & Capabilities** for both application and extension targets.
2. Select the application scheme and **My Mac** as the destination.
3. Build and run the application.
4. Open **Safari → Settings → Extensions**.
5. Enable **GPT Hotkeys** and grant access to `chatgpt.com`.
6. Open or refresh ChatGPT.

## Usage

1. Open ChatGPT in Safari.
2. Click the GPT Hotkeys extension icon.
3. Wait for automatic model discovery or click **Rescan** next to the scan status.
4. Select a model for either of the two starter shortcuts (Option+Shift+1 and Option+Shift+2), or click **Add shortcut** to create your own. Click the shortcut field to change its key combination.
5. Choose a model and use the reasoning slider to select one of its available reasoning levels. The slider updates when the model changes and is disabled until a model is selected.
6. Changes are saved automatically. Use the trash icon to remove a shortcut.
7. Return to ChatGPT and use your shortcuts.

Starter shortcuts are inactive until a model and reasoning level are assigned. Deleting them does not recreate them.

The configuration interface uses English labels. Model names originate from ChatGPT; the extension retains the original catalog data for language-independent switching and verification.

## Privacy

GPT Hotkeys operates locally within your browser.

Shortcut configurations are stored using browser extension storage. The extension does not require an external backend or separate user account.

GPT Hotkeys does not collect or share user data. See the [Privacy Policy](PRIVACY.md).

## Project structure

```text
GPT-HotKeys/
├── GPT-HotKeys.xcodeproj/
├── GPT-HotKeys/
│   ├── Assets.xcassets/
│   ├── Resources/
│   └── Base.lproj/
├── GPT-HotKeys Extension/
│   └── Resources/
│       ├── manifest.json
│       ├── adapter.js
│       ├── background.js
│       ├── banner-assets.js
│       ├── content.js
│       ├── levels.js
│       ├── presentation.js
│       ├── scan-storage.js
│       └── ...
├── tests/
├── LICENSE
└── README.md
```

## Testing

The project includes 13 JavaScript test suites and two browser-based integration tests.

### JavaScript tests

Requires Node.js.

```bash
for test in tests/*.cjs; do
    node "$test" || exit 1
done
```

### Browser integration tests

Requires Python and Playwright.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python tests/test_picker.py
python tests/test_popup_ui.py
```

The automated tests cover model discovery, direct switching, fallback behavior, reasoning level mapping, focus preservation, storage and visual masking.

The browser integration tests exercise the DOM scanner, shortcut fallback and configuration panel using a simulated ChatGPT interface and mocked extension API. Real-world compatibility and glass styling should also be verified in Safari.

## Compatibility

GPT Hotkeys depends on the structure and behavior of the ChatGPT web application.

Changes introduced by OpenAI may temporarily affect model discovery or switching functionality. The extension includes fallback mechanisms to improve resilience against such changes.

## Contributing

Bug reports, feature requests and pull requests are welcome.

When reporting an issue, please include your macOS version, Safari version, extension version and relevant diagnostic information.

Do not include private conversation content, account credentials or authentication tokens.

## License

GPT Hotkeys is released under the [MIT License](LICENSE).

Copyright © 2026 Kuba Bolsa.

The trash and OpenAI logo icons are from [Phosphor Icons](https://github.com/phosphor-icons/core) (MIT); the license notice is included in the extension popup. The bundled Inter font is licensed under the [SIL Open Font License 1.1](GPT-HotKeys%20Extension/Resources/INTER-OFL.txt).

## Disclaimer

GPT Hotkeys is an independent, unofficial project. It is not affiliated with, endorsed by or sponsored by OpenAI or Apple.

ChatGPT and related trademarks belong to their respective owners.
