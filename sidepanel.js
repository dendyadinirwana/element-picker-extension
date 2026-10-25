// Element Picker Side Panel Logic (Open Inspector Architecture)

const GITHUB_REPO = 'dendyadinirwana/element-picker-extension';

const doc = typeof document !== 'undefined' ? document : null;
const getEl = (id) => (doc ? doc.getElementById(id) : null);

// ─── UI Element References ──────────────────────────────────────────────────
const toggleBtn = getEl('toggleBtn');
const snipBtn = getEl('snipBtn');
const btnLabel = getEl('btnLabel');
const statusStateText = getEl('statusStateText');
const statusDot = getEl('statusDot');
const versionTag = getEl('versionTag');
const tabStatusBadge = getEl('tabStatusBadge');

// Selected Element Inspection
const inspectContainer = getEl('inspectContainer');
const inspectEmpty = getEl('inspectEmpty');
const inspectContent = getEl('inspectContent');
const inspectTag = getEl('inspectTag');
const breadcrumbsContainer = getEl('breadcrumbsContainer');
const breadcrumbsTrail = getEl('breadcrumbsTrail');
const btnNavParent = getEl('btnNavParent');
const btnNavChild = getEl('btnNavChild');

// Visual Box Model Elements
const boxModelContainer = getEl('boxModelContainer');
const boxSizingBadge = getEl('boxSizingBadge');
const bmMarginTop = getEl('bmMarginTop');
const bmMarginRight = getEl('bmMarginRight');
const bmMarginBottom = getEl('bmMarginBottom');
const bmMarginLeft = getEl('bmMarginLeft');
const bmBorderTop = getEl('bmBorderTop');
const bmBorderRight = getEl('bmBorderRight');
const bmBorderBottom = getEl('bmBorderBottom');
const bmBorderLeft = getEl('bmBorderLeft');
const bmPaddingTop = getEl('bmPaddingTop');
const bmPaddingRight = getEl('bmPaddingRight');
const bmPaddingBottom = getEl('bmPaddingBottom');
const bmPaddingLeft = getEl('bmPaddingLeft');
const bmContentDim = getEl('bmContentDim');

// Computed Style Metric Elements
const valDim = getEl('valDim');
const valLayout = getEl('valLayout');
const valPadding = getEl('valPadding');
const valMargin = getEl('valMargin');
const valBorder = getEl('valBorder');
const valFont = getEl('valFont');
const valTextColor = getEl('valTextColor');
const valBgColor = getEl('valBgColor');
const swatchText = getEl('swatchText');
const txtTextColor = getEl('txtTextColor');
const swatchBg = getEl('swatchBg');
const txtBgColor = getEl('txtBgColor');

// Design Tokens Elements
const tokensSection = getEl('tokensSection');
const tokenStatsBadge = getEl('tokenStatsBadge');
const btnRefreshTokens = getEl('btnRefreshTokens');
const tokensLoading = getEl('tokensLoading');
const tokensRestricted = getEl('tokensRestricted');
const tokensError = getEl('tokensError');
const tokensErrorMsg = getEl('tokensErrorMsg');
const tokensEmpty = getEl('tokensEmpty');
const tokensReady = getEl('tokensReady');
const tokenFormatSelect = getEl('tokenFormatSelect');
const btnCopyTokens = getEl('btnCopyTokens');
const btnCopyTokensIcon = getEl('btnCopyTokensIcon');
const btnCopyTokensLabel = getEl('btnCopyTokensLabel');
const btnDownloadTokens = getEl('btnDownloadTokens');
const tokensFilterTabs = getEl('tokensFilterTabs');
const tokensList = getEl('tokensList');
const tokensTruncatedNotice = getEl('tokensTruncatedNotice');

// Action Buttons (Dedicated Export Section)
const actCopyHtml = getEl('actCopyHtml');
const actCopyJsx = getEl('actCopyJsx');
const actCopyPng = getEl('actCopyPng');
const actSnipArea = getEl('actSnipArea');
const actCopyCss = getEl('actCopyCss');
const actCopySelector = getEl('actCopySelector');
const actCopyText = getEl('actCopyText');
const actSaveZip = getEl('actSaveZip');

// OTA & Changelog Elements
const otaBanner = getEl('otaBanner');
const otaNewVerBadge = getEl('otaNewVerBadge');
const otaDesc = getEl('otaDesc');
const btnOtaDownload = getEl('btnOtaDownload');
const btnCheckUpdate = getEl('btnCheckUpdate');
const updateStatusText = getEl('updateStatusText');
const changelogList = getEl('changelogList');

// ─── State ──────────────────────────────────────────────────────────────────
let currentTabId = null;
let currentTabUrl = '';
let currentActiveVersion = '1.8.7';
let currentTokens = [];
let currentTokenStats = null;
let currentTokenFilter = 'all';
const MAX_RENDERED_TOKENS = 50;

// Changelog data (Baseline & Local Fallback)
const CHANGELOG_DATA = [
  {
    version: '1.8.7',
    date: '2026-10-25',
    highlights: [
      'Floating Inspector In-Page (Primary): Open Inspector-style floating overlay dalam closed Shadow DOM untuk isolasi style penuh.',
      'Toolbar Click Quick Toggle: Klik icon toolbar kini langsung toggle in-page inspector (bukan membuka Side Panel).',
      'Visual Box Model & Breadcrumbs: Diagram konsentrik box model, hirarki breadcrumbs, navigasi parent/child, serta metrik layout, tipografi, dan warna.',
      'Design Tokens & Exporters: Ekstraksi 6 format design tokens (CSS, SCSS, Tailwind, JSON, W3C DTCG, AI Markdown) dan 8 target exporter elemen (HTML, JSX, PNG, Snip, CSS, Selector, Text, ZIP).',
      'Side Panel Companion & Fallback: Tetap tersedia sebagai fallback manual dengan tombol launcher CTA dan sinkronisasi status dua arah.',
      'Keamanan & Halaman Terbatas: Rendering DOM aman bebas XSS (textContent murni), isolasi closed Shadow DOM, dan penanganan ramah halaman terbatas (chrome://, Web Store).'
    ]
  },
  {
    version: '1.8.6',
    date: '2026-10-25',
    highlights: [
      'Open Inspector UI Adoption: Desain Side Panel terpadu yang ringkas dan padat (hug content).',
      'Visual Box Model: Diagram konsentrik DevTools untuk Margin, Border, Padding, dan Content.',
      'Page Design Tokens: Pemindaian token warna, font, spacing, dan radius otomatis dari DOM.',
      'Enam Format Ekspor Token: CSS Custom Properties, Tailwind Config, JSON, SCSS, W3C DTCG, dan AI Markdown.',
      'Proteksi DOM & Keamanan: Rendering berbasis textContent murni tanpa interpolasi innerHTML untrusted.'
    ]
  },
  {
    version: '1.8.3',
    date: '2026-08-30',
    highlights: [
      'Live Dynamic Changelog: Changelog sinkron langsung dari GitHub Releases API.',
      'Auto-sync Release Notes: Release notes GitHub muncul otomatis di accordion changelog.',
      'Hug Content Fix: Section Export dan Selected Element fit-content rapat tanpa ruang kosong.'
    ]
  },
  {
    version: '1.8.2',
    date: '2026-08-30',
    highlights: [
      'UI Layout Fit-Content: Memperbaiki styling container flexbox agar card fit-content rapat.',
      'Peningkatan area scrollable sidebar.'
    ]
  },
  {
    version: '1.8.1',
    date: '2026-08-30',
    highlights: [
      'Fix Context Invalidation: Menambahkan safeSendMessage guard agar extension tidak crash saat reload.',
      'Auto teardown dan event unbind saat runtime extension invalid.'
    ]
  },
  {
    version: '1.8.0',
    date: '2026-08-30',
    highlights: [
      'Side Panel First: Extension otomatis membuka sidebar di sisi kanan browser.',
      'Shadcn UI & UI/UX Pro Max: Token warna modern, kontras tinggi, auto dark/light mode.',
      'Explicit CTA: Tombol utama "Activate picker" dan "Deactivate picker" dengan feedback status instan.',
      'Deep Computed Metrics: Menampilkan detail Box Model, display, position, padding, margin, border, typography.',
      'Area Snip (Box Cropper): Fitur crop canvas atau sembarang area layar (⌘/Ctrl+Shift+S).'
    ]
  }
];

// Initialize Manifest Version
if (typeof chrome !== 'undefined' && chrome.runtime?.getManifest) {
  const manifest = chrome.runtime.getManifest();
  if (manifest?.version) {
    currentActiveVersion = manifest.version;
    if (versionTag) versionTag.textContent = `v${manifest.version}`;
    if (btnCheckUpdate) btnCheckUpdate.textContent = `v${manifest.version} (Cek Update)`;
  }
}

// ─── Safe DOM Utilities ─────────────────────────────────────────────────────
function safeText(el, text) {
  if (!el) return;
  el.textContent = text === null || text === undefined ? '' : String(text);
}

function isExtensionValid() {
  try {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
  } catch {
    return false;
  }
}

function safeSendRuntimeMessage(message, callback) {
  if (!isExtensionValid()) {
    handleContextInvalidated();
    return;
  }
  try {
    chrome.runtime.sendMessage(message, (response) => {
      const err = chrome.runtime?.lastError;
      if (err && String(err.message || '').includes('Extension context invalidated')) {
        handleContextInvalidated();
        return;
      }
      if (typeof callback === 'function') {
        callback(response, err);
      }
    });
  } catch (err) {
    if (String(err?.message || '').includes('Extension context invalidated')) {
      handleContextInvalidated();
    }
  }
}

function safeSendTabMessage(tabId, message, callback) {
  if (!isExtensionValid() || !tabId) {
    handleContextInvalidated();
    return;
  }
  try {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const err = chrome.runtime?.lastError;
      if (err) {
        if (String(err.message || '').includes('Extension context invalidated')) {
          handleContextInvalidated();
          return;
        }
        if (String(err.message || '').includes('Receiving end does not exist') ||
            String(err.message || '').includes('Could not establish connection')) {
          handleMissingContentScript(err);
          if (typeof callback === 'function') callback(null, err);
          return;
        }
      }
      if (typeof callback === 'function') {
        callback(response, err);
      }
    });
  } catch (err) {
    if (String(err?.message || '').includes('Extension context invalidated')) {
      handleContextInvalidated();
    }
  }
}

function handleRestrictedTab() {
  updateUI(false);
  if (tabStatusBadge) safeText(tabStatusBadge, 'Restricted');
  if (inspectEmpty) {
    inspectEmpty.style.display = 'flex';
    const textDiv = inspectEmpty.querySelector ? inspectEmpty.querySelector('div:not(.empty-icon-wrap)') : (inspectEmpty.children?.[1] || null);
    if (textDiv) {
      safeText(textDiv, 'Halaman browser internal (chrome://, ekstensi, webstore) tidak dapat diinspeksi.');
    } else {
      safeText(inspectEmpty, 'Halaman browser internal (chrome://, ekstensi, webstore) tidak dapat diinspeksi.');
    }
  }
  if (inspectContent) inspectContent.style.display = 'none';
}

function handleMissingContentScript(err) {
  if (tabStatusBadge) safeText(tabStatusBadge, 'Not connected');
  if (inspectEmpty) {
    inspectEmpty.style.display = 'flex';
    const textDiv = inspectEmpty.querySelector ? inspectEmpty.querySelector('div:not(.empty-icon-wrap)') : (inspectEmpty.children?.[1] || null);
    if (textDiv) {
      safeText(textDiv, 'Content script belum siap atau belum terhubung. Silakan muat ulang tab.');
    } else {
      safeText(inspectEmpty, 'Content script belum siap atau belum terhubung. Silakan muat ulang tab.');
    }
  }
  if (inspectContent) inspectContent.style.display = 'none';
}

function handleContextInvalidated() {
  updateUI(false);
  if (tabStatusBadge) safeText(tabStatusBadge, 'Context invalidated');
  if (inspectEmpty) {
    inspectEmpty.style.display = 'flex';
    const textDiv = inspectEmpty.querySelector ? inspectEmpty.querySelector('div:not(.empty-icon-wrap)') : (inspectEmpty.children?.[1] || null);
    if (textDiv) {
      safeText(textDiv, 'Ekstensi telah dimuat ulang. Silakan tutup dan buka kembali Side Panel.');
    } else {
      safeText(inspectEmpty, 'Ekstensi telah dimuat ulang. Silakan tutup dan buka kembali Side Panel.');
    }
  }
  if (inspectContent) inspectContent.style.display = 'none';
}

function isRestrictedUrl(url) {
  if (!url) return true;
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

async function copyTextToClipboard(text) {
  if (typeof text !== 'string') text = String(text || '');
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '-9999px';
      textarea.setAttribute('readonly', '');
      document.body.appendChild(textarea);
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return Boolean(success);
    }
  } catch {
    return false;
  }
  return false;
}

function downloadString(content, filename, mimeType = 'text/plain') {
  try {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    if (typeof chrome !== 'undefined' && chrome.downloads?.download) {
      chrome.downloads.download({
        url,
        filename,
        saveAs: false
      }, (downloadId) => {
        if (chrome.runtime?.lastError || !downloadId) {
          triggerAnchorDownload(url, filename);
        } else {
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        }
      });
    } else {
      triggerAnchorDownload(url, filename);
    }
  } catch (err) {
    console.error('Download failed:', err);
  }
}

function triggerAnchorDownload(url, filename) {
  if (typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

// ─── Changelog Rendering (Safe DOM) ─────────────────────────────────────────
function renderChangelog(data = CHANGELOG_DATA, targetContainer = null) {
  const container = targetContainer || changelogList || (typeof document !== 'undefined' ? document.getElementById('changelogList') : null);
  if (!container) return;
  container.textContent = '';

  data.forEach((item, idx) => {
    const itemEl = document.createElement('div');
    itemEl.className = 'changelog-item';

    const headerEl = document.createElement('button');
    headerEl.type = 'button';
    headerEl.className = 'changelog-header';
    headerEl.setAttribute('role', 'button');
    headerEl.setAttribute('tabindex', '0');
    headerEl.setAttribute('data-idx', String(idx));
    headerEl.setAttribute('aria-expanded', idx === 0 ? 'true' : 'false');
    headerEl.setAttribute('aria-controls', `cb-${idx}`);

    const titleEl = document.createElement('span');
    titleEl.textContent = `v${item.version} `;
    const dateEl = document.createElement('span');
    dateEl.className = 'changelog-date';
    dateEl.textContent = `(${item.date})`;
    titleEl.appendChild(dateEl);

    // Chevron SVG indicator
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'chevron-icon');
    svg.setAttribute('id', `chev-${idx}`);
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '12');
    svg.setAttribute('height', '12');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.transition = 'transform 0.2s ease';
    svg.style.transform = idx === 0 ? 'rotate(180deg)' : 'rotate(0deg)';
    svg.style.color = 'var(--muted-foreground)';

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('d', 'M1.646 4.646a.5.5 0 0 1 .708 0L8 10.293l5.646-5.647a.5.5 0 0 1 .708.708l-6 6a.5.5 0 0 1-.708 0l-6-6a.5.5 0 0 1 0-.708z');
    svg.appendChild(path);

    headerEl.appendChild(titleEl);
    headerEl.appendChild(svg);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'changelog-body';
    bodyEl.id = `cb-${idx}`;
    bodyEl.style.display = idx === 0 ? 'flex' : 'none';

    (item.highlights || []).forEach(h => {
      const hEl = document.createElement('div');
      hEl.className = 'changelog-bullet';
      hEl.textContent = `• ${h}`;
      bodyEl.appendChild(hEl);
    });

    const toggleAccordion = () => {
      const isVisible = bodyEl.style.display === 'flex';
      bodyEl.style.display = isVisible ? 'none' : 'flex';
      svg.style.transform = isVisible ? 'rotate(0deg)' : 'rotate(180deg)';
      headerEl.setAttribute('aria-expanded', isVisible ? 'false' : 'true');
    };

    headerEl.addEventListener('click', toggleAccordion);
    headerEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleAccordion();
      }
    });

    itemEl.appendChild(headerEl);
    itemEl.appendChild(bodyEl);
    container.appendChild(itemEl);
  });
}

function renderOtaReleaseNotes(container, rawBody) {
  if (!container) return;
  container.textContent = '';

  if (!rawBody) {
    const p = document.createElement('div');
    p.textContent = 'Versi terbaru telah dirilis di GitHub dengan perbaikan dan peningkatan fitur.';
    container.appendChild(p);
    return;
  }

  const lines = rawBody.split('\n');
  let headerText = '';
  const items = [];

  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      if (!headerText) headerText = line.replace(/^#+\s*/, '');
      continue;
    }
    const cleanLine = line.replace(/^[-*•]\s+/, '');
    if (cleanLine) items.push(cleanLine);
  }

  if (headerText) {
    const hdr = document.createElement('div');
    hdr.className = 'ota-desc-header';
    hdr.textContent = headerText;
    container.appendChild(hdr);
  }

  if (items.length > 0) {
    const listEl = document.createElement('div');
    listEl.className = 'ota-desc-list';
    items.forEach(it => {
      const itemEl = document.createElement('div');
      itemEl.className = 'ota-desc-item';
      const bullet = document.createElement('span');
      bullet.className = 'ota-desc-bullet';
      bullet.textContent = '•';
      const text = document.createElement('span');
      text.textContent = it;
      itemEl.appendChild(bullet);
      itemEl.appendChild(text);
      listEl.appendChild(itemEl);
    });
    container.appendChild(listEl);
  } else {
    const p = document.createElement('div');
    p.textContent = 'Versi terbaru telah dirilis di GitHub dengan perbaikan dan peningkatan fitur.';
    container.appendChild(p);
  }
}

// ─── Breadcrumbs Rendering (Safe DOM) ───────────────────────────────────────
function renderBreadcrumbs(breadcrumbs, defaultLabel) {
  if (!breadcrumbsTrail) return;
  breadcrumbsTrail.textContent = '';

  const list = Array.isArray(breadcrumbs) ? breadcrumbs : [];
  if (list.length === 0) {
    const badge = document.createElement('span');
    badge.className = 'tag-badge';
    badge.textContent = defaultLabel || '<element>';
    breadcrumbsTrail.appendChild(badge);
    return;
  }

  list.forEach((crumb, idx) => {
    const btn = document.createElement('button');
    btn.className = `crumb-chip ${crumb.isCurrent ? 'active' : ''}`;
    btn.setAttribute('data-crumb-index', String(crumb.index !== undefined ? crumb.index : idx));
    btn.title = crumb.label || '';
    btn.textContent = crumb.label || '';

    btn.addEventListener('click', () => {
      const crumbIndex = parseInt(btn.getAttribute('data-crumb-index'), 10);
      if (!currentTabId || isNaN(crumbIndex)) return;
      chrome.tabs.sendMessage(currentTabId, { action: 'selectBreadcrumbIndex', index: crumbIndex }, () => {
        void chrome.runtime?.lastError;
      });
    });

    breadcrumbsTrail.appendChild(btn);

    if (idx < list.length - 1) {
      const sep = document.createElement('span');
      sep.className = 'crumb-divider';
      sep.textContent = '›';
      breadcrumbsTrail.appendChild(sep);
    }
  });
}

// ─── Visual Box Model Rendering ─────────────────────────────────────────────
function renderBoxModel(data) {
  const bm = data?.boxModel || {};
  const pad = bm.padding || {};
  const bor = bm.border || {};
  const mar = bm.margin || {};
  const cnt = bm.content || {};

  function parseVal(v, raw) {
    if (v !== undefined && v !== null && !isNaN(v)) return String(v);
    if (raw) {
      const num = parseFloat(raw);
      return !isNaN(num) ? String(num) : '0';
    }
    return '0';
  }

  const mt = parseVal(mar.top, mar.rawTop);
  const mr = parseVal(mar.right, mar.rawRight);
  const mb = parseVal(mar.bottom, mar.rawBottom);
  const ml = parseVal(mar.left, mar.rawLeft);

  const bt = parseVal(bor.top, bor.rawTop);
  const br = parseVal(bor.right, bor.rawRight);
  const bb = parseVal(bor.bottom, bor.rawBottom);
  const bl = parseVal(bor.left, bor.rawLeft);

  const pt = parseVal(pad.top, pad.rawTop);
  const pr = parseVal(pad.right, pad.rawRight);
  const pb = parseVal(pad.bottom, pad.rawBottom);
  const pl = parseVal(pad.left, pad.rawLeft);

  const st = data?.styles || {};
  const cw = cnt.width !== undefined ? cnt.width : (st.width || 0);
  const ch = cnt.height !== undefined ? cnt.height : (st.height || 0);

  if (boxSizingBadge) boxSizingBadge.textContent = bm.boxSizing || 'border-box';

  if (bmMarginTop) bmMarginTop.textContent = mt;
  if (bmMarginRight) bmMarginRight.textContent = mr;
  if (bmMarginBottom) bmMarginBottom.textContent = mb;
  if (bmMarginLeft) bmMarginLeft.textContent = ml;

  if (bmBorderTop) bmBorderTop.textContent = bt;
  if (bmBorderRight) bmBorderRight.textContent = br;
  if (bmBorderBottom) bmBorderBottom.textContent = bb;
  if (bmBorderLeft) bmBorderLeft.textContent = bl;

  if (bmPaddingTop) bmPaddingTop.textContent = pt;
  if (bmPaddingRight) bmPaddingRight.textContent = pr;
  if (bmPaddingBottom) bmPaddingBottom.textContent = pb;
  if (bmPaddingLeft) bmPaddingLeft.textContent = pl;

  if (bmContentDim) bmContentDim.textContent = `${cw} × ${ch}`;
}

// ─── Selected Element Details Rendering ─────────────────────────────────────
function renderElementInfo(data) {
  if (!data || !data.hasSelection) {
    if (inspectEmpty) inspectEmpty.style.display = 'flex';
    if (inspectContent) inspectContent.style.display = 'none';
    if (tabStatusBadge) tabStatusBadge.textContent = 'No selection';
    return;
  }

  if (inspectEmpty) inspectEmpty.style.display = 'none';
  if (inspectContent) inspectContent.style.display = 'flex';
  if (tabStatusBadge) tabStatusBadge.textContent = 'Live DOM';

  const st = data.styles || {};

  // Breadcrumbs & Hierarchy Navigation
  renderBreadcrumbs(data.breadcrumbs, data.label);
  if (btnNavParent) btnNavParent.disabled = !data.hasParent;
  if (btnNavChild) btnNavChild.disabled = !data.hasChildren;

  // Tag Badge
  safeText(inspectTag, data.label || '<element>');

  // Visual Box Model
  renderBoxModel(data);

  // Computed Style Readouts
  safeText(valDim, `${st.width || 0} × ${st.height || 0} px`);
  safeText(valLayout, `${st.display || 'block'} (${st.position || 'static'})`);
  safeText(valPadding, st.padding || '0px');
  safeText(valMargin, st.margin || '0px');
  safeText(valBorder, `${st.border || 'none'} (${st.borderRadius || '0px'})`);

  safeText(valFont, `${st.primaryFont || 'System'} (${st.fontSize || '16px'} / ${st.fontWeight || '400'})`);

  const textColor = st.textColorHex || '#000000';
  safeText(txtTextColor, textColor);
  if (swatchText) swatchText.style.backgroundColor = textColor;

  const bgColor = st.bgHex || '#ffffff';
  safeText(txtBgColor, bgColor);
  if (swatchBg) swatchBg.style.backgroundColor = bgColor;
}

// ─── Design Tokens Model & Exporters Integration ────────────────────────────
function getTokensHelper() {
  if (typeof DesignTokens !== 'undefined') {
    return DesignTokens;
  }
  if (typeof window !== 'undefined' && window.DesignTokens) {
    return window.DesignTokens;
  }
  if (typeof globalThis !== 'undefined' && globalThis.DesignTokens) {
    return globalThis.DesignTokens;
  }
  return null;
}

function generateTokenExport(format, tokens) {
  const dt = getTokensHelper();
  if (!dt) {
    console.warn('DesignTokens library not loaded');
    return '';
  }

  switch (format) {
    case 'css':
      return dt.toCssVariables(tokens);
    case 'tailwind':
      return dt.toTailwindConfig(tokens);
    case 'json':
      return dt.toJsonTokens(tokens);
    case 'scss':
      return dt.toScssVariables(tokens);
    case 'w3c':
      return dt.toW3cTokens(tokens);
    case 'markdown':
      return dt.toAiMarkdown(tokens);
    default:
      return dt.toCssVariables(tokens);
  }
}

function setTokensState(state, errorMsg = '') {
  if (tokensLoading) tokensLoading.style.display = state === 'loading' ? 'flex' : 'none';
  if (tokensRestricted) tokensRestricted.style.display = state === 'restricted' ? 'flex' : 'none';
  if (tokensError) tokensError.style.display = state === 'error' ? 'flex' : 'none';
  if (tokensEmpty) tokensEmpty.style.display = state === 'empty' ? 'flex' : 'none';
  if (tokensReady) tokensReady.style.display = state === 'ready' ? 'flex' : 'none';

  if (state === 'error' && tokensErrorMsg) {
    safeText(tokensErrorMsg, errorMsg || 'Unable to scan design tokens on this tab.');
  }

  if (tokenStatsBadge) {
    switch (state) {
      case 'loading':
        tokenStatsBadge.textContent = 'Scanning...';
        break;
      case 'restricted':
        tokenStatsBadge.textContent = 'Restricted';
        break;
      case 'error':
        tokenStatsBadge.textContent = 'Error';
        break;
      case 'empty':
        tokenStatsBadge.textContent = '0 tokens';
        break;
      case 'ready':
        tokenStatsBadge.textContent = `${currentTokens.length} tokens`;
        break;
    }
  }
}

function getFilteredTokens() {
  if (currentTokenFilter === 'all') {
    return currentTokens;
  }
  return currentTokens.filter(t => {
    const cat = String(t.category || '').toLowerCase();
    const filter = currentTokenFilter.toLowerCase();
    if (filter === 'color') return cat === 'color';
    if (filter === 'fontfamily') return cat === 'fontfamily' || cat === 'font-family';
    if (filter === 'fontsize') return cat === 'fontsize' || cat === 'font-size';
    if (filter === 'spacing') return cat === 'spacing' || cat === 'dimension' || cat === 'dimensions';
    if (filter === 'radius') return cat === 'radius' || cat === 'radii' || cat === 'border-radius';
    return cat === filter;
  });
}

function renderTokensList() {
  if (!tokensList) return;
  tokensList.textContent = '';

  const filtered = getFilteredTokens();

  if (filtered.length === 0) {
    const emptyRow = document.createElement('div');
    emptyRow.className = 'token-item';
    emptyRow.style.justifyContent = 'center';
    emptyRow.style.color = 'var(--muted-foreground)';
    emptyRow.textContent = 'Tidak ada token dalam kategori ini.';
    tokensList.appendChild(emptyRow);
    if (tokensTruncatedNotice) tokensTruncatedNotice.style.display = 'none';
    return;
  }

  const displayList = filtered.slice(0, MAX_RENDERED_TOKENS);

  displayList.forEach(token => {
    const itemEl = document.createElement('div');
    itemEl.className = 'token-item';
    if (token.selector) {
      itemEl.title = `Representative selector: ${token.selector}`;
    }

    const leftEl = document.createElement('div');
    leftEl.className = 'token-item-left';

    // Category / Swatch Indicator
    const indicator = document.createElement('span');
    indicator.className = 'token-indicator';
    const cat = String(token.category || '').toLowerCase();
    const val = token.canonicalValue || token.normalizedValue || token.value || '';

    if (cat === 'color') {
      indicator.classList.add('token-swatch');
      indicator.style.backgroundColor = val;
    } else if (cat === 'fontfamily' || cat === 'font-family') {
      indicator.textContent = 'Aa';
    } else if (cat === 'fontsize' || cat === 'font-size') {
      indicator.textContent = 'Tt';
    } else if (cat === 'spacing') {
      indicator.textContent = '↔';
    } else if (cat === 'radius' || cat === 'border-radius') {
      indicator.textContent = '▢';
    } else {
      indicator.textContent = '#';
    }
    leftEl.appendChild(indicator);

    // Metadata: Name and Value
    const metaEl = document.createElement('div');
    metaEl.className = 'token-meta';

    const nameEl = document.createElement('span');
    nameEl.className = 'token-name';
    nameEl.textContent = token.name || token.slug || 'token';
    metaEl.appendChild(nameEl);

    const valEl = document.createElement('span');
    valEl.className = 'token-val';
    valEl.textContent = val;
    metaEl.appendChild(valEl);

    leftEl.appendChild(metaEl);

    // Right: Occurrence Count badge & Quick-Copy button
    const rightEl = document.createElement('div');
    rightEl.className = 'token-item-right';

    if (token.count && token.count > 1) {
      const countBadge = document.createElement('span');
      countBadge.className = 'token-count-badge';
      countBadge.textContent = `${token.count}×`;
      rightEl.appendChild(countBadge);
    }

    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn-token-copy-mini';
    copyBtn.title = 'Copy token value';
    copyBtn.setAttribute('aria-label', `Copy token ${token.name || val}`);
    copyBtn.textContent = '📋';
    copyBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const copyVal = cat === 'color' && token.name ? `--${token.slug || token.name}: ${val};` : val;
      const ok = await copyTextToClipboard(copyVal);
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

  if (tokensTruncatedNotice) {
    if (filtered.length > MAX_RENDERED_TOKENS) {
      tokensTruncatedNotice.style.display = 'block';
      safeText(
        tokensTruncatedNotice,
        `Menampilkan ${MAX_RENDERED_TOKENS} dari ${filtered.length} token. Semua token disertakan saat Copy/Export.`
      );
    } else {
      tokensTruncatedNotice.style.display = 'none';
    }
  }
}

function fetchPageDesignTokens(tab) {
  if (!tab || !tab.id || isRestrictedUrl(tab.url)) {
    setTokensState('restricted');
    return;
  }

  setTokensState('loading');

  safeSendTabMessage(tab.id, { action: 'getPageDesignTokens' }, (response, err) => {
    if (err) {
      setTokensState('error', 'Content script belum siap. Silakan muat ulang tab.');
      return;
    }

    if (!response || !response.ok) {
      setTokensState('error', response?.error || 'Gagal memindai tokens.');
      return;
    }

    currentTokens = Array.isArray(response.tokens) ? response.tokens : [];
    currentTokenStats = response.stats || null;

    if (currentTokens.length === 0) {
      setTokensState('empty');
    } else {
      setTokensState('ready');
      renderTokensList();
    }
  });
}

// ─── Actions & Event Listeners ──────────────────────────────────────────────
function sendTabAction(menuItemId, btn) {
  if (!currentTabId) return;
  safeSendTabMessage(currentTabId, { action: 'contextMenuAction', menuItemId });

  if (btn) {
    btn.classList.add('flash-success');
    setTimeout(() => btn.classList.remove('flash-success'), 600);
  }
}

// 8 Element Export Actions
actCopyHtml?.addEventListener('click', () => sendTabAction('ep-copy-html', actCopyHtml));
actCopyJsx?.addEventListener('click', () => sendTabAction('ep-copy-jsx', actCopyJsx));
actCopyPng?.addEventListener('click', () => sendTabAction('ep-copy-screenshot', actCopyPng));
actSnipArea?.addEventListener('click', () => {
  if (!currentTabId) return;
  safeSendTabMessage(currentTabId, { action: 'startAreaSnip' });
});
actCopyCss?.addEventListener('click', () => sendTabAction('ep-copy-styles', actCopyCss));
actCopySelector?.addEventListener('click', () => sendTabAction('ep-copy-selector', actCopySelector));
actCopyText?.addEventListener('click', () => sendTabAction('ep-copy-text', actCopyText));
actSaveZip?.addEventListener('click', () => sendTabAction('ep-save', actSaveZip));

// Picker Toggle
toggleBtn?.addEventListener('click', () => {
  if (!isExtensionValid()) {
    handleContextInvalidated();
    return;
  }
  if (!currentTabId) return;
  if (isRestrictedUrl(currentTabUrl)) {
    handleRestrictedTab();
    return;
  }
  safeSendRuntimeMessage({ action: 'quickToggle' }, (response) => {
    if (!response || !response.success) {
      if (response?.restricted) {
        handleRestrictedTab();
      }
      return;
    }
    updateUI(response.newState);
  });
});

// Area Snip Button
snipBtn?.addEventListener('click', () => {
  if (!currentTabId) return;
  safeSendTabMessage(currentTabId, { action: 'startAreaSnip' });
});

// Hierarchy Step Navigation
btnNavParent?.addEventListener('click', () => {
  if (!currentTabId) return;
  safeSendTabMessage(currentTabId, { action: 'selectNav', direction: 'parent' });
});

btnNavChild?.addEventListener('click', () => {
  if (!currentTabId) return;
  safeSendTabMessage(currentTabId, { action: 'selectNav', direction: 'child' });
});

// Refresh Tokens Button
btnRefreshTokens?.addEventListener('click', async () => {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  if (tabs[0]) {
    fetchPageDesignTokens(tabs[0]);
  }
});

// Token Category Filter Tabs
tokensFilterTabs?.querySelectorAll('.token-filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    tokensFilterTabs.querySelectorAll('.token-filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTokenFilter = btn.getAttribute('data-filter') || 'all';
    renderTokensList();
  });
});

// Copy Tokens Button (Six Formats)
btnCopyTokens?.addEventListener('click', async () => {
  if (!currentTokens || currentTokens.length === 0) return;
  const format = tokenFormatSelect?.value || 'css';
  const exported = generateTokenExport(format, currentTokens);
  if (!exported) return;

  const success = await copyTextToClipboard(exported);
  if (btnCopyTokensLabel) {
    const originalText = btnCopyTokensLabel.textContent;
    btnCopyTokensLabel.textContent = success ? 'Copied!' : 'Failed';
    if (btnCopyTokensIcon) btnCopyTokensIcon.textContent = success ? '✓' : '✗';
    setTimeout(() => {
      btnCopyTokensLabel.textContent = originalText;
      if (btnCopyTokensIcon) btnCopyTokensIcon.textContent = '📋';
    }, 1800);
  }
});

// Download Tokens Button (Six Formats)
btnDownloadTokens?.addEventListener('click', () => {
  if (!currentTokens || currentTokens.length === 0) return;
  const format = tokenFormatSelect?.value || 'css';
  const exported = generateTokenExport(format, currentTokens);
  if (!exported) return;

  const fileMap = {
    css: { name: 'design-tokens.css', mime: 'text/css' },
    tailwind: { name: 'tailwind.config.js', mime: 'text/javascript' },
    json: { name: 'design-tokens.json', mime: 'application/json' },
    scss: { name: 'design-tokens.scss', mime: 'text/x-scss' },
    w3c: { name: 'design-tokens.tokens.json', mime: 'application/json' },
    markdown: { name: 'design-tokens.md', mime: 'text/markdown' }
  };

  const meta = fileMap[format] || fileMap.css;
  downloadString(exported, meta.name, meta.mime);
});

// ─── UI Status Synchronization ──────────────────────────────────────────────
function updateUI(isActive) {
  if (isActive) {
    toggleBtn?.classList.add('active');
    toggleBtn?.setAttribute('aria-pressed', 'true');
    if (btnLabel) safeText(btnLabel, 'Deactivate picker');
    if (statusStateText) safeText(statusStateText, 'ACTIVE');
    if (statusDot) statusDot.style.display = 'inline-block';
  } else {
    toggleBtn?.classList.remove('active');
    toggleBtn?.setAttribute('aria-pressed', 'false');
    if (btnLabel) safeText(btnLabel, 'Activate picker');
    if (statusStateText) safeText(statusStateText, 'OFF');
    if (statusDot) statusDot.style.display = 'none';
  }
}

// ─── OTA Updates Checker & GitHub Releases Sync ──────────────────────────────
async function fetchGithubReleasesAndChangelog() {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=10&_t=${Date.now()}`, {
      headers: { 'Accept': 'application/vnd.github.v3+json' }
    });

    if (res.ok) {
      const releases = await res.json();
      if (Array.isArray(releases) && releases.length > 0) {
        const dynamicChangelog = releases.map(rel => {
          const ver = (rel.tag_name || '').replace(/^v/, '');
          const dateStr = rel.published_at ? rel.published_at.slice(0, 10) : new Date().toISOString().slice(0, 10);

          let highlights = [];
          if (rel.body) {
            highlights = rel.body
              .split('\n')
              .map(l => l.trim().replace(/^[-*•]\s+/, '').replace(/^###\s+/, '').replace(/^##\s+/, ''))
              .filter(l => l.length > 0 && !l.startsWith('#'));
          }
          if (highlights.length === 0) {
            highlights = [rel.name || `Release v${ver}`];
          }

          return {
            version: ver,
            date: dateStr,
            highlights
          };
        });

        if (dynamicChangelog.length > 0) {
          renderChangelog(dynamicChangelog);
        }
      }
    }
  } catch (err) {
    console.warn('[Element Picker] Gagal fetch GitHub releases changelog:', err);
  }
}

async function checkGithubOTA(isManual = false) {
  if (btnCheckUpdate && isManual) btnCheckUpdate.textContent = `v${currentActiveVersion} (Memeriksa...)`;

  fetchGithubReleasesAndChangelog();

  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/vnd.github.v3+json' }
    });

    if (!res.ok) {
      const rawRes = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/manifest.json?_t=${Date.now()}`);
      if (rawRes.ok) {
        const rawManifest = await rawRes.json();
        handleVersionCheck(rawManifest.version, null, isManual);
        return;
      }
      throw new Error('Gagal mengakses GitHub API');
    }

    const release = await res.json();
    const remoteTag = (release.tag_name || '').replace(/^v/, '');
    handleVersionCheck(remoteTag, release, isManual);
  } catch (err) {
    if (btnCheckUpdate) btnCheckUpdate.textContent = `v${currentActiveVersion} (Cek Update)`;
    if (isManual) alert('Tidak dapat terhubung ke GitHub: ' + err.message);
  }
}

function handleVersionCheck(remoteVersion, releaseData, isManual) {
  if (!remoteVersion) return;

  const isNewer = compareVersions(remoteVersion, currentActiveVersion) > 0;
  if (isNewer) {
    if (otaBanner) otaBanner.style.display = 'flex';
    if (otaNewVerBadge) otaNewVerBadge.textContent = `v${remoteVersion}`;
    if (otaDesc) renderOtaReleaseNotes(otaDesc, releaseData?.body);
    if (btnCheckUpdate) btnCheckUpdate.textContent = `v${currentActiveVersion} (Ada Update v${remoteVersion})`;

    if (btnOtaDownload) {
      btnOtaDownload.onclick = () => {
        downloadAndReloadUpdate(remoteVersion, releaseData);
      };
    }
  } else {
    if (otaBanner) otaBanner.style.display = 'none';
    if (btnCheckUpdate) btnCheckUpdate.textContent = `v${currentActiveVersion} (Cek Update)`;
    if (isManual) {
      alert(`Extension sudah versi terbaru (v${currentActiveVersion}).`);
    }
  }
}

function compareVersions(v1, v2) {
  const p1 = String(v1 || '').split('.').map(Number);
  const p2 = String(v2 || '').split('.').map(Number);
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

function downloadAndReloadUpdate(version, releaseData) {
  const downloadUrl = releaseData?.assets?.[0]?.browser_download_url || `https://github.com/${GITHUB_REPO}/archive/refs/heads/main.zip`;

  chrome.downloads.download({
    url: downloadUrl,
    filename: `element-picker-v${version}.zip`,
    saveAs: false
  }, () => {
    if (chrome.runtime?.lastError) {
      window.open(`https://github.com/${GITHUB_REPO}/releases/latest`, '_blank');
      return;
    }
    alert(`Update v${version} berhasil diunduh ke folder Downloads! Ekstensi akan otomatis di-reload.`);
    setTimeout(() => {
      chrome.runtime.reload();
    }, 1000);
  });
}

btnCheckUpdate?.addEventListener('click', () => checkGithubOTA(true));

// ─── Initialization & Listeners ─────────────────────────────────────────────
async function initPanel() {
  if (!isExtensionValid() || typeof chrome === 'undefined' || !chrome.tabs?.query) {
    handleContextInvalidated();
    return;
  }

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
    if (!tabs[0]?.id) return;

    currentTabId = tabs[0].id;
    currentTabUrl = tabs[0].url || '';
    const currentTab = tabs[0];

    if (isRestrictedUrl(currentTabUrl)) {
      handleRestrictedTab();
      fetchPageDesignTokens(currentTab);
      return;
    }

    const result = await chrome.storage?.local?.get([`picker_active_${currentTabId}`]).catch(() => ({}));
    const isActive = Boolean(result?.[`picker_active_${currentTabId}`]);
    updateUI(isActive);

    // Request currently selected element state from tab
    safeSendTabMessage(currentTabId, { action: 'getSelectedElementInfo' }, (response, err) => {
      if (err) {
        handleMissingContentScript(err);
        return;
      }
      if (response?.hasSelection) {
        renderElementInfo(response);
      } else {
        renderElementInfo(null);
      }
    });

    // Extract page design tokens
    fetchPageDesignTokens(currentTab);
  } catch (err) {
    if (String(err?.message || '').includes('Extension context invalidated')) {
      handleContextInvalidated();
    }
  }
}

// Render baseline changelog and check OTA if in browser environment
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  renderChangelog();
  fetchGithubReleasesAndChangelog();
  checkGithubOTA(false);
  initPanel();
}

// Listen for updates from content script
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'elementSelected') {
      renderElementInfo(message.data);
    } else if (message.action === 'elementDeselected') {
      renderElementInfo(null);
    }
  });
}

// Sync picker active state from storage
if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && currentTabId && changes[`picker_active_${currentTabId}`]) {
      updateUI(Boolean(changes[`picker_active_${currentTabId}`].newValue));
    }
  });
}

// Re-init on tab switch or page load complete
if (typeof chrome !== 'undefined' && chrome.tabs?.onActivated) {
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    currentTabId = tabId;
    initPanel();
  });
}

if (typeof chrome !== 'undefined' && chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (tabId === currentTabId && changeInfo.status === 'complete') {
      initPanel();
    }
  });
}

// Export for Node.js unit testing if present
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    compareVersions,
    generateTokenExport,
    isRestrictedUrl,
    CHANGELOG_DATA,
    renderChangelog,
    initPanel,
    updateUI,
    isExtensionValid,
    handleRestrictedTab,
    handleMissingContentScript,
    handleContextInvalidated,
    safeSendRuntimeMessage,
    safeSendTabMessage
  };
}