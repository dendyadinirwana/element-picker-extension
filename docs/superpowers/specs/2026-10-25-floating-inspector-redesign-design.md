# Floating Inspector Redesign — Design Specification

## Status

Draft for user review. This document authorizes no implementation until explicitly approved.

## Goal

Redesign Element Picker’s primary inspection experience to closely adopt the supplied Open Inspector CRX’s **in-page floating inspector** interaction model and visual hierarchy, rather than merely restyling the Chrome Side Panel. Keep Element Picker’s existing selection/export capabilities and integrate its new design-token workflow.

## User-visible outcome

When the user invokes Element Picker on an ordinary web page, a compact, draggable/resizable floating inspector appears above that page. Hovering identifies elements with an inspect highlight; selecting an element pins it and refreshes the inspector with its selector, ancestor trail, box model, computed styles, and relevant design tokens. The user can inspect, navigate, copy/export, or close the inspector without leaving the page.

The inspector should follow the reference CRX’s core presentation: an in-page overlay, compact header and controls, clear selected-element selector/dimensions, grouped inspection views, a readable DevTools-like box model, and restrained dark/light-aware styling. This is an adoption of interaction and visual language, not a transplant of the bundled CRX code.

## Current state and constraints

- The target is `/Users/dendyadinirwana/Library/Mobile Documents/com~apple~CloudDocs/Documents/Chrome extension/element-picker-extension`.
- Existing work in the current working tree is user/task-owned and uncommitted. It must be preserved; do not reset, stash, revert, or overwrite it wholesale.
- Current UI is a Chrome Side Panel (`sidepanel.html`/`sidepanel.js`) with a mature message contract to `content.js` and `background.js`.
- The extension is vanilla Manifest V3. Preserve that architecture; do not add dependencies or permissions.
- Existing manifest version is `1.8.6`. Do not bump version, build release assets, commit, push, or publish absent a separate explicit request.
- Keep the existing Side Panel as a usable fallback during this redesign. It must not be removed or orphaned.
- Preserve all existing capabilities: picker enable/disable and shortcuts; hover highlight and selection; breadcrumb and parent/child navigation; box-model and computed-style views; all eight element actions (HTML, JSX, PNG, Area Snip, CSS, selector, text, ZIP); page token scan and six token exporters (CSS variables, Tailwind config, JSON, SCSS, W3C DTCG, AI Markdown); OTA update check, changelog, and copyright footer.
- Keep page-derived strings and selectors out of unsafe HTML sinks. Use text nodes/`textContent` and safe DOM construction. Page DOM traversal remains bounded and excludes extension UI from extraction and selection.

## Proposed architecture

### In-page UI ownership

- `content.js` owns the active-tab inspection lifecycle: mount/unmount, drag/resize, selected element and navigation state, box-model/highlight overlays, bounded token extraction, and bridging user actions to existing extension messaging/export flows.
- `content.css` owns page overlay/highlight styles only where suitable. The floating panel’s styles live in an isolated Shadow DOM stylesheet so host-page CSS cannot restyle its controls or layout.
- Prefer a closed Shadow Root for the panel UI, with a dedicated host element identifiable as Element Picker-owned. Ensure all panel descendants are excluded from picker hit testing, breadcrumbs, and token extraction.
- `sidepanel.js` remains the fallback/status and existing feature surface, and continues to synchronize with the content script. If useful, it may gain a “Show inspector on page” action, but do not make core workflows dependent on the Side Panel remaining open.
- `background.js` remains the MV3 coordination boundary. Do not add broad new permissions; reuse current active-tab/content-script access and existing message actions where possible.

### Inspector structure and interactions

- Floating panel: compact header with drag handle, pin/close controls, inspect-active state, and a clear selected-element selector/dimension line.
- Selection trail: clickable ancestor breadcrumb chips; parent/child navigation remains available and refreshes all views.
- Inspection content: element summary, box model with margin/border/padding/content, computed layout/typography/color/spacing/radius groups, and design-token area with loading/empty/restricted/error/ready states.
- Token export UI: retain six output formats and copy/download behavior; keep rendered token list bounded and expose source/count evidence.
- Element export actions: preserve all eight existing actions. Keep the primary panel compact by grouping less-frequent exports behind a clearly operable menu or collapsed section if necessary; no existing action may disappear.
- Panel can be dragged and resized within viewport bounds, avoids obscuring the currently inspected element when practical, and restores sensible default placement per page/session. Persistence scope (ephemeral vs `storage.local`) must be decided in the implementation plan and must not add permissions.
- Keyboard: Escape closes/deselects according to existing picker semantics; keyboard access/focus ring for every control; follow established shortcuts without conflicting with Chrome/browser commands.
- Responsive behavior: panel remains usable in narrow viewports, reflows export controls, and bounds its internal scroll area.
- Theme: derive light/dark appearance from `prefers-color-scheme` and/or page context only after an explicit stable policy is selected; provide legible contrast and do not inherit arbitrary host page styles.

### Fallback and lifecycle

- Keep the existing Side Panel UI functional. If the in-page UI cannot mount (restricted page, inaccessible document, closed context, unsupported frame), show an explicit message/status in the Side Panel and do not throw unhandled errors.
- Make mount idempotent: toggling twice cannot create duplicate hosts/listeners/observers. Teardown removes the Shadow DOM host, highlight layers, document listeners, observers, and temporary state.
- Handle navigation, tab changes, extension context invalidation, iframe boundaries, and page teardown without stale runtime calls crashing the page.
- No arbitrary page scripts, remote code, CRX bundle transplant, or collection of page text/HTML for design-token export.

## Security and privacy

- Do not relax or expand manifest permissions/host permissions.
- Use existing declared access; report if Chrome API constraints make a requested action unavailable rather than adding permission silently.
- Treat page-derived selectors, class names, style values, and labels as untrusted data. Render via `textContent`/text nodes; serialize to CSS/JS only through the tested formatters and context-specific validation.
- Token scanning remains bounded (current caps are 800 DOM nodes and 300 unique tokens unless a test-backed reason justifies another value), visible-element-only, and excludes extension-owned UI.
- Do not send page data to network services. Existing explicit OTA GitHub traffic remains the only remote behavior.

## Testing and acceptance criteria

1. Unit tests cover host detection, selector/metric payloads, panel state transitions, bounded positioning/resizing, toggle idempotency, cleanup, and exclusion of extension-owned UI.
2. Tests cover untrusted page strings and selectors through rendering and export paths; no `innerHTML` interpolation for page-derived values.
3. Existing 48 tests continue passing, and all current Element Picker test suites remain intact.
4. All JavaScript syntax checks and manifest JSON checks pass; permissions are byte-for-byte unchanged from the current manifest permissions/host_permissions arrays.
5. Static audit confirms all eight element exports, six token formats, picker controls, OTA/changelog/copyright, and Side Panel fallback remain reachable.
6. Manual Chrome checklist is expanded to verify real-page hover/selection, panel mount/drag/resize/position, shadow-style isolation, box-model correctness, all export actions, restricted pages, tab/navigation behavior, context invalidation, keyboard-only operation, contrast, and no console errors.
7. Do not claim browser verification until run in Chrome; document each manual result as PASS/FAIL/NOT RUN.
8. No release version bump, package/release build, commit, push, or publication as part of implementation unless separately requested.

## Out of scope

- Replacing the extension’s Manifest V3/vanilla JavaScript architecture with React/WXT.
- Copying/de-minifying and shipping the CRX’s bundled source or assets wholesale.
- Removing the existing Side Panel fallback or changing permissions.
- Redesigning the popup/options pages unrelated to launching or controlling the in-page inspector.
- Publishing, packaging, signing, or releasing the extension.

## Open decisions for implementation planning

- Exact panel placement persistence: per tab/session only (recommended for initial rollout) versus `chrome.storage.local` persistence.
- Whether the main inspector opens automatically on picker activation or only after the first element hover/selection. Recommended: mount when activated and show a concise onboarding state until hover/selection.
- Whether to mirror the CRX’s tab grouping exactly or keep the current all-in-one scrolling inspector. Recommended: adopt its hierarchy and density, not its proprietary labels; keep Selection/Styles/Tokens views compact and obvious.
