# Floating Inspector Redesign Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task after user approval.

**Goal:** Replace the current primary Chrome Side Panel inspection experience with an Open Inspector-style floating in-page inspector while preserving the working Side Panel as fallback and retaining all Element Picker workflows.

**Architecture:** Keep vanilla Manifest V3 and all current permissions/dependencies. `content.js` owns an idempotent, isolated Shadow DOM inspector host, its lifecycle, drag/resize/position, and UI event bridge; existing content extraction and export helpers remain pure/testable where possible. `sidepanel.html`/`sidepanel.js` remain a fallback and launcher/status surface. The in-page UI communicates through existing `chrome.runtime` messaging and selected-element data contracts; no remote code or page-data network requests.

**Tech Stack:** Chrome MV3, vanilla JavaScript, Shadow DOM, CSS, Node built-in `node:test`.

---

## Guardrails and baseline

- Repo: `/Users/dendyadinirwana/Library/Mobile Documents/com~apple~CloudDocs/Documents/Chrome extension/element-picker-extension`.
- Design spec: `docs/superpowers/specs/2026-10-25-floating-inspector-redesign-design.md`.
- Existing branch is `main`, manifest version is `1.8.6`; working tree contains uncommitted work from the preceding redesign. Preserve all user/task-owned changes. Never reset, stash, overwrite whole files, or restore deleted release ZIPs.
- Existing deletes `element-picker-v1.8.1.zip` through `element-picker-v1.8.6.zip` must remain deleted and unstaged.
- Do not bump version, add dependencies/permissions, stage, commit, push, sign, package, or release in this execution unless separately requested.
- Keep the existing Side Panel operational as fallback.
- Start with `npm test` and record actual baseline; previous reported suite was 48/48 but verify in the current tree.
- Existing integration contracts to preserve: `getSelectedElementInfo`, `elementSelected`, `elementDeselected`, `getPageDesignTokens`, `selectBreadcrumbIndex`, `selectNav`, the seven background context-menu action IDs, `startAreaSnip`, and `quickToggle`.
- The content-script source is already large. Use narrow patches with surrounding context and avoid unrelated refactoring.

## Architecture decisions for this implementation

- **Primary entry:** activating the existing picker toggles the floating inspector and enables hover picking; mount the panel immediately with an onboarding state before the first selection.
- **Fallback:** Side Panel remains available and unchanged in purpose; it can invoke the same in-page toggle, but it continues to work if the in-page host cannot mount.
- **Panel placement:** keep position/size in in-memory per-tab content-script state for this initial rollout. Start near the upper-right viewport edge, clamp to viewport, and do not persist across tabs/reloads. This avoids introducing storage complexity.
- **Views:** use compact in-panel tab controls for Inspect / Tokens / Export rather than one long card stack; retain the reference’s dense selector/header/box-model treatment. Each view is keyboard operable.
- **Isolation:** mount a uniquely marked host and closed Shadow Root. All panel and highlight descendants count as extension-owned for hit-testing, token scanning, breadcrumbs, and export filtering.
- **Responsive bounds:** default width about 360 px; min width about 300 px, max width viewport minus safe margins; max height viewport minus safe margins with internal content scrolling. Dragging/resizing must clamp on resize/scroll and never make the close button unreachable.

## Task 1: Capture the existing message and UI contracts

**Objective:** Create a reliable pre-change contract inventory and test baseline before changing the primary UI entry path.

**Files:**
- Create: `tests/floating-inspector-contract.test.js`
- Read only: `content.js`, `background.js`, `sidepanel.js`, `manifest.json`, existing tests.

**Steps:**
1. Add tests asserting the current required action/message names and the current selected-element payload fields (`selector`, `styles`, `boxModel`, `breadcrumbs`, `hasSelection`).
2. Add tests asserting the baseline manifest permission and host-permission arrays and that Side Panel fallback files are present.
3. Run `npm test`; expected baseline is green, with new contract tests green against current behavior.
4. Record baseline result in the manual checklist only after it exists; do not claim browser testing.

## Task 2: Add pure panel geometry and lifecycle helpers

**Objective:** Make panel bounds and geometry deterministic/testable without DOM or Chrome globals.

**Files:**
- Create: `lib/floating-inspector.js`
- Create: `tests/floating-inspector.test.js`

**Steps:**
1. Write failing tests for initial placement, viewport clamping, drag delta, resize bounds, narrow viewport behavior, and malformed/non-finite geometry.
2. Run `node --test tests/floating-inspector.test.js`; expected RED on missing module/helpers.
3. Implement pure UMD helpers: defaultGeometry(viewport), clampGeometry(rect, viewport, limits), moveGeometry(rect, delta, viewport, limits), resizeGeometry(rect, delta, viewport, limits), and isInspectorElement(node, host).
4. Verify `node --test tests/floating-inspector.test.js` passes and does not mutate caller objects.
5. Load this script before `content.js` in the existing content-script order; do not alter permissions or host matches.

## Task 3: Introduce an isolated floating host and idempotent lifecycle

**Objective:** Mount/unmount one shadow-root inspector host safely without breaking existing picker state.

**Files:**
- Modify: `content.js`
- Modify: `manifest.json` only to add `lib/floating-inspector.js` before `content.js` in the existing content script list.
- Modify: `tests/floating-inspector.test.js` for pure lifecycle helpers if separable.

**Steps:**
1. Add failing tests for host ID/ownership marker, idempotent mount (one host), teardown state, and UI exclusion from selection/token scans; test pure selectors/helpers rather than fragile Chrome fakes.
2. Run focused tests and confirm RED.
3. Implement `mountFloatingInspector`, `unmountFloatingInspector`, and `toggleFloatingInspector` with closed Shadow DOM, single host/listener registration, teardown registry, no innerHTML interpolation for page data, and graceful no-document/restricted-page behavior.
4. Extend `EP_IDS`/`isEpElement` with the host and ensure shadow descendants are recognized by walking through `getRootNode().host` safely.
5. Preserve current picker lifecycle and route its existing activation/deactivation state through the floating host.
6. Run focused tests, `node --check content.js`, and `python3 -m json.tool manifest.json`; verify permission arrays are unchanged.

## Task 4: Build reference-aligned inspector shell and safe rendering

**Objective:** Render the floating panel shell with Open Inspector’s hierarchy and current selection data safely.

**Files:**
- Modify: `content.js` (panel component/render functions)
- Modify: `content.css` only for existing page highlight behavior if needed; panel CSS stays inside Shadow Root.
- Modify: `tests/floating-inspector.test.js`.

**Steps:**
1. Add failing tests for required panel regions and safe text rendering, including malicious page selector/class strings containing tags and quotes.
2. Run focused tests and confirm RED.
3. Build the shadow-root shell using `createElement`, `textContent`, and event listeners (never interpolate page-derived values into `innerHTML`). Include compact draggable header, selected selector/dimensions, close/pin controls, tabs Inspect/Tokens/Export, scroll container, and onboarding/empty state.
4. Add keyboard-visible focus states and accessible roles/labels; respect `prefers-reduced-motion` and `prefers-color-scheme` without inheriting host-page styles.
5. Add drag/resize behavior through pure geometry helpers; clamp to viewport and remove all global listeners on teardown.
6. Verify focused tests and `node --check content.js`.

## Task 5: Wire selection, breadcrumbs, box model, and navigation

**Objective:** Keep the floating inspector synchronized with every selection change and preserve current picker navigation semantics.

**Files:**
- Modify: `content.js`
- Modify: `tests/floating-inspector.test.js` and/or existing contract tests.

**Steps:**
1. Add failing tests for selection notification refreshing the active inspector view, deselection/onboarding state, breadcrumb navigation, parent/child navigation, and close behavior.
2. Run tests to verify RED.
3. Reuse `buildSelectedElementData` and existing `notifyElementSelected`; render selector, full clickable breadcrumb, box model, layout, typography, color, spacing, and radius in the floating UI.
4. Ensure selection from click, breadcrumb, parent/child, keyboard shortcut, Escape, picker disable, and tab lifecycle updates or clears the floating UI consistently.
5. Preserve the existing Side Panel event/message contract and test the two consumers independently.
6. Run all tests and syntax checks.

## Task 6: Add token and element-export views/actions

**Objective:** Expose bounded page tokens and all existing element exports inside the in-page inspector.

**Files:**
- Modify: `content.js`
- Reuse: `lib/design-tokens.js`
- Modify: `tests/floating-inspector.test.js` for view/API contract assertions.

**Steps:**
1. Add failing tests for six token format controls, token list bound/source evidence, and the eight existing element action IDs.
2. Confirm RED.
3. Add Tokens view states (loading, empty, restricted, error, ready), category filters, source/count evidence, refresh, and copy/download for CSS variables, Tailwind, JSON, SCSS, W3C DTCG, and AI Markdown using existing verified formatters.
4. Add Export view retaining HTML, JSX, PNG, Area Snip, CSS rules, selector, text, and standalone ZIP. Route each through the existing content/background pathways, not duplicated implementations.
5. Add success/error status text that does not rely on color alone; render all labels safely.
6. Test restricted URLs and send-message failures; verify graceful fallback in Side Panel.

## Task 7: Connect launcher and keep Side Panel fallback

**Objective:** Make existing controls open/close the in-page inspector while preserving Side Panel as fallback and status surface.

**Files:**
- Modify: `sidepanel.js` only as needed to dispatch the current toggle action and reflect active state.
- Modify: `background.js` only if active-tab toggle routing cannot reuse current messages.
- Modify: `tests/sidepanel.test.js` and contract tests.

**Steps:**
1. Add failing tests for Side Panel launcher behavior and in-page toggle state sync.
2. Confirm RED.
3. Wire the existing Inspect Element CTA and current picker toggle to mount/show the in-page inspector; do not silently remove the Side Panel route or break its features.
4. Handle restricted tabs, missing content scripts, and invalidated extension contexts with a visible status, not an unhandled rejection.
5. Verify active state synchronization on action icon, keyboard shortcut, Side Panel, tab activation, and content-script notifications.
6. Run full tests and syntax checks for all JS files.

## Task 8: Integration audit and manual Chrome checklist

**Objective:** Prove all prior workflows remain reachable and record honest browser validation status.

**Files:**
- Modify: `README.md` if product entry points changed.
- Modify: `tests/manual-open-inspector-checklist.md` to cover floating panel.
- No change: permissions, dependencies, manifest version, release artifacts.

**Steps:**
1. Run `npm test` and `node --check` on every existing JavaScript file; validate manifest JSON and `git diff --check`.
2. Compare current manifest permission and host-permission arrays to baseline in Task 1; require exact equality.
3. Static audit all eight element exports, six token formats, picker toggle, breadcrumbs, parent/child, OTA/changelog/copyright, and Side Panel fallback.
4. Add manual checklist items for mount/toggle, Shadow DOM style isolation, drag/resize/clamping, active selection, keyboard-only operation, theme/contrast, extension host exclusion, restricted pages, tab switch/reload, all exports, and console/network audit.
5. Mark live-Chrome items `NOT RUN` unless actually exercised in Chrome; do not infer manual pass from unit tests.
6. Preserve existing deleted ZIPs and uncommitted files. Do not stage/commit/push/release.

## Final acceptance gate

- All existing and new tests pass.
- All source JS passes syntax checks; manifest JSON is valid.
- No new permissions/dependencies/remote code.
- Existing Side Panel remains functional as fallback.
- One active floating host maximum; teardown removes listeners, observers, host, and overlays.
- Page-derived content is rendered safely.
- Eight exports and six token formats remain reachable.
- Manual Chrome checklist truthfully distinguishes automated results from unrun interactive verification.
- Working-tree deletions and unrelated user changes remain untouched.
