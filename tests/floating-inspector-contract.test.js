const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..');
const manifestPath = path.join(repoRoot, 'manifest.json');
const contentJsPath = path.join(repoRoot, 'content.js');
const backgroundJsPath = path.join(repoRoot, 'background.js');
const sidepanelJsPath = path.join(repoRoot, 'sidepanel.js');
const sidepanelHtmlPath = path.join(repoRoot, 'sidepanel.html');

const contentModule = require(contentJsPath);
const {
  buildSelectedElementData,
  getComputedStylesInfo,
  getBreadcrumbList,
  getCssSelector,
  isEpElement,
  EP_IDS
} = contentModule;

// ─── 1. Message and Action Contracts ──────────────────────────────────────────

test('contract: required action and message names across content, background, and sidepanel', () => {
  const contentSource = fs.readFileSync(contentJsPath, 'utf8');
  const backgroundSource = fs.readFileSync(backgroundJsPath, 'utf8');
  const sidepanelSource = fs.readFileSync(sidepanelJsPath, 'utf8');

  // Actions received by content.js message listener
  const contentReceivedActions = [
    'enablePicker',
    'disablePicker',
    'startAreaSnip',
    'getPageDesignTokens',
    'getSelectedElementInfo',
    'selectBreadcrumbIndex',
    'selectNav',
    'contextMenuAction'
  ];

  for (const action of contentReceivedActions) {
    const pattern = new RegExp(`message\\.action\\s*===?\\s*['"]${action}['"]`);
    assert.ok(pattern.test(contentSource), `content.js must handle message action: ${action}`);
  }

  // Navigation directions handled by content.js selectNav
  assert.ok(
    /message\.direction\s*===?\s*['"]parent['"]/.test(contentSource),
    'content.js must support direction="parent"'
  );
  assert.ok(
    /message\.direction\s*===?\s*['"]child['"]/.test(contentSource),
    'content.js must support direction="child"'
  );

  // Actions emitted by content.js
  const contentSentActions = [
    'elementSelected',
    'elementDeselected',
    'getInitialState',
    'togglePickerFromContentShortcut'
  ];

  for (const action of contentSentActions) {
    const pattern = new RegExp(`action:\\s*['"]${action}['"]`);
    assert.ok(pattern.test(contentSource), `content.js must emit message action: ${action}`);
  }

  // Actions received by background.js service worker
  const backgroundReceivedActions = [
    'getInitialState',
    'quickToggle',
    'togglePickerFromContentShortcut',
    'captureTab',
    'downloadZip'
  ];

  for (const action of backgroundReceivedActions) {
    const pattern = new RegExp(`message\\.action\\s*===?\\s*['"]${action}['"]`);
    assert.ok(pattern.test(backgroundSource), `background.js must handle message action: ${action}`);
  }

  // Actions dispatched by Side Panel
  const sidepanelDispatchedActions = [
    'quickToggle',
    'getSelectedElementInfo',
    'getPageDesignTokens',
    'selectBreadcrumbIndex',
    'selectNav',
    'startAreaSnip',
    'contextMenuAction'
  ];

  for (const action of sidepanelDispatchedActions) {
    const pattern = new RegExp(`action:\\s*['"]${action}['"]`);
    assert.ok(pattern.test(sidepanelSource), `sidepanel.js must dispatch action: ${action}`);
  }

  // Actions received by Side Panel
  assert.ok(
    /message\.action\s*===?\s*['"]elementSelected['"]/.test(sidepanelSource),
    'sidepanel.js must listen for elementSelected'
  );
  assert.ok(
    /message\.action\s*===?\s*['"]elementDeselected['"]/.test(sidepanelSource),
    'sidepanel.js must listen for elementDeselected'
  );
});

test('contract: element exporter and context menu action IDs are preserved', () => {
  const contentSource = fs.readFileSync(contentJsPath, 'utf8');
  const backgroundSource = fs.readFileSync(backgroundJsPath, 'utf8');
  const sidepanelSource = fs.readFileSync(sidepanelJsPath, 'utf8');

  // Context menu item IDs (7 action items + 1 toggle)
  const contextMenuIds = [
    'ep-copy-text',
    'ep-copy-html',
    'ep-copy-jsx',
    'ep-copy-selector',
    'ep-copy-styles',
    'ep-copy-screenshot',
    'ep-save',
    'ep-toggle'
  ];

  for (const menuId of contextMenuIds) {
    const inBackground = backgroundSource.includes(menuId);
    const inContent = contentSource.includes(menuId);
    assert.ok(inBackground || inContent, `Context menu item ID ${menuId} must be referenced in background or content`);
  }

  // 8 Element Exporter actions supported by extension
  const elementActionTriggers = [
    'ep-copy-html',
    'ep-copy-jsx',
    'ep-copy-screenshot',
    'startAreaSnip',
    'ep-copy-styles',
    'ep-copy-selector',
    'ep-copy-text',
    'ep-save'
  ];

  for (const trigger of elementActionTriggers) {
    assert.ok(
      sidepanelSource.includes(trigger),
      `sidepanel.js must reference exporter trigger/action: ${trigger}`
    );
  }
});

// ─── 2. Selected Element Data Payload Contracts ───────────────────────────────

test('contract: selected-element payload returns { hasSelection: false } when unselected', () => {
  assert.deepEqual(buildSelectedElementData(null), { hasSelection: false });
  assert.deepEqual(buildSelectedElementData(undefined), { hasSelection: false });
  assert.deepEqual(buildSelectedElementData(false), { hasSelection: false });
  assert.deepEqual(buildSelectedElementData(0), { hasSelection: false });
  assert.deepEqual(buildSelectedElementData(''), { hasSelection: false });
});

test('contract: selected-element payload contains selector, styles, boxModel, breadcrumbs, and hasSelection', () => {
  const mockParent = {
    tagName: 'MAIN',
    id: 'app-container',
    className: 'container flex-row',
    parentElement: null,
    children: []
  };

  const mockTarget = {
    tagName: 'BUTTON',
    id: 'checkout-btn',
    className: 'btn btn-primary submit',
    style: {
      color: 'rgb(255, 255, 255)',
      backgroundColor: 'rgb(37, 99, 235)',
      borderColor: 'rgb(29, 78, 216)',
      borderTopColor: 'rgb(29, 78, 216)',
      borderRightColor: 'rgb(29, 78, 216)',
      borderBottomColor: 'rgb(29, 78, 216)',
      borderLeftColor: 'rgb(29, 78, 216)',
      borderTopWidth: '2px',
      borderRightWidth: '2px',
      borderBottomWidth: '2px',
      borderLeftWidth: '2px',
      borderTopStyle: 'solid',
      borderRightStyle: 'solid',
      borderBottomStyle: 'solid',
      borderLeftStyle: 'solid',
      paddingTop: '10px',
      paddingRight: '20px',
      paddingBottom: '10px',
      paddingLeft: '20px',
      marginTop: '16px',
      marginRight: '8px',
      marginBottom: '16px',
      marginLeft: '8px',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: '16px',
      fontWeight: '600',
      lineHeight: '24px',
      borderRadius: '8px',
      borderTopLeftRadius: '8px',
      borderTopRightRadius: '8px',
      borderBottomRightRadius: '8px',
      borderBottomLeftRadius: '8px',
      display: 'inline-flex',
      position: 'relative',
      boxSizing: 'border-box'
    },
    getBoundingClientRect: () => ({ width: 160, height: 48 }),
    parentElement: mockParent,
    children: []
  };
  mockParent.children.push(mockTarget);

  const payload = buildSelectedElementData(mockTarget);

  // Core contract fields required by Task 1
  assert.equal(payload.hasSelection, true, 'hasSelection must be true when element is selected');
  assert.equal(typeof payload.selector, 'string', 'selector must be a string');
  assert.equal(typeof payload.styles, 'object', 'styles must be an object');
  assert.notEqual(payload.styles, null, 'styles must not be null');
  assert.equal(typeof payload.boxModel, 'object', 'boxModel must be an object');
  assert.notEqual(payload.boxModel, null, 'boxModel must not be null');
  assert.ok(Array.isArray(payload.breadcrumbs), 'breadcrumbs must be an Array');

  // Supplementary identity fields
  assert.equal(typeof payload.label, 'string');
  assert.equal(payload.tagName, 'button');
  assert.equal(payload.id, 'checkout-btn');
  assert.equal(payload.className, 'btn btn-primary submit');
  assert.equal(payload.hasParent, true);
  assert.equal(payload.hasChildren, false);
  assert.equal(payload.childCount, 0);

  // Styles structured groups
  const s = payload.styles;
  assert.equal(typeof s.boxModel, 'object', 'styles.boxModel must be present');
  assert.equal(typeof s.layout, 'object', 'styles.layout must be present');
  assert.equal(typeof s.typography, 'object', 'styles.typography must be present');
  assert.equal(typeof s.colors, 'object', 'styles.colors must be present');
  assert.equal(typeof s.radius, 'object', 'styles.radius must be present');

  // Verify styles typography
  assert.equal(s.typography.primaryFont, 'Inter');
  assert.equal(s.typography.fontSize, '16px');
  assert.equal(s.typography.fontWeight, '600');
  assert.equal(s.typography.fontSizePx, 16);

  // Verify styles colors
  assert.equal(s.colors.textHex, '#ffffff');
  assert.equal(s.colors.backgroundHex, '#2563eb');

  // Verify styles backward-compatible top-level properties
  assert.equal(s.primaryFont, 'Inter');
  assert.equal(s.fontSize, '16px');
  assert.equal(s.width, 160);
  assert.equal(s.height, 48);
  assert.equal(s.marginTopPx, 16);
  assert.equal(s.paddingTopPx, 10);
  assert.equal(s.borderTopWidthPx, 2);
});

test('contract: selected-element boxModel payload conforms to standard geometry and metrics contract', () => {
  const mockEl = {
    tagName: 'DIV',
    id: 'box-el',
    className: 'box',
    style: {
      paddingTop: '12px',
      paddingRight: '16px',
      paddingBottom: '12px',
      paddingLeft: '16px',
      marginTop: '20px',
      marginRight: '10px',
      marginBottom: '20px',
      marginLeft: '10px',
      borderTopWidth: '2px',
      borderRightWidth: '2px',
      borderBottomWidth: '2px',
      borderLeftWidth: '2px',
      boxSizing: 'border-box'
    },
    getBoundingClientRect: () => ({ width: 200, height: 100 }),
    parentElement: null,
    children: []
  };

  const payload = buildSelectedElementData(mockEl);
  const bm = payload.boxModel;

  assert.ok(bm, 'boxModel must exist');
  assert.equal(bm.width, 200);
  assert.equal(bm.height, 100);
  assert.equal(typeof bm.boxSizing, 'string');

  // Content dimensions
  assert.equal(typeof bm.content, 'object');
  assert.equal(typeof bm.content.width, 'number');
  assert.equal(typeof bm.content.height, 'number');

  // Padding
  assert.equal(bm.padding.top, 12);
  assert.equal(bm.padding.right, 16);
  assert.equal(bm.padding.bottom, 12);
  assert.equal(bm.padding.left, 16);
  assert.equal(bm.padding.rawTop, '12px');
  assert.equal(bm.padding.rawRight, '16px');
  assert.equal(bm.padding.rawBottom, '12px');
  assert.equal(bm.padding.rawLeft, '16px');

  // Margin
  assert.equal(bm.margin.top, 20);
  assert.equal(bm.margin.right, 10);
  assert.equal(bm.margin.bottom, 20);
  assert.equal(bm.margin.left, 10);
  assert.equal(bm.margin.rawTop, '20px');
  assert.equal(bm.margin.rawRight, '10px');
  assert.equal(bm.margin.rawBottom, '20px');
  assert.equal(bm.margin.rawLeft, '10px');

  // Border
  assert.equal(bm.border.top, 2);
  assert.equal(bm.border.right, 2);
  assert.equal(bm.border.bottom, 2);
  assert.equal(bm.border.left, 2);
  assert.equal(bm.border.rawTop, '2px');
  assert.equal(bm.border.rawRight, '2px');
  assert.equal(bm.border.rawBottom, '2px');
  assert.equal(bm.border.rawLeft, '2px');
});

test('contract: selected-element breadcrumbs payload accurately tracks DOM ancestor trail', () => {
  const grandparent = {
    tagName: 'SECTION',
    id: 'section-hero',
    className: 'hero-wrapper',
    parentElement: null,
    children: []
  };

  const parent = {
    tagName: 'DIV',
    id: 'header-row',
    className: 'row align-center',
    parentElement: grandparent,
    children: []
  };
  grandparent.children.push(parent);

  const target = {
    tagName: 'H1',
    id: 'title-heading',
    className: 'title display-1',
    style: {
      fontSize: '32px',
      fontFamily: 'Inter, sans-serif'
    },
    getBoundingClientRect: () => ({ width: 400, height: 40 }),
    parentElement: parent,
    children: []
  };
  parent.children.push(target);

  const payload = buildSelectedElementData(target);
  const crumbs = payload.breadcrumbs;

  assert.equal(crumbs.length, 3, 'Breadcrumb trail must have 3 levels: section > div > h1');

  // Grandparent
  assert.equal(crumbs[0].tag, 'section');
  assert.equal(crumbs[0].id, 'section-hero');
  assert.ok(crumbs[0].classes.includes('hero-wrapper'));
  assert.equal(crumbs[0].isCurrent, false);
  assert.equal(crumbs[0].index, 0);
  assert.equal(crumbs[0].depth, 2);
  assert.equal(crumbs[0].label, 'section#section-hero.hero-wrapper');

  // Parent
  assert.equal(crumbs[1].tag, 'div');
  assert.equal(crumbs[1].id, 'header-row');
  assert.ok(crumbs[1].classes.includes('row'));
  assert.equal(crumbs[1].isCurrent, false);
  assert.equal(crumbs[1].index, 1);
  assert.equal(crumbs[1].depth, 1);

  // Target element
  assert.equal(crumbs[2].tag, 'h1');
  assert.equal(crumbs[2].id, 'title-heading');
  assert.ok(crumbs[2].classes.includes('title'));
  assert.equal(crumbs[2].isCurrent, true);
  assert.equal(crumbs[2].index, 2);
  assert.equal(crumbs[2].depth, 0);
});

// ─── 3. Baseline Manifest and Fallback Files Contracts ────────────────────────

test('contract: manifest.json permissions and host_permissions match baseline exactly', () => {
  const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(manifestRaw);

  assert.equal(manifest.manifest_version, 3);

  // Exact baseline permissions array
  const expectedPermissions = [
    'activeTab',
    'scripting',
    'downloads',
    'storage',
    'contextMenus',
    'sidePanel'
  ];
  assert.deepEqual(
    manifest.permissions,
    expectedPermissions,
    'manifest.permissions must strictly match baseline'
  );

  // Exact baseline host_permissions array
  const expectedHostPermissions = ['<all_urls>'];
  assert.deepEqual(
    manifest.host_permissions,
    expectedHostPermissions,
    'manifest.host_permissions must strictly match baseline'
  );

  // Side Panel fallback default path
  assert.equal(
    manifest.side_panel?.default_path,
    'sidepanel.html',
    'manifest.side_panel.default_path must point to sidepanel.html'
  );

  // Background service worker
  assert.equal(
    manifest.background?.service_worker,
    'background.js',
    'manifest.background.service_worker must point to background.js'
  );

  // Keyboard shortcut command
  assert.ok(manifest.commands?.['toggle-picker'], 'toggle-picker command must be defined');

  // Content script matches and assets
  const contentScripts = manifest.content_scripts || [];
  assert.ok(contentScripts.length > 0, 'manifest.content_scripts must not be empty');
  const primaryScript = contentScripts[0];
  assert.ok(primaryScript.matches.includes('<all_urls>'), 'content script matches must include <all_urls>');
  assert.ok(primaryScript.js.includes('content.js'), 'content script js must include content.js');
  assert.ok(primaryScript.js.includes('lib/design-tokens.js'), 'content script js must include lib/design-tokens.js');
  assert.ok(primaryScript.css.includes('content.css'), 'content script css must include content.css');
});

test('contract: Side Panel fallback files and entry points exist and remain functional', () => {
  // File existence
  assert.ok(fs.existsSync(sidepanelHtmlPath), 'sidepanel.html must exist as fallback UI');
  assert.ok(fs.existsSync(sidepanelJsPath), 'sidepanel.js must exist as fallback script');
  assert.ok(fs.existsSync(backgroundJsPath), 'background.js must exist');
  assert.ok(fs.existsSync(contentJsPath), 'content.js must exist');
  assert.ok(fs.existsSync(path.join(repoRoot, 'lib/design-tokens.js')), 'lib/design-tokens.js must exist');

  // Side Panel HTML must have core container IDs for fallback operation
  const html = fs.readFileSync(sidepanelHtmlPath, 'utf8');
  const requiredFallbackDomIds = [
    'toggleBtn',
    'snipBtn',
    'inspectContainer',
    'inspectEmpty',
    'inspectContent',
    'breadcrumbsContainer',
    'breadcrumbsTrail',
    'boxModelContainer',
    'tokensSection'
  ];

  for (const domId of requiredFallbackDomIds) {
    assert.ok(html.includes(`id="${domId}"`), `sidepanel.html must include id="${domId}"`);
  }

  // Side Panel JS exports
  const sidepanelModule = require(sidepanelJsPath);
  assert.equal(typeof sidepanelModule.compareVersions, 'function');
  assert.equal(typeof sidepanelModule.generateTokenExport, 'function');
  assert.equal(typeof sidepanelModule.isRestrictedUrl, 'function');
  assert.ok(Array.isArray(sidepanelModule.CHANGELOG_DATA));

  // Content JS exports
  assert.equal(typeof buildSelectedElementData, 'function');
  assert.equal(typeof getComputedStylesInfo, 'function');
  assert.equal(typeof getBreadcrumbList, 'function');
});

test('contract: close button state synchronization uses existing background message contract without new permissions', () => {
  const contentSource = fs.readFileSync(contentJsPath, 'utf8');

  // Close handler must query getInitialState and synchronize via togglePickerFromContentShortcut
  assert.ok(
    contentSource.includes('togglePickerFromContentShortcut'),
    'content.js must use existing togglePickerFromContentShortcut message contract'
  );

  // Must guard against accidental activation
  assert.ok(
    /response\??\.isActive/.test(contentSource) || /isActive/.test(contentSource),
    'content.js must check active state before toggling background to prevent accidental activation'
  );
});

// ─── Task 7 Contract: Side Panel Launcher & In-Page Toggle State Sync ──────────

test('contract: Side Panel launcher and background toggle state synchronization contract', () => {
  const sidepanelSource = fs.readFileSync(sidepanelJsPath, 'utf8');
  const backgroundSource = fs.readFileSync(backgroundJsPath, 'utf8');

  // Side Panel must dispatch quickToggle using chrome.runtime.sendMessage
  assert.ok(
    /action:\s*['"]quickToggle['"]/.test(sidepanelSource),
    'sidepanel.js must dispatch quickToggle'
  );

  // Side Panel must listen to storage.onChanged for picker_active state synchronization
  assert.ok(
    sidepanelSource.includes('chrome.storage.onChanged.addListener') ||
    sidepanelSource.includes('chrome.storage?.onChanged?.addListener') ||
    sidepanelSource.includes('storage.onChanged'),
    'sidepanel.js must listen to chrome.storage.onChanged'
  );

  // Background must guard toggle against restricted URLs
  assert.ok(
    backgroundSource.includes('isRestrictedUrl'),
    'background.js must define or check isRestrictedUrl'
  );

  // Side Panel must check extension validity / context invalidation
  assert.ok(
    sidepanelSource.includes('isExtensionValid') ||
    sidepanelSource.includes('Extension context invalidated'),
    'sidepanel.js must handle extension context invalidation defensively'
  );
});

// ─── Toolbar Action Icon & In-Page Inspector Contract ──────────────────────────

test('contract: toolbar action icon triggers in-page inspector toggle and does not auto-open side panel', () => {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const backgroundSource = fs.readFileSync(backgroundJsPath, 'utf8');

  // 1. Manifest action contract: must not define default_popup so action.onClicked fires
  assert.ok(manifest.action, 'manifest.action must be defined');
  assert.equal(
    manifest.action.default_popup,
    undefined,
    'manifest.action must NOT define default_popup so toolbar click triggers chrome.action.onClicked'
  );

  // 2. Fallback side_panel manifest entries must be retained
  assert.equal(
    manifest.side_panel?.default_path,
    'sidepanel.html',
    'manifest.side_panel fallback must be preserved'
  );
  assert.ok(
    manifest.permissions.includes('sidePanel'),
    'manifest.permissions must retain sidePanel for fallback access'
  );

  // 3. Fallback files must exist
  assert.ok(fs.existsSync(sidepanelHtmlPath), 'sidepanel.html must exist as fallback UI');
  assert.ok(fs.existsSync(sidepanelJsPath), 'sidepanel.js must exist as fallback script');

  // 4. Must NOT set openPanelOnActionClick: true in background.js
  assert.equal(
    /openPanelOnActionClick\s*:\s*true/.test(backgroundSource),
    false,
    'background.js must NOT set openPanelOnActionClick: true anywhere'
  );

  // 5. Must register chrome.action.onClicked listener
  const hasActionListener = /chrome(?:\?|\s)*\.action(?:\?|\s)*\.onClicked(?:\?|\s)*\.addListener/.test(
    backgroundSource
  );
  assert.ok(
    hasActionListener,
    'background.js must register chrome.action.onClicked listener to handle toolbar icon clicks'
  );

  // 6. Action onClicked listener must invoke togglePickerForTab
  const actionListenerSection = backgroundSource.match(
    /chrome(?:\?|\s)*\.action(?:\?|\s)*\.onClicked(?:\?|\s)*\.addListener\([\s\S]*?\n\}\);?/
  );
  assert.ok(actionListenerSection, 'chrome.action.onClicked listener block must exist');
  assert.ok(
    actionListenerSection[0].includes('togglePickerForTab'),
    'chrome.action.onClicked listener must invoke togglePickerForTab'
  );
});

test('behavior: action icon click dispatches togglePickerForTab and respects restricted URLs', async () => {
  const storageData = {};
  const sentTabMessages = [];
  const badgeCalls = [];
  const panelBehaviorCalls = [];
  let actionClickListener = null;

  const mockChrome = {
    action: {
      onClicked: {
        addListener(fn) {
          actionClickListener = fn;
        }
      },
      setBadgeText: async ({ tabId, text }) => {
        badgeCalls.push({ action: 'setBadgeText', tabId, text });
      },
      setBadgeBackgroundColor: async ({ tabId, color }) => {
        badgeCalls.push({ action: 'setBadgeBackgroundColor', tabId, color });
      }
    },
    sidePanel: {
      setPanelBehavior: async (opts) => {
        panelBehaviorCalls.push(opts);
      }
    },
    runtime: {
      lastError: null,
      onInstalled: {
        addListener(fn) {}
      },
      onMessage: {
        addListener(fn) {}
      }
    },
    tabs: {
      get: async (tabId) => {
        if (tabId === 10) return { id: 10, url: 'https://example.com' };
        if (tabId === 20) return { id: 20, url: 'chrome://extensions' };
        if (tabId === 30) return { id: 30, url: 'https://chromewebstore.google.com/item/1' };
        return null;
      },
      sendMessage: (tabId, msg, cb) => {
        sentTabMessages.push({ tabId, msg });
        if (typeof cb === 'function') cb();
      },
      onUpdated: { addListener() {} },
      onActivated: { addListener() {} },
      onRemoved: { addListener() {} }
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
        },
        remove: async (keys) => {
          for (const k of (Array.isArray(keys) ? keys : [keys])) {
            delete storageData[k];
          }
        }
      }
    },
    contextMenus: {
      removeAll: (cb) => cb && cb(),
      create: () => {},
      update: (id, props, cb) => cb && cb()
    },
    commands: {
      onCommand: { addListener() {} }
    }
  };

  // Evaluate background.js with isolated mockChrome in global scope
  const originalChrome = globalThis.chrome;
  globalThis.chrome = mockChrome;

  try {
    // Delete require cache so background.js re-runs top-level code with mockChrome
    delete require.cache[require.resolve(backgroundJsPath)];
    const bg = require(backgroundJsPath);

    // 1. Verify sidePanel.setPanelBehavior was never called with openPanelOnActionClick: true
    for (const call of panelBehaviorCalls) {
      assert.notEqual(
        call.openPanelOnActionClick,
        true,
        'setPanelBehavior must NEVER be called with openPanelOnActionClick: true'
      );
    }

    // 2. Action click listener must be registered
    assert.equal(
      typeof actionClickListener,
      'function',
      'chrome.action.onClicked listener must be registered on background load'
    );

    // 3. Click action on normal page (tab 10): toggles ON
    await actionClickListener({ id: 10, url: 'https://example.com' });
    assert.equal(storageData['picker_active_10'], true, 'tab 10 state must be active');
    const enableMsg = sentTabMessages.find(m => m.tabId === 10 && m.msg.action === 'enablePicker');
    assert.ok(enableMsg, 'action click must send enablePicker to tab 10');
    const badgeOn = badgeCalls.filter(c => c.tabId === 10 && c.action === 'setBadgeText' && c.text === 'ON');
    assert.ok(badgeOn.length > 0, 'badge must be set to ON for tab 10');

    // 4. Click action on normal page again (tab 10): toggles OFF
    await actionClickListener({ id: 10, url: 'https://example.com' });
    assert.equal(storageData['picker_active_10'], false, 'tab 10 state must be inactive');
    const disableMsg = sentTabMessages.find(m => m.tabId === 10 && m.msg.action === 'disablePicker');
    assert.ok(disableMsg, 'action click must send disablePicker to tab 10');
    const badgeOff = badgeCalls.filter(c => c.tabId === 10 && c.action === 'setBadgeText' && c.text === '');
    assert.ok(badgeOff.length > 0, 'badge must be cleared for tab 10');

    // 5. Click action on restricted page chrome:// (tab 20): does NOT activate
    await actionClickListener({ id: 20, url: 'chrome://extensions' });
    assert.equal(storageData['picker_active_20'], false, 'restricted tab 20 must remain inactive');
    const restrictedMsg20 = sentTabMessages.find(m => m.tabId === 20 && m.msg.action === 'enablePicker');
    assert.equal(restrictedMsg20, undefined, 'must NOT send enablePicker to restricted tab 20');

    // 6. Click action on restricted Chrome Web Store (tab 30): does NOT activate
    await actionClickListener({ id: 30, url: 'https://chromewebstore.google.com/item/1' });
    assert.equal(storageData['picker_active_30'], false, 'restricted tab 30 must remain inactive');
    const restrictedMsg30 = sentTabMessages.find(m => m.tabId === 30 && m.msg.action === 'enablePicker');
    assert.equal(restrictedMsg30, undefined, 'must NOT send enablePicker to restricted tab 30');
  } finally {
    globalThis.chrome = originalChrome;
    delete require.cache[require.resolve(backgroundJsPath)];
  }
});
