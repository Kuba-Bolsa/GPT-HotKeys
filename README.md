# GPT Hot Keys

**Your models. Your shortcuts.**

Switch ChatGPT models and reasoning levels instantly using custom keyboard shortcuts in Safari.

![Platform](https://img.shields.io/badge/platform-macOS-black)
![Browser](https://img.shields.io/badge/browser-Safari-006CFF)
![Version](https://img.shields.io/badge/version-0.3.3-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## Overview

GPT Hot Keys is a lightweight Safari extension designed for people who frequently switch between ChatGPT models and reasoning levels.

Instead of navigating through model selection menus, assign your favorite configurations to keyboard shortcuts and switch between them without interrupting your workflow.

## Features

- **Custom keyboard shortcuts** — assign shortcuts to individual models and reasoning levels.
- **Instant switching** — change models without manually opening the model picker.
- **Automatic model discovery** — detect available models and reasoning configurations directly from ChatGPT.
- **Language-independent operation** — designed to work regardless of the ChatGPT interface language.
- **Invisible operation** — minimize visible interface changes while switching models.
- **Automatic fallback** — use DOM-based interaction if direct model switching fails.
- **Focus preservation** — keep your current draft and typing focus.
- **Persistent preferences** — save your shortcut configurations locally.
- **No external backend** — no additional accounts, API keys or subscription required.

## How it works

GPT Hot Keys reads the available model configurations from ChatGPT's internal React component state.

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
5. Enable **GPT Hot Keys** and grant access to `chatgpt.com`.
6. Open or refresh ChatGPT.

## Usage

1. Open ChatGPT in Safari.
2. Click the GPT Hot Keys extension icon.
3. Scan the available models and reasoning levels.
4. Configure your preferred keyboard shortcuts.
5. Return to ChatGPT and start using your shortcuts.

## Privacy

GPT Hot Keys operates locally within your browser.

Shortcut configurations are stored using browser extension storage. The extension does not require an external backend or separate user account.

It does not use the OpenAI API and is not designed to collect or transmit conversation content to external services.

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

The project includes 13 JavaScript test suites and a browser-based integration test.

### JavaScript tests

Requires Node.js.

```bash
for test in tests/*.cjs; do
    node "$test" || exit 1
done
```

### Browser integration test

Requires Python and Playwright.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python tests/test_picker.py
```

The automated tests cover model discovery, direct switching, fallback behavior, reasoning level mapping, focus preservation, storage and visual masking.

The browser integration test uses a simulated ChatGPT interface. Real-world compatibility should also be verified in Safari.

## Compatibility

GPT Hot Keys depends on the structure and behavior of the ChatGPT web application.

Changes introduced by OpenAI may temporarily affect model discovery or switching functionality. The extension includes fallback mechanisms to improve resilience against such changes.

## Contributing

Bug reports, feature requests and pull requests are welcome.

When reporting an issue, please include your macOS version, Safari version, extension version and relevant diagnostic information.

Do not include private conversation content, account credentials or authentication tokens.

## License

GPT Hot Keys is released under the [MIT License](LICENSE).

Copyright © 2026 Kuba Bolsa.

## Disclaimer

GPT Hot Keys is an independent, unofficial project. It is not affiliated with, endorsed by or sponsored by OpenAI or Apple.

ChatGPT and related trademarks belong to their respective owners.
