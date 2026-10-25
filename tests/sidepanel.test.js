const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.join(__dirname, '..');
const sidepanelHtmlPath = path.join(repoRoot, 'sidepanel.html');
const sidepanelJsPath = path.join(repoRoot, 'sidepanel.js');

test('sidepanel.html: contains all required element IDs and structure', () => {
  const html = fs.readFileSync(sidepanelHtmlPath, 'utf8');

  const requiredIds = [
    // Header & Status
    'versionTag',
    'tabStatusBadge',
    // OTA Update Banner
    'otaBanner',
    'otaNewVerBadge',
    'otaDesc',
    'btnOtaDownload',
    // Primary Controls
    'toggleBtn',
    'btnLabel',
    'statusStateText',
    'statusDot',
    'snipBtn',
    // Selected Element & Breadcrumbs
    'inspectContainer',
    'inspectEmpty',
    'inspectContent',
    'breadcrumbsContainer',
    'breadcrumbsTrail',
    'btnNavParent',
    'btnNavChild',
    'inspectTag',
    // Open Inspector Visual Box Model
    'boxModelContainer',
    'boxSizingBadge',
    'bmMarginTop',
    'bmMarginRight',
    'bmMarginBottom',
    'bmMarginLeft',
    'bmBorderTop',
    'bmBorderRight',
    'bmBorderBottom',
    'bmBorderLeft',
    'bmPaddingTop',
    'bmPaddingRight',
    'bmPaddingBottom',
    'bmPaddingLeft',
    'bmContentDim',
    // Computed Style Readouts
    'valDim',
    'valLayout',
    'valPadding',
    'valMargin',
    'valBorder',
    'valFont',
    'valTextColor',
    'swatchText',
    'txtTextColor',
    'valBgColor',
    'swatchBg',
    'txtBgColor',
    // Page Design Tokens Workflow
    'tokensSection',
    'tokenStatsBadge',
    'btnRefreshTokens',
    'tokensLoading',
    'tokensRestricted',
    'tokensError',
    'tokensErrorMsg',
    'tokensEmpty',
    'tokensReady',
    'tokenFormatSelect',
    'btnCopyTokens',
    'btnCopyTokensIcon',
    'btnCopyTokensLabel',
    'btnDownloadTokens',
    'tokensFilterTabs',
    'tokensList',
    'tokensTruncatedNotice',
    // 8 Element Exporter Actions
    'actCopyHtml',
    'actCopyJsx',
    'actCopyPng',
    'actSnipArea',
    'actCopyCss',
    'actCopySelector',
    'actCopyText',
    'actSaveZip',
    // Version Changelog & Persistent Footer
    'changelogList',
    'btnCheckUpdate',
    'updateStatusText'
  ];

  for (const id of requiredIds) {
    const idRegex = new RegExp(`id=["']${id}["']`);
    assert.ok(idRegex.test(html), `Missing required DOM element ID: "${id}" in sidepanel.html`);
  }

  // Script tags check: lib/design-tokens.js loaded before sidepanel.js
  const scriptTokensIndex = html.indexOf('src="lib/design-tokens.js"');
  const scriptSidepanelIndex = html.indexOf('src="sidepanel.js"');
  assert.ok(scriptTokensIndex !== -1, 'sidepanel.html must include lib/design-tokens.js script tag');
  assert.ok(scriptSidepanelIndex !== -1, 'sidepanel.html must include sidepanel.js script tag');
  assert.ok(
    scriptTokensIndex < scriptSidepanelIndex,
    'lib/design-tokens.js must be loaded before sidepanel.js'
  );

  // Copyright notice check
  assert.ok(html.includes('© 2026 ohmynirwana'), 'sidepanel.html must preserve "© 2026 ohmynirwana"');
});

test('sidepanel.js: safe DOM rendering policy (no untrusted innerHTML interpolation)', () => {
  const js = fs.readFileSync(sidepanelJsPath, 'utf8');

  // Verify there is no direct innerHTML assignment using template string interpolation
  const unsafeMatches = js.match(/\.innerHTML\s*=\s*`[^`]*\${[^}]+}[^`]*`/g);
  assert.strictEqual(
    unsafeMatches,
    null,
    `Found potentially unsafe innerHTML template interpolation in sidepanel.js: ${JSON.stringify(unsafeMatches)}`
  );
});

test('sidepanel.js: helper exports and format generation integration', () => {
  // Ensure DesignTokens is in global before loading sidepanel
  globalThis.DesignTokens = require('../lib/design-tokens.js');
  const sidepanel = require('../sidepanel.js');

  assert.equal(typeof sidepanel.compareVersions, 'function');
  assert.equal(typeof sidepanel.isRestrictedUrl, 'function');
  assert.equal(typeof sidepanel.generateTokenExport, 'function');
  assert.ok(Array.isArray(sidepanel.CHANGELOG_DATA));

  // Version comparison checks
  assert.ok(sidepanel.compareVersions('1.8.7', '1.8.6') > 0);
  assert.equal(sidepanel.compareVersions('1.8.6', '1.8.6'), 0);
  assert.ok(sidepanel.compareVersions('1.8.5', '1.8.6') < 0);
  assert.ok(sidepanel.compareVersions('2.0.0', '1.9.9') > 0);

  // Restricted URL checks
  assert.equal(sidepanel.isRestrictedUrl('chrome://extensions/'), true);
  assert.equal(sidepanel.isRestrictedUrl('chrome-extension://xyz/options.html'), true);
  assert.equal(sidepanel.isRestrictedUrl('devtools://devtools/bundled/'), true);
  assert.equal(sidepanel.isRestrictedUrl('edge://settings/'), true);
  assert.equal(sidepanel.isRestrictedUrl('about:blank'), true);
  assert.equal(sidepanel.isRestrictedUrl('https://chromewebstore.google.com/detail/123'), true);
  assert.equal(sidepanel.isRestrictedUrl('https://example.com/'), false);
  assert.equal(sidepanel.isRestrictedUrl('http://localhost:3000/'), false);

  // Six export formats generation check
  const sampleTokens = [
    { category: 'color', name: 'primary', value: '#0284c7', count: 5 },
    { category: 'fontFamily', name: 'sans', value: 'Inter, sans-serif', count: 3 },
    { category: 'spacing', name: 'space-md', value: '16px', count: 8 },
    { category: 'radius', name: 'radius-sm', value: '6px', count: 4 }
  ];

  const css = sidepanel.generateTokenExport('css', sampleTokens);
  assert.ok(css.includes('--color-primary: #0284c7;'));
  assert.ok(css.includes(':root {'));

  const tailwind = sidepanel.generateTokenExport('tailwind', sampleTokens);
  assert.ok(tailwind.includes('module.exports = {'));
  assert.ok(tailwind.includes('colors: {'));
  assert.ok(tailwind.includes('primary: "#0284c7"'));

  const json = sidepanel.generateTokenExport('json', sampleTokens);
  const parsedJson = JSON.parse(json);
  assert.equal(parsedJson.color.primary, '#0284c7');
  assert.equal(parsedJson.fontFamily.sans, 'Inter, sans-serif');

  const scss = sidepanel.generateTokenExport('scss', sampleTokens);
  assert.ok(scss.includes('$color-primary: #0284c7;'));

  const w3c = sidepanel.generateTokenExport('w3c', sampleTokens);
  const parsedW3c = JSON.parse(w3c);
  assert.equal(parsedW3c.color.primary.$value, '#0284c7');
  assert.equal(parsedW3c.color.$type, 'color');

  const md = sidepanel.generateTokenExport('markdown', sampleTokens);
  assert.ok(md.includes('# Design tokens'));
  assert.ok(md.includes('`primary`: `#0284c7`'));
});

test('release contract: manifest.json, package.json, and CHANGELOG_DATA versions match 1.8.7', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  const html = fs.readFileSync(sidepanelHtmlPath, 'utf8');
  const sidepanel = require(sidepanelJsPath);

  assert.equal(manifest.version, '1.8.7', 'manifest.json version must be 1.8.7');
  assert.equal(pkg.version, '1.8.7', 'package.json version must be 1.8.7');
  assert.equal(sidepanel.CHANGELOG_DATA[0].version, '1.8.7', 'CHANGELOG_DATA top version must be 1.8.7');
  assert.ok(html.includes('<span class="badge-version" id="versionTag">v1.8.7</span>'), 'sidepanel.html versionTag must be v1.8.7');
  assert.ok(html.includes('<button class="btn-check-update" id="btnCheckUpdate">v1.8.7 (Cek Update)</button>'), 'sidepanel.html btnCheckUpdate must be v1.8.7');
});

// ─── Task 5 Accessibility Regression Tests ────────────────────────────────────

function relativeLuminance(hex) {
  const clean = hex.replace('#', '').trim();
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;
  const toLinear = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('accessibility regression: sidepanel.html defines visible :focus-visible rings for interactive controls', () => {
  const html = fs.readFileSync(sidepanelHtmlPath, 'utf8');

  // Must define :focus-visible rules
  assert.ok(html.includes(':focus-visible'), 'sidepanel.html must define :focus-visible selector for keyboard accessibility');

  // Focus rings must specify an outline with primary color or visible indicator
  const focusVisibleBlock = html.match(/:focus-visible\s*\{([^}]+)\}/);
  assert.ok(focusVisibleBlock, 'sidepanel.html must include a :focus-visible CSS block');
  assert.ok(
    focusVisibleBlock[1].includes('outline'),
    ':focus-visible rule must set visible outline'
  );
});

test('accessibility regression: light-mode OTA warning text contrast is >= 4.5:1 against subtle background', () => {
  const html = fs.readFileSync(sidepanelHtmlPath, 'utf8');

  // Verify warning subtle background exists in :root
  const bgMatch = html.match(/--warning-subtle:\s*([^;]+);/);
  assert.ok(bgMatch, 'sidepanel.html must define --warning-subtle in :root');
  const subtleBg = bgMatch[1].trim();

  // Verify dedicated high-contrast warning text color is defined in :root
  const textMatch = html.match(/--warning-text:\s*([^;]+);/);
  assert.ok(textMatch, 'sidepanel.html must define --warning-text in :root for light-mode text contrast');
  const warningText = textMatch[1].trim();

  const ratio = contrastRatio(warningText, subtleBg);
  assert.ok(
    ratio >= 4.5,
    `Light-mode OTA warning text contrast ratio must be >= 4.5:1 (WCAG AA normal text), got ${ratio.toFixed(2)}:1`
  );

  // OTA title and bullet classes must use high contrast warning text instead of low-contrast var(--warning)
  const otaTitleMatch = html.match(/\.ota-title-group\s*\{[^}]*color:\s*([^;]+);/);
  assert.ok(otaTitleMatch, '.ota-title-group must set text color');
  assert.ok(
    otaTitleMatch[1].includes('--warning-text'),
    `.ota-title-group color must use var(--warning-text) for WCAG AA compliance, got: ${otaTitleMatch[1]}`
  );

  const otaBulletMatch = html.match(/\.ota-desc-bullet\s*\{[^}]*color:\s*([^;]+);/);
  assert.ok(otaBulletMatch, '.ota-desc-bullet must set bullet color');
  assert.ok(
    otaBulletMatch[1].includes('--warning-text'),
    `.ota-desc-bullet color must use var(--warning-text) for WCAG AA compliance, got: ${otaBulletMatch[1]}`
  );
});

test('accessibility regression: changelog accordion has button semantics, aria-expanded, and Enter/Space keyboard handling', () => {
  function createMockElement(tag = 'div') {
    const attrs = {};
    const listeners = {};
    const children = [];
    return {
      tagName: tag.toUpperCase(),
      className: '',
      id: '',
      style: {},
      textContent: '',
      children,
      attributes: attrs,
      setAttribute(name, val) { attrs[name] = String(val); },
      getAttribute(name) { return attrs[name] !== undefined ? attrs[name] : null; },
      removeAttribute(name) { delete attrs[name]; },
      appendChild(child) { children.push(child); child.parentNode = this; return child; },
      addEventListener(type, handler) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(handler);
      },
      dispatchEvent(event) {
        const handlers = listeners[event.type] || [];
        for (const h of handlers) h(event);
      }
    };
  }

  globalThis.document = {
    createElement: (tag) => createMockElement(tag),
    createElementNS: (ns, tag) => createMockElement(tag),
    getElementById: () => null
  };

  const sidepanel = require('../sidepanel.js');
  assert.equal(
    typeof sidepanel.renderChangelog,
    'function',
    'sidepanel.js must export renderChangelog for testability'
  );

  const mockContainer = createMockElement('div');
  sidepanel.renderChangelog(sidepanel.CHANGELOG_DATA, mockContainer);

  assert.ok(mockContainer.children.length > 0, 'Changelog container must have rendered items');

  const firstItem = mockContainer.children[0];
  const header = firstItem.children[0];
  const body = firstItem.children[1];

  // Button semantics and keyboard focusability
  const isButton = header.tagName === 'BUTTON' || header.getAttribute('role') === 'button';
  assert.ok(isButton, 'Changelog header must have button semantics (BUTTON tag or role="button")');
  assert.equal(header.getAttribute('tabindex'), '0', 'Changelog header must have tabindex="0" for keyboard focus');
  assert.equal(header.getAttribute('aria-expanded'), 'true', 'First changelog header must have aria-expanded="true"');
  assert.equal(header.getAttribute('aria-controls'), body.id, 'Changelog header must have aria-controls matching body ID');

  // Verify second item is initially collapsed
  if (mockContainer.children.length > 1) {
    const secondItem = mockContainer.children[1];
    const secondHeader = secondItem.children[0];
    assert.equal(secondHeader.getAttribute('aria-expanded'), 'false', 'Subsequent changelog header must have aria-expanded="false"');
  }

  // Keyboard navigation: Enter key toggles accordion
  let defaultPrevented = false;
  header.dispatchEvent({
    type: 'keydown',
    key: 'Enter',
    preventDefault: () => { defaultPrevented = true; }
  });
  assert.equal(defaultPrevented, true, 'Enter keydown event must call preventDefault()');
  assert.equal(body.style.display, 'none', 'Enter key on expanded header must collapse body');
  assert.equal(header.getAttribute('aria-expanded'), 'false', 'Enter key must update aria-expanded to "false"');

  // Keyboard navigation: Space key toggles accordion back
  defaultPrevented = false;
  header.dispatchEvent({
    type: 'keydown',
    key: ' ',
    preventDefault: () => { defaultPrevented = true; }
  });
  assert.equal(defaultPrevented, true, 'Space keydown event must call preventDefault()');
  assert.equal(body.style.display, 'flex', 'Space key on collapsed header must expand body');
  assert.equal(header.getAttribute('aria-expanded'), 'true', 'Space key must update aria-expanded to "true"');
});

test('accessibility regression: computed styles allow text selection while controls retain sensible selection', () => {
  const html = fs.readFileSync(sidepanelHtmlPath, 'utf8');

  // Global body should have user-select: none
  assert.ok(/body\s*\{[^}]*user-select:\s*none;/s.test(html), 'body retains user-select: none');

  // Computed styles container/cells must allow user-select: text
  const userSelectMatches = html.match(/([^{}]+)\{[^}]*user-select:\s*text;/g);
  assert.ok(userSelectMatches && userSelectMatches.length > 0, 'CSS must include user-select: text rule');

  const combinedSelectors = userSelectMatches.map(m => m.split('{')[0]).join(' ');
  assert.ok(
    combinedSelectors.includes('.style-val') ||
    combinedSelectors.includes('.style-grid') ||
    combinedSelectors.includes('.inspect-content'),
    'Computed styles (.style-val, .inspect-content) must have user-select: text'
  );
});

test('accessibility regression: token export bar enables flex wrapping at narrow widths (<=300px)', () => {
  const html = fs.readFileSync(sidepanelHtmlPath, 'utf8');

  // .tokens-export-bar must have flex-wrap: wrap
  const exportBarMatch = html.match(/\.tokens-export-bar\s*\{([^}]+)\}/);
  assert.ok(exportBarMatch, 'sidepanel.html must define .tokens-export-bar');
  assert.ok(
    exportBarMatch[1].includes('flex-wrap:\s*wrap') || exportBarMatch[1].includes('flex-wrap: wrap'),
    '.tokens-export-bar must have flex-wrap: wrap so controls wrap at narrow widths (<=300px)'
  );
});

// ─── Task 7 Side Panel Launcher & In-Page Toggle Synchronization Tests ────────

function setupSidepanelTestEnvironment(options = {}) {
  const elements = {};
  function createMockElement(tag, id = '') {
    const attrs = {};
    const listeners = {};
    const children = [];
    const classList = {
      _classes: new Set(),
      add(c) { this._classes.add(c); },
      remove(c) { this._classes.delete(c); },
      contains(c) { return this._classes.has(c); },
      toggle(c) { if (this.contains(c)) this.remove(c); else this.add(c); }
    };
    const el = {
      tagName: tag.toUpperCase(),
      id,
      className: '',
      classList,
      style: {},
      textContent: '',
      disabled: false,
      children,
      attributes: attrs,
      setAttribute(name, val) { attrs[name] = String(val); },
      getAttribute(name) { return attrs[name] !== undefined ? attrs[name] : null; },
      removeAttribute(name) { delete attrs[name]; },
      appendChild(child) { children.push(child); child.parentNode = this; return child; },
      addEventListener(type, handler) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(handler);
      },
      removeEventListener(type, handler) {
        if (!listeners[type]) return;
        listeners[type] = listeners[type].filter(h => h !== handler);
      },
      dispatchEvent(event) {
        const handlers = listeners[event.type] || [];
        for (const h of handlers) h(event);
      },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
    if (id) elements[id] = el;
    return el;
  }

  const allIds = [
    'toggleBtn', 'snipBtn', 'btnLabel', 'statusStateText', 'statusDot',
    'versionTag', 'tabStatusBadge', 'inspectContainer', 'inspectEmpty',
    'inspectContent', 'inspectTag', 'breadcrumbsContainer', 'breadcrumbsTrail',
    'btnNavParent', 'btnNavChild', 'boxModelContainer', 'boxSizingBadge',
    'bmMarginTop', 'bmMarginRight', 'bmMarginBottom', 'bmMarginLeft',
    'bmBorderTop', 'bmBorderRight', 'bmBorderBottom', 'bmBorderLeft',
    'bmPaddingTop', 'bmPaddingRight', 'bmPaddingBottom', 'bmPaddingLeft',
    'bmContentDim', 'valDim', 'valLayout', 'valPadding', 'valMargin',
    'valBorder', 'valFont', 'valTextColor', 'valBgColor', 'swatchText',
    'txtTextColor', 'swatchBg', 'txtBgColor', 'tokensSection', 'tokenStatsBadge',
    'btnRefreshTokens', 'tokensLoading', 'tokensRestricted', 'tokensError',
    'tokensErrorMsg', 'tokensEmpty', 'tokensReady', 'tokenFormatSelect',
    'btnCopyTokens', 'btnCopyTokensIcon', 'btnCopyTokensLabel', 'btnDownloadTokens',
    'tokensFilterTabs', 'tokensList', 'tokensTruncatedNotice', 'actCopyHtml',
    'actCopyJsx', 'actCopyPng', 'actSnipArea', 'actCopyCss', 'actCopySelector',
    'actCopyText', 'actSaveZip', 'otaBanner', 'otaNewVerBadge', 'otaDesc',
    'btnOtaDownload', 'btnCheckUpdate', 'updateStatusText', 'changelogList'
  ];

  for (const id of allIds) {
    createMockElement('div', id);
  }

  globalThis.document = {
    getElementById: (id) => elements[id] || null,
    createElement: (tag) => createMockElement(tag),
    createElementNS: (ns, tag) => createMockElement(tag),
    querySelectorAll: () => []
  };

  const storageData = options.storage || {};
  const storageListeners = [];
  const runtimeMessageListeners = [];
  const tabActivatedListeners = [];
  const tabUpdatedListeners = [];
  const sentMessages = [];
  const sentTabMessages = [];

  globalThis.chrome = {
    runtime: {
      id: options.invalidContext ? undefined : 'mock-extension-id',
      lastError: null,
      getManifest: () => ({ version: '1.8.7' }),
      sendMessage(msg, cb) {
        if (options.invalidContext || !this.id) {
          throw new Error('Extension context invalidated.');
        }
        sentMessages.push(msg);
        if (typeof options.onRuntimeMessage === 'function') {
          options.onRuntimeMessage(msg, cb);
        } else if (msg.action === 'quickToggle') {
          const tabId = options.activeTab?.id || 1;
          const key = `picker_active_${tabId}`;
          const current = Boolean(storageData[key]);
          const newState = !current;
          storageData[key] = newState;
          for (const l of storageListeners) {
            l({ [key]: { oldValue: current, newValue: newState } }, 'local');
          }
          if (typeof cb === 'function') cb({ success: true, newState });
        } else if (typeof cb === 'function') {
          cb({ success: true });
        }
      },
      onMessage: {
        addListener(l) { runtimeMessageListeners.push(l); },
        removeListener(l) {
          const idx = runtimeMessageListeners.indexOf(l);
          if (idx !== -1) runtimeMessageListeners.splice(idx, 1);
        }
      }
    },
    storage: {
      local: {
        get: async (keys) => {
          const res = {};
          for (const k of (Array.isArray(keys) ? keys : [keys])) {
            if (storageData[k] !== undefined) res[k] = storageData[k];
          }
          return res;
        },
        set: async (items) => {
          Object.assign(storageData, items);
        }
      },
      onChanged: {
        addListener(l) { storageListeners.push(l); }
      }
    },
    tabs: {
      query: async (queryInfo) => {
        if (options.queryError) throw options.queryError;
        return [options.activeTab || { id: 1, url: 'https://example.com' }];
      },
      sendMessage(tabId, msg, cb) {
        if (options.invalidContext) {
          throw new Error('Extension context invalidated.');
        }
        sentTabMessages.push({ tabId, msg });
        if (options.tabSendMessageError) {
          globalThis.chrome.runtime.lastError = options.tabSendMessageError;
          if (typeof cb === 'function') cb(null);
          globalThis.chrome.runtime.lastError = null;
        } else if (typeof options.onTabMessage === 'function') {
          options.onTabMessage(tabId, msg, cb);
        } else if (msg.action === 'getSelectedElementInfo') {
          if (typeof cb === 'function') cb(options.selectedElementInfo || { hasSelection: false });
        } else if (typeof cb === 'function') {
          cb({ ok: true });
        }
      },
      onActivated: {
        addListener(l) { tabActivatedListeners.push(l); }
      },
      onUpdated: {
        addListener(l) { tabUpdatedListeners.push(l); }
      }
    }
  };

  globalThis.DesignTokens = require('../lib/design-tokens.js');

  delete require.cache[require.resolve('../sidepanel.js')];
  const sidepanel = require('../sidepanel.js');

  return {
    elements,
    storageData,
    sentMessages,
    sentTabMessages,
    sidepanel,
    triggerStorageChange(changes) {
      for (const l of storageListeners) l(changes, 'local');
    },
    triggerRuntimeMessage(msg) {
      for (const l of runtimeMessageListeners) l(msg);
    },
    triggerTabActivated(info) {
      for (const l of tabActivatedListeners) l(info);
    },
    triggerTabUpdated(tabId, changeInfo) {
      for (const l of tabUpdatedListeners) l(tabId, changeInfo);
    }
  };
}

test('sidepanel: launcher CTA toggle button dispatches quickToggle and synchronizes active state', async () => {
  const env = setupSidepanelTestEnvironment({
    activeTab: { id: 42, url: 'https://example.com' },
    storage: { picker_active_42: false }
  });

  await env.sidepanel.initPanel();

  const { toggleBtn, btnLabel, statusStateText, statusDot } = env.elements;
  assert.equal(toggleBtn.classList.contains('active'), false);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(btnLabel.textContent, 'Activate picker');
  assert.equal(statusStateText.textContent, 'OFF');
  assert.equal(statusDot.style.display, 'none');

  // Trigger toggle click
  toggleBtn.dispatchEvent({ type: 'click' });

  // Await microtasks for async runtime message response
  await new Promise(r => setTimeout(r, 10));

  assert.ok(env.sentMessages.some(m => m.action === 'quickToggle'), 'Must dispatch quickToggle message to background');
  assert.equal(toggleBtn.classList.contains('active'), true);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(btnLabel.textContent, 'Deactivate picker');
  assert.equal(statusStateText.textContent, 'ACTIVE');
  assert.equal(statusDot.style.display, 'inline-block');

  // Second click toggles off
  toggleBtn.dispatchEvent({ type: 'click' });
  await new Promise(r => setTimeout(r, 10));

  assert.equal(toggleBtn.classList.contains('active'), false);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(btnLabel.textContent, 'Activate picker');
  assert.equal(statusStateText.textContent, 'OFF');
});

test('sidepanel: storage.onChanged synchronizes active state from external toggles (shortcuts / floating inspector close button)', async () => {
  const env = setupSidepanelTestEnvironment({
    activeTab: { id: 99, url: 'https://example.com' },
    storage: { picker_active_99: false }
  });

  await env.sidepanel.initPanel();
  const { toggleBtn, btnLabel, statusStateText } = env.elements;

  // External trigger (e.g. keyboard shortcut Command+Shift+X or Option+P) activates picker
  env.triggerStorageChange({ picker_active_99: { oldValue: false, newValue: true } });
  assert.equal(toggleBtn.classList.contains('active'), true);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(btnLabel.textContent, 'Deactivate picker');
  assert.equal(statusStateText.textContent, 'ACTIVE');

  // External trigger (e.g. in-page floating inspector [x] close button) deactivates picker
  env.triggerStorageChange({ picker_active_99: { oldValue: true, newValue: false } });
  assert.equal(toggleBtn.classList.contains('active'), false);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(btnLabel.textContent, 'Activate picker');
  assert.equal(statusStateText.textContent, 'OFF');
});

test('sidepanel: graceful handling of restricted tabs with visible status and toggle prevention', async () => {
  const env = setupSidepanelTestEnvironment({
    activeTab: { id: 10, url: 'chrome://extensions/' },
    storage: { picker_active_10: false }
  });

  await env.sidepanel.initPanel();
  const { toggleBtn, tabStatusBadge, inspectEmpty } = env.elements;

  // Must reflect restricted status visibly
  assert.ok(
    String(tabStatusBadge.textContent || '').toLowerCase().includes('restricted'),
    `tabStatusBadge must indicate restricted status on chrome:// tabs, got: "${tabStatusBadge.textContent}"`
  );
  assert.ok(
    String(inspectEmpty.textContent || '').length > 0,
    'inspectEmpty must provide notice'
  );

  // Clicking toggle on restricted tab must NOT dispatch quickToggle or throw unhandled rejection
  const messageCountBefore = env.sentMessages.length;
  toggleBtn.dispatchEvent({ type: 'click' });
  await new Promise(r => setTimeout(r, 10));

  assert.equal(
    env.sentMessages.length,
    messageCountBefore,
    'Must not dispatch quickToggle when current tab is restricted'
  );
  assert.equal(toggleBtn.classList.contains('active'), false, 'Toggle button must not become active on restricted tab');
});

test('sidepanel: graceful handling of missing content script / disconnected tab', async () => {
  const env = setupSidepanelTestEnvironment({
    activeTab: { id: 77, url: 'https://example.com' },
    tabSendMessageError: { message: 'Could not establish connection. Receiving end does not exist.' }
  });

  // Should not throw unhandled rejection
  await assert.doesNotReject(async () => {
    await env.sidepanel.initPanel();
  });

  const { tabStatusBadge } = env.elements;
  assert.ok(
    String(tabStatusBadge.textContent || '').toLowerCase().includes('not connected') ||
    String(tabStatusBadge.textContent || '').toLowerCase().includes('unavailable') ||
    String(tabStatusBadge.textContent || '').toLowerCase().includes('script unavailable'),
    `tabStatusBadge must visibly indicate missing content script connection, got: "${tabStatusBadge.textContent}"`
  );
});

test('sidepanel: graceful handling of extension context invalidation', async () => {
  const env = setupSidepanelTestEnvironment({
    activeTab: { id: 88, url: 'https://example.com' },
    invalidContext: true
  });

  // Calling initPanel in an invalidated context must not throw unhandled rejection
  await assert.doesNotReject(async () => {
    await env.sidepanel.initPanel();
  });

  const { tabStatusBadge } = env.elements;
  assert.ok(
    String(tabStatusBadge.textContent || '').toLowerCase().includes('invalidated') ||
    String(tabStatusBadge.textContent || '').toLowerCase().includes('reloaded'),
    `tabStatusBadge must visibly indicate context invalidation, got: "${tabStatusBadge.textContent}"`
  );

  // Clicking toggle when context is invalidated must not throw unhandled error
  assert.doesNotThrow(() => {
    env.elements.toggleBtn.dispatchEvent({ type: 'click' });
  });
});

test('sidepanel: tab activation and update re-synchronizes state and selection', async () => {
  let activeTabId = 1;
  const tabsMap = {
    1: { id: 1, url: 'https://site-a.com' },
    2: { id: 2, url: 'https://site-b.com' }
  };

  const env = setupSidepanelTestEnvironment({
    activeTab: tabsMap[1],
    storage: {
      picker_active_1: false,
      picker_active_2: true
    }
  });

  // Override tabs.query to reflect dynamic activeTabId
  globalThis.chrome.tabs.query = async () => [tabsMap[activeTabId]];

  await env.sidepanel.initPanel();
  assert.equal(env.elements.toggleBtn.classList.contains('active'), false);
  assert.equal(env.elements.statusStateText.textContent, 'OFF');

  // Switch to Tab 2
  activeTabId = 2;
  env.triggerTabActivated({ tabId: 2 });
  await new Promise(r => setTimeout(r, 20));

  assert.equal(env.elements.toggleBtn.classList.contains('active'), true);
  assert.equal(env.elements.statusStateText.textContent, 'ACTIVE');

  // Switch back to Tab 1
  activeTabId = 1;
  env.triggerTabActivated({ tabId: 1 });
  await new Promise(r => setTimeout(r, 20));

  assert.equal(env.elements.toggleBtn.classList.contains('active'), false);
  assert.equal(env.elements.statusStateText.textContent, 'OFF');
});
