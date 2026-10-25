# Open Inspector UI Adoption Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Rebuild the existing Element Picker MV3 Side Panel with a unified Open Inspector-inspired UI, preserving current picker/export/update workflows while adding page design-token extraction and six token export formats.

**Architecture:** Keep the current vanilla MV3 architecture. The content script owns DOM selection, computed-style inspection, page token extraction, and box-model geometry; the Side Panel owns rendering, token format generation, copy/download interaction, and state. Use explicit messages and pure helper modules for safely testable token extraction/formatting; preserve extension permissions and avoid CRX bundle transplant.

**Tech Stack:** Chrome Manifest V3, vanilla JavaScript, HTML/CSS, Node.js built-in test runner (`node:test`), Chrome Side Panel APIs.

---

## Baseline and guardrails

- Repo: `/Users/dendyadinirwana/Library/Mobile Documents/com~apple~CloudDocs/Documents/Chrome extension/element-picker-extension`
- Design: `docs/superpowers/specs/2026-10-25-open-inspector-ui-adoption-design.md`
- Existing manifest version at planning time: `1.8.6`.
- Preserve current working-tree deletions of `element-picker-v1.8.1.zip` through `element-picker-v1.8.6.zip`; do not restore, stage, or include them.
- No remote push or GitHub release as part of this plan. Release packaging/version bump only after local verification and separate explicit release request.
- Confirm on disk whether `element-picker-extension.pem` exists before CRX packaging; never generate/replace signing key implicitly.
- Keep permissions unchanged unless a concrete requirement proves otherwise; document any necessary exception before implementation.

## Task 1: Add testable design-token model and naming utilities

**Objective:** Establish a pure, deterministic token model and collision-safe naming shared by extraction and exporters.

**Files:**
- Create: `lib/design-tokens.js`
- Create: `tests/design-tokens.test.js`
- Modify: `package.json` only if needed to add `"test": "node --test"`; do not add dependencies.

**Steps:**
1. Write failing Node tests for normalization/deduplication of token entries by category+normalized value, stable slug generation, collision suffixing, escaping of CSS/JS/HTML-significant values, and bounded input handling.
2. Run `node --test tests/design-tokens.test.js`; confirm expected failures before implementation.
3. Implement pure functions: `normalizeTokenValue`, `slugifyTokenName`, `dedupeTokens`, `escapeCssValue`, and `limitTokens`. Keep sources/page selectors as metadata, not part of exported names.
4. Run tests; verify duplicate values collapse deterministically and generated names remain unique.
5. Commit only `lib/design-tokens.js`, `tests/design-tokens.test.js`, and necessary `package.json` changes.

## Task 2: Add page-level color, typography, spacing, and radius extraction

**Objective:** Extract useful design-token candidates from accessible computed DOM styles without inventing values.

**Files:**
- Modify: `content.js` (DOM extraction and message handlers)
- Modify: `lib/design-tokens.js` (pure candidate normalization if required)
- Modify: `tests/design-tokens.test.js` (candidate-level pure tests, if separation allows)

**Steps:**
1. Write tests for categorization and deduplication using synthetic DOM-independent candidate records; explicitly cover transparent colors, invalid/non-finite values, zero spacing, common defaults, repeated values, and token caps.
2. Implement bounded traversal of visible, non-extension page elements; collect computed color/background/border colors, font family, font sizes, spacing (padding/margin/gap), and border radii. Do not collect arbitrary text or element markup.
3. Preserve evidence for each value (category, canonical value, occurrence count, and one representative selector); cap scanned nodes and emitted tokens with explicit constants.
4. Add content message `getPageDesignTokens`; return structured data and safe empty/error states. Respond with no tokens on inaccessible/unavailable DOM without throwing.
5. Run node tests and `node -c content.js`.
6. Commit the extraction/message change separately.

## Task 3: Build and test the six local token exporters

**Objective:** Export the same normalized token set as CSS variables, Tailwind config, JSON, SCSS, W3C Design Tokens, and AI-friendly Markdown.

**Files:**
- Modify: `lib/design-tokens.js`
- Modify: `tests/design-tokens.test.js`

**Steps:**
1. Add failing snapshot/assertion tests for all six formats, empty token sets, escaping, stable ordering, collision-safe names, and valid JSON serialization.
2. Implement pure formatters: `toCssVariables`, `toTailwindConfig`, `toJsonTokens`, `toScssVariables`, `toW3cTokens`, and `toAiMarkdown`.
3. Use documented deterministic mapping: colors→color; fonts→fontFamily; font sizes/spacing/radius→dimensions. Use exact extracted values; never synthesize gradients or intermediate scales.
4. Run tests and parse generated JSON with `JSON.parse`; validate string outputs include every expected category/value.
5. Commit formatter and tests separately.

## Task 4: Add box-model metrics and visualization data

**Objective:** Expose content, padding, border, margin, and computed styles needed by a compact inspector workspace.

**Files:**
- Modify: `content.js` (`getComputedStylesInfo`, selection notifications, selected-info response)
- Modify: `tests/design-tokens.test.js` only for any pure formatting helpers; DOM behavior remains manual integration-tested.

**Steps:**
1. Extend selected-element data with explicit numeric/computed box-model sides, layout, typography, color, radius, selector, and breadcrumb metadata, preserving existing fields for compatibility.
2. Add tests for pure data normalization or selector/token helpers where feasible; do not add brittle fake-Chrome tests to production source.
3. Ensure every selection update, breadcrumb selection, and parent/child navigation emits refreshed complete element data.
4. Run `node -c content.js`; manually check messaging schema against `sidepanel.js` before UI work.
5. Commit the message/data contract.

## Task 5: Rebuild Side Panel into a unified inspector UI

**Objective:** Replace card-heavy presentation with a compact Open Inspector-inspired workspace while retaining all existing controls and feature affordances.

**Files:**
- Modify: `sidepanel.html` (structure and CSS)
- Modify: `sidepanel.js` (rendering and navigation)
- Modify: `content.css` only if the page overlay/box-model visual needs a matching adjustment.

**Steps:**
1. Reorganize Side Panel into a compact selection header/ancestor trail, selected-element inspector, visual box-model diagram, style groups (layout/type/color/spacing), Design Tokens area, element export actions, and persistent compact footer/status.
2. Preserve activate/deactivate, breadcrumb clicks, parent/child, all eight element exports (HTML, JSX, PNG, Area Snip, CSS, selector, text, ZIP), changelog, OTA check, and `© 2026 ohmynirwana`.
3. Make extension status and token/selection empty states explicit; use safe DOM APIs/textContent for any page-derived text. Do not interpolate untrusted strings into HTML templates.
4. Request token data for the active tab and render loading, empty, success, restricted-tab, and error states. Cap rendered token rows and preserve sources/counts.
5. Add token format selector/actions for six formats; copy via clipboard with fallback where appropriate and report success/failure in UI.
6. Run `node -c sidepanel.js`, check DOM IDs and listeners for duplicates/missing elements, then inspect the complete HTML for structural validity.
7. Commit Side Panel/UI changes separately.

## Task 6: Integration and manual Chrome verification

**Objective:** Verify end-to-end behavior in Chrome and protect existing functionality.

**Files:**
- Modify: `README.md` (document design-token extraction and formats)
- Create: `tests/manual-open-inspector-checklist.md` (verification evidence/checklist)

**Steps:**
1. Run `node --test tests/design-tokens.test.js` and `node -c` for `content.js`, `sidepanel.js`, and `background.js`.
2. Validate manifest JSON with `python3 -m json.tool manifest.json` and ensure permissions match baseline.
3. Load unpacked extension in Chrome and test: ordinary page token extraction, no-token page, restricted `chrome://` tab, selection and full ancestor breadcrumb changes, box-model values, each of six token formats, all eight element exports, picker enable/disable, Area Snip, OTA banner/changelog rendering, and context-invalidation recovery.
4. Verify no console errors and no unexpected network requests; only GitHub API traffic used for existing OTA/changelog behavior.
5. Record actual results in checklist; fix failures before reporting completion.
6. If release explicitly requested later, bump manifest and changelog from confirmed baseline, build ZIP/CRX, verify assets, and publish only after user authorizes release/push.

## Review checklist

- [ ] Tasks are ordered by model/data, extraction, formatting, contract, UI, verification.
- [ ] Existing features are explicitly preserved.
- [ ] No raw CRX bundle transplant or unnecessary dependencies.
- [ ] No permissions/remote code added.
- [ ] Pre-existing ZIP deletions remain unstaged and untouched.
- [ ] No push/release without separate explicit request.
