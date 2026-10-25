const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const floatingInspectorModulePath = path.resolve(__dirname, '../lib/floating-inspector.js');
const floatingInspector = require(floatingInspectorModulePath);

const {
  defaultGeometry,
  clampGeometry,
  moveGeometry,
  resizeGeometry,
  isInspectorElement,
  DEFAULT_LIMITS
} = floatingInspector;

// ─── 1. Initial Placement (defaultGeometry) ───────────────────────────────────

test('defaultGeometry: places panel near top-right edge with safe margins', () => {
  const viewport = { width: 1280, height: 800 };
  const geo = defaultGeometry(viewport);

  assert.equal(typeof geo, 'object');
  assert.equal(geo.width, 360, 'default width should be 360px');
  assert.equal(geo.height, 480, 'default height should be 480px');
  // x = 1280 - 360 - 16 = 904
  assert.equal(geo.x, 904, 'x should be placed near top-right edge with margin');
  assert.equal(geo.y, 16, 'y should start at top safe margin');
});

test('defaultGeometry: accepts custom limits and margin overrides', () => {
  const viewport = { width: 1000, height: 700 };
  const customLimits = {
    defaultWidth: 400,
    defaultHeight: 500,
    margin: 20
  };
  const geo = defaultGeometry(viewport, customLimits);

  assert.equal(geo.width, 400);
  assert.equal(geo.height, 500);
  // x = 1000 - 400 - 20 = 580
  assert.equal(geo.x, 580);
  assert.equal(geo.y, 20);
});

test('defaultGeometry: handles null, undefined, or empty viewport gracefully', () => {
  const geoNull = defaultGeometry(null);
  assert.ok(Number.isFinite(geoNull.x));
  assert.ok(Number.isFinite(geoNull.y));
  assert.ok(Number.isFinite(geoNull.width) && geoNull.width > 0);
  assert.ok(Number.isFinite(geoNull.height) && geoNull.height > 0);

  const geoEmpty = defaultGeometry({});
  assert.ok(Number.isFinite(geoEmpty.x));
  assert.ok(Number.isFinite(geoEmpty.y));
  assert.ok(Number.isFinite(geoEmpty.width) && geoEmpty.width > 0);
  assert.ok(Number.isFinite(geoEmpty.height) && geoEmpty.height > 0);
});

// ─── 2. Viewport Clamping (clampGeometry) ──────────────────────────────────────

test('clampGeometry: preserves valid coordinates fully within viewport', () => {
  const viewport = { width: 1280, height: 800 };
  const rect = { x: 400, y: 150, width: 360, height: 480 };
  const clamped = clampGeometry(rect, viewport);

  assert.deepEqual(clamped, { x: 400, y: 150, width: 360, height: 480 });
});

test('clampGeometry: clamps positions out of bounds on all four edges', () => {
  const viewport = { width: 1000, height: 600 };
  const limits = { margin: 16, minWidth: 300, minHeight: 200 };

  // Left boundary violation (x < 16)
  const leftClamped = clampGeometry({ x: -50, y: 100, width: 360, height: 400 }, viewport, limits);
  assert.equal(leftClamped.x, 16);

  // Top boundary violation (y < 16)
  const topClamped = clampGeometry({ x: 200, y: -30, width: 360, height: 400 }, viewport, limits);
  assert.equal(topClamped.y, 16);

  // Right boundary violation (x + 360 + 16 > 1000 -> max x is 1000 - 360 - 16 = 624)
  const rightClamped = clampGeometry({ x: 800, y: 100, width: 360, height: 400 }, viewport, limits);
  assert.equal(rightClamped.x, 624);

  // Bottom boundary violation (y + 400 + 16 > 600 -> max y is 600 - 400 - 16 = 184)
  const bottomClamped = clampGeometry({ x: 200, y: 450, width: 360, height: 400 }, viewport, limits);
  assert.equal(bottomClamped.y, 184);
});

test('clampGeometry: accepts left and top property aliases', () => {
  const viewport = { width: 1000, height: 600 };
  const clamped = clampGeometry({ left: 100, top: 80, width: 350, height: 350 }, viewport);
  assert.equal(clamped.x, 100);
  assert.equal(clamped.y, 80);
  assert.equal(clamped.width, 350);
  assert.equal(clamped.height, 350);
});

test('clampGeometry: enforces minWidth and minHeight constraints', () => {
  const viewport = { width: 1280, height: 800 };
  const limits = { minWidth: 300, minHeight: 200, margin: 16 };

  const clamped = clampGeometry({ x: 100, y: 100, width: 150, height: 120 }, viewport, limits);
  assert.equal(clamped.width, 300, 'width must not be less than minWidth');
  assert.equal(clamped.height, 200, 'height must not be less than minHeight');
});

test('clampGeometry: enforces maxWidth and maxHeight constraints', () => {
  const viewport = { width: 1280, height: 800 };
  const limits = { maxWidth: 500, maxHeight: 600, margin: 16 };

  const clamped = clampGeometry({ x: 50, y: 50, width: 900, height: 750 }, viewport, limits);
  assert.equal(clamped.width, 500, 'width must not exceed maxWidth');
  assert.equal(clamped.height, 600, 'height must not exceed maxHeight');
});

// ─── 3. Narrow Viewport Behavior ──────────────────────────────────────────────

test('narrow viewport: clamps dimensions and placement when viewport is smaller than default size', () => {
  const narrowViewport = { width: 350, height: 400 };
  const geo = defaultGeometry(narrowViewport);

  // With viewport width 350 and margin 16 on both sides, max available width is 318
  assert.ok(geo.width <= 350 - 32, 'width should fit within viewport minus margins');
  assert.ok(geo.x >= 16, 'x should satisfy left safe margin');
  assert.ok(geo.x + geo.width <= 350 - 16, 'x + width should not exceed right margin');
  assert.ok(geo.height <= 400 - 32, 'height should fit within viewport minus margins');
  assert.ok(geo.y >= 16, 'y should satisfy top safe margin');
  assert.ok(geo.y + geo.height <= 400 - 16, 'y + height should not exceed bottom margin');
});

test('narrow viewport: handles extreme small viewports without crashing or negative dimensions', () => {
  const extremeViewport = { width: 240, height: 180 };
  const limits = { minWidth: 300, minHeight: 200, margin: 16 };

  const clamped = clampGeometry({ x: 100, y: 100, width: 360, height: 480 }, extremeViewport, limits);
  assert.ok(clamped.width > 0 && clamped.width <= extremeViewport.width, 'clamped width must be bounded by viewport');
  assert.ok(clamped.height > 0 && clamped.height <= extremeViewport.height, 'clamped height must be bounded by viewport');
  assert.ok(clamped.x >= 0 && clamped.x + clamped.width <= extremeViewport.width, 'panel must remain visible inside viewport');
  assert.ok(clamped.y >= 0 && clamped.y + clamped.height <= extremeViewport.height, 'panel must remain visible inside viewport');
});

// ─── 4. Drag Delta (moveGeometry) ─────────────────────────────────────────────

test('moveGeometry: moves panel by dx and dy within viewport bounds', () => {
  const viewport = { width: 1000, height: 700 };
  const initialRect = { x: 200, y: 150, width: 360, height: 400 };

  const moved = moveGeometry(initialRect, { dx: 50, dy: 30 }, viewport);
  assert.equal(moved.x, 250);
  assert.equal(moved.y, 180);
  assert.equal(moved.width, 360);
  assert.equal(moved.height, 400);

  const movedNegative = moveGeometry(initialRect, { dx: -40, dy: -20 }, viewport);
  assert.equal(movedNegative.x, 160);
  assert.equal(movedNegative.y, 130);
});

test('moveGeometry: supports delta with x/y properties and handles missing delta', () => {
  const viewport = { width: 1000, height: 700 };
  const initialRect = { x: 200, y: 150, width: 360, height: 400 };

  const movedWithXY = moveGeometry(initialRect, { x: 25, y: 35 }, viewport);
  assert.equal(movedWithXY.x, 225);
  assert.equal(movedWithXY.y, 185);

  const unmoved = moveGeometry(initialRect, null, viewport);
  assert.equal(unmoved.x, 200);
  assert.equal(unmoved.y, 150);
});

test('moveGeometry: clamps position when drag delta pushes panel beyond boundaries', () => {
  const viewport = { width: 1000, height: 600 };
  const initialRect = { x: 600, y: 150, width: 360, height: 400 };
  const limits = { margin: 16 };

  // Dragging far to the right: max x = 1000 - 360 - 16 = 624
  const movedRight = moveGeometry(initialRect, { dx: 200, dy: 0 }, viewport, limits);
  assert.equal(movedRight.x, 624);

  // Dragging far to the top-left: min x = 16, min y = 16
  const movedTopLeft = moveGeometry(initialRect, { dx: -800, dy: -500 }, viewport, limits);
  assert.equal(movedTopLeft.x, 16);
  assert.equal(movedTopLeft.y, 16);
});

// ─── 5. Resize Bounds (resizeGeometry) ─────────────────────────────────────────

test('resizeGeometry: resizes panel dimensions within limits', () => {
  const viewport = { width: 1280, height: 800 };
  const initialRect = { x: 100, y: 100, width: 360, height: 400 };

  const enlarged = resizeGeometry(initialRect, { dw: 40, dh: 50 }, viewport);
  assert.equal(enlarged.width, 400);
  assert.equal(enlarged.height, 450);
  assert.equal(enlarged.x, 100);
  assert.equal(enlarged.y, 100);

  const shrunk = resizeGeometry(initialRect, { dw: -30, dh: -40 }, viewport);
  assert.equal(shrunk.width, 330);
  assert.equal(shrunk.height, 360);
});

test('resizeGeometry: enforces minWidth, minHeight, maxWidth, maxHeight limits', () => {
  const viewport = { width: 1280, height: 800 };
  const initialRect = { x: 100, y: 100, width: 360, height: 400 };
  const limits = { minWidth: 300, minHeight: 250, maxWidth: 500, maxHeight: 600 };

  // Attempt to shrink below minWidth & minHeight
  const tooSmall = resizeGeometry(initialRect, { dw: -200, dh: -300 }, viewport, limits);
  assert.equal(tooSmall.width, 300);
  assert.equal(tooSmall.height, 250);

  // Attempt to expand above maxWidth & maxHeight
  const tooLarge = resizeGeometry(initialRect, { dw: 400, dh: 500 }, viewport, limits);
  assert.equal(tooLarge.width, 500);
  assert.equal(tooLarge.height, 600);
});

test('resizeGeometry: prevents resizing beyond right and bottom viewport edges', () => {
  const viewport = { width: 800, height: 600 };
  const limits = { margin: 16, minWidth: 300, minHeight: 200 };
  // Panel placed at x: 400, y: 200
  const initialRect = { x: 400, y: 200, width: 350, height: 300 };

  // Resizing by +200 in width would make x + width = 400 + 550 = 950 > 800
  // Max width should be 800 - 400 - 16 = 384
  const resized = resizeGeometry(initialRect, { dw: 200, dh: 250 }, viewport, limits);
  assert.equal(resized.x, 400, 'x position must remain anchored during bottom-right resize');
  assert.equal(resized.width, 384, 'width must clamp to avoid overflowing right viewport margin');
  // Max height should be 600 - 200 - 16 = 384
  assert.equal(resized.y, 200, 'y position must remain anchored during bottom-right resize');
  assert.equal(resized.height, 384, 'height must clamp to avoid overflowing bottom viewport margin');
});

test('resizeGeometry: supports dx/dy or width/height property aliases in delta', () => {
  const viewport = { width: 1000, height: 800 };
  const initialRect = { x: 100, y: 100, width: 350, height: 350 };

  const withDxDy = resizeGeometry(initialRect, { dx: 30, dy: 40 }, viewport);
  assert.equal(withDxDy.width, 380);
  assert.equal(withDxDy.height, 390);

  const withWidthHeight = resizeGeometry(initialRect, { width: 20, height: 25 }, viewport);
  assert.equal(withWidthHeight.width, 370);
  assert.equal(withWidthHeight.height, 375);
});

// ─── 6. Malformed & Non-Finite Geometry ────────────────────────────────────────

test('malformed geometry: handles NaN, Infinity, strings, nullish values safely', () => {
  const viewport = { width: 1024, height: 768 };

  const malformedRect = {
    x: NaN,
    y: 'invalid',
    width: Infinity,
    height: -100
  };

  const clamped = clampGeometry(malformedRect, viewport);
  assert.ok(Number.isFinite(clamped.x), 'clamped.x must be finite');
  assert.ok(Number.isFinite(clamped.y), 'clamped.y must be finite');
  assert.ok(Number.isFinite(clamped.width) && clamped.width > 0, 'clamped.width must be finite and positive');
  assert.ok(Number.isFinite(clamped.height) && clamped.height > 0, 'clamped.height must be finite and positive');

  const malformedDelta = { dx: NaN, dy: 'not-a-number' };
  const moved = moveGeometry({ x: 200, y: 200, width: 360, height: 400 }, malformedDelta, viewport);
  assert.equal(moved.x, 200);
  assert.equal(moved.y, 200);

  const malformedResize = { dw: Infinity, dh: NaN };
  const resized = resizeGeometry({ x: 200, y: 200, width: 360, height: 400 }, malformedResize, viewport);
  assert.ok(Number.isFinite(resized.width));
  assert.ok(Number.isFinite(resized.height));
});

// ─── 7. Caller Immutability ───────────────────────────────────────────────────

test('immutability: does not mutate caller rect, delta, viewport, or limits objects', () => {
  const rect = Object.freeze({ x: 100, y: 150, width: 360, height: 400 });
  const viewport = Object.freeze({ width: 1000, height: 700 });
  const limits = Object.freeze({ minWidth: 300, minHeight: 200, maxWidth: 600, maxHeight: 600, margin: 16 });
  const delta = Object.freeze({ dx: 40, dy: 30, dw: 50, dh: 60 });

  // None of these calls should throw TypeError: Cannot assign to read only property
  const defaultGeo = defaultGeometry(viewport, limits);
  const clamped = clampGeometry(rect, viewport, limits);
  const moved = moveGeometry(rect, delta, viewport, limits);
  const resized = resizeGeometry(rect, delta, viewport, limits);

  assert.notEqual(clamped, rect, 'must return a new object');
  assert.notEqual(moved, rect, 'must return a new object');
  assert.notEqual(resized, rect, 'must return a new object');

  assert.equal(rect.x, 100);
  assert.equal(rect.y, 150);
  assert.equal(rect.width, 360);
  assert.equal(rect.height, 400);
  assert.equal(delta.dx, 40);
  assert.equal(delta.dw, 50);
});

// ─── 8. Inspector Element Identification (isInspectorElement) ─────────────────

test('isInspectorElement: identifies host element and light DOM descendants', () => {
  const mockChild = { id: 'child-btn', parentElement: null };
  const mockHost = {
    id: 'ep-floating-inspector-host',
    contains(target) {
      return target === mockChild;
    }
  };
  mockChild.parentElement = mockHost;

  assert.equal(isInspectorElement(mockHost, mockHost), true, 'host should be identified as inspector element');
  assert.equal(isInspectorElement(mockChild, mockHost), true, 'light DOM child should be identified');

  const unrelatedNode = { id: 'page-element', parentElement: null };
  assert.equal(isInspectorElement(unrelatedNode, mockHost), false, 'unrelated element must return false');
});

test('isInspectorElement: identifies shadow DOM descendants via getRootNode().host', () => {
  const mockHost = { id: 'ep-floating-inspector-host' };
  const mockShadowRoot = {
    host: mockHost,
    nodeType: 11
  };
  const mockShadowChild = {
    id: 'inspector-tab-btn',
    getRootNode() {
      return mockShadowRoot;
    }
  };

  assert.equal(isInspectorElement(mockShadowChild, mockHost), true, 'shadow DOM descendant must be identified');

  // Nested shadow DOM
  const nestedHost = {
    getRootNode() {
      return mockShadowRoot;
    }
  };
  const nestedShadowRoot = {
    host: nestedHost,
    nodeType: 11
  };
  const deepShadowChild = {
    id: 'deep-icon',
    getRootNode() {
      return nestedShadowRoot;
    }
  };

  assert.equal(isInspectorElement(deepShadowChild, mockHost), true, 'deep nested shadow descendant must be identified');
});

test('isInspectorElement: recognizes inspector element by host ID or attribute when host is omitted', () => {
  const inspectorHost = { id: 'ep-floating-inspector-host' };
  assert.equal(isInspectorElement(inspectorHost), true, 'element with ep-floating-inspector-host ID is recognized');

  const inspectorChild = {
    id: 'header',
    closest(selector) {
      return selector.includes('ep-floating-inspector-host') ? inspectorHost : null;
    }
  };
  assert.equal(isInspectorElement(inspectorChild), true, 'descendant matching closest inspector selector is recognized');
});

test('isInspectorElement: handles null, undefined, primitives, document, and body safely', () => {
  const mockHost = { id: 'ep-floating-inspector-host' };

  assert.equal(isInspectorElement(null, mockHost), false);
  assert.equal(isInspectorElement(undefined, mockHost), false);
  assert.equal(isInspectorElement(0, mockHost), false);
  assert.equal(isInspectorElement('string', mockHost), false);
  assert.equal(isInspectorElement(true, mockHost), false);

  const mockBody = { tagName: 'BODY', id: 'app-body' };
  assert.equal(isInspectorElement(mockBody, mockHost), false);
});

// ─── 9. UMD Export Contract ───────────────────────────────────────────────────

test('export contract: exports all required functions and DEFAULT_LIMITS', () => {
  assert.equal(typeof defaultGeometry, 'function');
  assert.equal(typeof clampGeometry, 'function');
  assert.equal(typeof moveGeometry, 'function');
  assert.equal(typeof resizeGeometry, 'function');
  assert.equal(typeof isInspectorElement, 'function');

  assert.equal(typeof DEFAULT_LIMITS, 'object');
  assert.equal(DEFAULT_LIMITS.minWidth, 300);
  assert.equal(DEFAULT_LIMITS.defaultWidth, 360);
  assert.equal(DEFAULT_LIMITS.minHeight, 200);
  assert.equal(DEFAULT_LIMITS.defaultHeight, 480);
  assert.equal(DEFAULT_LIMITS.margin, 16);
});

// ─── 10. Shadow Host Lifecycle & Idempotency (Task 3) ─────────────────────────

const DesignTokens = require(path.resolve(__dirname, '../lib/design-tokens.js'));
globalThis.DesignTokens = DesignTokens;
globalThis.FloatingInspector = floatingInspector;

const contentJsPath = path.resolve(__dirname, '../content.js');
const contentModule = require(contentJsPath);

function createMockDocument() {
  const listeners = {};
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    listeners: {},
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      if (!this.listeners[type]) return;
      this.listeners[type] = this.listeners[type].filter(f => f !== fn);
    },
    dispatchEvent(event) {
      const fns = this.listeners[event.type] || [];
      fns.forEach(fn => fn.call(this, event));
    },
    matchMedia(q) {
      return {
        matches: false,
        media: q,
        addEventListener() {},
        removeEventListener() {}
      };
    },
    getComputedStyle(el) {
      return el?.style || {};
    }
  };

  function matchesSelector(node, sel) {
    if (!node || node.nodeType !== 1) return false;
    const trimmed = sel.trim();
    // Attribute selector [attr=val] or compound .class[attr=val]
    const attrMatch = trimmed.match(/\[([a-zA-Z0-9_-]+)(?:=([^\]]+))?\]/);
    if (attrMatch) {
      const attrName = attrMatch[1];
      const rawVal = attrMatch[2];
      if (rawVal !== undefined) {
        const val = rawVal.replace(/^["']|["']$/g, '');
        if (node.getAttribute(attrName) !== val) return false;
      } else if (node.getAttribute(attrName) === null) {
        return false;
      }
      const rest = trimmed.replace(attrMatch[0], '');
      if (!rest) return true;
      return matchesSelector(node, rest);
    }
    if (trimmed.startsWith('#')) {
      return node.id === trimmed.slice(1);
    }
    if (trimmed.startsWith('.')) {
      const classes = trimmed.split('.').filter(Boolean);
      return classes.every(cls => node.classList && node.classList.contains(cls));
    }
    return node.tagName.toLowerCase() === trimmed.toLowerCase();
  }

  function queryFind(root, sel, all = false) {
    const results = [];
    function walk(node) {
      if (!node) return;
      if (matchesSelector(node, sel)) {
        results.push(node);
        if (!all) return true;
      }
      for (const child of (node.children || [])) {
        const done = walk(child);
        if (done && !all) return true;
      }
      return false;
    }
    for (const child of (root.children || [])) {
      const done = walk(child);
      if (done && !all) break;
    }
    return all ? results : (results[0] || null);
  }

  function createBaseElement(tag, docRef) {
    let textContentVal = '';
    const classSet = new Set();
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id: '',
      attributes: {},
      children: [],
      parentNode: null,
      get parentElement() {
        return (this.parentNode && this.parentNode.nodeType === 1) ? this.parentNode : null;
      },
      getBoundingClientRect() {
        const w = this.style.width ? (parseFloat(this.style.width) || 100) : 100;
        const h = this.style.height ? (parseFloat(this.style.height) || 40) : 40;
        return {
          width: w,
          height: h,
          top: 0,
          left: 0,
          right: w,
          bottom: h
        };
      },
      ownerDocument: docRef,
      style: {},
      listeners: {},
      get className() {
        return Array.from(classSet).join(' ');
      },
      set className(val) {
        classSet.clear();
        String(val).split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
      },
      classList: {
        _classes: classSet,
        add(...cls) { cls.forEach(c => c && classSet.add(c)); },
        remove(...cls) { cls.forEach(c => classSet.delete(c)); },
        contains(c) { return classSet.has(c); },
        toggle(c, force) {
          if (force !== undefined) {
            if (force) { classSet.add(c); return true; }
            classSet.delete(c); return false;
          }
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        }
      },
      setAttribute(k, v) {
        this.attributes[k] = String(v);
        if (k === 'id') this.id = String(v);
        if (k === 'class') this.className = String(v);
      },
      getAttribute(k) { return this.attributes[k] !== undefined ? this.attributes[k] : null; },
      removeAttribute(k) { delete this.attributes[k]; },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx !== -1) this.children.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      remove() {
        if (this.parentNode && typeof this.parentNode.removeChild === 'function') {
          this.parentNode.removeChild(this);
        }
      },
      addEventListener(type, fn) {
        if (!this.listeners[type]) this.listeners[type] = [];
        this.listeners[type].push(fn);
      },
      removeEventListener(type, fn) {
        if (!this.listeners[type]) return;
        this.listeners[type] = this.listeners[type].filter(f => f !== fn);
      },
      dispatchEvent(event) {
        const fns = this.listeners[event.type] || [];
        fns.forEach(fn => fn.call(this, event));
      },
      querySelector(sel) {
        return queryFind(this, sel, false);
      },
      querySelectorAll(sel) {
        return queryFind(this, sel, true);
      },
      get value() {
        if (this._value !== undefined) return this._value;
        if (this.attributes.value !== undefined) return this.attributes.value;
        if (this.tagName === 'SELECT' && this.children.length > 0) {
          const firstOpt = this.children.find(c => c.tagName === 'OPTION');
          return firstOpt ? (firstOpt.value || firstOpt.getAttribute('value') || '') : '';
        }
        return '';
      },
      set value(v) {
        this._value = String(v);
        this.attributes.value = String(v);
      },
      get disabled() {
        if (this._disabled !== undefined) return this._disabled;
        return this.attributes.disabled !== undefined;
      },
      set disabled(v) {
        this._disabled = Boolean(v);
        if (v) this.attributes.disabled = '';
        else delete this.attributes.disabled;
      },
      click() {
        this.dispatchEvent({ type: 'click' });
      },
      cloneNode(deep) {
        const cloned = createBaseElement(this.tagName, docRef);
        cloned.id = this.id;
        cloned.className = this.className;
        cloned.attributes = { ...this.attributes };
        cloned.textContent = this.textContent;
        cloned.style = { ...this.style };
        if (deep && this.children) {
          cloned.children = this.children.map(c => c.cloneNode ? c.cloneNode(true) : c);
        }
        return cloned;
      },
      attachShadow(options) {
        const shadowRoot = {
          mode: options?.mode || 'closed',
          host: this,
          children: [],
          appendChild(child) {
            child.parentNode = this;
            this.children.push(child);
            return child;
          },
          removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx !== -1) this.children.splice(idx, 1);
            child.parentNode = null;
            return child;
          },
          getElementById(id) {
            return queryFind(this, `#${id}`, false);
          },
          querySelector(sel) {
            return queryFind(this, sel, false);
          },
          querySelectorAll(sel) {
            return queryFind(this, sel, true);
          }
        };
        this._shadowRoot = shadowRoot;
        return shadowRoot;
      },
      get textContent() {
        if (this.children.length === 0) {
          return textContentVal;
        }
        return this.children.map(c => c.textContent || '').join(' ');
      },
      set textContent(val) {
        textContentVal = String(val);
        this.children = [];
      },
      get outerHTML() {
        const tag = this.tagName.toLowerCase();
        const attrs = { ...this.attributes };
        if (this.id) attrs.id = this.id;
        if (this.className) attrs.class = this.className;
        const attrStr = Object.entries(attrs)
          .map(([k, v]) => ` ${k}="${String(v).replace(/"/g, '&quot;')}"`)
          .join('');
        return `<${tag}${attrStr}>${this.textContent}</${tag}>`;
      },
      get isConnected() {
        let curr = this;
        while (curr && curr.parentNode) curr = curr.parentNode;
        return curr === docRef.documentElement || curr === docRef.body;
      }
    };
    return el;
  }

  const doc = {
    nodeType: 9,
    listeners: {},
    defaultView: win,
    createElement(tag) {
      return createBaseElement(tag, this);
    },
    createTextNode(text) {
      return {
        nodeType: 3,
        nodeValue: String(text),
        textContent: String(text)
      };
    },
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      if (!this.listeners[type]) return;
      this.listeners[type] = this.listeners[type].filter(f => f !== fn);
    },
    dispatchEvent(event) {
      const fns = this.listeners[event.type] || [];
      fns.forEach(fn => fn.call(this, event));
    },
    getElementById(id) {
      function find(node) {
        if (!node) return null;
        if (node.id === id) return node;
        for (const child of (node.children || [])) {
          const found = find(child);
          if (found) return found;
        }
        return null;
      }
      return find(doc.documentElement);
    },
    querySelector(sel) {
      return queryFind(this.documentElement, sel, false);
    },
    querySelectorAll(sel) {
      return queryFind(this.documentElement, sel, true);
    }
  };

  const body = createBaseElement('body', doc);
  doc.body = body;
  doc.documentElement = body;

  return doc;
}

test('lifecycle: host ID constant matches and EP_IDS contains host ID', () => {
  assert.equal(floatingInspector.HOST_ID, 'ep-floating-inspector-host');
  assert.ok(contentModule.EP_IDS instanceof Set, 'EP_IDS must be a Set');
  assert.ok(
    contentModule.EP_IDS.has('ep-floating-inspector-host'),
    'EP_IDS must contain ep-floating-inspector-host'
  );
});

test('mountFloatingInspector: mounts single host with closed shadow root and attributes', () => {
  const doc = createMockDocument();
  const host = contentModule.mountFloatingInspector(doc);

  assert.ok(host, 'host element should be returned');
  assert.equal(host.id, 'ep-floating-inspector-host');
  assert.equal(host.getAttribute('data-ep-inspector-host'), 'true');
  assert.ok(host._shadowRoot, 'closed shadow root must be attached');
  assert.equal(host._shadowRoot.mode, 'closed');
  assert.equal(doc.body.children.includes(host), true, 'host must be appended to document');
  assert.equal(contentModule.getInspectorHost(), host);

  contentModule.unmountFloatingInspector();
});

test('mountFloatingInspector: idempotent mount ensures exactly one host in document', () => {
  const doc = createMockDocument();
  const host1 = contentModule.mountFloatingInspector(doc);
  const host2 = contentModule.mountFloatingInspector(doc);

  assert.equal(host1, host2, 'second mount must return the existing host');
  const hostsInDoc = doc.body.children.filter(c => c.id === 'ep-floating-inspector-host');
  assert.equal(hostsInDoc.length, 1, 'must have exactly one host in document');

  contentModule.unmountFloatingInspector();
});

test('mountFloatingInspector: adopts pre-existing host element without duplicating', () => {
  const doc = createMockDocument();
  const existing = doc.createElement('div');
  existing.id = 'ep-floating-inspector-host';
  doc.body.appendChild(existing);

  const host = contentModule.mountFloatingInspector(doc);
  assert.equal(host, existing, 'should adopt existing host element');
  const hostsInDoc = doc.body.children.filter(c => c.id === 'ep-floating-inspector-host');
  assert.equal(hostsInDoc.length, 1);

  contentModule.unmountFloatingInspector();
});

test('mountFloatingInspector: safe handling of null, undefined, or headless invalid document', () => {
  assert.equal(contentModule.mountFloatingInspector(null), null);
  assert.equal(contentModule.mountFloatingInspector(undefined), null);
  assert.equal(contentModule.mountFloatingInspector({}), null);
});

test('unmountFloatingInspector: cleans up host, shadow root reference, and runs teardown registry', () => {
  const doc = createMockDocument();
  const host = contentModule.mountFloatingInspector(doc);
  assert.ok(host);
  assert.equal(doc.body.children.includes(host), true);

  contentModule.unmountFloatingInspector();

  assert.equal(doc.body.children.includes(host), false, 'host should be removed from document');
  assert.equal(contentModule.getInspectorHost(), null, 'host reference should be cleared');
  assert.equal(contentModule.getInspectorShadowRoot(), null, 'shadow root reference should be cleared');

  assert.doesNotThrow(() => {
    contentModule.unmountFloatingInspector();
  });
});

test('toggleFloatingInspector: toggles mounted and unmounted states idempotently', () => {
  const doc = createMockDocument();

  const mounted = contentModule.toggleFloatingInspector(doc);
  assert.equal(mounted, true, 'first toggle should mount host');
  assert.ok(contentModule.getInspectorHost());

  const unmounted = contentModule.toggleFloatingInspector(doc);
  assert.equal(unmounted, false, 'second toggle should unmount host');
  assert.equal(contentModule.getInspectorHost(), null);

  const remounted = contentModule.toggleFloatingInspector(doc);
  assert.equal(remounted, true, 'third toggle should remount host');
  assert.ok(contentModule.getInspectorHost());

  contentModule.unmountFloatingInspector();
});

test('isEpElement: identifies host and shadow DOM descendants as extension elements', () => {
  const doc = createMockDocument();
  const host = contentModule.mountFloatingInspector(doc);

  assert.equal(contentModule.isEpElement(host), true, 'host element is EP element');

  const shadowChild = {
    id: 'inspector-header',
    tagName: 'DIV',
    getRootNode: () => ({ host, nodeType: 11 })
  };
  assert.equal(contentModule.isEpElement(shadowChild), true, 'shadow child is EP element');

  const pageElement = {
    id: 'user-content',
    tagName: 'DIV',
    getRootNode: () => doc
  };
  assert.equal(contentModule.isEpElement(pageElement), false, 'page element is not EP element');

  contentModule.unmountFloatingInspector();
});

test('token scanning: extractPageDesignTokens skips floating inspector host and styles', () => {
  const doc = createMockDocument();

  const pageDiv = doc.createElement('div');
  pageDiv.id = 'page-content';
  pageDiv.style = {
    color: 'rgb(33, 33, 33)',
    backgroundColor: 'rgb(255, 255, 255)',
    fontFamily: 'Inter, sans-serif'
  };
  doc.body.appendChild(pageDiv);

  const host = contentModule.mountFloatingInspector(doc);
  host.style = {
    backgroundColor: 'rgb(24, 24, 27)',
    color: 'rgb(250, 250, 250)'
  };

  const getComputedStyleMock = (el) => el.style || {};
  const result = contentModule.extractPageDesignTokens(doc, {
    getComputedStyle: getComputedStyleMock
  });

  assert.equal(result.ok, true);
  const hostColorTokens = result.tokens.filter(t => t.value === 'rgb(24, 24, 27)' || t.value === 'rgb(250, 250, 250)');
  assert.equal(hostColorTokens.length, 0, 'tokens from floating inspector host must be skipped');

  const pageColorTokens = result.tokens.filter(t => t.value === 'rgb(33, 33, 33)');
  assert.ok(pageColorTokens.length > 0, 'page tokens must be collected');

  contentModule.unmountFloatingInspector();
});

// ─── 11. Reference-Aligned Inspector Shell & Safe Rendering (Task 4) ─────────

test('shell: renders complete panel shell inside closed shadow root with isolated styles', () => {
  const doc = createMockDocument();
  const host = contentModule.mountFloatingInspector(doc);
  assert.ok(host, 'host element must be created');

  const elements = contentModule.getInspectorElements();
  assert.ok(elements, 'getInspectorElements() must return element map');
  assert.ok(elements.panel, 'panel container must exist');
  assert.ok(elements.panel.classList.contains('ep-floating-panel'), 'panel must have ep-floating-panel class');

  // Header and controls
  assert.ok(elements.header, 'draggable header must exist');
  assert.ok(elements.header.classList.contains('ep-inspector-header'), 'header must have ep-inspector-header class');
  assert.ok(elements.pinBtn, 'pin button must exist');
  assert.equal(elements.pinBtn.getAttribute('aria-label'), 'Pin inspector');
  assert.equal(elements.pinBtn.getAttribute('aria-pressed'), 'false');
  assert.ok(elements.closeBtn, 'close button must exist');
  assert.equal(elements.closeBtn.getAttribute('aria-label'), 'Close inspector');

  // Selector bar
  assert.ok(elements.selectorBar, 'selector bar must exist');
  assert.ok(elements.selectorText, 'selector text element must exist');
  assert.equal(elements.selectorText.textContent, 'No element selected');
  assert.ok(elements.dimensionsBadge, 'dimensions badge must exist');
  assert.equal(elements.dimensionsBadge.textContent, '—');

  // Tabs
  assert.ok(elements.tabList, 'tablist must exist');
  assert.equal(elements.tabList.getAttribute('role'), 'tablist');
  assert.ok(elements.tabs.inspect, 'Inspect tab must exist');
  assert.equal(elements.tabs.inspect.getAttribute('role'), 'tab');
  assert.equal(elements.tabs.inspect.getAttribute('aria-selected'), 'true');
  assert.ok(elements.tabs.tokens, 'Tokens tab must exist');
  assert.equal(elements.tabs.tokens.getAttribute('role'), 'tab');
  assert.equal(elements.tabs.tokens.getAttribute('aria-selected'), 'false');
  assert.ok(elements.tabs.export, 'Export tab must exist');
  assert.equal(elements.tabs.export.getAttribute('role'), 'tab');
  assert.equal(elements.tabs.export.getAttribute('aria-selected'), 'false');

  // Scroll container and panels
  assert.ok(elements.scrollContainer, 'scroll container must exist');
  assert.ok(elements.tabPanels.inspect, 'inspect tabpanel must exist');
  assert.equal(elements.tabPanels.inspect.getAttribute('role'), 'tabpanel');
  assert.ok(elements.tabPanels.tokens, 'tokens tabpanel must exist');
  assert.equal(elements.tabPanels.tokens.getAttribute('role'), 'tabpanel');
  assert.ok(elements.tabPanels.export, 'export tabpanel must exist');
  assert.equal(elements.tabPanels.export.getAttribute('role'), 'tabpanel');

  // Onboarding inside inspect panel
  assert.ok(elements.onboarding, 'onboarding container must exist inside inspect panel');
  assert.ok(elements.onboarding.textContent.includes('Hover'), 'onboarding must contain guidance text');

  // Resize handle
  assert.ok(elements.resizeHandle, 'resize handle must exist');
  assert.equal(elements.resizeHandle.getAttribute('aria-label'), 'Resize inspector');

  contentModule.unmountFloatingInspector();
});

test('shell: style isolation, prefers-color-scheme, reduced-motion, and focus-visible in shadow root', () => {
  const doc = createMockDocument();
  const host = contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  assert.ok(elements.styleEl, 'style element must exist in shadow root');
  const css = elements.styleEl.textContent;
  assert.ok(typeof css === 'string' && css.length > 0, 'style textContent must not be empty');

  // Host isolation
  assert.ok(css.includes(':host'), 'CSS must style :host');
  assert.ok(css.includes('all: initial'), 'CSS must reset host with all: initial');

  // Focus-visible ring
  assert.ok(css.includes(':focus-visible'), 'CSS must define visible :focus-visible rules');

  // Media queries
  assert.ok(css.includes('@media (prefers-color-scheme: dark)'), 'CSS must support dark color scheme');
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'CSS must support reduced motion');

  contentModule.unmountFloatingInspector();
});

test('shell: safe text rendering with malicious selectors and tags prevents XSS and never uses innerHTML', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const maliciousStrings = [
    '<script>alert("XSS")</script>',
    '<img src="x" onerror="alert(1)">',
    '"><svg onload=alert(1)>',
    '<a href="javascript:alert(1)">Click</a>',
    '"><div id="injected">pwned</div>'
  ];

  for (const malicious of maliciousStrings) {
    contentModule.updateInspectorSummary({
      selector: malicious,
      dimensions: '320 × 240 px',
      hasSelection: true
    });

    // Content must be rendered verbatim as text without tag creation
    assert.equal(elements.selectorText.textContent, malicious);
    assert.equal(elements.selectorText.children.length, 0, 'must not create child elements for malicious tags');
  }

  // Pure safe text helper tests
  const targetEl = doc.createElement('span');
  contentModule.setSafeText(targetEl, '<b>bold</b> & "quotes"');
  assert.equal(targetEl.textContent, '<b>bold</b> & "quotes"');
  assert.equal(targetEl.children.length, 0);

  contentModule.setSafeText(targetEl, null);
  assert.equal(targetEl.textContent, '');

  contentModule.setSafeText(targetEl, undefined);
  assert.equal(targetEl.textContent, '');

  contentModule.setSafeText(targetEl, 42);
  assert.equal(targetEl.textContent, '42');

  contentModule.unmountFloatingInspector();
});

test('shell: tab switching and accessible ARIA attributes', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  // Initial state: Inspect tab selected
  assert.equal(elements.tabs.inspect.getAttribute('aria-selected'), 'true');
  assert.equal(elements.tabs.tokens.getAttribute('aria-selected'), 'false');
  assert.equal(elements.tabs.export.getAttribute('aria-selected'), 'false');
  assert.equal(elements.tabPanels.inspect.style.display !== 'none', true);
  assert.equal(elements.tabPanels.tokens.style.display, 'none');
  assert.equal(elements.tabPanels.export.style.display, 'none');

  // Switch to Tokens tab via click
  elements.tabs.tokens.dispatchEvent({ type: 'click' });
  assert.equal(elements.tabs.inspect.getAttribute('aria-selected'), 'false');
  assert.equal(elements.tabs.tokens.getAttribute('aria-selected'), 'true');
  assert.equal(elements.tabs.export.getAttribute('aria-selected'), 'false');
  assert.equal(elements.tabPanels.inspect.style.display, 'none');
  assert.equal(elements.tabPanels.tokens.style.display !== 'none', true);
  assert.equal(elements.tabPanels.export.style.display, 'none');

  // Switch to Export tab via click
  elements.tabs.export.dispatchEvent({ type: 'click' });
  assert.equal(elements.tabs.inspect.getAttribute('aria-selected'), 'false');
  assert.equal(elements.tabs.tokens.getAttribute('aria-selected'), 'false');
  assert.equal(elements.tabs.export.getAttribute('aria-selected'), 'true');
  assert.equal(elements.tabPanels.inspect.style.display, 'none');
  assert.equal(elements.tabPanels.tokens.style.display, 'none');
  assert.equal(elements.tabPanels.export.style.display !== 'none', true);

  // Keyboard navigation on tab: ArrowLeft from Export should select Tokens
  elements.tabs.export.dispatchEvent({ type: 'keydown', key: 'ArrowLeft' });
  assert.equal(elements.tabs.tokens.getAttribute('aria-selected'), 'true');

  contentModule.unmountFloatingInspector();
});

test('shell: pin button toggles pinned state and close button unmounts/disables', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  // Pin toggle
  assert.equal(elements.pinBtn.getAttribute('aria-pressed'), 'false');
  elements.pinBtn.dispatchEvent({ type: 'click' });
  assert.equal(elements.pinBtn.getAttribute('aria-pressed'), 'true');
  elements.pinBtn.dispatchEvent({ type: 'click' });
  assert.equal(elements.pinBtn.getAttribute('aria-pressed'), 'false');

  // Close click unmounts
  elements.closeBtn.dispatchEvent({ type: 'click' });
  assert.equal(contentModule.getInspectorHost(), null, 'close button must unmount inspector');
});

test('shell: drag and resize interact with geometry helpers and clamp to viewport', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const initialGeo = contentModule.getInspectorGeometry();
  assert.ok(initialGeo, 'geometry should be defined');
  assert.equal(initialGeo.width, 360);
  assert.equal(initialGeo.height, 480);

  // Simulate drag on header (move left and down within viewport bounds)
  elements.header.dispatchEvent({ type: 'pointerdown', clientX: 200, clientY: 100, target: elements.header });
  doc.dispatchEvent({ type: 'pointermove', clientX: 150, clientY: 130 });
  const draggedGeo = contentModule.getInspectorGeometry();
  assert.equal(draggedGeo.x, initialGeo.x - 50);
  assert.equal(draggedGeo.y, initialGeo.y + 30);
  doc.dispatchEvent({ type: 'pointerup' });

  // Simulate resize on handle (now that panel is at x = 854, it has room to expand width to 410)
  elements.resizeHandle.dispatchEvent({ type: 'pointerdown', clientX: 400, clientY: 400, target: elements.resizeHandle });
  doc.dispatchEvent({ type: 'pointermove', clientX: 450, clientY: 460 });
  const resizedGeo = contentModule.getInspectorGeometry();
  assert.equal(resizedGeo.width, initialGeo.width + 50);
  assert.equal(resizedGeo.height, initialGeo.height + 60);
  doc.dispatchEvent({ type: 'pointerup' });

  // Window resize event clamping
  doc.defaultView.innerWidth = 400;
  doc.defaultView.dispatchEvent({ type: 'resize' });
  const clampedGeo = contentModule.getInspectorGeometry();
  assert.ok(clampedGeo.x + clampedGeo.width <= 400, 'must clamp within new viewport width');

  contentModule.unmountFloatingInspector();
});

test('shell: teardown cleans up all window, document, and drag/resize listeners', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);

  const elements = contentModule.getInspectorElements();
  // Start drag then unmount mid-drag to ensure global move/up listeners are cleaned up
  elements.header.dispatchEvent({ type: 'pointerdown', clientX: 100, clientY: 100, target: elements.header });

  assert.ok(contentModule.getInspectorTeardownCount() > 0, 'teardown registry should have cleanup entries');

  contentModule.unmountFloatingInspector();

  assert.equal(contentModule.getInspectorHost(), null);
  assert.equal(contentModule.getInspectorShadowRoot(), null);
  assert.equal(contentModule.getInspectorElements(), null);
  assert.equal(contentModule.getInspectorTeardownCount(), 0, 'teardown registry must be clear');

  // Ensure move after unmount does not throw or mutate
  assert.doesNotThrow(() => {
    doc.dispatchEvent({ type: 'pointermove', clientX: 200, clientY: 200 });
    doc.defaultView.dispatchEvent({ type: 'resize' });
  });
});

test('shell: reject non-primary pointer button for header drag and resize', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const initialGeo = contentModule.getInspectorGeometry();
  const initialTeardowns = contentModule.getInspectorTeardownCount();

  // Secondary button (right click, button = 2) on header
  elements.header.dispatchEvent({ type: 'pointerdown', button: 2, clientX: 200, clientY: 100, target: elements.header });
  doc.dispatchEvent({ type: 'pointermove', clientX: 150, clientY: 130 });
  let geo = contentModule.getInspectorGeometry();
  assert.equal(geo.x, initialGeo.x, 'right click on header must not initiate drag');
  assert.equal(geo.y, initialGeo.y, 'right click on header must not initiate drag');
  assert.equal(contentModule.getInspectorTeardownCount(), initialTeardowns, 'no drag teardown should be registered on rejected pointerdown');

  // Auxiliary button (middle click, button = 1) on header
  elements.header.dispatchEvent({ type: 'pointerdown', button: 1, clientX: 200, clientY: 100, target: elements.header });
  doc.dispatchEvent({ type: 'pointermove', clientX: 150, clientY: 130 });
  geo = contentModule.getInspectorGeometry();
  assert.equal(geo.x, initialGeo.x, 'middle click on header must not initiate drag');
  assert.equal(contentModule.getInspectorTeardownCount(), initialTeardowns);

  // Non-primary pointer (isPrimary: false) on header
  elements.header.dispatchEvent({ type: 'pointerdown', button: 0, isPrimary: false, clientX: 200, clientY: 100, target: elements.header });
  doc.dispatchEvent({ type: 'pointermove', clientX: 150, clientY: 130 });
  geo = contentModule.getInspectorGeometry();
  assert.equal(geo.x, initialGeo.x, 'isPrimary=false on header must not initiate drag');

  // Secondary button (button = 2) on resize handle
  elements.resizeHandle.dispatchEvent({ type: 'pointerdown', button: 2, clientX: 400, clientY: 400, target: elements.resizeHandle });
  doc.dispatchEvent({ type: 'pointermove', clientX: 450, clientY: 460 });
  geo = contentModule.getInspectorGeometry();
  assert.equal(geo.width, initialGeo.width, 'non-primary button on resize handle must not initiate resize');
  assert.equal(geo.height, initialGeo.height, 'non-primary button on resize handle must not initiate resize');

  contentModule.unmountFloatingInspector();
});

test('shell: pointer capture / reliable pointerup across iframe and outside viewport', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  let headerCapturedId = null;
  let headerReleasedId = null;
  elements.header.setPointerCapture = (id) => { headerCapturedId = id; };
  elements.header.releasePointerCapture = (id) => { headerReleasedId = id; };
  elements.header.hasPointerCapture = (id) => headerCapturedId === id;

  let resizeCapturedId = null;
  let resizeReleasedId = null;
  elements.resizeHandle.setPointerCapture = (id) => { resizeCapturedId = id; };
  elements.resizeHandle.releasePointerCapture = (id) => { resizeReleasedId = id; };
  elements.resizeHandle.hasPointerCapture = (id) => resizeCapturedId === id;

  // 1. Header drag with pointerId: sets and releases capture
  elements.header.dispatchEvent({ type: 'pointerdown', pointerId: 42, button: 0, clientX: 200, clientY: 100, target: elements.header });
  assert.equal(headerCapturedId, 42, 'header must capture pointer on pointerdown');

  // pointerup on window/defaultView (e.g. released outside document or over iframe)
  doc.defaultView.dispatchEvent({ type: 'pointerup', pointerId: 42 });
  assert.equal(headerReleasedId, 42, 'header must release pointer capture on pointerup');

  // 2. Resize handle with pointerId: sets and releases capture
  elements.resizeHandle.dispatchEvent({ type: 'pointerdown', pointerId: 99, button: 0, clientX: 300, clientY: 300, target: elements.resizeHandle });
  assert.equal(resizeCapturedId, 99, 'resize handle must capture pointer on pointerdown');

  // pointercancel terminates resize and releases capture
  doc.dispatchEvent({ type: 'pointercancel', pointerId: 99 });
  assert.equal(resizeReleasedId, 99, 'resize handle must release pointer capture on pointercancel');

  contentModule.unmountFloatingInspector();
});

test('shell: completed drag and resize closures do not accumulate in inspectorTeardownRegistry', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const baselineCount = contentModule.getInspectorTeardownCount();

  // Perform multiple drag operations
  for (let i = 0; i < 5; i++) {
    elements.header.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 200, clientY: 100, target: elements.header });
    assert.equal(contentModule.getInspectorTeardownCount(), baselineCount + 1, `drag #${i} should register 1 active teardown`);
    doc.dispatchEvent({ type: 'pointermove', clientX: 210, clientY: 110 });
    doc.dispatchEvent({ type: 'pointerup' });
    assert.equal(contentModule.getInspectorTeardownCount(), baselineCount, `drag #${i} completion must unregister teardown closure`);
  }

  // Perform multiple resize operations
  for (let i = 0; i < 5; i++) {
    elements.resizeHandle.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 300, clientY: 300, target: elements.resizeHandle });
    assert.equal(contentModule.getInspectorTeardownCount(), baselineCount + 1, `resize #${i} should register 1 active teardown`);
    doc.dispatchEvent({ type: 'pointermove', clientX: 310, clientY: 310 });
    doc.dispatchEvent({ type: 'pointerup' });
    assert.equal(contentModule.getInspectorTeardownCount(), baselineCount, `resize #${i} completion must unregister teardown closure`);
  }

  contentModule.unmountFloatingInspector();
});

test('shell: defensive re-entrance guards prevent duplicate or concurrent drag and resize', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const initialGeo = contentModule.getInspectorGeometry();
  const baselineTeardowns = contentModule.getInspectorTeardownCount();
  const baselineDocMoveListeners = (doc.listeners['pointermove'] || []).length;
  const baselineDocUpListeners = (doc.listeners['pointerup'] || []).length;

  // 1. Initiate primary drag on header
  elements.header.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 200, clientY: 100, target: elements.header });
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns + 1, 'active drag should register exactly 1 teardown closure');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners + 1, 'active drag registers 1 pointermove listener');
  assert.equal((doc.listeners['pointerup'] || []).length, baselineDocUpListeners + 1, 'active drag registers 1 pointerup listener');

  // Attempt duplicate pointerdown on header while drag is active
  elements.header.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 210, clientY: 110, target: elements.header });
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns + 1, 'duplicate drag pointerdown must not grow teardown registry');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners + 1, 'duplicate drag pointerdown must not register extra move listener');
  assert.equal((doc.listeners['pointerup'] || []).length, baselineDocUpListeners + 1, 'duplicate drag pointerdown must not register extra up listener');

  // Attempt concurrent resize pointerdown while drag is active
  elements.resizeHandle.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 300, clientY: 300, target: elements.resizeHandle });
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns + 1, 'concurrent resize pointerdown while drag active must not grow teardown registry');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners + 1, 'concurrent resize pointerdown must not add move listener');

  // Complete original drag
  doc.dispatchEvent({ type: 'pointermove', clientX: 150, clientY: 130 });
  const draggedGeo = contentModule.getInspectorGeometry();
  assert.equal(draggedGeo.x, initialGeo.x - 50);
  assert.equal(draggedGeo.y, initialGeo.y + 30);
  doc.dispatchEvent({ type: 'pointerup' });

  // Verify original gesture cleanup still works cleanly and completely
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns, 'drag completion must restore baseline teardown count');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners, 'drag completion must clean up pointermove listener');
  assert.equal((doc.listeners['pointerup'] || []).length, baselineDocUpListeners, 'drag completion must clean up pointerup listener');

  // 2. Initiate primary resize on resizeHandle
  const preResizeGeo = contentModule.getInspectorGeometry();
  elements.resizeHandle.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 300, clientY: 300, target: elements.resizeHandle });
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns + 1, 'active resize should register exactly 1 teardown closure');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners + 1, 'active resize registers 1 pointermove listener');
  assert.equal((doc.listeners['pointerup'] || []).length, baselineDocUpListeners + 1, 'active resize registers 1 pointerup listener');

  // Attempt duplicate pointerdown on resizeHandle while resize is active
  elements.resizeHandle.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 310, clientY: 310, target: elements.resizeHandle });
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns + 1, 'duplicate resize pointerdown must not grow teardown registry');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners + 1, 'duplicate resize pointerdown must not register extra move listener');
  assert.equal((doc.listeners['pointerup'] || []).length, baselineDocUpListeners + 1, 'duplicate resize pointerdown must not register extra up listener');

  // Attempt concurrent drag pointerdown on header while resize is active
  elements.header.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 200, clientY: 100, target: elements.header });
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns + 1, 'concurrent drag pointerdown while resize active must not grow teardown registry');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners + 1, 'concurrent drag pointerdown must not add move listener');

  // Complete original resize
  doc.dispatchEvent({ type: 'pointermove', clientX: 340, clientY: 350 });
  const resizedGeo = contentModule.getInspectorGeometry();
  assert.equal(resizedGeo.width, preResizeGeo.width + 40);
  assert.equal(resizedGeo.height, preResizeGeo.height + 50);
  doc.dispatchEvent({ type: 'pointerup' });

  // Verify original gesture cleanup still works cleanly and completely
  assert.equal(contentModule.getInspectorTeardownCount(), baselineTeardowns, 'resize completion must restore baseline teardown count');
  assert.equal((doc.listeners['pointermove'] || []).length, baselineDocMoveListeners, 'resize completion must clean up pointermove listener');
  assert.equal((doc.listeners['pointerup'] || []).length, baselineDocUpListeners, 'resize completion must clean up pointerup listener');

  contentModule.unmountFloatingInspector();
});

test('shell: WAI-ARIA tabs implement roving tabindex (active=0, inactive=-1)', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  // Initial state: Inspect tab is active
  assert.equal(elements.tabs.inspect.getAttribute('tabindex'), '0', 'active tab must have tabindex="0"');
  assert.equal(elements.tabs.tokens.getAttribute('tabindex'), '-1', 'inactive tab must have tabindex="-1"');
  assert.equal(elements.tabs.export.getAttribute('tabindex'), '-1', 'inactive tab must have tabindex="-1"');

  // Activate Tokens tab
  elements.tabs.tokens.dispatchEvent({ type: 'click' });
  assert.equal(elements.tabs.inspect.getAttribute('tabindex'), '-1');
  assert.equal(elements.tabs.tokens.getAttribute('tabindex'), '0');
  assert.equal(elements.tabs.export.getAttribute('tabindex'), '-1');

  // Activate Export tab via keyboard
  elements.tabs.tokens.dispatchEvent({ type: 'keydown', key: 'ArrowRight' });
  assert.equal(elements.tabs.inspect.getAttribute('tabindex'), '-1');
  assert.equal(elements.tabs.tokens.getAttribute('tabindex'), '-1');
  assert.equal(elements.tabs.export.getAttribute('tabindex'), '0');

  contentModule.unmountFloatingInspector();
});

test('shell: close button unmount synchronizes active state with background without accidental toggle', () => {
  const sentMessages = [];
  let backgroundIsActive = true;

  // Mock global chrome runtime
  const originalChrome = global.chrome;
  global.chrome = {
    runtime: {
      id: 'mock-ext-id',
      lastError: null,
      sendMessage(msg, cb) {
        sentMessages.push(msg);
        if (msg.action === 'getInitialState') {
          if (typeof cb === 'function') cb({ isActive: backgroundIsActive });
        } else if (msg.action === 'togglePickerFromContentShortcut') {
          backgroundIsActive = !backgroundIsActive;
          if (typeof cb === 'function') cb({ success: true, newState: backgroundIsActive });
        } else {
          if (typeof cb === 'function') cb({ ok: true });
        }
      }
    }
  };

  try {
    const doc = createMockDocument();
    contentModule.mountFloatingInspector(doc);
    const elements = contentModule.getInspectorElements();

    // 1. When background is active, clicking close button synchronizes state to disabled
    sentMessages.length = 0;
    backgroundIsActive = true;
    elements.closeBtn.dispatchEvent({ type: 'click' });

    assert.equal(contentModule.getInspectorHost(), null, 'close button must unmount inspector');

    // Check that state synchronization occurred
    const hasGetInitialState = sentMessages.some(m => m.action === 'getInitialState');
    assert.ok(hasGetInitialState, 'close button must query getInitialState for synchronization');

    const hasToggle = sentMessages.some(m => m.action === 'togglePickerFromContentShortcut');
    assert.ok(hasToggle, 'close button must synchronize background to inactive via togglePickerFromContentShortcut');
    assert.equal(backgroundIsActive, false, 'background state must be transitioned to inactive');

    // 2. When background is ALREADY inactive, close button must NOT accidentally toggle it into active
    contentModule.mountFloatingInspector(doc);
    const newElements = contentModule.getInspectorElements();
    sentMessages.length = 0;
    backgroundIsActive = false;

    newElements.closeBtn.dispatchEvent({ type: 'click' });
    assert.equal(contentModule.getInspectorHost(), null);

    const toggleWhenInactive = sentMessages.some(m => m.action === 'togglePickerFromContentShortcut');
    assert.equal(toggleWhenInactive, false, 'must not togglePickerFromContentShortcut when background is already inactive');
    assert.equal(backgroundIsActive, false, 'background state must remain inactive and not accidentally toggled');
  } finally {
    global.chrome = originalChrome;
    contentModule.unmountFloatingInspector();
  }
});

// ─── 13. Task 5: Selection, Breadcrumbs, Box Model, and Navigation ────────────

test('selection: notifyElementSelected refreshes floating inspector view with full data', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const container = doc.createElement('div');
  container.id = 'app-root';
  container.className = 'container';

  const section = doc.createElement('section');
  section.className = 'hero-section';

  const btn = doc.createElement('button');
  btn.id = 'primary-btn';
  btn.className = 'btn btn-primary';
  btn.style = {
    color: 'rgb(255, 255, 255)',
    backgroundColor: 'rgb(37, 99, 235)',
    display: 'inline-flex',
    position: 'relative',
    fontFamily: 'Inter, sans-serif',
    fontSize: '14px',
    fontWeight: '600',
    paddingTop: '8px',
    paddingRight: '16px',
    paddingBottom: '8px',
    paddingLeft: '16px',
    marginTop: '12px',
    marginRight: '0px',
    marginBottom: '12px',
    marginLeft: '0px',
    borderTopWidth: '1px',
    borderRightWidth: '1px',
    borderBottomWidth: '1px',
    borderLeftWidth: '1px',
    borderTopColor: 'rgb(29, 78, 216)',
    borderRightColor: 'rgb(29, 78, 216)',
    borderBottomColor: 'rgb(29, 78, 216)',
    borderLeftColor: 'rgb(29, 78, 216)',
    borderTopStyle: 'solid',
    borderRightStyle: 'solid',
    borderBottomStyle: 'solid',
    borderLeftStyle: 'solid',
    borderRadius: '6px',
    boxSizing: 'border-box'
  };

  const btnText = doc.createElement('span');
  btnText.className = 'btn-label';
  btn.appendChild(btnText);
  section.appendChild(btn);
  container.appendChild(section);
  doc.body.appendChild(container);

  // Trigger selection notification
  contentModule.notifyElementSelected(btn);

  // 1. Selector and dimensions
  assert.equal(elements.onboarding.style.display, 'none', 'onboarding card must be hidden on selection');
  assert.equal(elements.selectionArea.style.display, 'flex', 'selection area must be displayed on selection');
  assert.ok(elements.selectorText.textContent.includes('primary-btn'), 'selectorText must contain element selector');
  assert.notEqual(elements.dimensionsBadge.textContent, '—', 'dimensions badge must reflect computed dimensions');

  // 2. Breadcrumbs
  assert.ok(elements.breadcrumbsTrail, 'breadcrumbsTrail must be exposed');
  const chips = elements.breadcrumbsTrail.querySelectorAll('.ep-crumb-chip');
  assert.ok(chips.length >= 3, 'breadcrumbs should render chips for ancestors');
  const activeChip = elements.breadcrumbsTrail.querySelector('.ep-crumb-chip.active');
  assert.ok(activeChip, 'active breadcrumb chip must be present');
  assert.ok(activeChip.textContent.includes('button') || activeChip.textContent.includes('primary-btn'));

  // 3. Navigation buttons
  assert.ok(elements.btnNavParent, 'btnNavParent must exist');
  assert.ok(elements.btnNavChild, 'btnNavChild must exist');
  assert.equal(elements.btnNavParent.disabled, false, 'btnNavParent should be enabled when element has parent');
  assert.equal(elements.btnNavChild.disabled, false, 'btnNavChild should be enabled when element has children');

  // 4. Box Model
  assert.ok(elements.boxModel, 'boxModel elements must exist');
  assert.equal(elements.boxModel.boxSizingBadge.textContent, 'border-box');
  assert.equal(elements.boxModel.margin.top.textContent, '12');
  assert.equal(elements.boxModel.padding.left.textContent, '16');
  assert.equal(elements.boxModel.border.top.textContent, '1');

  // 5. Styles Readouts (layout, typography, color, spacing, radius)
  assert.ok(elements.stylesReadouts, 'stylesReadouts elements must exist');
  assert.ok(elements.stylesReadouts.layout.textContent.includes('inline-flex'));
  assert.ok(elements.stylesReadouts.font.textContent.includes('Inter'));
  assert.equal(elements.stylesReadouts.textColor.textContent, '#ffffff');
  assert.equal(elements.stylesReadouts.bgColor.textContent, '#2563eb');
  assert.ok(elements.stylesReadouts.border.textContent.includes('6px'));

  contentModule.unmountFloatingInspector();
});

test('selection: deselection and Escape restore onboarding state and clear inspector', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const el = doc.createElement('div');
  el.id = 'test-el';
  doc.body.appendChild(el);

  // First select
  contentModule.notifyElementSelected(el);
  assert.equal(elements.onboarding.style.display, 'none');
  assert.equal(elements.selectionArea.style.display, 'flex');

  // Now deselect
  contentModule.notifyElementSelected(null);
  assert.equal(elements.onboarding.style.display, 'flex', 'onboarding must be visible when deselected');
  assert.equal(elements.selectionArea.style.display, 'none', 'selectionArea must be hidden when deselected');
  assert.equal(elements.selectorText.textContent, 'No element selected');
  assert.equal(elements.dimensionsBadge.textContent, '—');
  assert.equal(elements.breadcrumbsTrail.textContent, '');

  contentModule.unmountFloatingInspector();
});

test('navigation: breadcrumb chip click navigates selection and updates inspector and message', () => {
  const sentMessages = [];
  const originalChrome = global.chrome;
  global.chrome = {
    runtime: {
      id: 'mock-ext-id',
      lastError: null,
      sendMessage(msg, cb) {
        sentMessages.push(msg);
        if (typeof cb === 'function') cb({ ok: true });
      }
    }
  };

  try {
    const doc = createMockDocument();
    contentModule.mountFloatingInspector(doc);
    const elements = contentModule.getInspectorElements();

    const parent = doc.createElement('div');
    parent.id = 'parent-box';
    const child = doc.createElement('button');
    child.id = 'child-btn';
    parent.appendChild(child);
    doc.body.appendChild(parent);

    // Select child
    contentModule.notifyElementSelected(child);
    sentMessages.length = 0;

    // Find breadcrumb chip for parent
    const chips = elements.breadcrumbsTrail.querySelectorAll('.ep-crumb-chip');
    assert.ok(chips.length >= 2, 'should have at least parent and child chips');
    const parentChip = chips[0]; // first ancestor is parent

    // Click parent chip
    parentChip.dispatchEvent({ type: 'click' });

    // Assert inspector reflects parent
    assert.ok(elements.selectorText.textContent.includes('parent-box'), 'inspector selector must update to parent');
    assert.equal(contentModule.getSelectedElement() === parent, true, 'selectedEl must point to parent');

    // Assert message sent
    const selectMsg = sentMessages.find(m => m.action === 'elementSelected');
    assert.ok(selectMsg, 'elementSelected message must be emitted on breadcrumb click');
    assert.ok(selectMsg.data.selector.includes('parent-box'), 'message payload must correspond to parent');
  } finally {
    global.chrome = originalChrome;
    contentModule.unmountFloatingInspector();
  }
});

test('navigation: parent and child buttons navigate DOM and update inspector and message', () => {
  const sentMessages = [];
  const originalChrome = global.chrome;
  global.chrome = {
    runtime: {
      id: 'mock-ext-id',
      lastError: null,
      sendMessage(msg, cb) {
        sentMessages.push(msg);
        if (typeof cb === 'function') cb({ ok: true });
      }
    }
  };

  try {
    const doc = createMockDocument();
    contentModule.mountFloatingInspector(doc);
    const elements = contentModule.getInspectorElements();

    const grandParent = doc.createElement('div');
    grandParent.id = 'grandparent-box';
    const parent = doc.createElement('section');
    parent.id = 'parent-section';
    const child = doc.createElement('button');
    child.id = 'child-btn';
    const grandChild = doc.createElement('span');
    grandChild.id = 'grandchild-span';

    child.appendChild(grandChild);
    parent.appendChild(child);
    grandParent.appendChild(parent);
    doc.body.appendChild(grandParent);

    // Select parent
    contentModule.notifyElementSelected(parent);
    sentMessages.length = 0;

    // 1. Navigate to child
    assert.equal(elements.btnNavChild.disabled, false);
    elements.btnNavChild.dispatchEvent({ type: 'click' });
    assert.equal(contentModule.getSelectedElement() === child, true);
    assert.ok(elements.selectorText.textContent.includes('child-btn'));

    // 2. Navigate to parent
    assert.equal(elements.btnNavParent.disabled, false);
    elements.btnNavParent.dispatchEvent({ type: 'click' });
    assert.equal(contentModule.getSelectedElement() === parent, true);
    assert.ok(elements.selectorText.textContent.includes('parent-section'));

    // 3. Navigate to grandParent
    elements.btnNavParent.dispatchEvent({ type: 'click' });
    assert.equal(contentModule.getSelectedElement() === grandParent, true);
    assert.ok(elements.selectorText.textContent.includes('grandparent-box'));

    // Top parent (grandParent's parent is body) -> hasParent becomes false
    assert.equal(elements.btnNavParent.disabled, true);
  } finally {
    global.chrome = originalChrome;
    contentModule.unmountFloatingInspector();
  }
});

test('selection: safe text rendering in inspector selection view prevents XSS', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const elements = contentModule.getInspectorElements();

  const maliciousEl = doc.createElement('div');
  maliciousEl.id = 'xss"><script>alert(1)</script>';
  maliciousEl.className = 'xss<img src=x onerror=alert(2)>';
  maliciousEl.style = {
    fontFamily: '"><b>bold font</b>',
    color: '#000000'
  };
  doc.body.appendChild(maliciousEl);

  contentModule.notifyElementSelected(maliciousEl);

  // Inspector selector text should be plain text
  assert.ok(elements.selectorText.textContent.includes('<script>'), 'must retain literal characters safely');
  assert.equal(doc.querySelectorAll('script').length, 0, 'must not inject executable script elements');
  assert.equal(doc.querySelectorAll('img').length, 0, 'must not inject executable img elements');

  contentModule.unmountFloatingInspector();
});

test('contract: Side Panel and Floating Inspector operate as independent dual consumers', () => {
  const sentMessages = [];
  const originalChrome = global.chrome;
  global.chrome = {
    runtime: {
      id: 'mock-ext-id',
      lastError: null,
      sendMessage(msg, cb) {
        sentMessages.push(msg);
        if (typeof cb === 'function') cb({ ok: true });
      }
    }
  };

  try {
    const doc = createMockDocument();
    contentModule.mountFloatingInspector(doc);
    const elements = contentModule.getInspectorElements();

    const target = doc.createElement('div');
    target.id = 'dual-consumer-target';
    doc.body.appendChild(target);

    contentModule.notifyElementSelected(target);

    // 1. Side Panel message contract verification
    const selectedMsg = sentMessages.find(m => m.action === 'elementSelected');
    assert.ok(selectedMsg, 'Side Panel must receive elementSelected message');
    assert.equal(selectedMsg.data.hasSelection, true);
    assert.ok(selectedMsg.data.selector.includes('dual-consumer-target'));
    assert.ok(selectedMsg.data.styles);
    assert.ok(selectedMsg.data.boxModel);
    assert.ok(Array.isArray(selectedMsg.data.breadcrumbs));

    // 2. Floating Inspector DOM verification
    assert.equal(elements.onboarding.style.display, 'none');
    assert.equal(elements.selectionArea.style.display, 'flex');
    assert.ok(elements.selectorText.textContent.includes('dual-consumer-target'));

    // 3. Deselection updates both consumers
    sentMessages.length = 0;
    contentModule.notifyElementSelected(null);

    const deselectedMsg = sentMessages.find(m => m.action === 'elementDeselected');
    assert.ok(deselectedMsg, 'Side Panel must receive elementDeselected message');
    assert.equal(elements.onboarding.style.display, 'flex');
    assert.equal(elements.selectionArea.style.display, 'none');
  } finally {
    global.chrome = originalChrome;
    contentModule.unmountFloatingInspector();
  }
});

// ─── Task 6: Token and Element Export Views in Floating Inspector ────────────

test('tokens view: renders 6 token format controls, action buttons, and states inside shadow root', () => {
  const doc = createMockDocument();
  contentModule.mountFloatingInspector(doc);
  const shadowRoot = contentModule.getInspectorShadowRoot();
  const elements = contentModule.getInspectorElements();

  contentModule.switchInspectorTab('tokens');

  // Format selector with 6 formats
  const formatSelect = shadowRoot.querySelector('#tokenFormatSelect') || elements.tokens?.formatSelect;
  assert.ok(formatSelect, 'tokenFormatSelect must exist in tokens panel');
  const options = formatSelect.querySelectorAll ? formatSelect.querySelectorAll('option') : formatSelect.children;
  const optionValues = Array.from(options).map(o => o.value || o.getAttribute('value'));
  assert.deepEqual(
    optionValues,
    ['css', 'tailwind', 'json', 'scss', 'w3c', 'markdown'],
    'Must provide all 6 token formats'
  );

  // Copy, Download, Refresh action buttons
  const btnCopy = shadowRoot.querySelector('#btnCopyTokens') || elements.tokens?.btnCopy;
  const btnDownload = shadowRoot.querySelector('#btnDownloadTokens') || elements.tokens?.btnDownload;
  const btnRefresh = shadowRoot.querySelector('#btnRefreshTokens') || elements.tokens?.btnRefresh;
  const statsBadge = shadowRoot.querySelector('#tokenStatsBadge') || elements.tokens?.statsBadge;

  assert.ok(btnCopy, 'btnCopyTokens must exist');
  assert.ok(btnDownload, 'btnDownloadTokens must exist');
  assert.ok(btnRefresh, 'btnRefreshTokens must exist');
  assert.ok(statsBadge, 'tokenStatsBadge must exist');

  // State containers
  const loadingState = shadowRoot.querySelector('#tokensLoading') || elements.tokens?.states?.loading;
  const restrictedState = shadowRoot.querySelector('#tokensRestricted') || elements.tokens?.states?.restricted;
  const errorState = shadowRoot.querySelector('#tokensError') || elements.tokens?.states?.error;
  const emptyState = shadowRoot.querySelector('#tokensEmpty') || elements.tokens?.states?.empty;
  const readyState = shadowRoot.querySelector('#tokensReady') || elements.tokens?.states?.ready;
  const errorMsg = shadowRoot.querySelector('#tokensErrorMsg') || elements.tokens?.errorMsg;

  assert.ok(loadingState, 'tokensLoading state element must exist');
  assert.ok(restrictedState, 'tokensRestricted state element must exist');
  assert.ok(errorState, 'tokensError state element must exist');
  assert.ok(emptyState, 'tokensEmpty state element must exist');
  assert.ok(readyState, 'tokensReady state element must exist');
  assert.ok(errorMsg, 'tokensErrorMsg element must exist');

  // Category filter tabs
  const filterTabs = shadowRoot.querySelector('#tokensFilterTabs') || elements.tokens?.filterTabs;
  assert.ok(filterTabs, 'tokensFilterTabs element must exist');
  const filterBtns = shadowRoot.querySelectorAll('.token-filter-btn');
  const filterValues = Array.from(filterBtns).map(b => b.getAttribute('data-filter'));
  assert.ok(filterValues.includes('all'));
  assert.ok(filterValues.includes('color'));
  assert.ok(filterValues.includes('fontFamily') || filterValues.includes('fontfamily'));
  assert.ok(filterValues.includes('fontSize') || filterValues.includes('fontsize'));
  assert.ok(filterValues.includes('spacing'));
  assert.ok(filterValues.includes('radius'));

  contentModule.unmountFloatingInspector();
});

test('tokens view: renders bounded token list, source evidence, occurrence counts, and filter tabs', () => {
  const doc = createMockDocument();

  // Populate mock DOM elements with varied style tokens
  const container = doc.createElement('div');
  container.id = 'token-fixture-container';

  const heading = doc.createElement('h1');
  heading.id = 'mock-heading';
  heading.style = {
    color: '#112233',
    fontFamily: 'Helvetica, Arial, sans-serif',
    fontSize: '24px',
    margin: '16px'
  };
  container.appendChild(heading);

  const btn = doc.createElement('button');
  btn.id = 'mock-btn';
  btn.style = {
    backgroundColor: '#3b82f6',
    color: '#ffffff',
    borderRadius: '8px',
    padding: '8px'
  };
  container.appendChild(btn);

  doc.body.appendChild(container);

  contentModule.mountFloatingInspector(doc);
  const shadowRoot = contentModule.getInspectorShadowRoot();
  const elements = contentModule.getInspectorElements();

  contentModule.switchInspectorTab('tokens');

  const readyState = shadowRoot.querySelector('#tokensReady') || elements.tokens?.states?.ready;
  const tokensList = shadowRoot.querySelector('#tokensList') || elements.tokens?.list;
  const statsBadge = shadowRoot.querySelector('#tokenStatsBadge') || elements.tokens?.statsBadge;

  assert.equal(readyState.style.display !== 'none', true, 'readyState should be visible after scanning tokens');
  assert.ok(tokensList.children.length > 0, 'Tokens list must contain extracted tokens');
  assert.ok(statsBadge.textContent.includes('token'), 'Stats badge must indicate token count');

  // Check source evidence (representative selector)
  const firstItem = tokensList.children[0];
  const itemText = firstItem.textContent;
  const itemTitle = firstItem.getAttribute('title') || firstItem.title || '';
  const hasSelectorEvidence = itemTitle.includes('mock-') || itemText.includes('mock-') || Boolean(firstItem.querySelector('.ep-token-source'));
  assert.ok(hasSelectorEvidence, 'Rendered token row must provide source selector evidence');

  // Test category filtering
  const colorFilterBtn = shadowRoot.querySelector('.token-filter-btn[data-filter="color"]');
  assert.ok(colorFilterBtn, 'Color filter button must exist');
  colorFilterBtn.dispatchEvent({ type: 'click' });

  // After clicking color filter, all rendered token rows must be color items
  const filteredItems = tokensList.querySelectorAll('.ep-token-item') || tokensList.children;
  for (const it of filteredItems) {
    assert.ok(
      it.querySelector('.token-swatch') || it.querySelector('.ep-token-swatch') || it.textContent.includes('#'),
      'Filtered list must only show color tokens'
    );
  }

  contentModule.unmountFloatingInspector();
});

test('tokens view: copy and download generate all 6 token formats correctly', async () => {
  const doc = createMockDocument();
  const box = doc.createElement('div');
  box.id = 'format-box';
  box.style = { color: '#ff0000', padding: '12px', fontFamily: 'Courier' };
  doc.body.appendChild(box);

  let clipboardText = '';
  const originalClipboard = global.navigator?.clipboard;
  global.navigator = global.navigator || {};
  global.navigator.clipboard = {
    writeText: async (t) => { clipboardText = t; }
  };
  const originalSecureContext = global.isSecureContext;
  global.isSecureContext = true;

  try {
    contentModule.mountFloatingInspector(doc);
    const shadowRoot = contentModule.getInspectorShadowRoot();
    const elements = contentModule.getInspectorElements();

    contentModule.switchInspectorTab('tokens');

    const formatSelect = shadowRoot.querySelector('#tokenFormatSelect') || elements.tokens?.formatSelect;
    const btnCopy = shadowRoot.querySelector('#btnCopyTokens') || elements.tokens?.btnCopy;
    const btnDownload = shadowRoot.querySelector('#btnDownloadTokens') || elements.tokens?.btnDownload;

    const formats = ['css', 'tailwind', 'json', 'scss', 'w3c', 'markdown'];
    for (const fmt of formats) {
      formatSelect.value = fmt;
      clipboardText = '';
      btnCopy.dispatchEvent({ type: 'click' });
      await new Promise(r => setTimeout(r, 10));

      assert.ok(clipboardText.length > 0, `Copy action must generate text for format: ${fmt}`);
      if (fmt === 'css') assert.ok(clipboardText.includes('--') || clipboardText.includes(':root'));
      if (fmt === 'tailwind') assert.ok(clipboardText.includes('module.exports') || clipboardText.includes('theme'));
      if (fmt === 'json') assert.ok(clipboardText.trim().startsWith('{') && clipboardText.trim().endsWith('}'));
      if (fmt === 'scss') assert.ok(clipboardText.includes('$'));
      if (fmt === 'w3c') assert.ok(clipboardText.includes('$value'));
      if (fmt === 'markdown') assert.ok(clipboardText.includes('#') || clipboardText.includes('Design Tokens'));

      // Download test
      btnDownload.dispatchEvent({ type: 'click' });
    }
  } finally {
    if (originalClipboard) global.navigator.clipboard = originalClipboard;
    else delete global.navigator.clipboard;
    global.isSecureContext = originalSecureContext;
    contentModule.unmountFloatingInspector();
  }
});

test('export view: renders all 8 existing element action IDs and routes to existing pathways', async () => {
  const doc = createMockDocument();
  const target = doc.createElement('div');
  target.id = 'export-target-box';
  target.className = 'btn-primary';
  target.textContent = 'Click me';
  target.style = { color: '#ffffff', backgroundColor: '#0066cc', width: '120px', height: '40px' };
  doc.body.appendChild(target);

  let sentMessages = [];
  let clipboardText = '';
  const originalClipboard = global.navigator?.clipboard;
  global.navigator = global.navigator || {};
  global.navigator.clipboard = {
    writeText: async (t) => { clipboardText = t; },
    write: async () => {}
  };
  const originalSecureContext = global.isSecureContext;
  global.isSecureContext = true;
  const originalChrome = global.chrome;
  global.chrome = {
    runtime: {
      id: 'mock-ext-id',
      lastError: null,
      sendMessage(msg, cb) {
        sentMessages.push(msg);
        if (typeof cb === 'function') cb({ success: true, ok: true });
      }
    }
  };

  try {
    contentModule.mountFloatingInspector(doc);
    const shadowRoot = contentModule.getInspectorShadowRoot();
    const elements = contentModule.getInspectorElements();

    contentModule.switchInspectorTab('export');

    const expectedActionIds = [
      'actCopyHtml',
      'actCopyJsx',
      'actCopyPng',
      'actSnipArea',
      'actCopyCss',
      'actCopySelector',
      'actCopyText',
      'actSaveZip'
    ];

    for (const actionId of expectedActionIds) {
      const btn = shadowRoot.querySelector(`#${actionId}`) || elements.exportActions?.buttons?.[actionId] || elements.exportActions?.[actionId];
      assert.ok(btn, `Export button #${actionId} must exist in export panel`);
    }

    // 1. Without selection, clicking element actions shows accessible status warning
    contentModule.notifyElementSelected(null);
    const btnHtml = shadowRoot.querySelector('#actCopyHtml') || elements.exportActions?.actCopyHtml;
    const statusText = shadowRoot.querySelector('#exportStatusText') || elements.exportActions?.statusText;
    assert.ok(statusText, 'exportStatusText element must exist for accessible feedback');

    btnHtml.dispatchEvent({ type: 'click' });
    assert.ok(statusText.textContent.toLowerCase().includes('select') || statusText.textContent.includes('✕'),
      'Status must warn that an element must be selected');

    // 2. With selection, clicking actions triggers existing implementation pathways
    contentModule.notifyElementSelected(target);

    // actCopyHtml -> copies HTML
    btnHtml.dispatchEvent({ type: 'click' });
    await new Promise(r => setTimeout(r, 15));
    assert.ok(clipboardText.includes('export-target-box'), 'actCopyHtml must copy target outerHTML');
    assert.ok(statusText.textContent.includes('✓') || statusText.textContent.toLowerCase().includes('copied'));

    // actCopyJsx -> copies JSX
    const btnJsx = shadowRoot.querySelector('#actCopyJsx') || elements.exportActions?.actCopyJsx;
    btnJsx.dispatchEvent({ type: 'click' });
    await new Promise(r => setTimeout(r, 15));
    assert.ok(clipboardText.includes('className='), 'actCopyJsx must produce JSX with className');

    // actCopyText -> copies Text
    const btnText = shadowRoot.querySelector('#actCopyText') || elements.exportActions?.actCopyText;
    btnText.dispatchEvent({ type: 'click' });
    await new Promise(r => setTimeout(r, 15));
    assert.equal(clipboardText, 'Click me', 'actCopyText must copy inner text');

    // actCopySelector -> copies CSS selector
    const btnSelector = shadowRoot.querySelector('#actCopySelector') || elements.exportActions?.actCopySelector;
    btnSelector.dispatchEvent({ type: 'click' });
    await new Promise(r => setTimeout(r, 15));
    assert.ok(clipboardText.includes('#export-target-box'), 'actCopySelector must copy selector');

    // actCopyCss -> copies styles
    const btnCss = shadowRoot.querySelector('#actCopyCss') || elements.exportActions?.actCopyCss;
    btnCss.dispatchEvent({ type: 'click' });
    await new Promise(r => setTimeout(r, 15));
    assert.ok(clipboardText.includes('color:') || clipboardText.includes('background-color:'), 'actCopyCss must copy CSS');

    // actSnipArea -> activates snip tool
    const btnSnip = shadowRoot.querySelector('#actSnipArea') || elements.exportActions?.actSnipArea;
    btnSnip.dispatchEvent({ type: 'click' });

    // actSaveZip -> routes downloadZip message to background
    const btnZip = shadowRoot.querySelector('#actSaveZip') || elements.exportActions?.actSaveZip;
    btnZip.dispatchEvent({ type: 'click' });
    await new Promise(r => setTimeout(r, 25));
    const zipMsg = sentMessages.find(m => m.action === 'downloadZip');
    assert.ok(zipMsg, 'actSaveZip must route downloadZip action to background');
  } finally {
    if (originalClipboard) global.navigator.clipboard = originalClipboard;
    else delete global.navigator.clipboard;
    global.isSecureContext = originalSecureContext;
    global.chrome = originalChrome;
    contentModule.unmountFloatingInspector();
  }
});

test('tokens and export views: handle restricted URLs and send-message failures safely', () => {
  const doc = createMockDocument();
  doc.location = { href: 'chrome://extensions/' };

  contentModule.mountFloatingInspector(doc);
  const shadowRoot = contentModule.getInspectorShadowRoot();
  const elements = contentModule.getInspectorElements();

  contentModule.switchInspectorTab('tokens');

  const restrictedState = shadowRoot.querySelector('#tokensRestricted') || elements.tokens?.states?.restricted;
  const statsBadge = shadowRoot.querySelector('#tokenStatsBadge') || elements.tokens?.statsBadge;

  assert.equal(restrictedState.style.display !== 'none', true, 'tokensRestricted state must be displayed for restricted page');
  assert.equal(statsBadge.textContent, 'Restricted');

  contentModule.unmountFloatingInspector();
});
