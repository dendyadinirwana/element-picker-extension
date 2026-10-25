(() => {
  // ─── State ────────────────────────────────────────────────────────────────
  let isActive = false;
  let hoveredEl = null;
  let selectedEl = null;
  let menuEl = null;
  let overlayEl = null;         // blue hover highlight
  let selectedOverlayEl = null; // orange selected highlight
  let tagLabelEl = null;
  let toastEl = null;
  let toastTimer = null;
  let inspectorHost = null;
  let inspectorShadowRoot = null;
  let inspectorElements = null;
  let currentInspectorGeometry = null;
  let isInspectorPinned = false;
  let activeInspectorTab = 'inspect';
  let isInspectorDragging = false;
  let isInspectorResizing = false;
  const inspectorTeardownRegistry = new Set();

  const EP_IDS = new Set([
    'ep-highlight-overlay',
    'ep-selected-overlay',
    'ep-tag-label',
    'ep-menu',
    'ep-toast',
    'ep-snip-overlay',
    'ep-snip-box',
    'ep-floating-inspector-host'
  ]);

  const platform = typeof navigator !== 'undefined' ? (navigator.userAgentData?.platform || navigator.platform || '') : '';
  const isMac = typeof navigator !== 'undefined' ? (/mac/i.test(platform) || /Macintosh|Mac OS X/i.test(navigator.userAgent)) : false;
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', onGlobalToggleShortcut, true);
  }

  // ─── Safe Runtime Messaging Helper (Guards Context Invalidation) ──────────
  function isExtensionValid() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  function safeSendMessage(message, callback) {
    if (!isExtensionValid()) return;
    try {
      chrome.runtime.sendMessage(message, (response) => {
        const err = chrome.runtime.lastError;
        if (err && String(err.message || '').includes('Extension context invalidated')) {
          disablePicker();
          return;
        }
        if (typeof callback === 'function') callback(response, err);
      });
    } catch (e) {
      if (String(e?.message || '').includes('Extension context invalidated')) {
        disablePicker();
      }
    }
  }

  // ─── Auto Sync on Load / Navigation ───────────────────────────────────────
  function syncWithBackground() {
    safeSendMessage({ action: 'getInitialState' }, (response) => {
      if (response?.isActive) {
        enablePicker();
      }
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', syncWithBackground);
    } else {
      syncWithBackground();
    }
  }

  // ─── Init UI elements ─────────────────────────────────────────────────────
  function initOverlay() {
    if (overlayEl) return;

    overlayEl = document.createElement('div');
    overlayEl.id = 'ep-highlight-overlay';
    document.documentElement.appendChild(overlayEl);

    selectedOverlayEl = document.createElement('div');
    selectedOverlayEl.id = 'ep-selected-overlay';
    document.documentElement.appendChild(selectedOverlayEl);

    tagLabelEl = document.createElement('div');
    tagLabelEl.id = 'ep-tag-label';
    document.documentElement.appendChild(tagLabelEl);

    toastEl = document.createElement('div');
    toastEl.id = 'ep-toast';
    document.documentElement.appendChild(toastEl);

    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange, { passive: true });
  }

  function removeOverlay() {
    overlayEl?.remove(); overlayEl = null;
    selectedOverlayEl?.remove(); selectedOverlayEl = null;
    tagLabelEl?.remove(); tagLabelEl = null;
    toastEl?.remove(); toastEl = null;
    window.removeEventListener('scroll', onViewportChange);
    window.removeEventListener('resize', onViewportChange);
  }

  function onViewportChange() {
    if (!isActive) return;
    if (selectedEl) {
      highlightSelected(selectedEl);
    } else if (hoveredEl) {
      highlightHover(hoveredEl);
    }
  }

  // ─── Enable / Disable ─────────────────────────────────────────────────────
  function enablePicker() {
    if (isActive) return;
    isActive = true;
    document.documentElement.classList.add('ep-picker-active');
    initOverlay();
    mountFloatingInspector();
    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('contextmenu', onContextMenu, true);
    document.addEventListener('keydown', onKeyDown, true);
    showToast('🎯', 'Element Picker aktif');
  }

  function disablePicker() {
    if (!isActive) return;
    isActive = false;
    document.documentElement.classList.remove('ep-picker-active');
    document.removeEventListener('mouseover', onMouseOver, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('keydown', onKeyDown, true);
    closeMenu();
    hideHighlight();
    removeOverlay();
    unmountFloatingInspector();
    hoveredEl = null;
    selectedEl = null;
    notifyElementSelected(null);
  }

  // ─── Element utils ────────────────────────────────────────────────────────
  function isEpElement(el) {
    if (!el || typeof el !== 'object') return false;
    if (typeof document !== 'undefined' && (el === document.body || el === document.documentElement)) return false;
    if (el.tagName === 'BODY' || el.tagName === 'HTML') return false;

    if (inspectorHost && el === inspectorHost) return true;
    if (el.id && EP_IDS.has(el.id)) return true;

    const fi = getFloatingInspectorHelper();
    if (fi && typeof fi.isInspectorElement === 'function') {
      try {
        if (fi.isInspectorElement(el, inspectorHost)) return true;
      } catch (_) {}
    }

    if (Boolean(el.closest?.('#ep-menu, #ep-toast, #ep-tag-label, #ep-highlight-overlay, #ep-selected-overlay, #ep-snip-overlay, #ep-snip-box, #ep-floating-inspector-host, [data-ep-inspector-host], [data-ep-inspector]'))) {
      return true;
    }

    if (typeof el.getRootNode === 'function') {
      try {
        const root = el.getRootNode();
        if (root && root !== el && root.host) {
          if (root.host === inspectorHost || (root.host.id && EP_IDS.has(root.host.id))) {
            return true;
          }
        }
      } catch (_) {}
    }

    return false;
  }

  function getTargetFromEvent(e) {
    if (typeof e.composedPath === 'function') {
      const path = e.composedPath();
      for (const item of path) {
        if (item instanceof HTMLElement && !isEpElement(item) && item !== document.documentElement && item !== document.body) {
          return item;
        }
      }
    }
    const el = e.target;
    if (el instanceof HTMLElement && !isEpElement(el)) return el;
    return null;
  }

  function getElementLabel(el) {
    if (!el) return '';
    const tag = (el.tagName || '').toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    let cls = '';
    if (el.className && typeof el.className === 'string') {
      const classes = el.className.trim().split(/\s+/).filter(c => !c.startsWith('ep-')).slice(0, 2);
      if (classes.length) cls = '.' + classes.join('.');
    }
    return `<${tag}${id}${cls}>`;
  }

  function getCssSelector(el) {
    if (typeof Element !== 'undefined' && !(el instanceof Element)) return '';
    if (!el || el.nodeType !== 1) return '';
    const path = [];
    let current = el;
    const docEl = typeof document !== 'undefined' ? document.documentElement : null;
    while (current && current.nodeType === 1 && current !== docEl) {
      let selector = (current.nodeName || current.tagName || '').toLowerCase();
      if (current.id) {
        const idEscaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(current.id) : current.id;
        selector += `#${idEscaped}`;
        path.unshift(selector);
        break;
      } else {
        let sibling = current;
        let nth = 1;
        while (sibling = sibling.previousElementSibling) {
          if ((sibling.nodeName || sibling.tagName || '').toLowerCase() === selector) nth++;
        }
        if (nth !== 1) selector += `:nth-of-type(${nth})`;
      }
      path.unshift(selector);
      current = current.parentElement;
    }
    return path.join(' > ') || (el.tagName ? el.tagName.toLowerCase() : 'element');
  }

  // ─── Computed Style Extraction Helpers ────────────────────────────────────
  function parsePx(val) {
    if (val === null || val === undefined) return 0;
    const n = parseFloat(val);
    return isNaN(n) ? 0 : Math.round(n * 100) / 100;
  }

  function rgbToHex(rgbStr) {
    if (!rgbStr || rgbStr === 'transparent' || rgbStr === 'rgba(0, 0, 0, 0)') {
      return null;
    }
    const match = rgbStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!match) return rgbStr;
    const r = parseInt(match[1], 10).toString(16).padStart(2, '0');
    const g = parseInt(match[2], 10).toString(16).padStart(2, '0');
    const b = parseInt(match[3], 10).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }

  function getEffectiveBackgroundColor(el) {
    if (!el || typeof window === 'undefined' || !window.getComputedStyle) return '#ffffff';
    let curr = el;
    const docEl = typeof document !== 'undefined' ? document.documentElement : null;
    while (curr && curr !== docEl) {
      try {
        const bg = window.getComputedStyle(curr).backgroundColor;
        const hex = rgbToHex(bg);
        if (hex) return hex;
      } catch {
        break;
      }
      curr = curr.parentElement;
    }
    return '#ffffff';
  }

  function getComputedStylesInfo(el) {
    if (!el) return null;
    if (typeof HTMLElement !== 'undefined' && typeof Element !== 'undefined') {
      if (!(el instanceof HTMLElement) && !(el instanceof Element)) return null;
    }
    const computed = typeof window !== 'undefined' && window.getComputedStyle
      ? window.getComputedStyle(el)
      : (el.style || {});
    const rect = typeof el.getBoundingClientRect === 'function'
      ? el.getBoundingClientRect()
      : { width: parsePx(computed.width), height: parsePx(computed.height) };

    // Primary font name & typography
    const rawFont = computed.fontFamily || '';
    const primaryFont = rawFont.split(',')[0].replace(/['"]/g, '').trim() || 'System';
    const fontSize = computed.fontSize || '16px';
    const fontWeight = computed.fontWeight || '400';
    const lineHeight = computed.lineHeight || 'normal';

    // Colors
    const textColorHex = rgbToHex(computed.color) || '#000000';
    const bgHex = rgbToHex(computed.backgroundColor) || getEffectiveBackgroundColor(el);

    // Box model & metrics
    const width = Math.round(rect.width || 0);
    const height = Math.round(rect.height || 0);
    const borderRadius = computed.borderRadius && computed.borderRadius !== '0px' ? computed.borderRadius : '0px';
    const padding = `${computed.paddingTop || '0px'} ${computed.paddingRight || '0px'} ${computed.paddingBottom || '0px'} ${computed.paddingLeft || '0px'}`;
    const margin = `${computed.marginTop || '0px'} ${computed.marginRight || '0px'} ${computed.marginBottom || '0px'} ${computed.marginLeft || '0px'}`;
    const display = computed.display || 'block';
    const position = computed.position || 'static';
    const borderColorHex = rgbToHex(computed.borderColor) || computed.borderColor || 'transparent';
    const border = `${computed.borderWidth || '0px'} ${computed.borderStyle || 'none'} ${borderColorHex}`.trim();

    // Explicit box-model sides (computed strings)
    const marginTop = computed.marginTop || '0px';
    const marginRight = computed.marginRight || '0px';
    const marginBottom = computed.marginBottom || '0px';
    const marginLeft = computed.marginLeft || '0px';

    const paddingTop = computed.paddingTop || '0px';
    const paddingRight = computed.paddingRight || '0px';
    const paddingBottom = computed.paddingBottom || '0px';
    const paddingLeft = computed.paddingLeft || '0px';

    const borderTopWidth = computed.borderTopWidth || '0px';
    const borderRightWidth = computed.borderRightWidth || '0px';
    const borderBottomWidth = computed.borderBottomWidth || '0px';
    const borderLeftWidth = computed.borderLeftWidth || '0px';

    // Explicit numeric box-model sides (pixels)
    const marginTopPx = parsePx(marginTop);
    const marginRightPx = parsePx(marginRight);
    const marginBottomPx = parsePx(marginBottom);
    const marginLeftPx = parsePx(marginLeft);

    const paddingTopPx = parsePx(paddingTop);
    const paddingRightPx = parsePx(paddingRight);
    const paddingBottomPx = parsePx(paddingBottom);
    const paddingLeftPx = parsePx(paddingLeft);

    const borderTopWidthPx = parsePx(borderTopWidth);
    const borderRightWidthPx = parsePx(borderRightWidth);
    const borderBottomWidthPx = parsePx(borderBottomWidth);
    const borderLeftWidthPx = parsePx(borderLeftWidth);

    // Explicit border radius sides
    const borderTopLeftRadius = computed.borderTopLeftRadius || '0px';
    const borderTopRightRadius = computed.borderTopRightRadius || '0px';
    const borderBottomRightRadius = computed.borderBottomRightRadius || '0px';
    const borderBottomLeftRadius = computed.borderBottomLeftRadius || '0px';

    const borderTopLeftRadiusPx = parsePx(borderTopLeftRadius);
    const borderTopRightRadiusPx = parsePx(borderTopRightRadius);
    const borderBottomRightRadiusPx = parsePx(borderBottomRightRadius);
    const borderBottomLeftRadiusPx = parsePx(borderBottomLeftRadius);

    // Content dimensions
    const contentWidth = Math.max(0, Math.round(width - paddingLeftPx - paddingRightPx - borderLeftWidthPx - borderRightWidthPx));
    const contentHeight = Math.max(0, Math.round(height - paddingTopPx - paddingBottomPx - borderTopWidthPx - borderBottomWidthPx));

    // Structured box model
    const boxModel = {
      boxSizing: computed.boxSizing || 'content-box',
      width,
      height,
      content: {
        width: contentWidth,
        height: contentHeight
      },
      padding: {
        top: paddingTopPx,
        right: paddingRightPx,
        bottom: paddingBottomPx,
        left: paddingLeftPx,
        rawTop: paddingTop,
        rawRight: paddingRight,
        rawBottom: paddingBottom,
        rawLeft: paddingLeft
      },
      border: {
        top: borderTopWidthPx,
        right: borderRightWidthPx,
        bottom: borderBottomWidthPx,
        left: borderLeftWidthPx,
        rawTop: borderTopWidth,
        rawRight: borderRightWidth,
        rawBottom: borderBottomWidth,
        rawLeft: borderLeftWidth
      },
      margin: {
        top: marginTopPx,
        right: marginRightPx,
        bottom: marginBottomPx,
        left: marginLeftPx,
        rawTop: marginTop,
        rawRight: marginRight,
        rawBottom: marginBottom,
        rawLeft: marginLeft
      }
    };

    // Structured layout
    const layout = {
      display,
      position,
      boxSizing: computed.boxSizing || 'content-box',
      zIndex: computed.zIndex || 'auto',
      opacity: computed.opacity || '1',
      overflow: computed.overflow || 'visible',
      overflowX: computed.overflowX || computed.overflow || 'visible',
      overflowY: computed.overflowY || computed.overflow || 'visible',
      visibility: computed.visibility || 'visible',
      flexDirection: computed.flexDirection || 'row',
      justifyContent: computed.justifyContent || 'normal',
      alignItems: computed.alignItems || 'normal',
      gap: computed.gap || '',
      rowGap: computed.rowGap || '',
      columnGap: computed.columnGap || '',
      gridTemplateColumns: computed.gridTemplateColumns || 'none',
      gridTemplateRows: computed.gridTemplateRows || 'none',
      top: computed.top || 'auto',
      right: computed.right || 'auto',
      bottom: computed.bottom || 'auto',
      left: computed.left || 'auto',
      float: computed.cssFloat || computed.float || 'none'
    };

    // Structured typography
    const typography = {
      primaryFont,
      fontFamily: rawFont,
      fontSize,
      fontSizePx: parsePx(fontSize),
      fontWeight,
      lineHeight,
      fontStyle: computed.fontStyle || 'normal',
      letterSpacing: computed.letterSpacing || 'normal',
      textAlign: computed.textAlign || 'start',
      textDecoration: computed.textDecorationLine || computed.textDecoration || 'none',
      textTransform: computed.textTransform || 'none',
      whiteSpace: computed.whiteSpace || 'normal',
      wordBreak: computed.wordBreak || 'normal'
    };

    // Structured colors
    const colors = {
      text: computed.color || '',
      textHex: textColorHex,
      background: computed.backgroundColor || '',
      backgroundHex: bgHex,
      border: computed.borderColor || '',
      borderHex: rgbToHex(computed.borderColor) || null,
      outline: computed.outlineColor || null
    };

    // Structured radius
    const radius = {
      all: borderRadius,
      topLeft: borderTopLeftRadius,
      topRight: borderTopRightRadius,
      bottomRight: borderBottomRightRadius,
      bottomLeft: borderBottomLeftRadius,
      numeric: {
        topLeft: borderTopLeftRadiusPx,
        topRight: borderTopRightRadiusPx,
        bottomRight: borderBottomRightRadiusPx,
        bottomLeft: borderBottomLeftRadiusPx
      }
    };

    const selector = getCssSelector(el);

    return {
      // Backward-compatible fields
      primaryFont,
      fontSize,
      fontWeight,
      lineHeight,
      textColorHex,
      bgHex,
      width,
      height,
      borderRadius,
      padding,
      margin,
      display,
      position,
      border,

      // Explicit numeric/computed box-model sides
      marginTop,
      marginRight,
      marginBottom,
      marginLeft,
      marginTopPx,
      marginRightPx,
      marginBottomPx,
      marginLeftPx,

      paddingTop,
      paddingRight,
      paddingBottom,
      paddingLeft,
      paddingTopPx,
      paddingRightPx,
      paddingBottomPx,
      paddingLeftPx,

      borderTopWidth,
      borderRightWidth,
      borderBottomWidth,
      borderLeftWidth,
      borderTopWidthPx,
      borderRightWidthPx,
      borderBottomWidthPx,
      borderLeftWidthPx,

      contentWidth,
      contentHeight,
      contentWidthPx: contentWidth,
      contentHeightPx: contentHeight,

      // Border radius sides
      borderTopLeftRadius,
      borderTopRightRadius,
      borderBottomRightRadius,
      borderBottomLeftRadius,
      borderTopLeftRadiusPx,
      borderTopRightRadiusPx,
      borderBottomRightRadiusPx,
      borderBottomLeftRadiusPx,

      // Layout details
      boxSizing: computed.boxSizing || 'content-box',
      zIndex: computed.zIndex || 'auto',
      opacity: computed.opacity || '1',
      overflow: computed.overflow || 'visible',
      overflowX: computed.overflowX || computed.overflow || 'visible',
      overflowY: computed.overflowY || computed.overflow || 'visible',
      visibility: computed.visibility || 'visible',
      gap: computed.gap || '',
      rowGap: computed.rowGap || '',
      columnGap: computed.columnGap || '',
      flexDirection: computed.flexDirection || 'row',
      justifyContent: computed.justifyContent || 'normal',
      alignItems: computed.alignItems || 'normal',

      // Typography details
      fontFamily: rawFont,
      fontSizePx: parsePx(fontSize),
      fontStyle: computed.fontStyle || 'normal',
      letterSpacing: computed.letterSpacing || 'normal',
      textAlign: computed.textAlign || 'start',
      textDecoration: computed.textDecorationLine || computed.textDecoration || 'none',
      textTransform: computed.textTransform || 'none',

      // Color details
      textColor: computed.color || '',
      bgColor: computed.backgroundColor || '',
      borderColor: computed.borderColor || '',
      borderColorHex: rgbToHex(computed.borderColor) || null,

      // Selector
      selector,

      // Structured objects for Open Inspector UI
      boxModel,
      layout,
      typography,
      colors,
      radius
    };
  }

  // ─── Design Tokens Extraction (Task 2) ────────────────────────────────────
  const MAX_TOKEN_SCAN_NODES = 800;
  const MAX_PAGE_TOKENS = 300;
  const NON_VISUAL_TAGS = new Set([
    'script', 'style', 'noscript', 'template', 'svg', 'iframe',
    'canvas', 'object', 'embed', 'video', 'audio', 'picture', 'source'
  ]);

  function isRestrictedUrl(url) {
    if (!url) return false;
    const lower = String(url).toLowerCase();
    return (
      lower.startsWith('chrome://') ||
      lower.startsWith('chrome-extension://') ||
      lower.startsWith('devtools://') ||
      lower.startsWith('edge://') ||
      lower.startsWith('about:') ||
      lower.startsWith('view-source:') ||
      lower.includes('chrome.google.com/webstore') ||
      lower.includes('chromewebstore.google.com')
    );
  }

  function getTokensHelper() {
    if (typeof globalThis !== 'undefined' && globalThis.DesignTokens) {
      return globalThis.DesignTokens;
    }
    if (typeof window !== 'undefined' && window.DesignTokens) {
      return window.DesignTokens;
    }
    try {
      if (typeof require === 'function') {
        return require('./lib/design-tokens.js');
      }
    } catch (_) {}
    return {
      normalizeTokenValue: (v) => String(v || '').trim(),
      slugifyTokenName: (n) => String(n || 'token').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      dedupeTokens: (tokens) => {
        const seen = new Map();
        for (const t of (tokens || [])) {
          if (!t || !t.value) continue;
          const k = `${t.category || ''}:${t.value}`;
          if (seen.has(k)) {
            const existing = seen.get(k);
            existing.count = (existing.count || 1) + 1;
            if (t.selector && !existing.selectors.includes(t.selector)) {
              existing.selectors.push(t.selector);
            }
          } else {
            const item = {
              ...t,
              count: 1,
              normalizedValue: t.value,
              canonicalValue: t.value,
              selectors: t.selector ? [t.selector] : [],
              slug: String(t.name || `${t.category}-${t.value}`).toLowerCase().replace(/[^a-z0-9]+/g, '-')
            };
            seen.set(k, item);
          }
        }
        return Array.from(seen.values());
      },
      limitTokens: (tokens, max = 300) => (Array.isArray(tokens) ? tokens.slice(0, max) : [])
    };
  }

  function generateTokenExport(format, tokens) {
    const dt = getTokensHelper();
    if (!dt) return '';
    switch (format) {
      case 'css':
        return typeof dt.toCssVariables === 'function' ? dt.toCssVariables(tokens) : '';
      case 'tailwind':
        return typeof dt.toTailwindConfig === 'function' ? dt.toTailwindConfig(tokens) : '';
      case 'json':
        return typeof dt.toJsonTokens === 'function' ? dt.toJsonTokens(tokens) : '';
      case 'scss':
        return typeof dt.toScssVariables === 'function' ? dt.toScssVariables(tokens) : '';
      case 'w3c':
        return typeof dt.toW3cTokens === 'function' ? dt.toW3cTokens(tokens) : '';
      case 'markdown':
        return typeof dt.toAiMarkdown === 'function' ? dt.toAiMarkdown(tokens) : '';
      default:
        return typeof dt.toCssVariables === 'function' ? dt.toCssVariables(tokens) : '';
    }
  }

  const TOKEN_FILE_MAP = {
    css: { name: 'design-tokens.css', mime: 'text/css' },
    tailwind: { name: 'tailwind.config.js', mime: 'text/javascript' },
    json: { name: 'design-tokens.json', mime: 'application/json' },
    scss: { name: 'design-tokens.scss', mime: 'text/x-scss' },
    w3c: { name: 'design-tokens.tokens.json', mime: 'application/json' },
    markdown: { name: 'design-tokens.md', mime: 'text/markdown' }
  };

  function downloadString(content, filename, mimeType = 'text/plain') {
    try {
      const doc = inspectorHost?.ownerDocument || (typeof document !== 'undefined' ? document : null);
      if (!doc || typeof doc.createElement !== 'function') return;
      const blob = (typeof Blob !== 'undefined')
        ? new Blob([content], { type: `${mimeType};charset=utf-8` })
        : null;
      const url = (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
        ? URL.createObjectURL(blob)
        : `data:${mimeType};charset=utf-8,${encodeURIComponent(content)}`;
      const a = doc.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      const container = doc.body || doc.documentElement;
      if (container) {
        container.appendChild(a);
        if (typeof a.click === 'function') {
          a.click();
        }
        setTimeout(() => {
          if (typeof a.remove === 'function') {
            a.remove();
          }
          if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function' && String(url).startsWith('blob:')) {
            URL.revokeObjectURL(url);
          }
        }, 100);
      }
    } catch (err) {
      console.error('Download failed:', err);
    }
  }

  let currentInspectorTokens = [];
  let currentInspectorTokenStats = null;
  let currentInspectorTokenFilter = 'all';
  let inspectorTokensState = null;

  function setInspectorTokensState(state, errorMsg = '') {
    inspectorTokensState = state;
    if (!inspectorElements || !inspectorElements.tokens) return;
    const { states, errorMsg: errorEl, statsBadge, statusText } = inspectorElements.tokens;

    if (states) {
      if (states.loading) states.loading.style.display = state === 'loading' ? 'flex' : 'none';
      if (states.restricted) states.restricted.style.display = state === 'restricted' ? 'flex' : 'none';
      if (states.error) states.error.style.display = state === 'error' ? 'flex' : 'none';
      if (states.empty) states.empty.style.display = state === 'empty' ? 'flex' : 'none';
      if (states.ready) states.ready.style.display = state === 'ready' ? 'flex' : 'none';
    }

    if (state === 'error' && errorEl) {
      setSafeText(errorEl, errorMsg || 'Unable to scan design tokens on this tab.');
    }

    if (statsBadge) {
      switch (state) {
        case 'loading':
          statsBadge.textContent = 'Scanning...';
          break;
        case 'restricted':
          statsBadge.textContent = 'Restricted';
          break;
        case 'error':
          statsBadge.textContent = 'Error';
          break;
        case 'empty':
          statsBadge.textContent = '0 tokens';
          break;
        case 'ready':
          statsBadge.textContent = `${currentInspectorTokens.length} tokens`;
          break;
      }
    }

    if (statusText) {
      switch (state) {
        case 'loading':
          setSafeText(statusText, '⏳ Scanning page design tokens...');
          break;
        case 'restricted':
          setSafeText(statusText, '🔒 Restricted page - Cannot inspect internal browser URLs.');
          break;
        case 'error':
          setSafeText(statusText, `⚠️ Error: ${errorMsg || 'Failed to scan tokens.'}`);
          break;
        case 'empty':
          setSafeText(statusText, '🎨 No design tokens detected on page.');
          break;
        case 'ready':
          setSafeText(statusText, `✓ Extracted ${currentInspectorTokens.length} tokens.`);
          break;
      }
    }
  }

  function getFilteredInspectorTokens() {
    if (!currentInspectorTokens || currentInspectorTokens.length === 0) return [];
    if (!currentInspectorTokenFilter || currentInspectorTokenFilter === 'all') {
      return currentInspectorTokens;
    }
    const filter = currentInspectorTokenFilter.toLowerCase();
    return currentInspectorTokens.filter(t => {
      const cat = String(t.category || '').toLowerCase();
      if (filter === 'color') return cat === 'color';
      if (filter === 'fontfamily') return cat === 'fontfamily' || cat === 'font-family';
      if (filter === 'fontsize') return cat === 'fontsize' || cat === 'font-size';
      if (filter === 'spacing') return cat === 'spacing' || cat === 'dimension' || cat === 'dimensions';
      if (filter === 'radius') return cat === 'radius' || cat === 'radii' || cat === 'border-radius';
      return cat === filter;
    });
  }

  const MAX_RENDERED_TOKENS = 50;

  function renderInspectorTokensList() {
    if (!inspectorElements || !inspectorElements.tokens?.list) return;
    const tokensList = inspectorElements.tokens.list;
    const truncatedNotice = inspectorElements.tokens.truncatedNotice;
    tokensList.textContent = '';

    const filtered = getFilteredInspectorTokens();

    if (filtered.length === 0) {
      const doc = tokensList.ownerDocument || (typeof document !== 'undefined' ? document : null);
      if (doc && typeof doc.createElement === 'function') {
        const emptyRow = doc.createElement('div');
        emptyRow.className = 'ep-token-item';
        emptyRow.style.justifyContent = 'center';
        emptyRow.style.color = 'var(--ep-muted-fg)';
        setSafeText(emptyRow, 'Tidak ada token dalam kategori ini.');
        tokensList.appendChild(emptyRow);
      }
      if (truncatedNotice) truncatedNotice.style.display = 'none';
      return;
    }

    const displayList = filtered.slice(0, MAX_RENDERED_TOKENS);
    const doc = tokensList.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.createElement !== 'function') return;

    displayList.forEach(token => {
      const itemEl = doc.createElement('div');
      itemEl.className = 'ep-token-item';
      if (token.selector) {
        itemEl.title = `Representative selector: ${token.selector}`;
        itemEl.setAttribute('title', `Representative selector: ${token.selector}`);
      }

      const leftEl = doc.createElement('div');
      leftEl.className = 'ep-token-item-left';

      // Swatch / Category Indicator
      const indicator = doc.createElement('span');
      indicator.className = 'ep-token-indicator';
      const cat = String(token.category || '').toLowerCase();
      const val = token.canonicalValue || token.normalizedValue || token.value || '';

      if (cat === 'color') {
        indicator.classList.add('ep-token-swatch');
        indicator.classList.add('token-swatch');
        indicator.style.backgroundColor = val;
      } else if (cat === 'fontfamily' || cat === 'font-family') {
        indicator.textContent = 'Aa';
      } else if (cat === 'fontsize' || cat === 'font-size') {
        indicator.textContent = 'Tt';
      } else if (cat === 'spacing') {
        indicator.textContent = '↔';
      } else if (cat === 'radius' || cat === 'border-radius' || cat === 'radii') {
        indicator.textContent = '▢';
      } else {
        indicator.textContent = '#';
      }
      leftEl.appendChild(indicator);

      // Meta: Name, Value, Source
      const metaEl = doc.createElement('div');
      metaEl.className = 'ep-token-meta';

      const nameEl = doc.createElement('span');
      nameEl.className = 'ep-token-name';
      setSafeText(nameEl, token.name || token.slug || 'token');
      metaEl.appendChild(nameEl);

      const valEl = doc.createElement('span');
      valEl.className = 'ep-token-val';
      setSafeText(valEl, val);
      metaEl.appendChild(valEl);

      if (token.selector) {
        const sourceEl = doc.createElement('span');
        sourceEl.className = 'ep-token-source';
        setSafeText(sourceEl, token.selector);
        metaEl.appendChild(sourceEl);
      }

      leftEl.appendChild(metaEl);

      // Right: Count badge & Quick copy button
      const rightEl = doc.createElement('div');
      rightEl.className = 'ep-token-item-right';

      if (token.count && token.count > 1) {
        const countBadge = doc.createElement('span');
        countBadge.className = 'ep-token-count-badge token-count-badge';
        setSafeText(countBadge, `${token.count}×`);
        rightEl.appendChild(countBadge);
      }

      const copyBtn = doc.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'ep-btn-token-copy-mini';
      copyBtn.title = 'Copy token value';
      copyBtn.setAttribute('title', 'Copy token value');
      copyBtn.setAttribute('aria-label', `Copy token ${token.name || val}`);
      copyBtn.textContent = '📋';
      copyBtn.addEventListener('click', async (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        const copyVal = cat === 'color' && token.name ? `--${token.slug || token.name}: ${val};` : val;
        const ok = await copyToClipboard(copyVal, `Token '${token.name || val}' copied`);
        if (ok) {
          copyBtn.textContent = '✓';
          copyBtn.classList.add('copied');
          setTimeout(() => {
            copyBtn.textContent = '📋';
            copyBtn.classList.remove('copied');
          }, 1200);
        }
      });
      rightEl.appendChild(copyBtn);

      itemEl.appendChild(leftEl);
      itemEl.appendChild(rightEl);
      tokensList.appendChild(itemEl);
    });

    if (truncatedNotice) {
      if (filtered.length > MAX_RENDERED_TOKENS) {
        truncatedNotice.style.display = 'block';
        setSafeText(
          truncatedNotice,
          `Menampilkan ${MAX_RENDERED_TOKENS} dari ${filtered.length} token. Semua token disertakan saat Copy/Export.`
        );
      } else {
        truncatedNotice.style.display = 'none';
      }
    }
  }

  function scanPageDesignTokens(doc) {
    const d = doc || inspectorHost?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const win = d?.defaultView || (typeof window !== 'undefined' ? window : null);
    const url = d?.location?.href || win?.location?.href || (typeof location !== 'undefined' ? location.href : '');

    if (isRestrictedUrl(url)) {
      setInspectorTokensState('restricted');
      return;
    }

    setInspectorTokensState('loading');
    try {
      const result = extractPageDesignTokens(d);
      if (!result || !result.ok) {
        setInspectorTokensState('error', result?.error || 'Gagal memindai tokens.');
        return;
      }
      currentInspectorTokens = Array.isArray(result.tokens) ? result.tokens : [];
      currentInspectorTokenStats = result.stats || null;
      if (currentInspectorTokens.length === 0) {
        setInspectorTokensState('empty');
      } else {
        setInspectorTokensState('ready');
        renderInspectorTokensList();
      }
    } catch (err) {
      setInspectorTokensState('error', String(err?.message || err));
    }
  }

  function executeElementAction(actionId, target = selectedEl || hoveredEl) {
    if (!inspectorElements || !inspectorElements.exportActions) return;
    const { statusText, buttons } = inspectorElements.exportActions;
    const btn = buttons?.[actionId] || inspectorElements.exportActions?.[actionId];

    if (actionId === 'actSnipArea' || actionId === 'startAreaSnip') {
      startAreaSnip();
      if (statusText) setSafeText(statusText, '✂️ Area Snip activated (Esc to cancel)');
      if (btn) {
        btn.classList.add('flash-success');
        setTimeout(() => btn.classList.remove('flash-success'), 600);
      }
      return;
    }

    if (!target) {
      if (statusText) setSafeText(statusText, '✕ No element selected. Please select an element first.');
      if (btn) {
        btn.classList.add('flash-error');
        setTimeout(() => btn.classList.remove('flash-error'), 800);
      }
      return;
    }

    switch (actionId) {
      case 'actCopyHtml':
      case 'ep-copy-html':
        copyHtml(target);
        if (statusText) setSafeText(statusText, '✓ Clean HTML copied to clipboard');
        break;
      case 'actCopyJsx':
      case 'ep-copy-jsx':
        copyJsx(target);
        if (statusText) setSafeText(statusText, '✓ React JSX component copied to clipboard');
        break;
      case 'actCopyPng':
      case 'ep-copy-screenshot':
        copyScreenshotToClipboard(target);
        if (statusText) setSafeText(statusText, '✓ PNG screenshot copied to clipboard');
        break;
      case 'actCopyCss':
      case 'ep-copy-styles':
        copyComputedCssRules(target);
        if (statusText) setSafeText(statusText, '✓ CSS rules copied to clipboard');
        break;
      case 'actCopySelector':
      case 'ep-copy-selector':
        copySelector(target);
        if (statusText) setSafeText(statusText, '✓ CSS selector copied to clipboard');
        break;
      case 'actCopyText':
      case 'ep-copy-text':
        copyText(target);
        if (statusText) setSafeText(statusText, '✓ Text content copied to clipboard');
        break;
      case 'actSaveZip':
      case 'ep-save':
        saveElement(target);
        if (statusText) setSafeText(statusText, '📦 Standalone ZIP package generated');
        break;
      default:
        console.warn('Unknown export action:', actionId);
    }

    if (btn) {
      btn.classList.add('flash-success');
      setTimeout(() => btn.classList.remove('flash-success'), 600);
    }
  }

  // ─── Floating Inspector Lifecycle (Task 3) ────────────────────────────────
  const FALLBACK_FLOATING_INSPECTOR = {
    HOST_ID: 'ep-floating-inspector-host',
    DEFAULT_LIMITS: { minWidth: 300, minHeight: 200, defaultWidth: 360, defaultHeight: 480, margin: 16 },
    defaultGeometry: (vp) => ({ x: Math.max(16, (vp?.width || 1280) - 376), y: 16, width: 360, height: 480 }),
    clampGeometry: (r) => ({ x: r?.x || 16, y: r?.y || 16, width: r?.width || 360, height: r?.height || 480 }),
    moveGeometry: (r, d) => ({ x: (r?.x || 16) + (d?.dx || 0), y: (r?.y || 16) + (d?.dy || 0), width: r?.width || 360, height: r?.height || 480 }),
    resizeGeometry: (r, d) => ({ x: r?.x || 16, y: r?.y || 16, width: (r?.width || 360) + (d?.dw || 0), height: (r?.height || 480) + (d?.dh || 0) }),
    isInspectorElement: (node, host) => {
      if (!node || typeof node !== 'object') return false;
      if (host && node === host) return true;
      if (node.id === 'ep-floating-inspector-host') return true;
      if (typeof node.getRootNode === 'function') {
        const root = node.getRootNode();
        if (root && root.host && (root.host === host || root.host.id === 'ep-floating-inspector-host')) return true;
      }
      return false;
    }
  };

  function getFloatingInspectorHelper() {
    if (typeof globalThis !== 'undefined' && globalThis.FloatingInspector) {
      return globalThis.FloatingInspector;
    }
    if (typeof window !== 'undefined' && window.FloatingInspector) {
      return window.FloatingInspector;
    }
    try {
      if (typeof require === 'function') {
        return require('./lib/floating-inspector.js');
      }
    } catch (_) {}
    return FALLBACK_FLOATING_INSPECTOR;
  }

  function registerInspectorTeardown(fn) {
    if (typeof fn === 'function') {
      inspectorTeardownRegistry.add(fn);
    }
  }

  function unregisterInspectorTeardown(fn) {
    if (typeof fn === 'function') {
      inspectorTeardownRegistry.delete(fn);
    }
  }

  // ─── Floating Inspector Shell & Safe Rendering (Task 4) ───────────────────

  const FLOATING_INSPECTOR_CSS = `
:host {
  all: initial;
  position: fixed;
  z-index: 2147483647;
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'SF Pro Text', 'Segoe UI', Roboto, sans-serif;
  font-size: 12px;
  line-height: 1.4;
  color: var(--ep-fg, #09090b);
  pointer-events: auto;
  --ep-bg: #ffffff;
  --ep-fg: #09090b;
  --ep-muted: #f4f4f5;
  --ep-muted-fg: #71717a;
  --ep-border: #e4e4e7;
  --ep-card: #ffffff;
  --ep-primary: #0284c7;
  --ep-primary-hover: #0369a1;
  --ep-primary-fg: #ffffff;
  --ep-primary-subtle: #f0f9ff;
  --ep-primary-border: #bae6fd;
  --ep-destructive: #ef4444;
  --ep-destructive-fg: #ffffff;
  --ep-warning: #f59e0b;
  --ep-radius-sm: 4px;
  --ep-radius-md: 6px;
  --ep-radius-lg: 10px;
  --ep-font-mono: ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace;
  --ep-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.15), 0 2px 6px -1px rgba(0, 0, 0, 0.1);

  /* Box model tints */
  --ep-bm-margin-bg: rgba(245, 158, 11, 0.08);
  --ep-bm-margin-border: rgba(245, 158, 11, 0.5);
  --ep-bm-margin-label: #b45309;
  --ep-bm-border-bg: rgba(234, 179, 8, 0.08);
  --ep-bm-border-border: rgba(234, 179, 8, 0.5);
  --ep-bm-border-label: #a16207;
  --ep-bm-padding-bg: rgba(16, 185, 129, 0.08);
  --ep-bm-padding-border: rgba(16, 185, 129, 0.5);
  --ep-bm-padding-label: #047857;
  --ep-bm-content-bg: rgba(2, 132, 199, 0.1);
  --ep-bm-content-border: rgba(2, 132, 199, 0.6);
  --ep-bm-content-label: #0369a1;
}

@media (prefers-color-scheme: dark) {
  :host {
    --ep-bg: #0e0e11;
    --ep-fg: #f4f4f5;
    --ep-muted: #18181c;
    --ep-muted-fg: #a1a1aa;
    --ep-border: #27272a;
    --ep-card: #131317;
    --ep-primary: #38bdf8;
    --ep-primary-hover: #7dd3fc;
    --ep-primary-fg: #09090b;
    --ep-primary-subtle: rgba(56, 189, 248, 0.12);
    --ep-primary-border: rgba(56, 189, 248, 0.28);
    --ep-destructive: #f87171;
    --ep-destructive-fg: #ffffff;
    --ep-warning: #fbbf24;
    --ep-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.5), 0 2px 8px 0 rgba(0, 0, 0, 0.35);

    --ep-bm-margin-bg: rgba(245, 158, 11, 0.14);
    --ep-bm-margin-border: rgba(245, 158, 11, 0.6);
    --ep-bm-margin-label: #fbbf24;
    --ep-bm-border-bg: rgba(234, 179, 8, 0.14);
    --ep-bm-border-border: rgba(234, 179, 8, 0.6);
    --ep-bm-border-label: #fde047;
    --ep-bm-padding-bg: rgba(16, 185, 129, 0.14);
    --ep-bm-padding-border: rgba(16, 185, 129, 0.6);
    --ep-bm-padding-label: #34d399;
    --ep-bm-content-bg: rgba(56, 189, 248, 0.16);
    --ep-bm-content-border: rgba(56, 189, 248, 0.7);
    --ep-bm-content-label: #7dd3fc;
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}

*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

button {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: inherit;
  font-size: inherit;
  user-select: none;
}

button:focus-visible, [tabindex]:focus-visible {
  outline: 2px solid var(--ep-primary);
  outline-offset: 1px;
}

.ep-floating-panel {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--ep-bg);
  color: var(--ep-fg);
  border: 1px solid var(--ep-border);
  border-radius: var(--ep-radius-lg);
  box-shadow: var(--ep-shadow);
  overflow: hidden;
  position: relative;
  user-select: none;
}

.ep-inspector-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--ep-muted);
  border-bottom: 1px solid var(--ep-border);
  cursor: grab;
  flex-shrink: 0;
  gap: 8px;
}

.ep-inspector-header.is-dragging {
  cursor: grabbing;
}

.ep-header-title-group {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  font-size: 11.5px;
  min-width: 0;
  flex: 1;
}

.ep-header-icon {
  font-size: 13px;
  line-height: 1;
  flex-shrink: 0;
}

.ep-header-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep-header-badge {
  font-size: 9.5px;
  font-family: var(--ep-font-mono);
  padding: 1px 6px;
  border-radius: 9999px;
  background: var(--ep-primary-subtle);
  color: var(--ep-primary);
  border: 1px solid var(--ep-primary-border);
  font-weight: 600;
  flex-shrink: 0;
}

.ep-header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.ep-btn-icon {
  width: 22px;
  height: 22px;
  border-radius: var(--ep-radius-sm);
  color: var(--ep-muted-fg);
  transition: background 0.12s, color 0.12s;
  font-size: 12px;
}

.ep-btn-icon:hover {
  background: var(--ep-border);
  color: var(--ep-fg);
}

.ep-btn-icon.is-pinned, .ep-btn-icon[aria-pressed="true"] {
  background: var(--ep-primary-subtle);
  color: var(--ep-primary);
  border: 1px solid var(--ep-primary-border);
}

.ep-selector-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--ep-card);
  border-bottom: 1px solid var(--ep-border);
  gap: 8px;
  flex-shrink: 0;
  min-height: 28px;
}

.ep-selector-text {
  font-family: var(--ep-font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--ep-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  user-select: text;
}

.ep-dimensions-badge {
  font-family: var(--ep-font-mono);
  font-size: 10px;
  color: var(--ep-muted-fg);
  background: var(--ep-muted);
  padding: 1px 6px;
  border-radius: var(--ep-radius-sm);
  border: 1px solid var(--ep-border);
  white-space: nowrap;
  flex-shrink: 0;
}

.ep-tabs-bar {
  display: flex;
  align-items: center;
  background: var(--ep-muted);
  border-bottom: 1px solid var(--ep-border);
  padding: 0 4px;
  gap: 2px;
  flex-shrink: 0;
}

.ep-tab-btn {
  padding: 6px 12px;
  font-size: 11px;
  font-weight: 500;
  color: var(--ep-muted-fg);
  border-bottom: 2px solid transparent;
  cursor: pointer;
  transition: color 0.1s, border-color 0.1s, background 0.1s;
  border-radius: var(--ep-radius-sm) var(--ep-radius-sm) 0 0;
}

.ep-tab-btn:hover {
  color: var(--ep-fg);
}

.ep-tab-btn[aria-selected="true"] {
  color: var(--ep-primary);
  border-bottom-color: var(--ep-primary);
  background: var(--ep-card);
  font-weight: 600;
}

.ep-body-container {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  position: relative;
  display: flex;
  flex-direction: column;
  background: var(--ep-card);
}

.ep-tab-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}

.ep-onboarding-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  text-align: center;
  gap: 8px;
  margin: auto;
}

.ep-onboarding-icon {
  font-size: 24px;
  margin-bottom: 4px;
}

.ep-onboarding-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ep-fg);
}

.ep-onboarding-desc {
  font-size: 11px;
  color: var(--ep-muted-fg);
  line-height: 1.45;
  max-width: 280px;
}

.ep-onboarding-hints {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
  font-size: 10px;
  color: var(--ep-muted-fg);
}

.ep-resize-handle {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 14px;
  height: 14px;
  cursor: se-resize;
  user-select: none;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 2px;
  z-index: 10;
}

.ep-placeholder-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px 16px;
  text-align: center;
  gap: 8px;
  margin: auto;
}

.ep-placeholder-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ep-fg);
}

.ep-placeholder-desc {
  font-size: 11px;
  color: var(--ep-muted-fg);
  line-height: 1.4;
  max-width: 260px;
}

.ep-selection-container {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  width: 100%;
}

.ep-breadcrumbs-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--ep-muted);
  border: 1px solid var(--ep-border);
  border-radius: var(--ep-radius-md);
  padding: 7px 8px;
}

.ep-breadcrumbs-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ep-breadcrumbs-trail {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 80px;
  overflow-y: auto;
  flex: 1;
}

.ep-crumb-chip {
  padding: 2px 7px;
  border-radius: var(--ep-radius-sm);
  border: 1px solid var(--ep-border);
  background: var(--ep-card);
  color: var(--ep-fg);
  font-family: var(--ep-font-mono);
  font-size: 10px;
  line-height: 1.3;
  cursor: pointer;
  transition: background 0.12s, border-color 0.12s;
}

.ep-crumb-chip:hover {
  border-color: var(--ep-primary);
  color: var(--ep-primary);
}

.ep-crumb-chip.active {
  background: var(--ep-primary-subtle);
  border-color: var(--ep-primary-border);
  color: var(--ep-primary);
  font-weight: 600;
}

.ep-crumb-sep {
  color: var(--ep-muted-fg);
  font-size: 10px;
  user-select: none;
}

.ep-breadcrumb-nav {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.ep-nav-btn {
  padding: 3px 7px;
  border-radius: var(--ep-radius-sm);
  border: 1px solid var(--ep-border);
  background: var(--ep-card);
  color: var(--ep-fg);
  font-size: 10px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.ep-nav-btn:hover:not(:disabled) {
  background: var(--ep-muted);
  border-color: var(--ep-primary);
  color: var(--ep-primary);
}

.ep-nav-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ep-box-model-card {
  background: var(--ep-muted);
  border: 1px solid var(--ep-border);
  border-radius: var(--ep-radius-md);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ep-box-model-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10px;
  font-weight: 600;
  color: var(--ep-muted-fg);
  text-transform: uppercase;
  letter-spacing: 0.3px;
}

.ep-box-sizing-badge {
  font-family: var(--ep-font-mono);
  font-size: 9px;
  text-transform: none;
  color: var(--ep-muted-fg);
  background: var(--ep-card);
  padding: 1px 5px;
  border-radius: var(--ep-radius-sm);
  border: 1px solid var(--ep-border);
}

.ep-box-model-diagram {
  width: 100%;
  box-sizing: border-box;
  font-family: var(--ep-font-mono);
  font-size: 9.5px;
  user-select: text;
}

.ep-bm-box {
  position: relative;
  box-sizing: border-box;
  border-radius: var(--ep-radius-sm);
  transition: all 0.15s ease;
}

.ep-bm-margin {
  background: var(--ep-bm-margin-bg);
  border: 1px dashed var(--ep-bm-margin-border);
  padding: 15px 20px;
}

.ep-bm-border {
  background: var(--ep-bm-border-bg);
  border: 1px solid var(--ep-bm-border-border);
  padding: 15px 20px;
}

.ep-bm-padding {
  background: var(--ep-bm-padding-bg);
  border: 1px dashed var(--ep-bm-padding-border);
  padding: 14px 18px;
}

.ep-bm-content {
  background: var(--ep-bm-content-bg);
  border: 1px solid var(--ep-bm-content-border);
  min-height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 3px 6px;
  border-radius: 3px;
}

.ep-bm-label {
  position: absolute;
  top: 2px;
  left: 4px;
  font-size: 8px;
  font-weight: 600;
  font-family: inherit;
  text-transform: lowercase;
  pointer-events: none;
}

.ep-bm-label-margin { color: var(--ep-bm-margin-label); }
.ep-bm-label-border { color: var(--ep-bm-border-label); }
.ep-bm-label-padding { color: var(--ep-bm-padding-label); }

.ep-bm-val {
  position: absolute;
  font-size: 9px;
  color: var(--ep-fg);
  font-weight: 500;
  white-space: nowrap;
}

.ep-bm-top {
  top: 1px;
  left: 50%;
  transform: translateX(-50%);
}

.ep-bm-bottom {
  bottom: 1px;
  left: 50%;
  transform: translateX(-50%);
}

.ep-bm-left {
  left: 3px;
  top: 50%;
  transform: translateY(-50%);
}

.ep-bm-right {
  right: 3px;
  top: 50%;
  transform: translateY(-50%);
}

.ep-bm-center {
  font-weight: 600;
  color: var(--ep-bm-content-label);
  font-size: 9.5px;
  white-space: nowrap;
}

.ep-metrics-group-label {
  font-size: 10px;
  font-weight: 600;
  color: var(--ep-muted-fg);
  text-transform: uppercase;
  letter-spacing: 0.4px;
  margin-top: 2px;
}

.ep-style-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.ep-style-cell {
  background: var(--ep-muted);
  border: 1px solid var(--ep-border);
  border-radius: var(--ep-radius-sm);
  padding: 5px 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ep-style-cell.full-span {
  grid-column: 1 / -1;
}

.ep-style-label {
  font-size: 9px;
  color: var(--ep-muted-fg);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.2px;
}

.ep-style-val {
  font-size: 10.5px;
  font-family: var(--ep-font-mono);
  color: var(--ep-fg);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 5px;
}

.ep-color-swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  border: 1px solid var(--ep-border);
  flex-shrink: 0;
  display: inline-block;
}

/* ─── Floating Inspector Tokens View (Task 6) ─── */
.ep-tokens-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
}

.ep-tokens-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--ep-muted);
  border-bottom: 1px solid var(--ep-border);
  gap: 8px;
  flex-shrink: 0;
}

.ep-tokens-stats-badge {
  font-family: var(--ep-font-mono);
  font-size: 9.5px;
  color: var(--ep-primary);
  background: var(--ep-primary-subtle);
  border: 1px solid var(--ep-primary-border);
  padding: 1px 6px;
  border-radius: 9999px;
  font-weight: 600;
  flex-shrink: 0;
}

.ep-tokens-content {
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}

.ep-tokens-export-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--ep-border);
  background: var(--ep-card);
  flex-shrink: 0;
}

.ep-tokens-format-select-wrapper {
  flex: 1 1 140px;
  min-width: 0;
}

.ep-tokens-select {
  width: 100%;
  padding: 4px 6px;
  border-radius: var(--ep-radius-sm);
  border: 1px solid var(--ep-border);
  background: var(--ep-bg);
  color: var(--ep-fg);
  font-size: 11px;
  font-family: inherit;
  font-weight: 500;
  cursor: pointer;
  outline: none;
}

.ep-tokens-select:focus-visible {
  border-color: var(--ep-primary);
  outline: 2px solid var(--ep-primary);
  outline-offset: 1px;
}

.ep-tokens-btn-group {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.ep-btn-token-action {
  padding: 4px 8px;
  border-radius: var(--ep-radius-sm);
  border: 1px solid var(--ep-border);
  background: var(--ep-muted);
  color: var(--ep-fg);
  font-size: 10.5px;
  font-weight: 500;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  transition: all 0.12s ease;
  font-family: inherit;
  white-space: nowrap;
}

.ep-btn-token-action:hover {
  background: var(--ep-primary-subtle);
  border-color: var(--ep-primary-border);
  color: var(--ep-primary);
}

.ep-tokens-filter-row {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  padding: 6px 10px 4px 10px;
  scrollbar-width: none;
  flex-shrink: 0;
}

.ep-tokens-filter-row::-webkit-scrollbar {
  display: none;
}

.token-filter-btn {
  padding: 2px 7px;
  border-radius: 9999px;
  border: 1px solid var(--ep-border);
  background: var(--ep-card);
  color: var(--ep-muted-fg);
  font-size: 10px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.12s ease;
  font-family: inherit;
}

.token-filter-btn:hover {
  border-color: var(--ep-primary);
  color: var(--ep-primary);
}

.token-filter-btn.active {
  background: var(--ep-primary);
  border-color: var(--ep-primary);
  color: var(--ep-primary-fg);
  font-weight: 600;
}

.ep-tokens-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 10px 10px 10px;
  overflow-y: auto;
  flex: 1;
}

.ep-token-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px;
  border: 1px solid var(--ep-border);
  border-radius: var(--ep-radius-sm);
  background: var(--ep-muted);
  gap: 8px;
  transition: border-color 0.12s ease;
}

.ep-token-item:hover {
  border-color: var(--ep-primary-border);
}

.ep-token-item-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
}

.ep-token-indicator {
  width: 16px;
  height: 16px;
  border-radius: 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 700;
  font-family: var(--ep-font-mono);
  flex-shrink: 0;
  background: var(--ep-card);
  border: 1px solid var(--ep-border);
  color: var(--ep-muted-fg);
}

.ep-token-swatch {
  border: 1px solid rgba(0, 0, 0, 0.25);
}

.ep-token-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.ep-token-name {
  font-family: var(--ep-font-mono);
  font-size: 10px;
  font-weight: 600;
  color: var(--ep-fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep-token-val {
  font-family: var(--ep-font-mono);
  font-size: 9.5px;
  color: var(--ep-muted-fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep-token-source {
  font-family: var(--ep-font-mono);
  font-size: 8.5px;
  color: var(--ep-muted-fg);
  opacity: 0.8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep-token-item-right {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.ep-token-count-badge {
  font-size: 9px;
  font-family: var(--ep-font-mono);
  padding: 1px 5px;
  border-radius: 9999px;
  background: var(--ep-card);
  color: var(--ep-muted-fg);
  border: 1px solid var(--ep-border);
}

.ep-btn-token-copy-mini {
  background: transparent;
  border: 1px solid transparent;
  border-radius: 3px;
  padding: 2px 4px;
  font-size: 10px;
  cursor: pointer;
  color: var(--ep-muted-fg);
  transition: all 0.12s ease;
  line-height: 1;
}

.ep-btn-token-copy-mini:hover {
  background: var(--ep-card);
  border-color: var(--ep-border);
  color: var(--ep-primary);
}

.ep-btn-token-copy-mini.copied {
  color: #10b981;
  font-weight: bold;
}

.ep-tokens-truncated-notice {
  font-size: 10px;
  color: var(--ep-muted-fg);
  text-align: center;
  padding: 4px;
  border-top: 1px dashed var(--ep-border);
  margin: 0 10px 6px 10px;
}

.ep-tokens-state {
  padding: 24px 14px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: var(--ep-muted-fg);
  font-size: 11px;
  margin: auto;
}

.ep-tokens-state-title {
  font-weight: 600;
  color: var(--ep-fg);
  font-size: 12px;
}

.ep-tokens-state-desc {
  font-size: 10.5px;
  line-height: 1.4;
  max-width: 260px;
}

.ep-status-text {
  font-size: 10px;
  color: var(--ep-muted-fg);
  padding: 2px 10px 4px 10px;
  min-height: 16px;
}

/* ─── Floating Inspector Export View (Task 6) ─── */
.ep-export-container {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  width: 100%;
}

.ep-export-status {
  font-size: 11px;
  font-weight: 500;
  padding: 6px 8px;
  border-radius: var(--ep-radius-sm);
  background: var(--ep-muted);
  border: 1px solid var(--ep-border);
  color: var(--ep-fg);
  display: flex;
  align-items: center;
  gap: 6px;
}

.ep-export-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.ep-btn-export {
  padding: 7px 8px;
  min-height: 34px;
  background: var(--ep-muted);
  border: 1px solid var(--ep-border);
  border-radius: var(--ep-radius-md);
  color: var(--ep-fg);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: all 0.12s ease;
  font-family: inherit;
}

.ep-btn-export:hover {
  background: var(--ep-primary-subtle);
  border-color: var(--ep-primary-border);
  color: var(--ep-primary);
}

.ep-btn-export.zip-action {
  grid-column: span 2;
  justify-content: center;
  background: var(--ep-primary);
  border-color: var(--ep-primary);
  color: var(--ep-primary-fg);
  font-weight: 600;
}

.ep-btn-export.zip-action:hover {
  filter: brightness(1.1);
}

.ep-btn-export.flash-success {
  background: rgba(16, 185, 129, 0.15) !important;
  border-color: rgba(16, 185, 129, 0.5) !important;
  color: #10b981 !important;
}

.ep-btn-export.flash-error {
  background: rgba(239, 68, 68, 0.15) !important;
  border-color: rgba(239, 68, 68, 0.5) !important;
  color: #ef4444 !important;
}
`;

  function setSafeText(element, text) {
    if (!element) return;
    element.textContent = (text === null || text === undefined) ? '' : String(text);
  }

  function applyInspectorGeometry(geo) {
    if (!geo) return;
    currentInspectorGeometry = { ...geo };
    if (inspectorHost) {
      inspectorHost.style.position = 'fixed';
      inspectorHost.style.left = `${geo.x}px`;
      inspectorHost.style.top = `${geo.y}px`;
      inspectorHost.style.width = `${geo.width}px`;
      inspectorHost.style.height = `${geo.height}px`;
      inspectorHost.style.zIndex = '2147483647';
    }
  }

  function updateInspectorSummary(data = {}) {
    if (!inspectorElements) return;
    const hasSelection = Boolean(data && data.hasSelection);
    const selector = data && data.selector ? String(data.selector) : (hasSelection ? '' : 'No element selected');
    const dimensions = data && data.dimensions ? String(data.dimensions) : (hasSelection ? (
      (data.boxModel?.width && data.boxModel?.height)
        ? `${Math.round(data.boxModel.width)} × ${Math.round(data.boxModel.height)} px`
        : (data.styles?.width && data.styles?.height ? `${data.styles.width} × ${data.styles.height}` : '0 × 0 px')
    ) : '—');

    setSafeText(inspectorElements.selectorText, selector);
    setSafeText(inspectorElements.dimensionsBadge, dimensions);

    if (inspectorElements.onboarding) {
      inspectorElements.onboarding.style.display = hasSelection ? 'none' : 'flex';
    }
    if (inspectorElements.selectionArea) {
      inspectorElements.selectionArea.style.display = hasSelection ? 'flex' : 'none';
    }

    if (inspectorElements.exportActions?.statusText) {
      if (hasSelection) {
        setSafeText(inspectorElements.exportActions.statusText, `Ready to export: ${data.label || selector || 'selected element'}`);
      } else {
        setSafeText(inspectorElements.exportActions.statusText, 'Select an element to export or use Area Snip');
      }
    }

    if (!hasSelection) {
      if (inspectorElements.breadcrumbsTrail) {
        inspectorElements.breadcrumbsTrail.textContent = '';
      }
      if (inspectorElements.btnNavParent) {
        inspectorElements.btnNavParent.disabled = true;
        inspectorElements.btnNavParent.setAttribute('disabled', '');
      }
      if (inspectorElements.btnNavChild) {
        inspectorElements.btnNavChild.disabled = true;
        inspectorElements.btnNavChild.setAttribute('disabled', '');
      }
      return;
    }

    // Render breadcrumbs
    if (inspectorElements.breadcrumbsTrail) {
      inspectorElements.breadcrumbsTrail.textContent = '';
      const crumbs = Array.isArray(data.breadcrumbs) ? data.breadcrumbs : [];
      const doc = inspectorElements.breadcrumbsTrail.ownerDocument || (typeof document !== 'undefined' ? document : null);
      if (doc && typeof doc.createElement === 'function') {
        crumbs.forEach((crumb, idx) => {
          const btn = doc.createElement('button');
          btn.type = 'button';
          btn.className = `ep-crumb-chip ${crumb.isCurrent ? 'active' : ''}`;
          const crumbIndex = crumb.index !== undefined ? crumb.index : idx;
          btn.setAttribute('data-crumb-index', String(crumbIndex));
          btn.setAttribute('aria-label', `Select ${crumb.label || 'element'}`);
          btn.title = crumb.label || '';
          setSafeText(btn, crumb.label || '');

          btn.addEventListener('click', (ev) => {
            if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
            selectBreadcrumb(crumbIndex);
          });

          inspectorElements.breadcrumbsTrail.appendChild(btn);

          if (idx < crumbs.length - 1) {
            const sep = doc.createElement('span');
            sep.className = 'ep-crumb-sep';
            sep.textContent = '›';
            inspectorElements.breadcrumbsTrail.appendChild(sep);
          }
        });
      }
    }

    // Update Nav buttons
    if (inspectorElements.btnNavParent) {
      const hasParent = Boolean(data.hasParent);
      inspectorElements.btnNavParent.disabled = !hasParent;
      if (!hasParent) {
        inspectorElements.btnNavParent.setAttribute('disabled', '');
      } else {
        inspectorElements.btnNavParent.removeAttribute('disabled');
      }
    }

    if (inspectorElements.btnNavChild) {
      const hasChildren = Boolean(data.hasChildren);
      inspectorElements.btnNavChild.disabled = !hasChildren;
      if (!hasChildren) {
        inspectorElements.btnNavChild.setAttribute('disabled', '');
      } else {
        inspectorElements.btnNavChild.removeAttribute('disabled');
      }
    }

    // Render Box Model
    if (inspectorElements.boxModel) {
      const bm = data.boxModel || {};
      const mar = bm.margin || {};
      const bor = bm.border || {};
      const pad = bm.padding || {};
      const cnt = bm.content || {};

      function parseVal(v, raw) {
        if (v !== undefined && v !== null && !isNaN(v)) return String(v);
        if (raw) {
          const num = parseFloat(raw);
          return !isNaN(num) ? String(num) : '0';
        }
        return '0';
      }

      setSafeText(inspectorElements.boxModel.boxSizingBadge, bm.boxSizing || 'border-box');

      setSafeText(inspectorElements.boxModel.margin?.top, parseVal(mar.top, mar.rawTop));
      setSafeText(inspectorElements.boxModel.margin?.right, parseVal(mar.right, mar.rawRight));
      setSafeText(inspectorElements.boxModel.margin?.bottom, parseVal(mar.bottom, mar.rawBottom));
      setSafeText(inspectorElements.boxModel.margin?.left, parseVal(mar.left, mar.rawLeft));

      setSafeText(inspectorElements.boxModel.border?.top, parseVal(bor.top, bor.rawTop));
      setSafeText(inspectorElements.boxModel.border?.right, parseVal(bor.right, bor.rawRight));
      setSafeText(inspectorElements.boxModel.border?.bottom, parseVal(bor.bottom, bor.rawBottom));
      setSafeText(inspectorElements.boxModel.border?.left, parseVal(bor.left, bor.rawLeft));

      setSafeText(inspectorElements.boxModel.padding?.top, parseVal(pad.top, pad.rawTop));
      setSafeText(inspectorElements.boxModel.padding?.right, parseVal(pad.right, pad.rawRight));
      setSafeText(inspectorElements.boxModel.padding?.bottom, parseVal(pad.bottom, pad.rawBottom));
      setSafeText(inspectorElements.boxModel.padding?.left, parseVal(pad.left, pad.rawLeft));

      const cw = cnt.width !== undefined ? cnt.width : (data.styles?.width || 0);
      const ch = cnt.height !== undefined ? cnt.height : (data.styles?.height || 0);
      setSafeText(inspectorElements.boxModel.contentDim, `${cw} × ${ch}`);
    }

    // Render Styles Readouts
    if (inspectorElements.stylesReadouts) {
      const st = data.styles || {};
      setSafeText(inspectorElements.stylesReadouts.dimensions, `${st.width || 0} × ${st.height || 0} px`);
      setSafeText(inspectorElements.stylesReadouts.layout, `${st.display || 'block'} (${st.position || 'static'})`);
      setSafeText(inspectorElements.stylesReadouts.padding, st.padding || '0px');
      setSafeText(inspectorElements.stylesReadouts.margin, st.margin || '0px');
      setSafeText(inspectorElements.stylesReadouts.border, `${st.border || 'none'} (${st.borderRadius || '0px'})`);
      setSafeText(inspectorElements.stylesReadouts.font, `${st.primaryFont || 'System'} (${st.fontSize || '16px'} / ${st.fontWeight || '400'})`);

      const textColor = st.textColorHex || '#000000';
      setSafeText(inspectorElements.stylesReadouts.textColor, textColor);
      if (inspectorElements.stylesReadouts.textColorSwatch?.style) {
        inspectorElements.stylesReadouts.textColorSwatch.style.backgroundColor = textColor;
      }

      const bgColor = st.bgHex || '#ffffff';
      setSafeText(inspectorElements.stylesReadouts.bgColor, bgColor);
      if (inspectorElements.stylesReadouts.bgColorSwatch?.style) {
        inspectorElements.stylesReadouts.bgColorSwatch.style.backgroundColor = bgColor;
      }
    }
  }

  function switchInspectorTab(tabId) {
    if (!inspectorElements || !inspectorElements.tabs) return;
    const tabNames = ['inspect', 'tokens', 'export'];
    if (!tabNames.includes(tabId)) return;
    activeInspectorTab = tabId;

    for (const name of tabNames) {
      const tabBtn = inspectorElements.tabs[name];
      const tabPanel = inspectorElements.tabPanels[name];
      const isSelected = name === tabId;
      if (tabBtn) {
        tabBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        tabBtn.setAttribute('tabindex', isSelected ? '0' : '-1');
        if (typeof tabBtn.tabIndex === 'number') {
          tabBtn.tabIndex = isSelected ? 0 : -1;
        }
        if (typeof tabBtn.classList?.toggle === 'function') {
          tabBtn.classList.toggle('active', isSelected);
        }
      }
      if (tabPanel) {
        tabPanel.style.display = isSelected ? 'flex' : 'none';
        tabPanel.setAttribute('aria-hidden', isSelected ? 'false' : 'true');
      }
    }

    if (tabId === 'tokens' && inspectorTokensState === null) {
      const doc = inspectorHost?.ownerDocument || (typeof document !== 'undefined' ? document : null);
      scanPageDesignTokens(doc);
    }
  }

  function buildInspectorShell(doc, shadowRoot, host, options = {}) {
    if (!doc || !shadowRoot) return null;

    const fi = getFloatingInspectorHelper();
    const limits = options.limits || fi.DEFAULT_LIMITS;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const vp = {
      width: win?.innerWidth || 1280,
      height: win?.innerHeight || 800
    };
    const initialGeo = fi.defaultGeometry(vp, limits);

    // Style element
    const styleEl = doc.createElement('style');
    styleEl.textContent = FLOATING_INSPECTOR_CSS;
    shadowRoot.appendChild(styleEl);

    // Guarded matchMedia check
    if (win && typeof win.matchMedia === 'function') {
      try {
        const darkMql = win.matchMedia('(prefers-color-scheme: dark)');
        if (darkMql && typeof darkMql.addEventListener === 'function') {
          const onSchemeChange = () => {};
          darkMql.addEventListener('change', onSchemeChange);
          registerInspectorTeardown(() => {
            try {
              darkMql.removeEventListener('change', onSchemeChange);
            } catch (_) {}
          });
        }
      } catch (_) {}
    }

    // Panel root container
    const panel = doc.createElement('div');
    panel.className = 'ep-floating-panel';
    panel.setAttribute('data-ep-panel', 'true');
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Floating Inspector Panel');
    shadowRoot.appendChild(panel);

    // Draggable Header
    const header = doc.createElement('div');
    header.className = 'ep-inspector-header';
    header.setAttribute('role', 'region');
    header.setAttribute('aria-label', 'Inspector Header');

    const titleGroup = doc.createElement('div');
    titleGroup.className = 'ep-header-title-group';

    const headerIcon = doc.createElement('span');
    headerIcon.className = 'ep-header-icon';
    headerIcon.textContent = '🎯';

    const headerTitle = doc.createElement('span');
    headerTitle.className = 'ep-header-title';
    headerTitle.textContent = 'Element Inspector';

    const headerBadge = doc.createElement('span');
    headerBadge.className = 'ep-header-badge';
    headerBadge.textContent = 'Active';

    titleGroup.appendChild(headerIcon);
    titleGroup.appendChild(headerTitle);
    titleGroup.appendChild(headerBadge);
    header.appendChild(titleGroup);

    const headerActions = doc.createElement('div');
    headerActions.className = 'ep-header-actions';

    const pinBtn = doc.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'ep-btn-icon';
    pinBtn.setAttribute('aria-label', 'Pin inspector');
    pinBtn.setAttribute('aria-pressed', isInspectorPinned ? 'true' : 'false');
    pinBtn.textContent = '📌';

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ep-btn-icon';
    closeBtn.setAttribute('aria-label', 'Close inspector');
    closeBtn.textContent = '✕';

    headerActions.appendChild(pinBtn);
    headerActions.appendChild(closeBtn);
    header.appendChild(headerActions);
    panel.appendChild(header);

    // Selector & Dimensions Bar
    const selectorBar = doc.createElement('div');
    selectorBar.className = 'ep-selector-bar';

    const selectorText = doc.createElement('span');
    selectorText.className = 'ep-selector-text';
    selectorText.textContent = 'No element selected';

    const dimensionsBadge = doc.createElement('span');
    dimensionsBadge.className = 'ep-dimensions-badge';
    dimensionsBadge.textContent = '—';

    selectorBar.appendChild(selectorText);
    selectorBar.appendChild(dimensionsBadge);
    panel.appendChild(selectorBar);

    // Tabs Bar
    const tabList = doc.createElement('div');
    tabList.className = 'ep-tabs-bar';
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', 'Inspector views');

    const inspectTab = doc.createElement('button');
    inspectTab.type = 'button';
    inspectTab.id = 'ep-tab-inspect';
    inspectTab.className = 'ep-tab-btn active';
    inspectTab.setAttribute('role', 'tab');
    inspectTab.setAttribute('aria-selected', 'true');
    inspectTab.setAttribute('tabindex', '0');
    if (typeof inspectTab.tabIndex === 'number') inspectTab.tabIndex = 0;
    inspectTab.setAttribute('aria-controls', 'ep-panel-inspect');
    inspectTab.textContent = 'Inspect';

    const tokensTab = doc.createElement('button');
    tokensTab.type = 'button';
    tokensTab.id = 'ep-tab-tokens';
    tokensTab.className = 'ep-tab-btn';
    tokensTab.setAttribute('role', 'tab');
    tokensTab.setAttribute('aria-selected', 'false');
    tokensTab.setAttribute('tabindex', '-1');
    if (typeof tokensTab.tabIndex === 'number') tokensTab.tabIndex = -1;
    tokensTab.setAttribute('aria-controls', 'ep-panel-tokens');
    tokensTab.textContent = 'Tokens';

    const exportTab = doc.createElement('button');
    exportTab.type = 'button';
    exportTab.id = 'ep-tab-export';
    exportTab.className = 'ep-tab-btn';
    exportTab.setAttribute('role', 'tab');
    exportTab.setAttribute('aria-selected', 'false');
    exportTab.setAttribute('tabindex', '-1');
    if (typeof exportTab.tabIndex === 'number') exportTab.tabIndex = -1;
    exportTab.setAttribute('aria-controls', 'ep-panel-export');
    exportTab.textContent = 'Export';

    tabList.appendChild(inspectTab);
    tabList.appendChild(tokensTab);
    tabList.appendChild(exportTab);
    panel.appendChild(tabList);

    // Body scroll container
    const scrollContainer = doc.createElement('div');
    scrollContainer.className = 'ep-body-container';

    // 1. Inspect Tabpanel
    const inspectPanel = doc.createElement('div');
    inspectPanel.id = 'ep-panel-inspect';
    inspectPanel.className = 'ep-tab-panel';
    inspectPanel.setAttribute('role', 'tabpanel');
    inspectPanel.setAttribute('aria-labelledby', 'ep-tab-inspect');
    inspectPanel.setAttribute('tabindex', '0');

    // Onboarding card
    const onboarding = doc.createElement('div');
    onboarding.className = 'ep-onboarding-card';

    const onboardingIcon = doc.createElement('div');
    onboardingIcon.className = 'ep-onboarding-icon';
    onboardingIcon.textContent = '🎯';

    const onboardingTitle = doc.createElement('div');
    onboardingTitle.className = 'ep-onboarding-title';
    onboardingTitle.textContent = 'Element Inspector Ready';

    const onboardingDesc = doc.createElement('div');
    onboardingDesc.className = 'ep-onboarding-desc';
    onboardingDesc.textContent = 'Hover over page elements to highlight them. Click an element to pin and inspect computed styles, box model, and hierarchy.';

    const onboardingHints = doc.createElement('div');
    onboardingHints.className = 'ep-onboarding-hints';
    onboardingHints.textContent = 'Esc to cancel · Alt+↑/↓ to walk DOM';

    onboarding.appendChild(onboardingIcon);
    onboarding.appendChild(onboardingTitle);
    onboarding.appendChild(onboardingDesc);
    onboarding.appendChild(onboardingHints);
    inspectPanel.appendChild(onboarding);

    const selectionArea = doc.createElement('div');
    selectionArea.className = 'ep-selection-container';
    selectionArea.style.display = 'none';

    // 1. Breadcrumbs Bar & Nav
    const breadcrumbsCard = doc.createElement('div');
    breadcrumbsCard.className = 'ep-breadcrumbs-card';

    const breadcrumbsRow = doc.createElement('div');
    breadcrumbsRow.className = 'ep-breadcrumbs-row';

    const breadcrumbsTrail = doc.createElement('div');
    breadcrumbsTrail.className = 'ep-breadcrumbs-trail';

    const breadcrumbsNav = doc.createElement('div');
    breadcrumbsNav.className = 'ep-breadcrumb-nav';

    const btnNavParent = doc.createElement('button');
    btnNavParent.type = 'button';
    btnNavParent.className = 'ep-nav-btn';
    btnNavParent.textContent = '↑ Parent';
    btnNavParent.setAttribute('aria-label', 'Navigate to parent element');
    btnNavParent.title = 'Navigate to parent (Alt+↑)';
    btnNavParent.disabled = true;

    const btnNavChild = doc.createElement('button');
    btnNavChild.type = 'button';
    btnNavChild.className = 'ep-nav-btn';
    btnNavChild.textContent = '↓ Child';
    btnNavChild.setAttribute('aria-label', 'Navigate to first child element');
    btnNavChild.title = 'Navigate to child (Alt+↓)';
    btnNavChild.disabled = true;

    btnNavParent.addEventListener('click', (ev) => {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      if (!btnNavParent.disabled) navigateParent();
    });

    btnNavChild.addEventListener('click', (ev) => {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      if (!btnNavChild.disabled) navigateChild();
    });

    breadcrumbsNav.appendChild(btnNavParent);
    breadcrumbsNav.appendChild(btnNavChild);

    breadcrumbsRow.appendChild(breadcrumbsTrail);
    breadcrumbsRow.appendChild(breadcrumbsNav);
    breadcrumbsCard.appendChild(breadcrumbsRow);
    selectionArea.appendChild(breadcrumbsCard);

    // 2. Visual Box Model Diagram
    const boxModelCard = doc.createElement('div');
    boxModelCard.className = 'ep-box-model-card';

    const bmTitleRow = doc.createElement('div');
    bmTitleRow.className = 'ep-box-model-title-row';

    const bmTitle = doc.createElement('span');
    bmTitle.textContent = 'Box Model';

    const boxSizingBadge = doc.createElement('span');
    boxSizingBadge.className = 'ep-box-sizing-badge';
    boxSizingBadge.textContent = 'border-box';

    bmTitleRow.appendChild(bmTitle);
    bmTitleRow.appendChild(boxSizingBadge);
    boxModelCard.appendChild(bmTitleRow);

    const bmDiagram = doc.createElement('div');
    bmDiagram.className = 'ep-box-model-diagram';

    // Margin
    const bmMargin = doc.createElement('div');
    bmMargin.className = 'ep-bm-box ep-bm-margin';
    const bmLabelMargin = doc.createElement('span');
    bmLabelMargin.className = 'ep-bm-label ep-bm-label-margin';
    bmLabelMargin.textContent = 'margin';
    const bmMarginTop = doc.createElement('span');
    bmMarginTop.className = 'ep-bm-val ep-bm-top';
    bmMarginTop.textContent = '0';
    const bmMarginLeft = doc.createElement('span');
    bmMarginLeft.className = 'ep-bm-val ep-bm-left';
    bmMarginLeft.textContent = '0';
    const bmMarginRight = doc.createElement('span');
    bmMarginRight.className = 'ep-bm-val ep-bm-right';
    bmMarginRight.textContent = '0';
    const bmMarginBottom = doc.createElement('span');
    bmMarginBottom.className = 'ep-bm-val ep-bm-bottom';
    bmMarginBottom.textContent = '0';

    // Border
    const bmBorder = doc.createElement('div');
    bmBorder.className = 'ep-bm-box ep-bm-border';
    const bmLabelBorder = doc.createElement('span');
    bmLabelBorder.className = 'ep-bm-label ep-bm-label-border';
    bmLabelBorder.textContent = 'border';
    const bmBorderTop = doc.createElement('span');
    bmBorderTop.className = 'ep-bm-val ep-bm-top';
    bmBorderTop.textContent = '0';
    const bmBorderLeft = doc.createElement('span');
    bmBorderLeft.className = 'ep-bm-val ep-bm-left';
    bmBorderLeft.textContent = '0';
    const bmBorderRight = doc.createElement('span');
    bmBorderRight.className = 'ep-bm-val ep-bm-right';
    bmBorderRight.textContent = '0';
    const bmBorderBottom = doc.createElement('span');
    bmBorderBottom.className = 'ep-bm-val ep-bm-bottom';
    bmBorderBottom.textContent = '0';

    // Padding
    const bmPadding = doc.createElement('div');
    bmPadding.className = 'ep-bm-box ep-bm-padding';
    const bmLabelPadding = doc.createElement('span');
    bmLabelPadding.className = 'ep-bm-label ep-bm-label-padding';
    bmLabelPadding.textContent = 'padding';
    const bmPaddingTop = doc.createElement('span');
    bmPaddingTop.className = 'ep-bm-val ep-bm-top';
    bmPaddingTop.textContent = '0';
    const bmPaddingLeft = doc.createElement('span');
    bmPaddingLeft.className = 'ep-bm-val ep-bm-left';
    bmPaddingLeft.textContent = '0';
    const bmPaddingRight = doc.createElement('span');
    bmPaddingRight.className = 'ep-bm-val ep-bm-right';
    bmPaddingRight.textContent = '0';
    const bmPaddingBottom = doc.createElement('span');
    bmPaddingBottom.className = 'ep-bm-val ep-bm-bottom';
    bmPaddingBottom.textContent = '0';

    // Content
    const bmContent = doc.createElement('div');
    bmContent.className = 'ep-bm-box ep-bm-content';
    const bmContentDim = doc.createElement('span');
    bmContentDim.className = 'ep-bm-center';
    bmContentDim.textContent = '0 × 0';
    bmContent.appendChild(bmContentDim);

    // Assemble nested diagram
    bmPadding.appendChild(bmLabelPadding);
    bmPadding.appendChild(bmPaddingTop);
    bmPadding.appendChild(bmPaddingLeft);
    bmPadding.appendChild(bmContent);
    bmPadding.appendChild(bmPaddingRight);
    bmPadding.appendChild(bmPaddingBottom);

    bmBorder.appendChild(bmLabelBorder);
    bmBorder.appendChild(bmBorderTop);
    bmBorder.appendChild(bmBorderLeft);
    bmBorder.appendChild(bmPadding);
    bmBorder.appendChild(bmBorderRight);
    bmBorder.appendChild(bmBorderBottom);

    bmMargin.appendChild(bmLabelMargin);
    bmMargin.appendChild(bmMarginTop);
    bmMargin.appendChild(bmMarginLeft);
    bmMargin.appendChild(bmBorder);
    bmMargin.appendChild(bmMarginRight);
    bmMargin.appendChild(bmMarginBottom);

    bmDiagram.appendChild(bmMargin);
    boxModelCard.appendChild(bmDiagram);
    selectionArea.appendChild(boxModelCard);

    // 3. Layout & Dimensions
    const layoutGroupLabel = doc.createElement('span');
    layoutGroupLabel.className = 'ep-metrics-group-label';
    layoutGroupLabel.textContent = 'Layout & Dimensions';

    const layoutGrid = doc.createElement('div');
    layoutGrid.className = 'ep-style-grid';

    function createStyleCell(labelText, initialVal, isFull = false) {
      const cell = doc.createElement('div');
      cell.className = `ep-style-cell ${isFull ? 'full-span' : ''}`;
      const lbl = doc.createElement('span');
      lbl.className = 'ep-style-label';
      lbl.textContent = labelText;
      const val = doc.createElement('span');
      val.className = 'ep-style-val';
      val.textContent = initialVal;
      cell.appendChild(lbl);
      cell.appendChild(val);
      return { cell, val };
    }

    const { cell: cellDim, val: valDim } = createStyleCell('Dimensions', '0 × 0 px');
    const { cell: cellLayout, val: valLayout } = createStyleCell('Display & Position', 'block (static)');
    const { cell: cellPadding, val: valPadding } = createStyleCell('Padding', '0px');
    const { cell: cellMargin, val: valMargin } = createStyleCell('Margin', '0px');
    const { cell: cellBorder, val: valBorder } = createStyleCell('Border & Radius', 'none (0px)', true);

    layoutGrid.appendChild(cellDim);
    layoutGrid.appendChild(cellLayout);
    layoutGrid.appendChild(cellPadding);
    layoutGrid.appendChild(cellMargin);
    layoutGrid.appendChild(cellBorder);

    selectionArea.appendChild(layoutGroupLabel);
    selectionArea.appendChild(layoutGrid);

    // 4. Typography & Visuals
    const typoGroupLabel = doc.createElement('span');
    typoGroupLabel.className = 'ep-metrics-group-label';
    typoGroupLabel.textContent = 'Typography & Visuals';

    const typoGrid = doc.createElement('div');
    typoGrid.className = 'ep-style-grid';

    const { cell: cellFont, val: valFont } = createStyleCell('Font Family', 'System (16px / 400)', true);

    function createColorCell(labelText, initialColor) {
      const cell = doc.createElement('div');
      cell.className = 'ep-style-cell';
      const lbl = doc.createElement('span');
      lbl.className = 'ep-style-label';
      lbl.textContent = labelText;
      const val = doc.createElement('span');
      val.className = 'ep-style-val';
      const swatch = doc.createElement('span');
      swatch.className = 'ep-color-swatch';
      swatch.style.backgroundColor = initialColor;
      const txt = doc.createElement('span');
      txt.textContent = initialColor;
      val.appendChild(swatch);
      val.appendChild(txt);
      cell.appendChild(lbl);
      cell.appendChild(val);
      return { cell, swatch, txt };
    }

    const { cell: cellTextColor, swatch: swatchText, txt: txtTextColor } = createColorCell('Text Color', '#000000');
    const { cell: cellBgColor, swatch: swatchBg, txt: txtBgColor } = createColorCell('Background', '#ffffff');

    typoGrid.appendChild(cellFont);
    typoGrid.appendChild(cellTextColor);
    typoGrid.appendChild(cellBgColor);

    selectionArea.appendChild(typoGroupLabel);
    selectionArea.appendChild(typoGrid);

    inspectPanel.appendChild(selectionArea);
    scrollContainer.appendChild(inspectPanel);

    // 2. Tokens Tabpanel (Task 6)
    const tokensPanel = doc.createElement('div');
    tokensPanel.id = 'ep-panel-tokens';
    tokensPanel.className = 'ep-tab-panel';
    tokensPanel.setAttribute('role', 'tabpanel');
    tokensPanel.setAttribute('aria-labelledby', 'ep-tab-tokens');
    tokensPanel.setAttribute('tabindex', '0');
    tokensPanel.style.display = 'none';

    // Tokens Header Bar
    const tokensHeader = doc.createElement('div');
    tokensHeader.className = 'ep-tokens-header';

    const tokensTitleGroup = doc.createElement('div');
    tokensTitleGroup.className = 'ep-header-title-group';

    const tokensTitle = doc.createElement('span');
    tokensTitle.className = 'ep-header-title';
    tokensTitle.textContent = 'Design Tokens';

    const tokenStatsBadge = doc.createElement('span');
    tokenStatsBadge.id = 'tokenStatsBadge';
    tokenStatsBadge.className = 'ep-tokens-stats-badge';
    tokenStatsBadge.textContent = '0 tokens';

    tokensTitleGroup.appendChild(tokensTitle);
    tokensTitleGroup.appendChild(tokenStatsBadge);
    tokensHeader.appendChild(tokensTitleGroup);

    const btnRefreshTokens = doc.createElement('button');
    btnRefreshTokens.type = 'button';
    btnRefreshTokens.id = 'btnRefreshTokens';
    btnRefreshTokens.className = 'ep-nav-btn';
    btnRefreshTokens.title = 'Scan and refresh page tokens';
    btnRefreshTokens.setAttribute('title', 'Scan and refresh page tokens');
    btnRefreshTokens.setAttribute('aria-label', 'Scan page tokens');
    btnRefreshTokens.textContent = '↻ Scan';
    tokensHeader.appendChild(btnRefreshTokens);

    tokensPanel.appendChild(tokensHeader);

    // Tokens Export Controls Bar
    const tokensExportBar = doc.createElement('div');
    tokensExportBar.className = 'ep-tokens-export-bar';

    const formatSelectWrapper = doc.createElement('div');
    formatSelectWrapper.className = 'ep-tokens-format-select-wrapper';

    const tokenFormatSelect = doc.createElement('select');
    tokenFormatSelect.id = 'tokenFormatSelect';
    tokenFormatSelect.className = 'ep-tokens-select';
    tokenFormatSelect.setAttribute('aria-label', 'Format Ekspor Token');

    const tokenFormats = [
      { value: 'css', label: 'CSS Variables (.css)' },
      { value: 'tailwind', label: 'Tailwind Config (.js)' },
      { value: 'json', label: 'JSON Tokens (.json)' },
      { value: 'scss', label: 'SCSS Variables (.scss)' },
      { value: 'w3c', label: 'W3C Design Tokens (.json)' },
      { value: 'markdown', label: 'AI Markdown (.md)' }
    ];

    tokenFormats.forEach(fmt => {
      const opt = doc.createElement('option');
      opt.value = fmt.value;
      opt.setAttribute('value', fmt.value);
      opt.textContent = fmt.label;
      tokenFormatSelect.appendChild(opt);
    });

    formatSelectWrapper.appendChild(tokenFormatSelect);
    tokensExportBar.appendChild(formatSelectWrapper);

    const tokensBtnGroup = doc.createElement('div');
    tokensBtnGroup.className = 'ep-tokens-btn-group';

    const btnCopyTokens = doc.createElement('button');
    btnCopyTokens.type = 'button';
    btnCopyTokens.id = 'btnCopyTokens';
    btnCopyTokens.className = 'ep-btn-token-action';
    btnCopyTokens.title = 'Copy all tokens in selected format';
    btnCopyTokens.setAttribute('title', 'Copy all tokens in selected format');
    btnCopyTokens.setAttribute('aria-label', 'Copy tokens');

    const btnCopyTokensIcon = doc.createElement('span');
    btnCopyTokensIcon.textContent = '📋';
    const btnCopyTokensLabel = doc.createElement('span');
    btnCopyTokensLabel.id = 'btnCopyTokensLabel';
    btnCopyTokensLabel.textContent = 'Copy';

    btnCopyTokens.appendChild(btnCopyTokensIcon);
    btnCopyTokens.appendChild(btnCopyTokensLabel);
    tokensBtnGroup.appendChild(btnCopyTokens);

    const btnDownloadTokens = doc.createElement('button');
    btnDownloadTokens.type = 'button';
    btnDownloadTokens.id = 'btnDownloadTokens';
    btnDownloadTokens.className = 'ep-btn-token-action';
    btnDownloadTokens.title = 'Download design tokens file';
    btnDownloadTokens.setAttribute('title', 'Download design tokens file');
    btnDownloadTokens.setAttribute('aria-label', 'Download tokens file');
    btnDownloadTokens.textContent = '📥 Export';
    tokensBtnGroup.appendChild(btnDownloadTokens);

    tokensExportBar.appendChild(tokensBtnGroup);
    tokensPanel.appendChild(tokensExportBar);

    // Accessible tokens status text
    const tokensStatusText = doc.createElement('div');
    tokensStatusText.id = 'tokensStatusText';
    tokensStatusText.className = 'ep-status-text';
    tokensStatusText.setAttribute('role', 'status');
    tokensStatusText.setAttribute('aria-live', 'polite');
    tokensPanel.appendChild(tokensStatusText);

    // State 1: Loading
    const tokensLoading = doc.createElement('div');
    tokensLoading.id = 'tokensLoading';
    tokensLoading.className = 'ep-tokens-state';
    tokensLoading.style.display = 'none';
    const tokensLoadingText = doc.createElement('div');
    tokensLoadingText.textContent = 'Mengekstrak design tokens halaman...';
    tokensLoading.appendChild(tokensLoadingText);
    tokensPanel.appendChild(tokensLoading);

    // State 2: Restricted Tab
    const tokensRestricted = doc.createElement('div');
    tokensRestricted.id = 'tokensRestricted';
    tokensRestricted.className = 'ep-tokens-state';
    tokensRestricted.style.display = 'none';
    const tokensRestrictedIcon = doc.createElement('div');
    tokensRestrictedIcon.style.fontSize = '20px';
    tokensRestrictedIcon.textContent = '🔒';
    const tokensRestrictedTitle = doc.createElement('div');
    tokensRestrictedTitle.className = 'ep-tokens-state-title';
    tokensRestrictedTitle.textContent = 'Halaman Terproteksi';
    const tokensRestrictedDesc = doc.createElement('div');
    tokensRestrictedDesc.className = 'ep-tokens-state-desc';
    tokensRestrictedDesc.textContent = 'Ekstensi browser tidak dapat mengakses halaman chrome:// atau internal browser URL.';
    tokensRestricted.appendChild(tokensRestrictedIcon);
    tokensRestricted.appendChild(tokensRestrictedTitle);
    tokensRestricted.appendChild(tokensRestrictedDesc);
    tokensPanel.appendChild(tokensRestricted);

    // State 3: Error
    const tokensError = doc.createElement('div');
    tokensError.id = 'tokensError';
    tokensError.className = 'ep-tokens-state';
    tokensError.style.display = 'none';
    const tokensErrorIcon = doc.createElement('div');
    tokensErrorIcon.style.fontSize = '20px';
    tokensErrorIcon.textContent = '⚠️';
    const tokensErrorTitle = doc.createElement('div');
    tokensErrorTitle.className = 'ep-tokens-state-title';
    tokensErrorTitle.textContent = 'Gagal Memindai Tokens';
    const tokensErrorMsg = doc.createElement('div');
    tokensErrorMsg.id = 'tokensErrorMsg';
    tokensErrorMsg.className = 'ep-tokens-state-desc';
    tokensErrorMsg.textContent = 'Tidak dapat mengekstrak tokens pada tab ini.';
    tokensError.appendChild(tokensErrorIcon);
    tokensError.appendChild(tokensErrorTitle);
    tokensError.appendChild(tokensErrorMsg);
    tokensPanel.appendChild(tokensError);

    // State 4: Empty
    const tokensEmpty = doc.createElement('div');
    tokensEmpty.id = 'tokensEmpty';
    tokensEmpty.className = 'ep-tokens-state';
    tokensEmpty.style.display = 'none';
    const tokensEmptyIcon = doc.createElement('div');
    tokensEmptyIcon.style.fontSize = '20px';
    tokensEmptyIcon.textContent = '🎨';
    const tokensEmptyTitle = doc.createElement('div');
    tokensEmptyTitle.className = 'ep-tokens-state-title';
    tokensEmptyTitle.textContent = 'Tidak Ada Token';
    const tokensEmptyDesc = doc.createElement('div');
    tokensEmptyDesc.className = 'ep-tokens-state-desc';
    tokensEmptyDesc.textContent = 'Tidak ditemukan token warna, tipografi, atau spacing dari elemen DOM halaman ini.';
    tokensEmpty.appendChild(tokensEmptyIcon);
    tokensEmpty.appendChild(tokensEmptyTitle);
    tokensEmpty.appendChild(tokensEmptyDesc);
    tokensPanel.appendChild(tokensEmpty);

    // State 5: Ready
    const tokensReady = doc.createElement('div');
    tokensReady.id = 'tokensReady';
    tokensReady.className = 'ep-tokens-container';
    tokensReady.style.display = 'none';

    // Category Filter Pills
    const tokensFilterTabs = doc.createElement('div');
    tokensFilterTabs.id = 'tokensFilterTabs';
    tokensFilterTabs.className = 'ep-tokens-filter-row';

    const filterDefs = [
      { filter: 'all', label: 'Semua' },
      { filter: 'color', label: 'Colors' },
      { filter: 'fontFamily', label: 'Fonts' },
      { filter: 'fontSize', label: 'Font Sizes' },
      { filter: 'spacing', label: 'Spacing' },
      { filter: 'radius', label: 'Radius' }
    ];

    const filterBtns = [];
    filterDefs.forEach((f, idx) => {
      const fb = doc.createElement('button');
      fb.type = 'button';
      fb.className = `token-filter-btn ${idx === 0 ? 'active' : ''}`;
      fb.setAttribute('data-filter', f.filter);
      fb.textContent = f.label;
      fb.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        fb.classList.add('active');
        currentInspectorTokenFilter = f.filter;
        renderInspectorTokensList();
      });
      filterBtns.push(fb);
      tokensFilterTabs.appendChild(fb);
    });
    tokensReady.appendChild(tokensFilterTabs);

    // Token Rows List
    const tokensList = doc.createElement('div');
    tokensList.id = 'tokensList';
    tokensList.className = 'ep-tokens-list';
    tokensReady.appendChild(tokensList);

    // Truncated Notice
    const tokensTruncatedNotice = doc.createElement('div');
    tokensTruncatedNotice.id = 'tokensTruncatedNotice';
    tokensTruncatedNotice.className = 'ep-tokens-truncated-notice';
    tokensTruncatedNotice.style.display = 'none';
    tokensReady.appendChild(tokensTruncatedNotice);

    tokensPanel.appendChild(tokensReady);
    scrollContainer.appendChild(tokensPanel);

    // Listeners for tokens actions
    btnRefreshTokens.addEventListener('click', () => {
      scanPageDesignTokens(doc);
    });

    btnCopyTokens.addEventListener('click', async () => {
      if (!currentInspectorTokens || currentInspectorTokens.length === 0) return;
      const format = tokenFormatSelect?.value || 'css';
      const exported = generateTokenExport(format, currentInspectorTokens);
      if (!exported) return;
      const success = await copyToClipboard(exported, `Tokens (${format}) copied to clipboard`);
      btnCopyTokensLabel.textContent = success ? 'Copied!' : 'Failed';
      btnCopyTokensIcon.textContent = success ? '✓' : '✗';
      if (tokensStatusText) setSafeText(tokensStatusText, success ? `✓ Copied all tokens as ${format.toUpperCase()}` : '✕ Copy failed');
      setTimeout(() => {
        btnCopyTokensLabel.textContent = 'Copy';
        btnCopyTokensIcon.textContent = '📋';
      }, 1800);
    });

    btnDownloadTokens.addEventListener('click', () => {
      if (!currentInspectorTokens || currentInspectorTokens.length === 0) return;
      const format = tokenFormatSelect?.value || 'css';
      const exported = generateTokenExport(format, currentInspectorTokens);
      if (!exported) return;
      const meta = TOKEN_FILE_MAP[format] || TOKEN_FILE_MAP.css;
      downloadString(exported, meta.name, meta.mime);
      if (tokensStatusText) setSafeText(tokensStatusText, `✓ Downloaded ${meta.name}`);
    });

    // 3. Export Tabpanel (Task 6)
    const exportPanel = doc.createElement('div');
    exportPanel.id = 'ep-panel-export';
    exportPanel.className = 'ep-tab-panel';
    exportPanel.setAttribute('role', 'tabpanel');
    exportPanel.setAttribute('aria-labelledby', 'ep-tab-export');
    exportPanel.setAttribute('tabindex', '0');
    exportPanel.style.display = 'none';

    const exportContainer = doc.createElement('div');
    exportContainer.className = 'ep-export-container';

    // Status bar with accessible live announcements
    const exportStatusText = doc.createElement('div');
    exportStatusText.id = 'exportStatusText';
    exportStatusText.className = 'ep-export-status';
    exportStatusText.setAttribute('role', 'status');
    exportStatusText.setAttribute('aria-live', 'polite');
    exportStatusText.textContent = 'Select an element to export or use Area Snip';
    exportContainer.appendChild(exportStatusText);

    // Export Grid
    const exportGrid = doc.createElement('div');
    exportGrid.className = 'ep-export-grid';

    function createExportBtn(id, label, icon, title, isZip = false) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.id = id;
      b.className = `ep-btn-export btn-export ${isZip ? 'zip-action' : ''}`;
      b.title = title;
      b.setAttribute('title', title);
      b.setAttribute('aria-label', title);

      const iconSpan = doc.createElement('span');
      iconSpan.textContent = icon;
      const labelSpan = doc.createElement('span');
      labelSpan.textContent = label;

      b.appendChild(iconSpan);
      b.appendChild(labelSpan);

      b.addEventListener('click', () => {
        executeElementAction(id);
      });

      return b;
    }

    const actCopyHtml = createExportBtn('actCopyHtml', 'HTML', '</>', 'Copy clean HTML element');
    const actCopyJsx = createExportBtn('actCopyJsx', 'JSX', '⚛', 'Copy as React / JSX component');
    const actCopyPng = createExportBtn('actCopyPng', 'PNG Image', '📷', 'Capture and copy screenshot as PNG');
    const actSnipArea = createExportBtn('actSnipArea', 'Area Snip', '✂️', 'Area Snip / Box Cropper tool');
    const actCopyCss = createExportBtn('actCopyCss', 'CSS Rules', '🎨', 'Copy formatted CSS rules');
    const actCopySelector = createExportBtn('actCopySelector', 'Selector', '#', 'Copy full CSS selector path');
    const actCopyText = createExportBtn('actCopyText', 'Text', 'T', 'Copy text content only');
    const actSaveZip = createExportBtn('actSaveZip', 'Export Standalone ZIP', '📦', 'Download standalone HTML, CSS & screenshot in ZIP', true);

    exportGrid.appendChild(actCopyHtml);
    exportGrid.appendChild(actCopyJsx);
    exportGrid.appendChild(actCopyPng);
    exportGrid.appendChild(actSnipArea);
    exportGrid.appendChild(actCopyCss);
    exportGrid.appendChild(actCopySelector);
    exportGrid.appendChild(actCopyText);
    exportGrid.appendChild(actSaveZip);

    exportContainer.appendChild(exportGrid);
    exportPanel.appendChild(exportContainer);
    scrollContainer.appendChild(exportPanel);

    panel.appendChild(scrollContainer);

    // Resize Handle
    const resizeHandle = doc.createElement('div');
    resizeHandle.className = 'ep-resize-handle';
    resizeHandle.setAttribute('aria-label', 'Resize inspector');
    panel.appendChild(resizeHandle);

    // Register elements map
    inspectorElements = {
      panel,
      header,
      title: headerTitle,
      liveBadge: headerBadge,
      pinBtn,
      closeBtn,
      selectorBar,
      selectorText,
      dimensionsBadge,
      tabList,
      tabs: {
        inspect: inspectTab,
        tokens: tokensTab,
        export: exportTab
      },
      tabPanels: {
        inspect: inspectPanel,
        tokens: tokensPanel,
        export: exportPanel
      },
      tokens: {
        panel: tokensPanel,
        header: tokensHeader,
        statsBadge: tokenStatsBadge,
        btnRefresh: btnRefreshTokens,
        formatSelect: tokenFormatSelect,
        btnCopy: btnCopyTokens,
        btnCopyLabel: btnCopyTokensLabel,
        btnDownload: btnDownloadTokens,
        statusText: tokensStatusText,
        states: {
          loading: tokensLoading,
          restricted: tokensRestricted,
          error: tokensError,
          empty: tokensEmpty,
          ready: tokensReady
        },
        errorMsg: tokensErrorMsg,
        filterTabs: tokensFilterTabs,
        filterBtns,
        list: tokensList,
        truncatedNotice: tokensTruncatedNotice
      },
      exportActions: {
        panel: exportPanel,
        container: exportContainer,
        statusText: exportStatusText,
        grid: exportGrid,
        buttons: {
          actCopyHtml,
          actCopyJsx,
          actCopyPng,
          actSnipArea,
          actCopyCss,
          actCopySelector,
          actCopyText,
          actSaveZip
        },
        actCopyHtml,
        actCopyJsx,
        actCopyPng,
        actSnipArea,
        actCopyCss,
        actCopySelector,
        actCopyText,
        actSaveZip
      },
      scrollContainer,
      onboarding,
      selectionArea,
      resizeHandle,
      styleEl,
      breadcrumbsTrail,
      btnNavParent,
      btnNavChild,
      boxModel: {
        container: boxModelCard,
        boxSizingBadge,
        margin: { top: bmMarginTop, right: bmMarginRight, bottom: bmMarginBottom, left: bmMarginLeft },
        border: { top: bmBorderTop, right: bmBorderRight, bottom: bmBorderBottom, left: bmBorderLeft },
        padding: { top: bmPaddingTop, right: bmPaddingRight, bottom: bmPaddingBottom, left: bmPaddingLeft },
        contentDim: bmContentDim
      },
      stylesReadouts: {
        dimensions: valDim,
        layout: valLayout,
        padding: valPadding,
        margin: valMargin,
        border: valBorder,
        font: valFont,
        textColor: txtTextColor,
        textColorSwatch: swatchText,
        bgColor: txtBgColor,
        bgColorSwatch: swatchBg
      }
    };

    // Pin button listener
    pinBtn.addEventListener('click', () => {
      isInspectorPinned = !isInspectorPinned;
      pinBtn.setAttribute('aria-pressed', isInspectorPinned ? 'true' : 'false');
      if (typeof pinBtn.classList?.toggle === 'function') {
        pinBtn.classList.toggle('is-pinned', isInspectorPinned);
      }
    });

    // Close button listener
    closeBtn.addEventListener('click', () => {
      if (isActive) {
        disablePicker();
      } else {
        unmountFloatingInspector();
      }
      safeSendMessage({ action: 'getInitialState' }, (response) => {
        if (response?.isActive) {
          safeSendMessage({ action: 'togglePickerFromContentShortcut' }, (toggleRes) => {
            if (toggleRes?.newState === true) {
              safeSendMessage({ action: 'togglePickerFromContentShortcut' });
            }
          });
        }
      });
    });

    // Tabs navigation
    const tabListArray = [
      { id: 'inspect', btn: inspectTab },
      { id: 'tokens', btn: tokensTab },
      { id: 'export', btn: exportTab }
    ];

    tabListArray.forEach(({ id, btn }, index) => {
      btn.addEventListener('click', () => switchInspectorTab(id));
      btn.addEventListener('keydown', (e) => {
        let targetId = null;
        if (e.key === 'ArrowRight') {
          targetId = tabListArray[(index + 1) % tabListArray.length].id;
        } else if (e.key === 'ArrowLeft') {
          targetId = tabListArray[(index - 1 + tabListArray.length) % tabListArray.length].id;
        } else if (e.key === 'Enter' || e.key === ' ') {
          targetId = id;
        }
        if (targetId) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          switchInspectorTab(targetId);
          const targetBtn = inspectorElements?.tabs[targetId];
          if (targetBtn && typeof targetBtn.focus === 'function') {
            targetBtn.focus();
          }
        }
      });
    });

    // Drag behavior on header
    function onHeaderPointerDown(e) {
      if (isInspectorDragging || isInspectorResizing) return;
      if ((typeof e.button === 'number' && e.button !== 0) || e.isPrimary === false) return;

      const target = e.target || header;
      if (target === pinBtn || target === closeBtn) return;
      if (target.tagName && target.tagName.toUpperCase() === 'BUTTON') return;
      if (typeof target.closest === 'function' && target.closest('button')) return;

      if (typeof e.preventDefault === 'function') e.preventDefault();
      const startX = Number.isFinite(e.clientX) ? e.clientX : 0;
      const startY = Number.isFinite(e.clientY) ? e.clientY : 0;
      const startGeo = currentInspectorGeometry ? { ...currentInspectorGeometry } : { ...initialGeo };
      isInspectorDragging = true;
      if (typeof header.classList?.add === 'function') {
        header.classList.add('is-dragging');
      }

      const pointerId = typeof e.pointerId === 'number' ? e.pointerId : null;
      const captureEl = (header && typeof header.setPointerCapture === 'function')
        ? header
        : (target && typeof target.setPointerCapture === 'function' ? target : null);

      if (pointerId !== null && captureEl) {
        try {
          captureEl.setPointerCapture(pointerId);
        } catch (_) {}
      }

      function releaseCapture() {
        if (pointerId !== null && captureEl && typeof captureEl.releasePointerCapture === 'function') {
          try {
            if (typeof captureEl.hasPointerCapture === 'function') {
              if (captureEl.hasPointerCapture(pointerId)) {
                captureEl.releasePointerCapture(pointerId);
              }
            } else {
              captureEl.releasePointerCapture(pointerId);
            }
          } catch (_) {}
        }
      }

      let teardownFn = null;

      function onPointerMove(ev) {
        if (!isInspectorDragging) return;
        const cx = Number.isFinite(ev.clientX) ? ev.clientX : startX;
        const cy = Number.isFinite(ev.clientY) ? ev.clientY : startY;
        const dx = cx - startX;
        const dy = cy - startY;
        const currentVp = {
          width: win?.innerWidth || 1280,
          height: win?.innerHeight || 800
        };
        const nextGeo = fi.moveGeometry(startGeo, { dx, dy }, currentVp, limits);
        applyInspectorGeometry(nextGeo);
      }

      function cleanupDrag() {
        if (!isInspectorDragging) return;
        isInspectorDragging = false;
        if (typeof header.classList?.remove === 'function') {
          header.classList.remove('is-dragging');
        }
        releaseCapture();
        doc.removeEventListener('pointermove', onPointerMove);
        doc.removeEventListener('pointerup', onPointerUp);
        doc.removeEventListener('pointercancel', onPointerUp);
        doc.removeEventListener('mousemove', onPointerMove);
        doc.removeEventListener('mouseup', onPointerUp);
        if (win && typeof win.removeEventListener === 'function') {
          win.removeEventListener('pointerup', onPointerUp);
          win.removeEventListener('pointercancel', onPointerUp);
        }
        if (captureEl && typeof captureEl.removeEventListener === 'function') {
          captureEl.removeEventListener('lostpointercapture', onPointerUp);
        }
        if (teardownFn) {
          unregisterInspectorTeardown(teardownFn);
          teardownFn = null;
        }
      }

      function onPointerUp() {
        cleanupDrag();
      }

      doc.addEventListener('pointermove', onPointerMove);
      doc.addEventListener('pointerup', onPointerUp);
      doc.addEventListener('pointercancel', onPointerUp);
      doc.addEventListener('mousemove', onPointerMove);
      doc.addEventListener('mouseup', onPointerUp);
      if (win && typeof win.addEventListener === 'function') {
        win.addEventListener('pointerup', onPointerUp);
        win.addEventListener('pointercancel', onPointerUp);
      }
      if (captureEl && typeof captureEl.addEventListener === 'function') {
        captureEl.addEventListener('lostpointercapture', onPointerUp);
      }

      teardownFn = () => {
        cleanupDrag();
      };
      registerInspectorTeardown(teardownFn);
    }

    header.addEventListener('pointerdown', onHeaderPointerDown);
    header.addEventListener('mousedown', onHeaderPointerDown);

    // Resize behavior on resizeHandle
    function onResizePointerDown(e) {
      if (isInspectorDragging || isInspectorResizing) return;
      if ((typeof e.button === 'number' && e.button !== 0) || e.isPrimary === false) return;

      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
      const startX = Number.isFinite(e.clientX) ? e.clientX : 0;
      const startY = Number.isFinite(e.clientY) ? e.clientY : 0;
      const startGeo = currentInspectorGeometry ? { ...currentInspectorGeometry } : { ...initialGeo };
      isInspectorResizing = true;

      const pointerId = typeof e.pointerId === 'number' ? e.pointerId : null;
      const captureEl = (resizeHandle && typeof resizeHandle.setPointerCapture === 'function')
        ? resizeHandle
        : (e.target && typeof e.target.setPointerCapture === 'function' ? e.target : null);

      if (pointerId !== null && captureEl) {
        try {
          captureEl.setPointerCapture(pointerId);
        } catch (_) {}
      }

      function releaseCapture() {
        if (pointerId !== null && captureEl && typeof captureEl.releasePointerCapture === 'function') {
          try {
            if (typeof captureEl.hasPointerCapture === 'function') {
              if (captureEl.hasPointerCapture(pointerId)) {
                captureEl.releasePointerCapture(pointerId);
              }
            } else {
              captureEl.releasePointerCapture(pointerId);
            }
          } catch (_) {}
        }
      }

      let teardownFn = null;

      function onResizeMove(ev) {
        if (!isInspectorResizing) return;
        const cx = Number.isFinite(ev.clientX) ? ev.clientX : startX;
        const cy = Number.isFinite(ev.clientY) ? ev.clientY : startY;
        const dw = cx - startX;
        const dh = cy - startY;
        const currentVp = {
          width: win?.innerWidth || 1280,
          height: win?.innerHeight || 800
        };
        const nextGeo = fi.resizeGeometry(startGeo, { dw, dh }, currentVp, limits);
        applyInspectorGeometry(nextGeo);
      }

      function cleanupResize() {
        if (!isInspectorResizing) return;
        isInspectorResizing = false;
        releaseCapture();
        doc.removeEventListener('pointermove', onResizeMove);
        doc.removeEventListener('pointerup', onResizeUp);
        doc.removeEventListener('pointercancel', onResizeUp);
        doc.removeEventListener('mousemove', onResizeMove);
        doc.removeEventListener('mouseup', onResizeUp);
        if (win && typeof win.removeEventListener === 'function') {
          win.removeEventListener('pointerup', onResizeUp);
          win.removeEventListener('pointercancel', onResizeUp);
        }
        if (captureEl && typeof captureEl.removeEventListener === 'function') {
          captureEl.removeEventListener('lostpointercapture', onResizeUp);
        }
        if (teardownFn) {
          unregisterInspectorTeardown(teardownFn);
          teardownFn = null;
        }
      }

      function onResizeUp() {
        cleanupResize();
      }

      doc.addEventListener('pointermove', onResizeMove);
      doc.addEventListener('pointerup', onResizeUp);
      doc.addEventListener('pointercancel', onResizeUp);
      doc.addEventListener('mousemove', onResizeMove);
      doc.addEventListener('mouseup', onResizeUp);
      if (win && typeof win.addEventListener === 'function') {
        win.addEventListener('pointerup', onResizeUp);
        win.addEventListener('pointercancel', onResizeUp);
      }
      if (captureEl && typeof captureEl.addEventListener === 'function') {
        captureEl.addEventListener('lostpointercapture', onResizeUp);
      }

      teardownFn = () => {
        cleanupResize();
      };
      registerInspectorTeardown(teardownFn);
    }

    resizeHandle.addEventListener('pointerdown', onResizePointerDown);
    resizeHandle.addEventListener('mousedown', onResizePointerDown);

    // Window resize handler
    if (win && typeof win.addEventListener === 'function') {
      const onWinResize = () => {
        if (!inspectorHost || !currentInspectorGeometry) return;
        const currentVp = {
          width: win.innerWidth || 1280,
          height: win.innerHeight || 800
        };
        const clamped = fi.clampGeometry(currentInspectorGeometry, currentVp, limits);
        applyInspectorGeometry(clamped);
      };
      win.addEventListener('resize', onWinResize);
      registerInspectorTeardown(() => {
        try {
          win.removeEventListener('resize', onWinResize);
        } catch (_) {}
      });
    }

    // Apply initial geometry
    applyInspectorGeometry(initialGeo);
    return inspectorElements;
  }

  function mountFloatingInspector(doc = (typeof document !== 'undefined' ? document : null), options = {}) {
    if (!doc || typeof doc.createElement !== 'function') {
      return null;
    }
    const container = doc.body || doc.documentElement;
    if (!container) {
      return null;
    }

    const fi = getFloatingInspectorHelper();
    const hostId = fi?.HOST_ID || 'ep-floating-inspector-host';

    // Idempotent mount: if already mounted and connected to same doc, return existing
    if (inspectorHost) {
      if (inspectorHost.isConnected || (inspectorHost.parentNode && (!inspectorHost.ownerDocument || inspectorHost.ownerDocument === doc))) {
        return inspectorHost;
      }
      unmountFloatingInspector();
    }

    // Check if element with hostId already exists in document
    const existingHost = doc.getElementById ? doc.getElementById(hostId) : null;
    if (existingHost) {
      inspectorHost = existingHost;
      return existingHost;
    }

    // Create host element with ownership marker
    const host = doc.createElement('div');
    host.id = hostId;
    host.setAttribute('data-ep-inspector-host', 'true');
    host.setAttribute('aria-label', 'Element Picker Floating Inspector');

    // Attach closed Shadow DOM for style and DOM isolation
    let shadowRoot = null;
    try {
      shadowRoot = host.attachShadow({ mode: 'closed' });
    } catch (_) {
      shadowRoot = host;
    }

    inspectorHost = host;
    inspectorShadowRoot = shadowRoot;
    activeInspectorTab = 'inspect';
    currentInspectorTokens = [];
    currentInspectorTokenStats = null;
    currentInspectorTokenFilter = 'all';
    inspectorTokensState = null;

    // Build inspector UI shell inside closed shadow root
    buildInspectorShell(doc, shadowRoot, host, options);

    if (selectedEl) {
      notifyElementSelected(selectedEl);
    } else {
      updateInspectorSummary({ hasSelection: false });
    }

    // Single host / listener registration with teardown tracking
    container.appendChild(host);

    registerInspectorTeardown(() => {
      if (host && host.parentNode) {
        host.parentNode.removeChild(host);
      }
    });

    return host;
  }

  function unmountFloatingInspector() {
    for (const teardown of inspectorTeardownRegistry) {
      try {
        teardown();
      } catch (_) {}
    }
    inspectorTeardownRegistry.clear();

    if (inspectorHost) {
      try {
        inspectorHost.remove();
      } catch (_) {}
      inspectorHost = null;
    }
    inspectorShadowRoot = null;
    inspectorElements = null;
    currentInspectorGeometry = null;
    isInspectorPinned = false;
    activeInspectorTab = 'inspect';
    isInspectorDragging = false;
    isInspectorResizing = false;
    selectedEl = null;
    hoveredEl = null;
    currentInspectorTokens = [];
    currentInspectorTokenStats = null;
    currentInspectorTokenFilter = 'all';
    inspectorTokensState = null;
  }

  function toggleFloatingInspector(doc = (typeof document !== 'undefined' ? document : null), options = {}) {
    const isMounted = Boolean(inspectorHost && (inspectorHost.isConnected || inspectorHost.parentNode));
    if (isMounted) {
      if (isActive) {
        disablePicker();
      } else {
        unmountFloatingInspector();
      }
      return false;
    } else {
      if (typeof document !== 'undefined' && doc === document && !isActive) {
        enablePicker();
      } else {
        mountFloatingInspector(doc, options);
      }
      return true;
    }
  }

  function filterTokenCandidate(category, value) {
    if (value === null || value === undefined) return null;
    const str = String(value).trim();
    if (!str) return null;
    const cat = String(category || '').toLowerCase();

    if (cat === 'color') {
      const lower = str.toLowerCase();
      if (
        lower === 'transparent' ||
        lower === 'rgba(0, 0, 0, 0)' ||
        lower === 'rgba(0,0,0,0)' ||
        lower === 'inherit' ||
        lower === 'initial' ||
        lower === 'unset' ||
        lower === 'currentcolor'
      ) {
        return null;
      }
      return str;
    }

    if (cat === 'spacing') {
      const lower = str.toLowerCase();
      if (['auto', 'normal', 'inherit', 'initial', 'none', 'unset'].includes(lower)) {
        return null;
      }
      const num = parseFloat(str);
      if (isNaN(num) || num <= 0) {
        return null;
      }
      return str;
    }

    if (cat === 'radius') {
      const lower = str.toLowerCase();
      if (['none', 'inherit', 'initial', 'unset'].includes(lower)) {
        return null;
      }
      const num = parseFloat(str);
      if (isNaN(num) || num <= 0) {
        return null;
      }
      return str;
    }

    if (cat === 'font-size') {
      const lower = str.toLowerCase();
      if (['inherit', 'initial', 'unset', 'normal'].includes(lower)) {
        return null;
      }
      const num = parseFloat(str);
      if (isNaN(num) || num <= 0) {
        return null;
      }
      return str;
    }

    if (cat === 'font-family') {
      const lower = str.toLowerCase();
      if (['inherit', 'initial', 'unset'].includes(lower)) {
        return null;
      }
      return str;
    }

    return str;
  }

  function collectElementStyleCandidates(computedStyle, selector) {
    if (!computedStyle) return [];
    const candidates = [];
    const sel = selector || '';

    // Colors: color, backgroundColor
    const textColor = filterTokenCandidate('color', computedStyle.color);
    if (textColor) {
      candidates.push({ category: 'color', value: textColor, selector: sel });
    }

    const bgColor = filterTokenCandidate('color', computedStyle.backgroundColor);
    if (bgColor) {
      candidates.push({ category: 'color', value: bgColor, selector: sel });
    }

    // Border colors: check each side only if border width > 0 and style !== 'none'
    const borderSides = [
      { width: computedStyle.borderTopWidth, style: computedStyle.borderTopStyle, color: computedStyle.borderTopColor },
      { width: computedStyle.borderRightWidth, style: computedStyle.borderRightStyle, color: computedStyle.borderRightColor },
      { width: computedStyle.borderBottomWidth, style: computedStyle.borderBottomStyle, color: computedStyle.borderBottomColor },
      { width: computedStyle.borderLeftWidth, style: computedStyle.borderLeftStyle, color: computedStyle.borderLeftColor }
    ];

    for (const side of borderSides) {
      const widthVal = parseFloat(side.width || '0');
      if (widthVal > 0 && side.style && side.style !== 'none') {
        const borderColor = filterTokenCandidate('color', side.color);
        if (borderColor) {
          candidates.push({ category: 'color', value: borderColor, selector: sel });
        }
      }
    }

    // Typography: font-family, font-size
    const fontFamily = filterTokenCandidate('font-family', computedStyle.fontFamily);
    if (fontFamily) {
      candidates.push({ category: 'font-family', value: fontFamily, selector: sel });
    }

    const fontSize = filterTokenCandidate('font-size', computedStyle.fontSize);
    if (fontSize) {
      candidates.push({ category: 'font-size', value: fontSize, selector: sel });
    }

    // Spacing: padding
    const paddings = [
      computedStyle.paddingTop,
      computedStyle.paddingRight,
      computedStyle.paddingBottom,
      computedStyle.paddingLeft
    ];
    for (const p of paddings) {
      const val = filterTokenCandidate('spacing', p);
      if (val) candidates.push({ category: 'spacing', value: val, selector: sel });
    }

    // Spacing: margin
    const margins = [
      computedStyle.marginTop,
      computedStyle.marginRight,
      computedStyle.marginBottom,
      computedStyle.marginLeft
    ];
    for (const m of margins) {
      const val = filterTokenCandidate('spacing', m);
      if (val) candidates.push({ category: 'spacing', value: val, selector: sel });
    }

    // Spacing: gap (handle rowGap/columnGap distinctly rather than parsing only the first value from shorthand)
    const gapCandidates = [];
    if (computedStyle.rowGap && computedStyle.rowGap !== 'normal') {
      gapCandidates.push(computedStyle.rowGap);
    }
    if (computedStyle.columnGap && computedStyle.columnGap !== 'normal') {
      gapCandidates.push(computedStyle.columnGap);
    }
    if (gapCandidates.length === 0 && computedStyle.gap && computedStyle.gap !== 'normal') {
      const parts = computedStyle.gap.trim().split(/\s+/);
      for (const part of parts) {
        if (part && part !== 'normal') gapCandidates.push(part);
      }
    }
    for (const g of gapCandidates) {
      const val = filterTokenCandidate('spacing', g);
      if (val) candidates.push({ category: 'spacing', value: val, selector: sel });
    }

    // Radius: border-radius corners
    const radii = [
      computedStyle.borderTopLeftRadius,
      computedStyle.borderTopRightRadius,
      computedStyle.borderBottomRightRadius,
      computedStyle.borderBottomLeftRadius
    ];
    for (const r of radii) {
      const val = filterTokenCandidate('radius', r);
      if (val) candidates.push({ category: 'radius', value: val, selector: sel });
    }

    return candidates;
  }

  function isElementVisible(el, computedStyle) {
    if (!el || el.nodeType !== 1) return false;
    if (typeof el.checkVisibility === 'function') {
      try {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
          return false;
        }
      } catch {
        // Fallback to computedStyle checks if checkVisibility throws
      }
    }
    const style = computedStyle || (typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(el) : null);
    if (!style) return false;
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
      return false;
    }
    if (style.opacity === '0') {
      return false;
    }
    if (typeof el.offsetWidth === 'number' && typeof el.offsetHeight === 'number') {
      if (el.offsetWidth === 0 && el.offsetHeight === 0 && (!el.children || el.children.length === 0)) {
        return false;
      }
    }
    return true;
  }

  function extractPageDesignTokens(doc, options = {}) {
    const maxScannedNodes = typeof options.maxScannedNodes === 'number' ? options.maxScannedNodes : MAX_TOKEN_SCAN_NODES;
    const maxEmittedTokens = typeof options.maxEmittedTokens === 'number' ? options.maxEmittedTokens : MAX_PAGE_TOKENS;
    const getStyle = typeof options.getComputedStyle === 'function'
      ? options.getComputedStyle
      : (typeof window !== 'undefined' && window.getComputedStyle
          ? window.getComputedStyle.bind(window)
          : (doc?.defaultView && typeof doc.defaultView.getComputedStyle === 'function'
              ? doc.defaultView.getComputedStyle.bind(doc.defaultView)
              : (el) => el?.style || {}));
    const tokensHelper = options.tokensHelper || getTokensHelper();

    const emptyResult = {
      ok: true,
      tokens: [],
      stats: {
        scannedNodes: 0,
        totalExtracted: 0,
        uniqueTokens: 0,
        categories: {}
      }
    };

    if (!doc || (!doc.body && !doc.documentElement)) {
      return emptyResult;
    }

    try {
      const root = doc.body || doc.documentElement;
      const queue = [root];
      let scannedNodes = 0;
      const rawCandidates = [];

      while (queue.length > 0 && scannedNodes < maxScannedNodes) {
        const el = queue.shift();
        if (!el || el.nodeType !== 1) continue;

        if (isEpElement(el)) continue;

        const tagName = String(el.tagName || '').toLowerCase();
        if (NON_VISUAL_TAGS.has(tagName)) continue;

        let style = null;
        try {
          style = getStyle(el);
        } catch {
          continue;
        }

        if (!isElementVisible(el, style)) continue;

        scannedNodes++;

        // Compute selector for evidence
        let selector = '';
        try {
          selector = typeof getCssSelector === 'function' ? getCssSelector(el) : (el.id ? `#${el.id}` : tagName);
        } catch {
          selector = tagName;
        }

        const candidates = collectElementStyleCandidates(style, selector);
        for (const cand of candidates) {
          rawCandidates.push(cand);
        }

        // Queue children
        const children = el.children;
        if (children && children.length > 0) {
          for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (child && !isEpElement(child)) {
              queue.push(child);
            }
          }
        }
      }

      // Deduplicate tokens using tokensHelper
      const deduped = tokensHelper.dedupeTokens(rawCandidates);

      // Ensure evidence properties are present on every token
      for (const token of deduped) {
        token.canonicalValue = token.normalizedValue || token.value;
        if (!token.selector && Array.isArray(token.selectors) && token.selectors.length > 0) {
          token.selector = token.selectors[0];
        }
      }

      // Bound emitted tokens
      const limited = tokensHelper.limitTokens(deduped, maxEmittedTokens);

      // Category breakdown
      const categories = {};
      for (const token of limited) {
        categories[token.category] = (categories[token.category] || 0) + 1;
      }

      return {
        ok: true,
        tokens: limited,
        stats: {
          scannedNodes,
          totalExtracted: rawCandidates.length,
          uniqueTokens: limited.length,
          categories
        }
      };
    } catch (err) {
      return {
        ok: false,
        error: String(err?.message || err),
        tokens: [],
        stats: {
          scannedNodes: 0,
          totalExtracted: 0,
          uniqueTokens: 0,
          categories: {}
        }
      };
    }
  }

  // ─── Highlight ────────────────────────────────────────────────────
  function placeOverlay(div, rect) {
    const sx = window.scrollX, sy = window.scrollY;
    div.style.position = 'absolute';
    div.style.left   = `${rect.left + sx}px`;
    div.style.top    = `${rect.top  + sy}px`;
    div.style.width  = `${rect.width}px`;
    div.style.height = `${rect.height}px`;
    div.style.display = 'block';
  }

  function highlightHover(el) {
    if (!overlayEl || !el) return;
    placeOverlay(overlayEl, el.getBoundingClientRect());
    updateTagLabel(el, false);
  }

  function highlightSelected(el) {
    if (!selectedOverlayEl || !el) return;
    placeOverlay(selectedOverlayEl, el.getBoundingClientRect());
    if (overlayEl) overlayEl.style.display = 'none';
    updateTagLabel(el, true);
  }

  function updateTagLabel(el, selected) {
    if (!tagLabelEl) return;
    const rect = el.getBoundingClientRect();
    const label = getElementLabel(el);
    const styles = getComputedStylesInfo(el);

    if (styles) {
      tagLabelEl.innerHTML = `
        <span class="ep-tag-name">${escapeHtml(label)}</span>
        <span class="ep-tag-dim">${styles.width}×${styles.height}</span>
        <span class="ep-tag-font">${escapeHtml(styles.primaryFont)} ${styles.fontSize}</span>
        <span class="ep-tag-colors">
          <span class="ep-swatch-mini" style="background:${styles.textColorHex}" title="Text: ${styles.textColorHex}"></span>
          <span class="ep-swatch-mini" style="background:${styles.bgHex}" title="Bg: ${styles.bgHex}"></span>
        </span>
      `;
    } else {
      tagLabelEl.textContent = label;
    }

    tagLabelEl.className = selected ? 'ep-selected' : '';
    const top = rect.top + window.scrollY - 30;
    tagLabelEl.style.left = `${rect.left + window.scrollX}px`;
    tagLabelEl.style.top  = `${Math.max(top, window.scrollY + 4)}px`;
    tagLabelEl.style.display = 'flex';
  }

  function hideHighlight() {
    if (overlayEl) overlayEl.style.display = 'none';
    if (selectedOverlayEl) selectedOverlayEl.style.display = 'none';
    if (tagLabelEl) tagLabelEl.style.display = 'none';
  }

  function onGlobalToggleShortcut(e) {
    if (e.repeat) return;
    const isXKey = String(e.key || '').toLowerCase() === 'x';
    const isSKey = String(e.key || '').toLowerCase() === 's';
    const isBackquote = e.code === 'Backquote' || e.key === '`' || e.key === '~';

    // Area Snip shortcut: ⌘+Shift+S (Mac) or Ctrl+Shift+S (Win/Linux)
    const macSnipShortcut = isMac && isSKey && e.metaKey && e.shiftKey && !e.ctrlKey && !e.altKey;
    const winLinuxSnipShortcut = !isMac && isSKey && e.ctrlKey && e.shiftKey && !e.metaKey && !e.altKey;

    if (macSnipShortcut || winLinuxSnipShortcut) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      startAreaSnip();
      return;
    }

    const macShortcut = isMac && (
      (isXKey && e.metaKey && e.shiftKey && !e.ctrlKey && !e.altKey) ||
      (isBackquote && e.metaKey && e.shiftKey && !e.ctrlKey && !e.altKey)
    );

    const winLinuxShortcut = !isMac &&
      isXKey &&
      e.ctrlKey &&
      e.shiftKey &&
      !e.metaKey &&
      !e.altKey;

    if (!macShortcut && !winLinuxShortcut) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    safeSendMessage({ action: 'togglePickerFromContentShortcut' });
  }

  // ─── Event handlers ───────────────────────────────────────────────────────
  function onMouseOver(e) {
    if (!isActive) return;
    const el = getTargetFromEvent(e);
    if (!el) return;
    hoveredEl = el;
    if (!selectedEl) highlightHover(el);
  }

  function onClick(e) {
    if (!isActive) return;
    const el = getTargetFromEvent(e);
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    selectedEl = el;
    highlightSelected(el);
    showMenu(el, e.clientX, e.clientY);
    notifyElementSelected(el);
  }

  function getBreadcrumbList(el) {
    const list = getBreadcrumbElements(el);
    return list.map((node, index) => {
      const tag = (node.tagName || node.nodeName || '').toLowerCase();
      const id = node.id ? `#${node.id}` : '';
      let cls = '';
      const classList = [];
      if (node.className && typeof node.className === 'string') {
        const parts = node.className.trim().split(/\s+/).filter(c => c && !c.startsWith('ep-'));
        classList.push(...parts);
        if (parts[0]) cls = '.' + parts[0];
      }
      return {
        label: `${tag}${id}${cls}`,
        tag,
        id: node.id || '',
        classes: classList,
        selector: getCssSelector(node),
        index,
        depth: list.length - 1 - index,
        isCurrent: node === el
      };
    });
  }

  function getBreadcrumbElements(el) {
    const list = [];
    let curr = el;
    const doc = el?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const docEl = doc ? doc.documentElement : null;
    const docBody = doc ? doc.body : null;
    while (curr && curr !== docEl && curr !== docBody && !isEpElement(curr)) {
      list.unshift(curr);
      curr = curr.parentElement;
    }
    return list;
  }

  function selectBreadcrumb(index) {
    const target = selectedEl || hoveredEl;
    if (!target) return;
    const list = getBreadcrumbElements(target);
    const node = list[index];
    if (node) {
      selectedEl = node;
      hoveredEl = node;
      if (menuEl) {
        highlightSelected(node);
        refreshMenu(node);
      } else {
        highlightSelected(node);
      }
      notifyElementSelected(node);
    }
  }

  function navigateParent() {
    const target = selectedEl || hoveredEl;
    if (!target) return;
    const parent = target.parentElement;
    const doc = target.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const docEl = doc ? doc.documentElement : null;
    const docBody = doc ? doc.body : null;
    if (parent && !isEpElement(parent) && parent !== docEl && parent !== docBody) {
      selectedEl = parent;
      hoveredEl = parent;
      if (menuEl) {
        highlightSelected(parent);
        refreshMenu(parent);
      } else {
        highlightSelected(parent);
      }
      notifyElementSelected(parent);
    }
  }

  function navigateChild() {
    const target = selectedEl || hoveredEl;
    if (!target) return;
    const validChildren = target.children ? [...target.children].filter(c => !isEpElement(c)) : [];
    const firstChild = validChildren[0];
    if (firstChild) {
      selectedEl = firstChild;
      hoveredEl = firstChild;
      if (menuEl) {
        highlightSelected(firstChild);
        refreshMenu(firstChild);
      } else {
        highlightSelected(firstChild);
      }
      notifyElementSelected(firstChild);
    }
  }

  function buildSelectedElementData(el) {
    if (!el || (typeof Element !== 'undefined' && !(el instanceof Element))) {
      return { hasSelection: false };
    }
    const label = getElementLabel(el);
    const selector = getCssSelector(el);
    const styles = getComputedStylesInfo(el);
    const breadcrumbs = getBreadcrumbList(el);
    const doc = el.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const docBody = doc ? doc.body : null;
    const docEl = doc ? doc.documentElement : null;
    const hasParent = Boolean(el.parentElement && el.parentElement !== docBody && el.parentElement !== docEl && !isEpElement(el.parentElement));
    const validChildren = el.children ? [...el.children].filter(c => !isEpElement(c)) : [];
    const hasChildren = validChildren.length > 0;

    return {
      hasSelection: true,
      label,
      selector,
      tagName: (el.tagName || el.nodeName || '').toLowerCase(),
      id: el.id || '',
      className: typeof el.className === 'string' ? el.className.trim() : '',
      styles,
      boxModel: styles?.boxModel || null,
      breadcrumbs,
      hasParent,
      hasChildren,
      childCount: validChildren.length
    };
  }

  function notifyElementSelected(el) {
    if (!el) {
      selectedEl = null;
      safeSendMessage({ action: 'elementDeselected' });
      updateInspectorSummary({ hasSelection: false });
      return;
    }
    selectedEl = el;
    const data = buildSelectedElementData(el);
    safeSendMessage({
      action: 'elementSelected',
      data
    });
    const dim = (data.boxModel?.width && data.boxModel?.height)
      ? `${Math.round(data.boxModel.width)} × ${Math.round(data.boxModel.height)} px`
      : (data.styles?.width && data.styles?.height ? `${data.styles.width} × ${data.styles.height}` : '—');
    updateInspectorSummary({
      ...data,
      dimensions: dim,
      hasSelection: true
    });
  }

  function onContextMenu(e) {
    if (!isActive) return;
    const el = getTargetFromEvent(e);
    if (!el) return;
    hoveredEl = el;
    if (!selectedEl) highlightHover(el);
  }

  function onKeyDown(e) {
    if (!isActive) return;
    const target = selectedEl || hoveredEl;
    if (!target) return;

    if (e.altKey && e.key === 'ArrowUp') {
      e.preventDefault();
      navigateParent();
    }

    if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault();
      navigateChild();
    }

    if (e.key === 'Escape') {
      closeMenu();
      selectedEl = null;
      if (selectedOverlayEl) selectedOverlayEl.style.display = 'none';
      if (hoveredEl) highlightHover(hoveredEl);
      else hideHighlight();
      notifyElementSelected(null);
    }
  }

  // ─── Menu ─────────────────────────────────────────────────────────────────
  function showMenu(el, clientX, clientY) {
    closeMenu();
    menuEl = document.createElement('div');
    menuEl.id = 'ep-menu';

    const breadcrumbs = getBreadcrumbElements(el);
    const breadcrumbHtml = breadcrumbs.map((node, idx) => {
      const isCurr = node === el;
      const tag = node.tagName.toLowerCase();
      const id = node.id ? `#${node.id}` : '';
      let cls = '';
      if (node.className && typeof node.className === 'string') {
        const firstCls = node.className.trim().split(/\s+/).filter(c => !c.startsWith('ep-'))[0];
        if (firstCls) cls = '.' + firstCls;
      }
      const label = `${tag}${id}${cls}`;
      return `<button class="ep-crumb-btn ${isCurr ? 'active' : ''}" data-crumb-index="${idx}">${escapeHtml(label)}</button>`;
    }).join('<span class="ep-crumb-sep">›</span>');

    const hasParent = el.parentElement &&
      el.parentElement !== document.body &&
      el.parentElement !== document.documentElement;
    const hasChildren = [...el.children].filter(c => !isEpElement(c)).length > 0;

    const styles = getComputedStylesInfo(el);

    menuEl.innerHTML = `
      <div class="ep-menu-header">
        <div class="ep-breadcrumbs-bar">${breadcrumbHtml}</div>
        <div class="ep-menu-nav">
          <button class="ep-nav-btn" id="ep-nav-parent" ${!hasParent ? 'disabled' : ''}>
            <span>↑</span> Parent
          </button>
          <button class="ep-nav-btn" id="ep-nav-child" ${!hasChildren ? 'disabled' : ''}>
            <span>↓</span> Child
          </button>
        </div>
      </div>

      ${styles ? `
      <div class="ep-styles-card">
        <!-- Row 1: Font Family & Size (Full Width) -->
        <div class="ep-style-row">
          <div class="ep-style-item ep-style-full" title="Click to copy font">
            <span class="ep-style-label">Font</span>
            <button class="ep-badge-btn" id="ep-copy-font" style="max-width: 190px;" title="Copy font family">
              ${escapeHtml(styles.primaryFont)} (${styles.fontSize} / ${styles.fontWeight})
            </button>
          </div>
        </div>
        <!-- Row 2: Dimensions & Text Color -->
        <div class="ep-style-row">
          <div class="ep-style-item" title="Element Dimensions">
            <span class="ep-style-label">Size</span>
            <span class="ep-badge-static">${styles.width}×${styles.height}</span>
          </div>
          <div class="ep-style-item" title="Click to copy text color">
            <span class="ep-style-label">Color</span>
            <button class="ep-badge-btn" id="ep-copy-textcolor">
              <span class="ep-color-swatch" style="background:${styles.textColorHex}"></span>
              <span>${styles.textColorHex}</span>
            </button>
          </div>
        </div>
        <!-- Row 3: Background & Radius -->
        <div class="ep-style-row">
          <div class="ep-style-item" title="Click to copy background color">
            <span class="ep-style-label">Bg</span>
            <button class="ep-badge-btn" id="ep-copy-bgcolor">
              <span class="ep-color-swatch" style="background:${styles.bgHex}"></span>
              <span>${styles.bgHex}</span>
            </button>
          </div>
          <div class="ep-style-item" title="Border Radius">
            <span class="ep-style-label">Radius</span>
            <span class="ep-badge-static">${styles.borderRadius || '0px'}</span>
          </div>
        </div>
      </div>
      ` : ''}

      <div class="ep-menu-list">
        <button class="ep-menu-item ep-copy-html">
          <div class="ep-icon">&lt;/&gt;</div><span>HTML</span>
        </button>
        <button class="ep-menu-item ep-copy-jsx">
          <div class="ep-icon">⚛</div><span>JSX</span>
        </button>
        <button class="ep-menu-item ep-copy-screenshot">
          <div class="ep-icon">📷</div><span>PNG Image</span>
        </button>
        <button class="ep-menu-item ep-snip-area">
          <div class="ep-icon">✂️</div><span>Area Snip</span>
        </button>
        <button class="ep-menu-item ep-copy-styles">
          <div class="ep-icon">🎨</div><span>CSS Rules</span>
        </button>
        <button class="ep-menu-item ep-copy-selector">
          <div class="ep-icon">#</div><span>Selector</span>
        </button>
        <button class="ep-menu-item ep-copy-text">
          <div class="ep-icon">T</div><span>Text</span>
        </button>
        <button class="ep-menu-item ep-save">
          <div class="ep-icon">📦</div><span>Export ZIP</span>
        </button>
      </div>
      <button class="ep-menu-close">✕ Close (Esc)</button>
    `;

    document.documentElement.appendChild(menuEl);
    positionMenu(clientX, clientY);

    // Breadcrumb clicks
    menuEl.querySelectorAll('.ep-crumb-btn').forEach(btn => {
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        const idx = parseInt(btn.getAttribute('data-crumb-index'), 10);
        selectBreadcrumb(idx);
      });
    });

    menuEl.querySelector('#ep-nav-parent')?.addEventListener('click', ev => {
      ev.stopPropagation();
      navigateParent();
    });

    menuEl.querySelector('#ep-nav-child')?.addEventListener('click', ev => {
      ev.stopPropagation();
      navigateChild();
    });

    // Style badge copy clicks
    if (styles) {
      menuEl.querySelector('#ep-copy-font')?.addEventListener('click', ev => {
        ev.stopPropagation();
        copyToClipboard(styles.primaryFont, `Font '${styles.primaryFont}' copied`);
      });
      menuEl.querySelector('#ep-copy-textcolor')?.addEventListener('click', ev => {
        ev.stopPropagation();
        copyToClipboard(styles.textColorHex, `Color ${styles.textColorHex} copied`);
      });
      menuEl.querySelector('#ep-copy-bgcolor')?.addEventListener('click', ev => {
        ev.stopPropagation();
        copyToClipboard(styles.bgHex, `Bg ${styles.bgHex} copied`);
      });
    }

    menuEl.querySelector('.ep-copy-html').addEventListener('click', ev => {
      ev.stopPropagation(); copyHtml(selectedEl || el);
    });
    menuEl.querySelector('.ep-copy-jsx').addEventListener('click', ev => {
      ev.stopPropagation(); copyJsx(selectedEl || el);
    });
    menuEl.querySelector('.ep-copy-screenshot').addEventListener('click', ev => {
      ev.stopPropagation(); copyScreenshotToClipboard(selectedEl || el);
    });
    menuEl.querySelector('.ep-snip-area').addEventListener('click', ev => {
      ev.stopPropagation();
      closeMenu();
      startAreaSnip();
    });
    menuEl.querySelector('.ep-copy-styles').addEventListener('click', ev => {
      ev.stopPropagation(); copyComputedCssRules(selectedEl || el);
    });
    menuEl.querySelector('.ep-copy-selector').addEventListener('click', ev => {
      ev.stopPropagation(); copySelector(selectedEl || el);
    });
    menuEl.querySelector('.ep-copy-text').addEventListener('click', ev => {
      ev.stopPropagation(); copyText(selectedEl || el);
    });
    menuEl.querySelector('.ep-save').addEventListener('click', ev => {
      ev.stopPropagation(); saveElement(selectedEl || el);
    });
    menuEl.querySelector('.ep-menu-close').addEventListener('click', ev => {
      ev.stopPropagation();
      closeMenu();
      selectedEl = null;
      if (selectedOverlayEl) selectedOverlayEl.style.display = 'none';
      hoveredEl = null;
      hideHighlight();
      notifyElementSelected(null);
    });
  }

  function positionMenu(clientX, clientY) {
    if (!menuEl) return;
    const mw = 275, mh = 330;
    const vw = window.innerWidth, vh = window.innerHeight;
    let x = clientX + 12, y = clientY + 12;
    if (x + mw > vw - 12) x = clientX - mw - 12;
    if (y + mh > vh - 12) y = clientY - mh - 12;
    x = Math.max(8, x); y = Math.max(8, y);
    menuEl.style.left = `${x + window.scrollX}px`;
    menuEl.style.top  = `${y + window.scrollY}px`;
    menuEl.style.position = 'absolute';
  }

  function refreshMenu(el) {
    const rect = menuEl?.getBoundingClientRect();
    const x = rect ? rect.left : window.innerWidth / 2;
    const y = rect ? rect.top  : window.innerHeight / 2;
    closeMenu();
    showMenu(el, x, y);
  }

  function closeMenu() {
    menuEl?.remove(); menuEl = null;
  }

  // ─── Actions ──────────────────────────────────────────────────────────────
  async function copyToClipboard(text, successMsg) {
    try {
      const isSecure = (typeof window !== 'undefined' && window.isSecureContext) || (typeof globalThis !== 'undefined' && globalThis.isSecureContext);
      if (typeof navigator !== 'undefined' && navigator.clipboard && isSecure) {
        await navigator.clipboard.writeText(text);
        showToast('✓', successMsg || 'Copied to clipboard');
        return true;
      }
    } catch {
      // Fallback below
    }

    try {
      const doc = typeof document !== 'undefined' ? document : null;
      if (!doc || typeof doc.createElement !== 'function') return false;
      const textarea = doc.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '-9999px';
      textarea.style.opacity = '0';
      const container = doc.body || doc.documentElement;
      if (!container) return false;
      container.appendChild(textarea);
      if (typeof textarea.focus === 'function') textarea.focus();
      if (typeof textarea.select === 'function') textarea.select();
      const successful = doc.execCommand ? doc.execCommand('copy') : false;
      textarea.remove();
      if (successful) {
        showToast('✓', successMsg || 'Copied to clipboard');
        return true;
      } else {
        showToast('✕', 'Copy failed');
        return false;
      }
    } catch {
      showToast('✕', 'Copy failed');
      return false;
    }
  }

  function copyText(el) {
    const text = (el.innerText || el.textContent || '').trim();
    copyToClipboard(text, 'Text copied to clipboard');
  }

  function copyHtml(el) {
    copyToClipboard(el.outerHTML, 'HTML copied to clipboard');
  }

  function copySelector(el) {
    const selector = getCssSelector(el);
    copyToClipboard(selector, 'CSS Selector copied');
  }

  function copyComputedCssRules(el) {
    const styles = getComputedStylesInfo(el);
    if (!styles) {
      showToast('✕', 'Unable to extract CSS');
      return;
    }
    const cssBlock = `font-family: ${styles.primaryFont}, sans-serif;
font-size: ${styles.fontSize};
font-weight: ${styles.fontWeight};
color: ${styles.textColorHex};
background-color: ${styles.bgHex};
width: ${styles.width}px;
height: ${styles.height}px;
${styles.borderRadius ? `border-radius: ${styles.borderRadius};\n` : ''}`;
    copyToClipboard(cssBlock, 'CSS styles copied to clipboard');
  }

  function htmlToJsx(html) {
    let jsx = html;
    jsx = jsx.replace(/\bclass=(["'][^"']*["'])/g, 'className=$1');
    jsx = jsx.replace(/\bfor=(["'][^"']*["'])/g, 'htmlFor=$1');
    jsx = jsx.replace(/\btabindex=/gi, 'tabIndex=');
    jsx = jsx.replace(/\bautocomplete=/gi, 'autoComplete=');
    jsx = jsx.replace(/\bautofocus=/gi, 'autoFocus=');
    jsx = jsx.replace(/\breadonly=/gi, 'readOnly=');
    jsx = jsx.replace(/\bmaxlength=/gi, 'maxLength=');
    jsx = jsx.replace(/\bminlength=/gi, 'minLength=');
    jsx = jsx.replace(/\browspan=/gi, 'rowSpan=');
    jsx = jsx.replace(/\bcolspan=/gi, 'colSpan=');
    jsx = jsx.replace(/\bsrcset=/gi, 'srcSet=');
    jsx = jsx.replace(/\bspellcheck=/gi, 'spellCheck=');
    jsx = jsx.replace(/<(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)([^>]*?)(\/?)>/gi, (match, tag, attrs, slash) => {
      if (slash === '/') return match;
      return `<${tag}${attrs} />`;
    });
    return jsx;
  }

  function copyJsx(el) {
    try {
      const jsx = htmlToJsx(el.outerHTML);
      copyToClipboard(jsx, 'JSX / React copied');
    } catch (e) {
      showToast('✕', 'Failed to generate JSX');
    }
  }

  async function copyScreenshotToClipboard(el) {
    showToast('⏳', 'Capturing screenshot...');
    try {
      const pngDataUrl = await captureElementScreenshot(el);
      const res = await fetch(pngDataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      showToast('✓', 'Screenshot copied to clipboard!');
    } catch (err) {
      showToast('✕', 'Screenshot copy failed');
    }
  }

  async function saveElement(el) {
    showToast('⏳', 'Building ZIP...');

    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `ep-${el.tagName.toLowerCase()}-${ts}`;
    const htmlContent = buildStandaloneHtml(el);

    try {
      const pngDataUrl = await captureElementScreenshot(el);
      downloadZip(pngDataUrl, htmlContent, filename, 'ZIP saved successfully');
    } catch (err) {
      downloadZip(createPlaceholderPng(), htmlContent, filename, 'ZIP saved (fallback screenshot)');
    }
  }

  function downloadZip(pngDataUrl, htmlContent, filename, successMessage) {
    safeSendMessage({
      action: 'downloadZip',
      pngDataUrl,
      htmlContent,
      filename
    }, (response, err) => {
      if (err || !response?.success) {
        showToast('✕', 'Save failed');
        return;
      }
      showToast('📦', successMessage || 'ZIP saved');
    });
  }

  // ─── Area Snip / Box Cropper Engine ───────────────────────────────────────
  let isSnipping = false;
  let snipOverlayEl = null;
  let snipBoxEl = null;
  let snipStartX = 0, snipStartY = 0;
  let snipEndX = 0, snipEndY = 0;

  function startAreaSnip() {
    if (isSnipping) return;
    const doc = inspectorHost?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.createElement !== 'function') return;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);

    isSnipping = true;
    hideHighlight();
    showToast('✂️', 'Drag & drop area di layar untuk crop/snip (Esc untuk batal)');

    snipOverlayEl = doc.createElement('div');
    snipOverlayEl.id = 'ep-snip-overlay';
    
    snipBoxEl = doc.createElement('div');
    snipBoxEl.id = 'ep-snip-box';
    snipOverlayEl.appendChild(snipBoxEl);

    const root = doc.documentElement || doc.body;
    if (root) root.appendChild(snipOverlayEl);

    snipOverlayEl.addEventListener('mousedown', onSnipMouseDown, true);
    if (win) win.addEventListener('keydown', onSnipKeyDown, true);
  }

  function stopAreaSnip() {
    if (!isSnipping) return;
    isSnipping = false;
    snipOverlayEl?.remove();
    snipOverlayEl = null;
    snipBoxEl = null;
    const doc = inspectorHost?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (win) {
      win.removeEventListener('mousemove', onSnipMouseMove, true);
      win.removeEventListener('mouseup', onSnipMouseUp, true);
      win.removeEventListener('keydown', onSnipKeyDown, true);
    }
  }

  function onSnipKeyDown(e) {
    if (!isSnipping) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      stopAreaSnip();
      showToast('✕', 'Snip dibatalkan');
    }
  }

  function onSnipMouseDown(e) {
    if (e.button !== 0) return; // only left click
    e.preventDefault();
    e.stopPropagation();
    
    snipStartX = e.clientX;
    snipStartY = e.clientY;
    snipEndX = e.clientX;
    snipEndY = e.clientY;

    updateSnipBox();
    if (snipBoxEl) snipBoxEl.style.display = 'block';

    window.addEventListener('mousemove', onSnipMouseMove, true);
    window.addEventListener('mouseup', onSnipMouseUp, true);
  }

  function onSnipMouseMove(e) {
    if (!isSnipping) return;
    e.preventDefault();
    e.stopPropagation();

    snipEndX = Math.max(0, Math.min(window.innerWidth, e.clientX));
    snipEndY = Math.max(0, Math.min(window.innerHeight, e.clientY));
    updateSnipBox();
  }

  function updateSnipBox() {
    if (!snipBoxEl) return;
    const x = Math.min(snipStartX, snipEndX);
    const y = Math.min(snipStartY, snipEndY);
    const w = Math.abs(snipEndX - snipStartX);
    const h = Math.abs(snipEndY - snipStartY);

    snipBoxEl.style.left = `${x}px`;
    snipBoxEl.style.top = `${y}px`;
    snipBoxEl.style.width = `${w}px`;
    snipBoxEl.style.height = `${h}px`;
    snipBoxEl.setAttribute('data-dimensions', `${w} × ${h}`);
  }

  async function onSnipMouseUp(e) {
    if (!isSnipping) return;
    e.preventDefault();
    e.stopPropagation();

    window.removeEventListener('mousemove', onSnipMouseMove, true);
    window.removeEventListener('mouseup', onSnipMouseUp, true);

    const x = Math.min(snipStartX, snipEndX);
    const y = Math.min(snipStartY, snipEndY);
    const w = Math.abs(snipEndX - snipStartX);
    const h = Math.abs(snipEndY - snipStartY);

    if (w < 4 || h < 4) {
      stopAreaSnip();
      return;
    }

    const cropRect = {
      left: x,
      top: y,
      width: w,
      height: h
    };

    stopAreaSnip();
    showToast('⏳', 'Memproses snip area...');

    try {
      const pngDataUrl = await captureCustomAreaScreenshot(cropRect);
      const res = await fetch(pngDataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      showToast('✓', `Area (${w}×${h}px) disalin ke clipboard!`);
    } catch (err) {
      showToast('✕', 'Gagal memproses crop area');
    }
  }

  async function captureCustomAreaScreenshot(cropRect) {
    const epEls = document.querySelectorAll('#ep-highlight-overlay, #ep-selected-overlay, #ep-tag-label, #ep-menu, #ep-toast, #ep-snip-overlay, #ep-snip-box');
    epEls.forEach(e => e.style.visibility = 'hidden');

    return new Promise((resolve, reject) => {
      safeSendMessage({ action: 'captureTab' }, (response, err) => {
        epEls.forEach(e => e.style.visibility = '');

        if (err) {
          reject(new Error(err.message));
          return;
        }

        if (!response || !response.dataUrl) {
          reject(new Error(response?.error || 'Capture failed'));
          return;
        }

        drawElementCrop(response.dataUrl, cropRect)
          .then(resolve)
          .catch(reject);
      });
    });
  }

  // ─── Screenshot: crop parent rect ─────────────────────────────────────────
  async function captureElementScreenshot(el) {
    const cropRect = getVisibleCropRect(el.getBoundingClientRect());
    if (cropRect.width < 1 || cropRect.height < 1) {
      throw new Error('Selected element is not visible');
    }

    const epEls = document.querySelectorAll('#ep-highlight-overlay, #ep-selected-overlay, #ep-tag-label, #ep-menu, #ep-toast, #ep-snip-overlay, #ep-snip-box');
    epEls.forEach(e => e.style.visibility = 'hidden');

    return new Promise((resolve, reject) => {
      safeSendMessage({ action: 'captureTab' }, (response, err) => {
        epEls.forEach(e => e.style.visibility = '');

        if (err) {
          reject(new Error(err.message));
          return;
        }

        if (!response || !response.dataUrl) {
          reject(new Error(response?.error || 'Capture failed'));
          return;
        }

        drawElementCrop(response.dataUrl, cropRect)
          .then(resolve)
          .catch(reject);
      });
    });
  }

  function getVisibleCropRect(rect) {
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const right = Math.min(window.innerWidth, rect.right);
    const bottom = Math.min(window.innerHeight, rect.bottom);
    return {
      left,
      top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top)
    };
  }

  async function drawElementCrop(dataUrl, cropRect) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scaleX = img.naturalWidth / window.innerWidth;
        const scaleY = img.naturalHeight / window.innerHeight;
        const sourceX = Math.round(cropRect.left * scaleX);
        const sourceY = Math.round(cropRect.top * scaleY);
        const sourceW = Math.max(1, Math.round(cropRect.width * scaleX));
        const sourceH = Math.max(1, Math.round(cropRect.height * scaleY));

        const canvas = document.createElement('canvas');
        canvas.width = sourceW;
        canvas.height = sourceH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sourceX, sourceY, sourceW, sourceH, 0, 0, sourceW, sourceH);

        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  // ─── Robust HTML Export Engine ────────────────────────────────────────────
  function extractHeadAssets() {
    const doc = (typeof document !== 'undefined' ? document : (inspectorHost?.ownerDocument || null));
    if (!doc || typeof doc.querySelectorAll !== 'function') return '';
    let headHtml = '';
    
    // 1. External stylesheets & fonts (convert href/src to absolute URL so it renders properly offline)
    doc.querySelectorAll('link[rel="stylesheet"], link[rel="preconnect"], link[rel="preload"][as="style"], link[rel="preload"][as="font"]').forEach(link => {
      const clone = link.cloneNode ? link.cloneNode(true) : link;
      if (link.href && clone.setAttribute) clone.setAttribute('href', link.href);
      headHtml += `  ${clone.outerHTML || ''}\n`;
    });

    // 2. Existing inline style blocks (filter out ep- extension styles)
    doc.querySelectorAll('style').forEach(style => {
      if (style.id && style.id.startsWith('ep-')) return;
      if (style.textContent && !style.textContent.includes('#ep-highlight-overlay')) {
        headHtml += `  ${style.outerHTML || ''}\n`;
      }
    });

    return headHtml;
  }

  function extractDocumentThemeInfo() {
    const doc = (typeof document !== 'undefined' ? document : (inspectorHost?.ownerDocument || null));
    if (!doc) return { htmlClasses: '', bodyClasses: '', htmlStyle: '', bodyStyle: '' };
    const htmlClasses = doc.documentElement?.className || '';
    const bodyClasses = doc.body?.className || '';
    const htmlStyle = doc.documentElement?.getAttribute ? (doc.documentElement.getAttribute('style') || '') : '';
    const bodyStyle = doc.body?.getAttribute ? (doc.body.getAttribute('style') || '') : '';
    
    return { htmlClasses, bodyClasses, htmlStyle, bodyStyle };
  }

  function getAllPageStylesSafe() {
    const doc = (typeof document !== 'undefined' ? document : (inspectorHost?.ownerDocument || null));
    if (!doc || !doc.styleSheets) return '';
    let css = '';
    [...doc.styleSheets].forEach(sheet => {
      try {
        [...(sheet.cssRules || [])].forEach(rule => {
          if (rule.cssText && !rule.cssText.startsWith('#ep-') && !rule.cssText.startsWith('.ep-')) {
            css += rule.cssText + '\n';
          }
        });
      } catch (e) {
        // Cross-origin stylesheet rules blocked by browser security
      }
    });
    return css;
  }

  function buildStandaloneHtml(el) {
    if (!el) return '';
    const headAssets = extractHeadAssets();
    const internalStyles = getAllPageStylesSafe();
    const { htmlClasses, bodyClasses, htmlStyle, bodyStyle } = extractDocumentThemeInfo();

    // Deep clone element and resolve relative img src / picture source to absolute URLs
    const clone = typeof el.cloneNode === 'function' ? el.cloneNode(true) : el;
    if (typeof clone.querySelectorAll === 'function') {
      clone.querySelectorAll('img').forEach(img => {
        if (img.src) img.setAttribute('src', img.src);
        if (img.srcset) img.setAttribute('srcset', img.srcset);
      });
      clone.querySelectorAll('source').forEach(src => {
        if (src.srcset) src.setAttribute('srcset', src.srcset);
        if (src.src) src.setAttribute('src', src.src);
      });
      clone.querySelectorAll('a').forEach(a => {
        if (a.href) a.setAttribute('href', a.href);
      });
    }
    const exportedOuterHtml = clone.outerHTML || '';

    return `<!DOCTYPE html>
<html lang="en" class="${escapeHtml(htmlClasses)}" style="${escapeHtml(htmlStyle)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Captured: ${escapeHtml(getElementLabel(el))}</title>
${headAssets}
  <style>
    /* Captured Styles */
${internalStyles}
    /* Element Picker Preview Container */
    body {
      margin: 0;
      padding: 32px;
      min-height: 100vh;
      box-sizing: border-box;
    }
    .ep-captured-root {
      display: inline-block;
      max-width: 100%;
    }
  </style>
</head>
<body class="${escapeHtml(bodyClasses)}" style="${escapeHtml(bodyStyle)}">
  <div class="ep-captured-root">
${exportedOuterHtml}
  </div>
  <script>
    console.log('Captured Element: ${escapeHtml(getElementLabel(el))}');
    console.log('Source URL: ${escapeHtml(typeof window !== "undefined" && window.location ? window.location.href : (el?.ownerDocument?.location?.href || ""))}');
    console.log('Timestamp: ${new Date().toISOString()}');
  <\/script>
</body>
</html>`;
  }

  function createPlaceholderPng() {
    try {
      const doc = (typeof document !== 'undefined' ? document : (inspectorHost?.ownerDocument || null));
      if (!doc || typeof doc.createElement !== 'function') return 'data:image/png;base64,';
      const c = doc.createElement('canvas');
      c.width = 400; c.height = 200;
      if (!c.getContext) return 'data:image/png;base64,';
      const ctx = c.getContext('2d');
      if (!ctx) return 'data:image/png;base64,';
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, 400, 200);
      ctx.strokeStyle = '#e2e8f0'; ctx.strokeRect(0.5, 0.5, 399, 199);
      ctx.fillStyle = '#64748b'; ctx.font = '14px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Screenshot unavailable', 200, 105);
      return c.toDataURL ? c.toDataURL('image/png') : 'data:image/png;base64,';
    } catch {
      return 'data:image/png;base64,';
    }
  }

  // ─── Toast ────────────────────────────────────────────────────────────────
  function showToast(icon, message) {
    if (!toastEl) return;
    toastEl.innerHTML = `<span class="ep-toast-icon">${icon}</span><span>${escapeHtml(message)}</span>`;
    toastEl.classList.add('ep-toast-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.classList.remove('ep-toast-show'), 2400);
  }

  // ─── Utils ────────────────────────────────────────────────────────────────
  function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ─── Message listener ─────────────────────────────────────────────────────
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'enablePicker') {
        enablePicker();
      } else if (message.action === 'disablePicker') {
        disablePicker();
      } else if (message.action === 'toggleFloatingInspector') {
        toggleFloatingInspector();
      } else if (message.action === 'startAreaSnip') {
        startAreaSnip();
      } else if (message.action === 'getPageDesignTokens') {
        try {
          const doc = typeof document !== 'undefined' ? document : null;
          const result = extractPageDesignTokens(doc);
          sendResponse(result);
        } catch (err) {
          sendResponse({
            ok: false,
            error: String(err?.message || err),
            tokens: [],
            stats: { scannedNodes: 0, totalExtracted: 0, uniqueTokens: 0, categories: {} }
          });
        }
        return true;
      } else if (message.action === 'getSelectedElementInfo') {
        const target = selectedEl || hoveredEl;
        if (target) {
          sendResponse(buildSelectedElementData(target));
        } else {
          sendResponse({ hasSelection: false });
        }
        return true;
      } else if (message.action === 'selectBreadcrumbIndex') {
        selectBreadcrumb(message.index);
      } else if (message.action === 'selectNav') {
        if (message.direction === 'parent') {
          navigateParent();
        } else if (message.direction === 'child') {
          navigateChild();
        }
      } else if (message.action === 'contextMenuAction') {
        const target = selectedEl || hoveredEl;
        if (!target) return;
        if (message.menuItemId === 'ep-copy-text') copyText(target);
        else if (message.menuItemId === 'ep-copy-html') copyHtml(target);
        else if (message.menuItemId === 'ep-copy-jsx') copyJsx(target);
        else if (message.menuItemId === 'ep-copy-selector') copySelector(target);
        else if (message.menuItemId === 'ep-copy-styles') copyComputedCssRules(target);
        else if (message.menuItemId === 'ep-copy-screenshot') copyScreenshotToClipboard(target);
        else if (message.menuItemId === 'ep-save') saveElement(target);
      }
      sendResponse({ ok: true });
      return true;
    });
  }

  // ─── Module Exports for Testing / Headless Environment ────────────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      extractPageDesignTokens,
      collectElementStyleCandidates,
      filterTokenCandidate,
      isElementVisible,
      getTokensHelper,
      getFloatingInspectorHelper,
      getComputedStylesInfo,
      getBreadcrumbList,
      buildSelectedElementData,
      parsePx,
      getCssSelector,
      isEpElement,
      EP_IDS,
      MAX_TOKEN_SCAN_NODES,
      MAX_PAGE_TOKENS,
      mountFloatingInspector,
      unmountFloatingInspector,
      toggleFloatingInspector,
      getInspectorHost: () => inspectorHost,
      getInspectorShadowRoot: () => inspectorShadowRoot,
      getInspectorTeardownCount: () => inspectorTeardownRegistry.size,
      getInspectorElements: () => inspectorElements,
      getInspectorGeometry: () => (currentInspectorGeometry ? { ...currentInspectorGeometry } : null),
      updateInspectorSummary,
      setSafeText,
      switchInspectorTab,
      notifyElementSelected,
      selectBreadcrumb,
      navigateParent,
      navigateChild,
      getSelectedElement: () => selectedEl,
      setSelectedElement: (el) => { selectedEl = el; },
      isRestrictedUrl,
      generateTokenExport,
      scanPageDesignTokens,
      executeElementAction,
      setInspectorTokensState,
      getInspectorTokens: () => currentInspectorTokens,
      getInspectorTokensState: () => inspectorTokensState
    };
  }

})();
