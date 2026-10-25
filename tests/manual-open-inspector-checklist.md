# Manual Verification Checklist: Floating Inspector & Open Inspector UI Adoption (Task 8)

**Extension Version:** `v1.8.7`
**Date:** 2026-10-25
**Target Environment:** Chrome Manifest V3 (Unpacked Extension)
**Architecture:**
- **Primary Surface:** In-Page Floating Inspector (`lib/floating-inspector.js` mounted inside closed Shadow DOM `#ep-floating-inspector-host` via `content.js`)
- **Companion & Fallback Surface:** Chrome Side Panel (`sidepanel.html` / `sidepanel.js`) with launcher CTA and bidirectional state synchronization
- **Content Script:** `content.js` / `content.css` (DOM inspection, hover overlay, breadcrumbs, selection, and export routing)
- **Background Service Worker:** `background.js` (shortcuts, context menus, storage, ZIP downloads, and tab messaging)
- **Design Token Engine:** `lib/design-tokens.js` (token extraction, normalization, deduplication, and 6 export formatters)

---

## 🚦 Execution Status Overview

> **CRITICAL VERIFICATION NOTICE:**
> The automated test suite, syntax checks, and manifest contracts have completed with **100% PASS (124/124 tests)** (see results below).
> **Interactive manual testing in a live Chrome browser has NOT YET BEEN RUN** in this automated execution session. All interactive browser verification items below are explicitly marked **`[ ] NOT RUN (Pending manual Chrome session)`** and must be verified by a human tester or browser driver before any public release.

### Automated Pre-Validation Results (Executed & Verified)

- [x] **Unit & Integration Tests (`npm test`):** **124/124 tests PASSED** (0 failures, 0 skipped, duration ~2.0s)
  - `lib/design-tokens.js`: Normalization, slugification, deduplication, collision suffixing, CSS escaping, bounded inputs (tests 1–13).
  - Design Token Exporters: CSS Variables, SCSS Variables, Tailwind Config, JSON Tokens, W3C Design Tokens, AI Markdown (tests 14–24).
  - Exporter Security & Regressions: Prototype pollution immunity, RCE prevention, newline/backslash escaping, selector injection neutralization, deterministic naming (tests 25–32).
  - Messaging & Contract Integrity: Message action contracts, context menu item IDs, 8 element exporter triggers, baseline manifest permissions, Side Panel fallback entry points, close button synchronization, launcher CTA contract (tests 33–42).
  - Toolbar Action Icon Behavior Contract: Toolbar action click directly toggles in-page floating inspector, does NOT auto-open Chrome Side Panel (`openPanelOnActionClick: false`), safely guards restricted URLs, and preserves Side Panel as manual fallback (tests 43–44).
  - Floating Inspector Geometry & Math: `defaultGeometry`, `clampGeometry` across all four edges, `moveGeometry`, `resizeGeometry`, narrow viewports, extreme viewports, malformed input handling, immutability (tests 45–63).
  - Host Detection & Lifecycle: `isInspectorElement` across light/shadow boundaries, `isEpElement`, host ID constant parity, idempotent mounting, host adoption, teardown registry execution (tests 64–76).
  - Token Scanning Exclusion: `extractPageDesignTokens` completely ignores floating inspector host and styles (test 77).
  - Floating Inspector Shell & Isolated Styling: Closed Shadow DOM, isolated CSS, `prefers-color-scheme`, `prefers-reduced-motion`, `:focus-visible` styling, safe DOM text rendering (no `innerHTML` interpolation), tab switching, pin/close buttons, pointer capture, drag/resize closures, WAI-ARIA roving tabindex (tests 78–90).
  - Selection & Navigation: `notifyElementSelected` view updates, deselection/Escape restoration, breadcrumb chip clicks, parent/child DOM navigation, XSS prevention in inspector views, dual consumer contract (tests 91–96).
  - Tokens & Export Panels: 6 token format controls, category filters, bounded token rendering, copy/download actions, all 8 element action IDs, restricted page safety (tests 97–101).
  - Token Extraction Heuristics: Candidate filtering (colors, spacing, radii, typography), non-zero border detection, bounded DOM traversal (`MAX_TOKEN_SCAN_NODES = 600`, `MAX_PAGE_TOKENS = 120`) (tests 102–109).
  - Side Panel Fallback & Accessibility: Element ID integrity, safe DOM rendering, format helpers, `:focus-visible` rings, OTA warning text contrast (>= 4.5:1), changelog accordion keyboard accessibility, text selection, narrow layout wrapping (tests 110–117).
  - Side Panel Dual-Consumer Synchronization: Launcher toggle CTA, `storage.onChanged` synchronization, restricted tab handling, disconnected tab handling, context invalidation recovery, tab activation resync (tests 118–123).
- [x] **JavaScript Syntax Validation (`node --check`):** **PASSED**
  - `content.js`
  - `sidepanel.js`
  - `background.js`
  - `popup.js`
  - `lib/design-tokens.js`
  - `lib/floating-inspector.js`
  - All test files (`tests/*.js`)
- [x] **Manifest V3 Validation (`python3 -m json.tool manifest.json`):** **PASSED**
  - Schema valid, `manifest_version: 3`, `version: 1.8.7`.
  - Permissions byte-for-byte exact to baseline: `activeTab`, `scripting`, `downloads`, `storage`, `contextMenus`, `sidePanel`.
  - Host permissions byte-for-byte exact to baseline: `<all_urls>`.
  - Content scripts cleanly register `lib/design-tokens.js`, `lib/floating-inspector.js`, and `content.js`.
- [x] **Repository Guardrails:** Pre-existing ZIP archive deletions (`element-picker-v1.8.1.zip` – `v1.8.6.zip`) remain untouched; no commits, branches, or tags made.

---

## 📋 Interactive Chrome Verification Checklist

To execute these tests, load the extension via `chrome://extensions` -> **Load unpacked** pointing to the repository root directory.

### 1. Extension Loading & Load-Unpacked Root
- [ ] **NOT RUN (Pending manual Chrome session)** — Open `chrome://extensions` with Developer Mode enabled.
- [ ] **NOT RUN (Pending manual Chrome session)** — Click **Load unpacked** and select the repository root directory (where `manifest.json` resides).
- [ ] **NOT RUN (Pending manual Chrome session)** — Confirm extension loads without warnings or manifest errors.
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify extension name, description, and version `1.8.7` are displayed correctly.

### 2. In-Page Floating Inspector Mount, Toggle & Teardown
- [ ] **NOT RUN (Pending manual Chrome session)** — Navigate to a standard webpage (e.g. `https://example.com` or `https://github.com`).
- [ ] **NOT RUN (Pending manual Chrome session)** — Click the extension action icon in the Chrome toolbar (or press keyboard shortcut `Option+X` on macOS / `Alt+X` on Windows/Linux).
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify clicking the toolbar action icon toggles the in-page Floating Inspector directly without auto-opening the Side Panel. The in-page Floating Inspector appears near the top-right corner of the viewport in an onboarding/idle state ("Click an element to inspect").
- [ ] **NOT RUN (Pending manual Chrome session)** — Inspect the page DOM via Chrome DevTools Elements panel: confirm `#ep-floating-inspector-host` exists with a `#shadow-root (closed)` attached.
- [ ] **NOT RUN (Pending manual Chrome session)** — Click the close button (`✕`) in the floating inspector header; verify the inspector unmounts and removes `#ep-floating-inspector-host` from the DOM completely.
- [ ] **NOT RUN (Pending manual Chrome session)** — Click the toolbar action icon again; confirm inspector mounts cleanly without duplicate hosts or leaked event listeners.
- [ ] **NOT RUN (Pending manual Chrome session)** — Toggle inspector via Side Panel launcher CTA button (`#btnLaunchPicker`); confirm both surfaces stay in sync.

### 3. Closed Shadow DOM Style Isolation & Appearance
- [ ] **NOT RUN (Pending manual Chrome session)** — Test on a page with aggressive CSS resets (e.g. `* { all: unset; }` or heavy global typography/button resets):
  - Verify floating inspector typography, button borders, shadows, and paddings remain completely unaffected by host page styles.
  - Verify host page layout and styles are not altered by the floating inspector stylesheet.
- [ ] **NOT RUN (Pending manual Chrome session)** — Switch OS / browser between Light Mode and Dark Mode:
  - In Light Mode: confirm high-contrast dark text on light backgrounds (WCAG AA compliant >= 4.5:1).
  - In Dark Mode: confirm appropriate dark background surfaces with crisp light text readouts.
- [ ] **NOT RUN (Pending manual Chrome session)** — Enable `prefers-reduced-motion` in Chrome DevTools Rendering settings; confirm animations and transitions are disabled/reduced in the floating inspector.
- [ ] **NOT RUN (Pending manual Chrome session)** — Focus interactive controls using keyboard (`Tab`); verify distinct, visible focus rings (:focus-visible) appear on tabs, buttons, and format pickers.

### 4. Dragging, Resizing & Viewport Boundary Clamping
- [ ] **NOT RUN (Pending manual Chrome session)** — Click and drag the floating inspector header:
  - Drag panel across the viewport; verify smooth repositioning.
  - Drag panel toward the top edge; verify panel does not escape above `y = 0`.
  - Drag panel toward the left, right, and bottom edges; verify panel stays fully within visible viewport boundaries.
- [ ] **NOT RUN (Pending manual Chrome session)** — Click and drag the bottom-right resize handle (`.ep-resize-handle`):
  - Resize panel smaller; verify it stops shrinking at `minWidth: 320px` and `minHeight: 280px`.
  - Resize panel larger; verify it respects `maxWidth: 720px` and `maxHeight: 880px` (or viewport bounds).
  - Drag resize handle beyond the right or bottom of the screen; verify panel does not overflow the browser viewport.
- [ ] **NOT RUN (Pending manual Chrome session)** — Drag panel over an `iframe` on the page; verify pointer capture ensures dragging does not stick or freeze when pointer crosses the iframe boundary.

### 5. Active DOM Selection, Hover Highlight & Navigation
- [ ] **NOT RUN (Pending manual Chrome session)** — Hover over elements on the host page; verify hover highlight bounding box tracks element accurately with tag/dimension badge.
- [ ] **NOT RUN (Pending manual Chrome session)** — Click an element to lock selection:
  - Floating inspector immediately switches from onboarding state to active inspection details.
  - Header displays selected element tag, ID, and classes.
  - Dimensions (`W × H`) and active `box-sizing` badge update accurately.
- [ ] **NOT RUN (Pending manual Chrome session)** — Check the DOM Breadcrumb Trail:
  - Ancestor chips appear in order (`html > body > main > div > ...`).
  - Click any ancestor chip in the trail; verify selection shifts to that ancestor and all metrics update.
- [ ] **NOT RUN (Pending manual Chrome session)** — Click **↑ Parent** button; verify selection moves to immediate parent node.
- [ ] **NOT RUN (Pending manual Chrome session)** — Click **↓ Child** button; verify selection moves to immediate first child node.
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify Visual Box-Model Diagram:
  - Margin values (top, right, bottom, left) display correctly.
  - Border values (top, right, bottom, left) display correctly.
  - Padding values (top, right, bottom, left) display correctly.
  - Content dimensions match element inner rect.
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify Computed Style Readouts:
  - Dimensions (`valDim`), Layout (`valLayout`), Typography (`valFont`).
  - Text Color and Background Color with interactive visual color swatches.
- [ ] **NOT RUN (Pending manual Chrome session)** — Press `Escape` key; verify selection clears and returns inspector to onboarding state (or closes picker if unpinned).

### 6. Extension Host Exclusion
- [ ] **NOT RUN (Pending manual Chrome session)** — Move mouse cursor over the floating inspector itself:
  - Verify inspect hover highlight **never** highlights the floating inspector host or its internal buttons/panels.
  - Clicking buttons or text inside the inspector does not trigger page element selection.
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify Design Token scanning ignores all floating inspector styles and colors.

### 7. Design Token Extraction & All 6 Export Formats
- [ ] **NOT RUN (Pending manual Chrome session)** — Click the **Tokens** tab in the floating inspector.
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify tokens are scanned and grouped:
  - Colors (with swatches and occurrence badges).
  - Typography (font families and rendered font sizes).
  - Spacing (margins, paddings, gap values).
  - Border Radii (card/button corner radii).
- [ ] **NOT RUN (Pending manual Chrome session)** — Click category filter buttons (**All**, **Colors**, **Typography**, **Spacing**, **Radius**); confirm list filters cleanly.
- [ ] **NOT RUN (Pending manual Chrome session)** — Test each of the 6 export formats via the format dropdown:
  1. **CSS Variables (`css`):** Click **Copy Tokens**; paste into text editor. Confirm `:root { --color-...: ...; }`. Click **Download**; verify `.css` file downloads.
  2. **Tailwind Config (`tailwind`):** Click **Copy Tokens**; confirm `module.exports = { theme: { extend: { ... } } }`. Click **Download**; verify `tailwind.config.js` downloads.
  3. **JSON Tokens (`json`):** Click **Copy Tokens**; confirm valid JSON format. Click **Download**; verify `.json` file downloads.
  4. **SCSS Variables (`scss`):** Click **Copy Tokens**; confirm `$color-...: ...;`. Click **Download**; verify `.scss` file downloads.
  5. **W3C Design Tokens (`w3c`):** Click **Copy Tokens**; confirm DTCG format (`$value`, `$type`). Click **Download**; verify `.tokens.json` file downloads.
  6. **AI-Friendly Markdown (`ai`):** Click **Copy Tokens**; confirm clean markdown tables for LLM prompt context. Click **Download**; verify `.tokens.md` file downloads.
- [ ] **NOT RUN (Pending manual Chrome session)** — Test on a minimal page (`about:blank` or `data:text/html,<p>Plain</p>`); confirm clean empty state ("No design tokens found").

### 8. All 8 Element Exporter Actions
- [ ] **NOT RUN (Pending manual Chrome session)** — Select an element on the host page.
- [ ] **NOT RUN (Pending manual Chrome session)** — Switch to the **Export** tab in the floating inspector (and verify corresponding buttons in Side Panel):
  1. **Clean HTML (`actCopyHtml`):** Copies sanitized outer HTML without extension markers.
  2. **React JSX (`actCopyJsx`):** Copies valid JSX with converted `className` and style objects.
  3. **PNG Screenshot (`actCopyPng`):** Captures high-res element rasterization to clipboard.
  4. **Area Snip (`actSnipArea`):** Activates screen area snip tool.
  5. **CSS Rules (`actCopyCss`):** Copies non-default computed CSS rules block.
  6. **CSS Selector (`actCopySelector`):** Copies unique, identifiable CSS selector path.
  7. **Text Content (`actCopyText`):** Copies raw trimmed text content of node.
  8. **Standalone ZIP (`actSaveZip`):** Downloads ZIP bundle containing complete component files.
- [ ] **NOT RUN (Pending manual Chrome session)** — With no element selected, click an export action; verify polite accessible warning status ("Select an element first").
- [ ] **NOT RUN (Pending manual Chrome session)** — With element selected, verify visual feedback ("Copied!" / checkmark) displays on action button.

### 9. Area Snip (Box Cropper) Operation
- [ ] **NOT RUN (Pending manual Chrome session)** — Click **Area Snip** button or press `Cmd+Shift+S` (macOS) / `Ctrl+Shift+S` (Windows/Linux).
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify crosshair crop overlay covers the entire page.
- [ ] **NOT RUN (Pending manual Chrome session)** — Drag mouse to select rectangular region; verify dimensions tooltip displays during drag.
- [ ] **NOT RUN (Pending manual Chrome session)** — Release mouse; confirm cropped image is copied to clipboard and notification confirms capture.
- [ ] **NOT RUN (Pending manual Chrome session)** — Open crop overlay and press `Escape`; confirm crop cancels cleanly with no errors.

### 10. Keyboard-Only Navigation & Accessibility
- [ ] **NOT RUN (Pending manual Chrome session)** — Navigate the floating inspector exclusively via keyboard:
  - `Tab` and `Shift+Tab` navigate through interactive controls in logical sequence.
  - Active tab uses roving tabindex: `ArrowLeft` and `ArrowRight` switch between **Inspect**, **Tokens**, and **Export** tabs.
  - `Space` and `Enter` activate buttons and toggle controls.
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify all text readouts, labels, and status badges meet WCAG AA contrast ratio (>= 4.5:1).

### 11. Restricted Pages & Safety Handling
- [ ] **NOT RUN (Pending manual Chrome session)** — Open a restricted tab: `chrome://extensions`, `chrome://settings`, or Chrome Web Store.
- [ ] **NOT RUN (Pending manual Chrome session)** — Attempt to activate inspector via shortcut or toolbar icon:
  - Floating inspector safely refrains from mounting on unsupported URLs.
  - If Side Panel is open, displays clear "Restricted URL" badge and helpful message explaining extension scripts cannot run on `chrome://` URLs.
  - No uncaught JavaScript exceptions or runtime crashes in extension console.

### 12. Tab Switch, Page Reload & Extension Context Invalidation
- [ ] **NOT RUN (Pending manual Chrome session)** — Mount floating inspector on Tab A. Switch to Tab B, then switch back to Tab A:
  - Confirm inspector remains responsive and properly reflects Tab A DOM state.
- [ ] **NOT RUN (Pending manual Chrome session)** — Reload Tab A:
  - Confirm inspector cleanly re-initializes without ghost overlays or multiple hosts.
- [ ] **NOT RUN (Pending manual Chrome session)** — In another tab, open `chrome://extensions` and click the extension reload icon:
  - Return to original tab and attempt interaction.
  - Confirm extension detects context invalidation and safely handles it (prompts reload) without crashing the webpage.

### 13. Side Panel Companion / Fallback & Dual-Consumer Verification
- [ ] **NOT RUN (Pending manual Chrome session)** — Open native Chrome Side Panel manually (`sidepanel.html`) via Chrome Side Panel dropdown/toolbar menu:
  - Confirm toolbar action icon click did NOT force side panel to open; Side Panel is opened only manually when user explicitly wants the companion UI.
  - Verify launcher CTA button (`#btnLaunchPicker`) is prominently displayed.
  - Click launcher CTA; confirm in-page floating inspector toggles on/off and button state updates.
- [ ] **NOT RUN (Pending manual Chrome session)** — Inspect element using in-page floating inspector:
  - Confirm Side Panel concurrently updates with identical tag, breadcrumbs, box model, and styles.
- [ ] **NOT RUN (Pending manual Chrome session)** — Check Side Panel Footer:
  - Expand changelog accordion; confirm release notes render cleanly with accordion keyboard support (`aria-expanded`).
  - Confirm persistent footer displays `© 2026 ohmynirwana` and active version tag (`v1.8.7`).
  - Click **Check for updates** button; verify GitHub Releases API is queried and status displays "Up to date".

### 14. DevTools Console & Network Traffic Audit
- [ ] **NOT RUN (Pending manual Chrome session)** — Open Chrome DevTools for both the webpage and the Side Panel (`Inspect Side Panel`).
- [ ] **NOT RUN (Pending manual Chrome session)** — Run full workflow: Pick -> Inspect -> Breadcrumb nav -> Token export -> Export HTML/ZIP.
- [ ] **NOT RUN (Pending manual Chrome session)** — Verify Console shows **0 uncaught exceptions**, **0 unhandled promise rejections**, and **0 CSP violations**.
- [ ] **NOT RUN (Pending manual Chrome session)** — In DevTools Network tab, verify **zero remote telemetry, analytics, or page-data exfiltration requests** are made. All processing is 100% local; the only network request permitted is explicit GitHub API traffic during OTA update check.

---

## 📝 Tester Sign-Off Record

| Role | Name | Status | Date | Notes |
|---|---|---|---|---|
| Automated Test Runner | `node:test` (Hermes Subagent) | **PASSED (124/124)** | 2026-10-25 | Pure logic, geometry, shadow lifecycle, formats, contracts, action icon toggle, and sidepanel verified |
| Syntax & Manifest Linter | Node CLI & Python JSON tool | **PASSED** | 2026-10-25 | All JS scripts syntax valid, manifest schema valid, baseline permissions intact |
| Manual Chrome QA Tester | *(Pending Human / Browser Driver)* | **NOT RUN** | Pending | Awaiting interactive Chrome session |
