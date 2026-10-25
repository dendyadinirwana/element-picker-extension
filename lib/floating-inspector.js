/**
 * Floating Inspector Geometry & Lifecycle Helpers
 *
 * Deterministic pure panel geometry, bounds clamping, drag/resize arithmetic,
 * and DOM/Shadow DOM element ownership identification for Element Picker.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FloatingInspector = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const HOST_ID = 'ep-floating-inspector-host';

  const DEFAULT_LIMITS = Object.freeze({
    minWidth: 300,
    maxWidth: Infinity,
    minHeight: 200,
    maxHeight: Infinity,
    defaultWidth: 360,
    defaultHeight: 480,
    margin: 16
  });

  /**
   * Helper: coerce a value to a finite number with a fallback.
   *
   * @param {*} val
   * @param {number} fallback
   * @returns {number}
   */
  function sanitizeNumber(val, fallback) {
    const n = typeof val === 'number' ? val : parseFloat(val);
    return Number.isFinite(n) ? n : fallback;
  }

  /**
   * Helper: extract and sanitize rect coordinates and dimensions.
   * Accepts both x/y and left/top.
   *
   * @param {Object} rect
   * @returns {{x: number, y: number, width: number, height: number}}
   */
  function normalizeRect(rect) {
    if (!rect || typeof rect !== 'object') {
      return {
        x: DEFAULT_LIMITS.margin,
        y: DEFAULT_LIMITS.margin,
        width: DEFAULT_LIMITS.defaultWidth,
        height: DEFAULT_LIMITS.defaultHeight
      };
    }

    const rawX = rect.x !== undefined ? rect.x : rect.left;
    const rawY = rect.y !== undefined ? rect.y : rect.top;

    const x = sanitizeNumber(rawX, DEFAULT_LIMITS.margin);
    const y = sanitizeNumber(rawY, DEFAULT_LIMITS.margin);
    const width = Math.max(0, sanitizeNumber(rect.width, DEFAULT_LIMITS.defaultWidth));
    const height = Math.max(0, sanitizeNumber(rect.height, DEFAULT_LIMITS.defaultHeight));

    return { x, y, width, height };
  }

  /**
   * Helper: extract and sanitize viewport dimensions.
   *
   * @param {Object} viewport
   * @returns {{width: number, height: number}}
   */
  function normalizeViewport(viewport) {
    const defaultW = 1280;
    const defaultH = 800;
    if (!viewport || typeof viewport !== 'object') {
      return { width: defaultW, height: defaultH };
    }
    const width = sanitizeNumber(viewport.width, defaultW);
    const height = sanitizeNumber(viewport.height, defaultH);
    return {
      width: width > 0 ? width : defaultW,
      height: height > 0 ? height : defaultH
    };
  }

  /**
   * Clamps a geometry rect to fit completely within viewport boundaries,
   * respecting min/max dimensions and safe margin constraints.
   * Pure function: caller inputs are never mutated.
   *
   * @param {Object} rect - { x, y, width, height } or { left, top, width, height }
   * @param {Object} viewport - { width, height }
   * @param {Object} [limits] - optional dimension/margin overrides
   * @returns {{x: number, y: number, width: number, height: number}}
   */
  function clampGeometry(rect, viewport, limits) {
    const m = Number.isFinite(limits?.margin) ? Math.max(0, limits.margin) : DEFAULT_LIMITS.margin;
    const vp = normalizeViewport(viewport);
    const r = normalizeRect(rect);

    const minWLimit = Number.isFinite(limits?.minWidth) ? limits.minWidth : DEFAULT_LIMITS.minWidth;
    const maxWLimit = Number.isFinite(limits?.maxWidth) ? limits.maxWidth : DEFAULT_LIMITS.maxWidth;
    const minHLimit = Number.isFinite(limits?.minHeight) ? limits.minHeight : DEFAULT_LIMITS.minHeight;
    const maxHLimit = Number.isFinite(limits?.maxHeight) ? limits.maxHeight : DEFAULT_LIMITS.maxHeight;

    // Available span inside viewport with margins on both sides
    const availW = Math.max(0, vp.width - 2 * m);
    const availH = Math.max(0, vp.height - 2 * m);

    // If viewport is too narrow for two safe margins, allow bounded viewport width
    const maxAllowedWidth = Math.min(
      maxWLimit,
      availW > 0 ? availW : vp.width
    );
    const minAllowedWidth = Math.max(0, Math.min(minWLimit, maxAllowedWidth));

    const maxAllowedHeight = Math.min(
      maxHLimit,
      availH > 0 ? availH : vp.height
    );
    const minAllowedHeight = Math.max(0, Math.min(minHLimit, maxAllowedHeight));

    // Clamp width & height
    let width = r.width;
    if (width < minAllowedWidth) width = minAllowedWidth;
    if (width > maxAllowedWidth) width = maxAllowedWidth;

    let height = r.height;
    if (height < minAllowedHeight) height = minAllowedHeight;
    if (height > maxAllowedHeight) height = maxAllowedHeight;

    // Determine position bounds to keep inspector visible
    let minX = m;
    let maxX = vp.width - width - m;
    if (maxX < minX) {
      minX = 0;
      maxX = Math.max(0, vp.width - width);
    }

    let minY = m;
    let maxY = vp.height - height - m;
    if (maxY < minY) {
      minY = 0;
      maxY = Math.max(0, vp.height - height);
    }

    let x = r.x;
    if (x < minX) x = minX;
    if (x > maxX) x = maxX;

    let y = r.y;
    if (y < minY) y = minY;
    if (y > maxY) y = maxY;

    return { x, y, width, height };
  }

  /**
   * Generates initial placement for the floating inspector near the
   * top-right edge of the viewport with safe margins.
   * Pure function: caller inputs are never mutated.
   *
   * @param {Object} viewport - { width, height }
   * @param {Object} [limits] - optional dimension/margin overrides
   * @returns {{x: number, y: number, width: number, height: number}}
   */
  function defaultGeometry(viewport, limits) {
    const m = Number.isFinite(limits?.margin) ? Math.max(0, limits.margin) : DEFAULT_LIMITS.margin;
    const defW = Number.isFinite(limits?.defaultWidth) ? limits.defaultWidth : DEFAULT_LIMITS.defaultWidth;
    const defH = Number.isFinite(limits?.defaultHeight) ? limits.defaultHeight : DEFAULT_LIMITS.defaultHeight;
    const vp = normalizeViewport(viewport);

    const initialRect = {
      x: vp.width - defW - m,
      y: m,
      width: defW,
      height: defH
    };

    return clampGeometry(initialRect, vp, limits);
  }

  /**
   * Calculates new position after dragging by delta { dx, dy } and clamps to viewport.
   * Pure function: caller inputs are never mutated.
   *
   * @param {Object} rect - current geometry
   * @param {Object} delta - { dx, dy } or { x, y }
   * @param {Object} viewport - { width, height }
   * @param {Object} [limits] - optional limits
   * @returns {{x: number, y: number, width: number, height: number}}
   */
  function moveGeometry(rect, delta, viewport, limits) {
    const r = normalizeRect(rect);
    const dx = sanitizeNumber(delta?.dx !== undefined ? delta.dx : delta?.x, 0);
    const dy = sanitizeNumber(delta?.dy !== undefined ? delta.dy : delta?.y, 0);

    const movedRect = {
      x: r.x + dx,
      y: r.y + dy,
      width: r.width,
      height: r.height
    };

    return clampGeometry(movedRect, viewport, limits);
  }

  /**
   * Calculates new dimensions after resizing from bottom-right corner and clamps to bounds.
   * Anchors position (x, y) and prevents panel from overflowing viewport right/bottom margins.
   * Pure function: caller inputs are never mutated.
   *
   * @param {Object} rect - current geometry
   * @param {Object} delta - { dw, dh } or { dx, dy } or { width, height }
   * @param {Object} viewport - { width, height }
   * @param {Object} [limits] - optional limits
   * @returns {{x: number, y: number, width: number, height: number}}
   */
  function resizeGeometry(rect, delta, viewport, limits) {
    const r = normalizeRect(rect);
    const dw = sanitizeNumber(
      delta?.dw !== undefined ? delta.dw : (delta?.dx !== undefined ? delta.dx : delta?.width),
      0
    );
    const dh = sanitizeNumber(
      delta?.dh !== undefined ? delta.dh : (delta?.dy !== undefined ? delta.dy : delta?.height),
      0
    );

    const m = Number.isFinite(limits?.margin) ? Math.max(0, limits.margin) : DEFAULT_LIMITS.margin;
    const vp = normalizeViewport(viewport);

    // During bottom-right resize, top-left (x, y) stays anchored.
    // The maximum dimension allowed at this (x, y) cannot exceed viewport right/bottom margins.
    const maxAllowedWidthFromPosition = Math.max(0, vp.width - r.x - m);
    const maxAllowedHeightFromPosition = Math.max(0, vp.height - r.y - m);

    const effectiveMaxWidth = Math.min(
      Number.isFinite(limits?.maxWidth) ? limits.maxWidth : DEFAULT_LIMITS.maxWidth,
      maxAllowedWidthFromPosition > 0 ? maxAllowedWidthFromPosition : vp.width
    );
    const effectiveMaxHeight = Math.min(
      Number.isFinite(limits?.maxHeight) ? limits.maxHeight : DEFAULT_LIMITS.maxHeight,
      maxAllowedHeightFromPosition > 0 ? maxAllowedHeightFromPosition : vp.height
    );

    const resizeLimits = {
      ...limits,
      maxWidth: effectiveMaxWidth,
      maxHeight: effectiveMaxHeight
    };

    const targetRect = {
      x: r.x,
      y: r.y,
      width: r.width + dw,
      height: r.height + dh
    };

    return clampGeometry(targetRect, vp, resizeLimits);
  }

  /**
   * Determines whether a given node is the floating inspector host or is
   * contained within its DOM or closed Shadow DOM tree.
   *
   * @param {Node|Object} node
   * @param {Element|Object} [host]
   * @returns {boolean}
   */
  function isInspectorElement(node, host) {
    if (!node || typeof node !== 'object') return false;

    // Never treat root document elements as inspector element
    if (typeof document !== 'undefined' && (node === document.body || node === document.documentElement)) {
      return false;
    }
    if (node.tagName === 'BODY' || node.tagName === 'HTML') {
      return false;
    }

    // Direct reference match with host
    if (host && node === host) return true;

    // Light DOM containment check
    if (host && typeof host.contains === 'function') {
      try {
        if (host.contains(node)) return true;
      } catch (_) {}
    }

    // Traverse ancestors across regular DOM and Shadow DOM boundaries
    let curr = node;
    const visited = new Set();
    while (curr && !visited.has(curr)) {
      visited.add(curr);

      if (host && curr === host) return true;

      // Check standard host IDs
      if (curr.id === HOST_ID || curr.id === 'ep-floating-inspector-host' || curr.id === 'ep-inspector-host') {
        return true;
      }

      // Check data attributes
      if (typeof curr.getAttribute === 'function') {
        try {
          if (
            curr.getAttribute('data-ep-inspector-host') !== null ||
            curr.getAttribute('data-ep-inspector') !== null
          ) {
            return true;
          }
        } catch (_) {}
      }

      // Check closest selector
      if (typeof curr.closest === 'function') {
        try {
          if (curr.closest(`#${HOST_ID}, #ep-floating-inspector-host, [data-ep-inspector-host], [data-ep-inspector]`)) {
            return true;
          }
        } catch (_) {}
      }

      // Cross Shadow DOM boundary if inside a shadow root
      if (typeof curr.getRootNode === 'function') {
        try {
          const root = curr.getRootNode();
          if (root && root !== curr && root.host) {
            if (host && root.host === host) return true;
            curr = root.host;
            continue;
          }
        } catch (_) {}
      }

      curr = curr.parentElement || curr.parentNode || null;
    }

    return false;
  }

  return {
    HOST_ID,
    DEFAULT_LIMITS,
    defaultGeometry,
    clampGeometry,
    moveGeometry,
    resizeGeometry,
    isInspectorElement
  };
});
