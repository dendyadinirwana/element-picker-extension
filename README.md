# Element Picker Chrome Extension

Modern Chrome Extension (Manifest V3) with an in-page **Floating Inspector** (Primary) and native **Side Panel** (Companion & Fallback), live computed style inspection, smart breadcrumb hierarchy, code export (HTML, JSX, CSS, Selector, Text, Standalone ZIP), **Area Snip (Box Cropper)**, and **Instant OTA Updates via GitHub Releases**.

## 🚀 Key Capabilities

- **In-Page Floating Inspector (Primary):** Compact, draggable, and resizable overlay rendered inside a closed Shadow DOM for style isolation, featuring multi-tab views (**Inspect**, **Tokens**, **Export**), live box-model diagram, and breadcrumb traversal.
- **Side Panel Companion & Fallback:** Native Chrome Side Panel with a launcher CTA to toggle in-page inspection, bidirectional state synchronization, full computed metrics, design token exports, changelog accordion, and OTA updates.
- **Deep Inspector Engine:** Live computed CSS metrics (dimensions, box-model, typography, colors, border radius, display, flex/grid properties).
- **Dedicated Export Section:** Instant copy as Clean HTML, React JSX, CSS Rules, CSS Selector, PNG Screenshot, Text, or full standalone ZIP bundle.
- **Area Snip (Box Cropper):** Crop canvas or any viewport region with instant copy to clipboard (`⌘/Ctrl+Shift+S`).
- **Interactive Changelog Accordion:** Multi-version release history with feature highlights.
- **GitHub OTA Updates:** Auto-detect new releases from `dendyadinirwana/element-picker-extension`, download update bundle, and reload runtime.

## 📥 Installation (Load Unpacked)

1. Clone or download this repository.
2. Open Google Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked** and select the repository root directory (the directory containing `manifest.json`).
5. Activate the extension via keyboard shortcut (`Option+X` on macOS / `Alt+X` on Windows/Linux), the extension toolbar icon, or the launcher button in the Side Panel.

## 🎨 Page Design Token Extraction

The extension features an Open Inspector-inspired page design token engine that analyzes accessible DOM elements on any active webpage to extract design primitives without fabricating values:

- **Colors:** Text colors, background fills, and visible border colors (normalizes hex/RGB/RGBA, filters out transparent and default values).
- **Typography:** Font families and font sizes actively rendered on the page.
- **Spacing:** Computed padding, margin, and layout gap dimensions (filters zero and non-finite values).
- **Border Radii:** Rounded corner radius tokens extracted from visible UI cards and components.
- **Robustness & Performance:** Bounded DOM traversal (`MAX_TOKEN_SCAN_NODES = 600`, `MAX_PAGE_TOKENS = 120`), collision-safe slug generation, occurrence tracking, representative selector evidence, and neutral handling of restricted tabs (`chrome://`) and empty pages.

## 📦 Design Token Export Formats

Export or copy extracted design tokens in any of six industry-standard formats:

1. **CSS Variables (`:root`)** — Formatted CSS custom properties (`--color-...: ...;`) with safe character escaping and deduplication.
2. **Tailwind CSS Config** — Ready-to-paste `module.exports = { theme: { extend: { ... } } }` mapping extracted colors, font families, spacing, and border radius.
3. **JSON Tokens** — Categorized structured JSON including canonical values, occurrence counts, and selector references.
4. **SCSS Variables** — SASS/SCSS variable definitions (`$color-...: ...;`).
5. **W3C Design Tokens (DTCG)** — Standards-compliant JSON format using `$value` and `$type` (`color`, `fontFamily`, `dimension`) for cross-tool token pipelines.
6. **AI-Friendly Markdown** — Prompt-ready markdown tables structured specifically for feeding design tokens into LLMs and generative UI tools.

## 📐 Visual Box-Model & Computed Style Metrics

- **Interactive Box-Model Diagram:** Real-time visual representation of `margin`, `border`, `padding`, and `content` dimensions with active `box-sizing` badge.
- **Detailed Computed Readouts:** Instant inspection of dimensions, display/layout model (flex, grid, block), font family & size, text color with color swatch, and background fill.
- **DOM Hierarchy Trail:** Clickable breadcrumbs for navigating ancestor nodes and fine-grained parent/child traversal.

## 🛠️ Verification & Testing

Run the automated test suite and syntax validation:

```bash
# Run Node.js test runner (124 unit & integration tests)
npm test

# Validate JavaScript syntax across extension scripts
node -c content.js sidepanel.js background.js lib/design-tokens.js lib/floating-inspector.js popup.js

# Validate Manifest V3 schema
python3 -m json.tool manifest.json
```
