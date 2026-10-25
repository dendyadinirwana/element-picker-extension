# Element Picker — Open Inspector UI Adoption Design

**Status:** Draft for user review
**Date:** 2026-10-25
**Target repo:** `Chrome extension/element-picker-extension`
**Reference:** User-provided `Open Inspector` CRX v0.0.5

## Goal

Rebuild the Element Picker extension UI around the compact, inspector-first visual language and relevant inspection workflows of Open Inspector, while preserving Element Picker's existing DOM selection, breadcrumb navigation, export actions, area snipping, OTA update, changelog, and copyright behavior.

This is a UI and feature integration for the existing Chrome MV3 extension. It is not a camera-mode feature. The CRX reference is an inspector extension (CSS, typography, color, spacing, design tokens), not a camera extension.

## Current state and constraints

- The extension is a vanilla JavaScript Manifest V3 project with `sidepanel.html` / `sidepanel.js`, `content.js` / `content.css`, and `background.js`.
- Side Panel currently contains activation controls, selected-element metrics, DOM breadcrumb chips, export actions, shortcuts, changelog, and GitHub OTA update checking.
- Content script already has DOM selection, hover/selected overlays, parent/child navigation, CSS extraction, HTML/JSX/text/selector copy, PNG capture, Area Snip, and ZIP export.
- The reference CRX contains a bundled/minified content inspector. Reuse its observable design and relevant feature concepts; do not transplant its bundle or claim source-level equivalence.
- Preserve existing permissions and avoid adding new permissions unless an implementation requirement is proven and documented.
- Do not publish or push changes to the remote repository without explicit direction. There are pre-existing local deletions of older release ZIPs; leave them untouched and exclude them from commits.

## Proposed experience

Replace the current card-heavy layout with a unified, compact inspector surface:

1. **Top utility/selection strip** — picker active state and selected node identifier, with the existing clickable ancestor breadcrumb; ancestors remain selectable and update the highlight and inspected data.
2. **Inspector workspace** — organized, compact views for element summary, box model/layout, typography, colors, and spacing. Add an Open Inspector-inspired box-model visualization (margin/border/padding/content) and clear computed-value readouts. Keep the interface scrollable and content-height cards; do not let sections stretch to fill unused space.
3. **Design tokens workflow** — extract page-level color, font-family, font-size, spacing, and radius tokens from accessible DOM/computed styles. Show source/name/value and allow copying or exporting tokens in CSS variables, Tailwind, JSON, SCSS, W3C Design Tokens, and AI-friendly Markdown formats. Do not fabricate tokens or silently infer values absent from the page; group duplicates and make extraction limits clear.
4. **Export surface** — retain existing actions: HTML, JSX, PNG image, Area Snip, CSS rules, selector, text, and standalone ZIP. Add token formats in the token workflow rather than mixing them indistinguishably with selected-element exports.
5. **Footer/status** — retain OTA check/update, dynamic GitHub release changelog, and `© 2026 ohmynirwana`; keep the current compact version-aware update CTA behavior.

## Interaction and data flow

- Side Panel requests/receives selected element details and page token data through explicit runtime/tab messages.
- Content script owns DOM access and computes selector, breadcrumb, styles, page design tokens, and overlay geometry. Side Panel owns presentation, token-format rendering, copy/download actions, and state feedback.
- Selecting a breadcrumb or navigating parent/child updates the selected element, highlight, inspector fields, and available element export actions together.
- Token extraction is page-scoped and read-only. Export generation is deterministic from the extracted token model.
- Existing picker activation and content-script context-invalidation guards remain in place.

## Security and robustness

- Treat page-derived strings as untrusted. Render labels/token names/values with text nodes or escaped output; never inject raw page text as executable HTML.
- Avoid arbitrary page scripts, remote code, or added host permissions. Keep all formatting and export generation local.
- Bound token counts and displayed strings to prevent pathological pages from freezing the side panel; show a useful empty state if extraction finds no candidates.
- Handle inaccessible tabs, restricted Chrome pages, missing content scripts, and stale tabs without uncaught promise errors.

## Acceptance criteria

- The new Side Panel has one coherent inspector visual system inspired by the CRX rather than the current collection of generic cards.
- Current selected-element breadcrumbs and ancestor selection still work and update the inspected element.
- Inspector includes readable computed styles and a box-model visualization; long values wrap or truncate accessibly without expanding cards unpredictably.
- Page token extraction returns grouped, deduplicated values with source evidence and supports all six export formats: CSS variables, Tailwind, JSON, SCSS, W3C tokens, and AI-friendly Markdown.
- Existing eight selected-element actions remain functional: HTML, JSX, PNG image, Area Snip, CSS rules, selector, text, and standalone ZIP.
- OTA update checking, release-derived changelog, copyright, and picker activation remain functional.
- No new permissions are added without documented necessity; no remote code is introduced.
- JavaScript syntax checks pass; manual Chrome validation covers restricted tab, ordinary page, deep DOM breadcrumb selection, token empty/non-empty states, each export format, existing exports, and OTA/changelog rendering.

## Out of scope

- Camera output modes or background/blur camera processing.
- Replacing the extension architecture with WXT/React as part of this UI adoption.
- Copying proprietary/bundled CRX internals wholesale.
- Publishing a GitHub release or pushing code without a separate explicit request.

## Known implementation caveat

The user-provided CRX bundle exposes functionality through minified code, and the existing Element Picker uses a different architecture and UI. The implementation should recreate the relevant behavior and visual system through small testable functions, not port minified bundle internals. Any feature that proves infeasible under the existing Chrome permission model must be reported before weakening the permission boundary.
