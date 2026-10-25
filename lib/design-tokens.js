/**
 * Design Tokens Model & Utilities
 *
 * Deterministic pure token model, normalization, collision-safe naming,
 * CSS/HTML-safe escaping, and bounded input handling for Element Picker.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DesignTokens = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DIMENSION_CATEGORIES = new Set([
    'spacing',
    'dimension',
    'dimensions',
    'radius',
    'radii',
    'border-radius',
    'borderradius',
    'font-size',
    'font-sizes',
    'fontsize',
    'fontsizes'
  ]);

  const VALID_DTCG_TYPES = new Set([
    'color',
    'dimension',
    'fontFamily',
    'fontWeight',
    'duration',
    'cubicBezier',
    'number',
    'shadow',
    'border',
    'transition',
    'gradient',
    'typography'
  ]);

  const VALID_TAILWIND_GROUPS = [
    'colors',
    'fontFamily',
    'spacing',
    'borderRadius',
    'fontSize'
  ];

  /**
   * Normalizes a CSS / design token value by category.
   * Ensures deterministic format for matching and deduplication.
   *
   * @param {string|number|null|undefined} value - Raw value
   * @param {string} [category=''] - Token category (color, spacing, dimension, font-family, etc.)
   * @returns {string} Normalized value string
   */
  function normalizeTokenValue(value, category = '') {
    if (value === null || value === undefined) {
      return '';
    }

    const cat = String(category || '').toLowerCase().trim();

    // If number, treat dimensions/spacing with px
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return '';
      if (DIMENSION_CATEGORIES.has(cat)) {
        return `${value}px`;
      }
      return String(value);
    }

    let str = String(value).trim();
    if (!str) {
      return '';
    }

    // Collapse multiple internal spaces
    str = str.replace(/\s+/g, ' ');

    // Color normalization
    if (cat === 'color' || /^(#|rgb|rgba|hsl|hsla)/i.test(str) || str.toLowerCase() === 'transparent') {
      const lower = str.toLowerCase();
      if (lower === 'transparent' || lower === 'rgba(0, 0, 0, 0)' || lower === 'rgba(0,0,0,0)') {
        return 'transparent';
      }

      // Hex 3-digit: #rgb -> #rrggbb
      const hex3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lower);
      if (hex3) {
        return `#${hex3[1]}${hex3[1]}${hex3[2]}${hex3[2]}${hex3[3]}${hex3[3]}`;
      }

      // Hex 4-digit: #rgba -> #rrggbbaa
      const hex4 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lower);
      if (hex4) {
        return `#${hex4[1]}${hex4[1]}${hex4[2]}${hex4[2]}${hex4[3]}${hex4[3]}${hex4[4]}${hex4[4]}`;
      }

      // Hex 6 or 8 digits
      if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(lower)) {
        return lower;
      }

      // rgb / rgba normalization
      const rgbaMatch = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(str);
      if (rgbaMatch) {
        const r = Math.min(255, Math.max(0, parseInt(rgbaMatch[1], 10)));
        const g = Math.min(255, Math.max(0, parseInt(rgbaMatch[2], 10)));
        const b = Math.min(255, Math.max(0, parseInt(rgbaMatch[3], 10)));
        const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;

        if (a === 0) {
          return 'transparent';
        }
        if (a === 1) {
          const hexR = r.toString(16).padStart(2, '0');
          const hexG = g.toString(16).padStart(2, '0');
          const hexB = b.toString(16).padStart(2, '0');
          return `#${hexR}${hexG}${hexB}`;
        }
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      }

      return lower;
    }

    // Dimensions, spacing, radius, font-size
    if (DIMENSION_CATEGORIES.has(cat) || /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(px|rem|em|%|vh|vw|pt)?$/i.test(str)) {
      const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(px|rem|em|%|vh|vw|pt)?$/i.exec(str);
      if (match) {
        const num = parseFloat(match[1]);
        const unit = match[2] || (DIMENSION_CATEGORIES.has(cat) ? 'px' : '');
        return `${num}${unit}`;
      }
    }

    // Font-family
    if (cat === 'font-family') {
      return str
        .split(',')
        .map(part => part.trim())
        .filter(Boolean)
        .join(', ');
    }

    return str;
  }

  /**
   * Generates a stable, lowercase kebab-case slug for token naming.
   *
   * @param {string} name - Raw token name or identifier
   * @param {string} [prefix=''] - Optional category or namespace prefix
   * @returns {string} Sanitized slug string
   */
  function slugifyTokenName(name, prefix = '') {
    if (name === null || name === undefined) {
      name = '';
    }

    let clean = String(name)
      .trim()
      .replace(/^--/, '') // strip CSS custom property prefix if provided
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const cleanPrefix = String(prefix || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (cleanPrefix) {
      if (!clean) {
        clean = cleanPrefix;
      } else if (clean === cleanPrefix || clean.startsWith(cleanPrefix + '-')) {
        // Prefix is already part of the slug, do not duplicate
      } else {
        clean = `${cleanPrefix}-${clean}`;
      }
    }

    return clean || 'token';
  }

  /**
   * Deduplicates token candidates by category + normalized value,
   * assigns deterministic collision-safe slugs independent of input order,
   * and updates occurrence counts.
   *
   * @param {Array<Object>} tokens - Raw extracted token candidates
   * @param {Object} [options={}] - Options (prefix, onDuplicate)
   * @returns {Array<Object>} Unique deduplicated tokens
   */
  function dedupeTokens(tokens, options = {}) {
    if (!Array.isArray(tokens)) {
      return [];
    }

    const seenValues = new Map(); // key: category:normalizedValue -> token
    const uniqueTokens = [];

    for (const rawToken of tokens) {
      if (!rawToken || typeof rawToken !== 'object') {
        continue;
      }

      const category = String(rawToken.category || 'other').toLowerCase().trim();
      const normalizedValue = normalizeTokenValue(rawToken.value, category);

      if (!normalizedValue) {
        continue;
      }

      const key = `${category}:${normalizedValue}`;

      if (seenValues.has(key)) {
        const existing = seenValues.get(key);
        existing.count = (Number(existing.count) || 1) + (Number(rawToken.count) || 1);

        const incomingSelectors = [
          ...(Array.isArray(rawToken.selectors) ? rawToken.selectors : []),
          ...(rawToken.selector ? [rawToken.selector] : [])
        ].filter(selector => typeof selector === 'string' && selector.length > 0);
        if (!Array.isArray(existing.selectors)) {
          existing.selectors = existing.selector ? [existing.selector] : [];
        }
        for (const selector of incomingSelectors) {
          if (!existing.selectors.includes(selector)) existing.selectors.push(selector);
        }

        if (typeof options.onDuplicate === 'function') {
          options.onDuplicate(existing, rawToken);
        }
        continue;
      }

      // New unique token candidate
      const token = { ...rawToken };
      token.selectors = Array.isArray(rawToken.selectors) ? [...rawToken.selectors] : [];
      if (rawToken.selector && !token.selectors.includes(rawToken.selector)) {
        token.selectors.push(rawToken.selector);
      }
      token.category = category;
      token.value = rawToken.value;
      token.normalizedValue = normalizedValue;
      token.count = Number(rawToken.count) || 1;

      const rawName = token.name || token.id || `${category}-${normalizedValue}`;
      token._baseSlug = slugifyTokenName(rawName, options.prefix);
      token._baseName = token.name || token._baseSlug;

      seenValues.set(key, token);
      uniqueTokens.push(token);
    }

    // Group unique tokens by _baseSlug to assign collision suffixes deterministically
    const tokensByBaseSlug = new Map();
    for (const item of uniqueTokens) {
      if (!tokensByBaseSlug.has(item._baseSlug)) {
        tokensByBaseSlug.set(item._baseSlug, []);
      }
      tokensByBaseSlug.get(item._baseSlug).push(item);
    }

    const sortedBaseSlugs = Array.from(tokensByBaseSlug.keys()).sort();
    const usedSlugs = new Set();

    for (const baseSlug of sortedBaseSlugs) {
      const group = tokensByBaseSlug.get(baseSlug);
      // Sort group deterministically by normalized value then category so input arrival order does not affect naming
      group.sort((a, b) => {
        const valCmp = String(a.normalizedValue).localeCompare(String(b.normalizedValue));
        if (valCmp !== 0) return valCmp;
        return String(a.category).localeCompare(String(b.category));
      });

      for (let i = 0; i < group.length; i++) {
        const item = group[i];
        let slug = baseSlug;
        if (i > 0 || usedSlugs.has(slug)) {
          let suffix = 2;
          while (usedSlugs.has(`${baseSlug}-${suffix}`)) {
            suffix++;
          }
          slug = `${baseSlug}-${suffix}`;
          if (item.name && i > 0) {
            item.name = `${item.name}-${suffix}`;
          }
        }
        item.slug = slug;
        usedSlugs.add(slug);
        delete item._baseSlug;
        delete item._baseName;
      }
    }

    return uniqueTokens;
  }

  /**
   * Neutralizes CSS declaration/ruleset delimiters for use in a CSS stylesheet value.
   * Also neutralizes trailing backslashes that would escape the declaration terminator (;).
   *
   * @param {string|null|undefined} value - CSS value to escape
   * @returns {string} Sanitized and escaped CSS value
   */
  function escapeCssValue(value) {
    if (value === null || value === undefined) {
      return '';
    }

    let str = String(value);

    // Strip null bytes and control chars
    str = str.replace(/\0/g, '');

    // Replace newlines and carriage returns with single space
    str = str.replace(/[\r\n]+/g, ' ');

    // Neutralize CSS comments /* ... */
    str = str.replace(/\/\*/g, '/ *').replace(/\*\//g, '* /');

    // Neutralize HTML tags / closing tags to prevent breakout from <style>
    str = str.replace(/</g, '\\3c ').replace(/>/g, '\\3e ');

    // Neutralize semicolons (prevents declaration breakout)
    str = str.replace(/;/g, '\\3b ');

    // Neutralize curly braces (prevents ruleset breakout)
    str = str.replace(/\{/g, '\\7b ').replace(/\}/g, '\\7d ');

    str = str.trim();

    // Neutralize trailing backslashes that would escape the statement terminator (;)
    const trailingSlashes = str.match(/\\+$/);
    if (trailingSlashes && trailingSlashes[0].length % 2 !== 0) {
      str += '\\';
    }

    return str;
  }

  /**
   * Validates and constrains a CSS selector for exporter use.
   * Safely rejects selectors with HTML closing tags (</style>), curly braces, semicolons, or control chars.
   *
   * @param {string|null|undefined} selector
   * @returns {string} Validated selector
   */
  function validateCssSelector(selector) {
    if (selector === undefined || selector === null) {
      return ':root';
    }
    if (typeof selector !== 'string') {
      throw new TypeError('Invalid CSS selector: must be a string');
    }
    const trimmed = selector.trim();
    if (!trimmed) {
      return ':root';
    }

    // Must not contain null bytes or control characters
    if (/[\x00-\x1f\x7f]/.test(trimmed)) {
      throw new Error('Invalid CSS selector: contains control characters');
    }

    // Prevent <style> / HTML tag breakout
    if (/[<>]/.test(trimmed)) {
      throw new Error("Invalid CSS selector: contains forbidden characters '<' or '>'");
    }

    // Prevent ruleset / declaration breakout
    if (/[\{\};]/.test(trimmed)) {
      throw new Error("Invalid CSS selector: contains forbidden characters '{', '}', or ';'");
    }

    // Prevent CSS comments
    if (/\/\*|\*\//.test(trimmed)) {
      throw new Error('Invalid CSS selector: comments are not allowed');
    }

    // Prevent backslash escaping in selector
    if (/\\/.test(trimmed)) {
      throw new Error('Invalid CSS selector: backslashes are not allowed');
    }

    return trimmed;
  }

  /**
   * Caps the number of tokens to prevent unbounded memory or UI freezing,
   * returning a defensive slice and optionally notifying via callback.
   *
   * @param {Array<any>} tokens - Array of tokens
   * @param {number} [maxTokens=1000] - Maximum allowed token count
   * @param {Function} [onTruncate] - Optional callback receiving truncation stats
   * @returns {Array<any>} Bounded array copy
   */
  function limitTokens(tokens, maxTokens = 1000, onTruncate) {
    if (!Array.isArray(tokens)) {
      return [];
    }

    const limit = typeof maxTokens === 'number' && maxTokens >= 0 && !Number.isNaN(maxTokens)
      ? Math.floor(maxTokens)
      : 1000;

    if (tokens.length <= limit) {
      return tokens.slice();
    }

    const bounded = tokens.slice(0, limit);
    if (typeof onTruncate === 'function') {
      onTruncate({
        total: tokens.length,
        limit,
        truncatedCount: tokens.length - limit
      });
    }

    return bounded;
  }

  /**
   * Maps an extracted token category to canonical exporter groups:
   * colors -> 'color'
   * fonts -> 'fontFamily'
   * font sizes / spacing / radius -> 'dimensions'
   *
   * @param {string} category
   * @returns {string} Canonical category key
   */
  function mapTokenCategory(category) {
    const cat = String(category || '').toLowerCase().trim();
    if (cat === 'color' || cat === 'colors') {
      return 'color';
    }
    if (
      cat === 'font-family' ||
      cat === 'fonts' ||
      cat === 'font' ||
      cat === 'fontfamily' ||
      cat === 'typography'
    ) {
      return 'fontFamily';
    }
    if (
      cat === 'font-size' ||
      cat === 'font-sizes' ||
      cat === 'fontsize' ||
      cat === 'fontsizes' ||
      cat === 'spacing' ||
      cat === 'radius' ||
      cat === 'radii' ||
      cat === 'border-radius' ||
      cat === 'borderradius' ||
      cat === 'dimension' ||
      cat === 'dimensions'
    ) {
      return 'dimensions';
    }
    return cat || 'other';
  }

  /**
   * Prepares and normalizes a token list for exporters:
   * Maps categories deterministically, sorts stably, and guarantees collision-free names.
   * Uses Map/null object lookups to prevent prototype collision issues (__proto__, constructor, toString).
   *
   * @param {Array<Object>} tokens
   * @returns {Array<Object>} Normalized tokens ready for formatting
   */
  function prepareTokens(tokens) {
    if (!tokens || !Array.isArray(tokens)) {
      return [];
    }

    const categoryRank = new Map([
      ['color', 1],
      ['fontFamily', 2],
      ['dimensions', 3]
    ]);

    const items = [];
    for (const raw of tokens) {
      if (!raw || typeof raw !== 'object') continue;
      const normalized = raw.normalizedValue || normalizeTokenValue(raw.value, raw.category) || (raw.value !== undefined && raw.value !== null ? String(raw.value).trim() : '');
      if (!normalized) continue;

      const mappedCategory = mapTokenCategory(raw.category);
      const rawName = raw.name || '';
      const rawSlug = raw.slug || '';

      // If no explicit inner name, derive from slug or value
      let innerName = rawName;
      if (!innerName && rawSlug) {
        innerName = rawSlug.replace(new RegExp(`^(${mappedCategory}|color|font-family|font|fonts|dimensions|dimension|spacing|radius)-`), '');
      }
      if (!innerName) {
        innerName = slugifyTokenName(raw.id || normalized);
      }
      innerName = slugifyTokenName(innerName);

      // CSS/SCSS slug
      let slug = rawSlug;
      if (!slug) {
        const prefix = mappedCategory === 'fontFamily' ? 'font' : mappedCategory;
        slug = slugifyTokenName(innerName, prefix);
      } else {
        slug = slugifyTokenName(slug);
      }

      items.push({
        ...raw,
        mappedCategory,
        value: normalized,
        normalizedValue: normalized,
        name: innerName,
        slug,
        count: Number(raw.count) || 1
      });
    }

    // Sort deterministically: category rank, category name, token name, token value, token slug
    items.sort((a, b) => {
      const rankA = categoryRank.has(a.mappedCategory) ? categoryRank.get(a.mappedCategory) : 99;
      const rankB = categoryRank.has(b.mappedCategory) ? categoryRank.get(b.mappedCategory) : 99;
      if (rankA !== rankB) return rankA - rankB;

      const catCmp = a.mappedCategory.localeCompare(b.mappedCategory);
      if (catCmp !== 0) return catCmp;

      const nameCmp = a.name.localeCompare(b.name);
      if (nameCmp !== 0) return nameCmp;

      const valCmp = String(a.value).localeCompare(String(b.value));
      if (valCmp !== 0) return valCmp;

      return a.slug.localeCompare(b.slug);
    });

    // Resolve name collisions per category and slug collisions globally using safe Map/Set
    const usedNamesByCategory = new Map();
    const usedSlugs = new Set();

    for (const item of items) {
      const cat = item.mappedCategory;
      if (!usedNamesByCategory.has(cat)) {
        usedNamesByCategory.set(cat, new Set());
      }
      const namesInCat = usedNamesByCategory.get(cat);

      let name = item.name;
      if (namesInCat.has(name)) {
        let suffix = 2;
        while (namesInCat.has(`${name}-${suffix}`)) {
          suffix++;
        }
        name = `${name}-${suffix}`;
      }
      namesInCat.add(name);
      item.name = name;

      let slug = item.slug;
      if (usedSlugs.has(slug)) {
        let suffix = 2;
        while (usedSlugs.has(`${slug}-${suffix}`)) {
          suffix++;
        }
        slug = `${slug}-${suffix}`;
      }
      usedSlugs.add(slug);
      item.slug = slug;
    }

    return items;
  }

  /**
   * 1. CSS Custom Properties Exporter
   * Generates a deterministic :root (or validated custom selector) block of CSS custom properties.
   *
   * @param {Array<Object>} tokens
   * @param {Object} [options={}]
   * @returns {string} CSS variables block
   */
  function toCssVariables(tokens, options = {}) {
    const selector = validateCssSelector(options && options.selector);

    const items = prepareTokens(tokens);
    if (items.length === 0) {
      return `${selector} {\n}\n`;
    }

    const lines = items.map(item => {
      const safeSlug = item.slug.replace(/^--/, '');
      const safeValue = escapeCssValue(item.normalizedValue || item.value);
      return `  --${safeSlug}: ${safeValue};`;
    });

    return `${selector} {\n${lines.join('\n')}\n}\n`;
  }

  /**
   * 2. SCSS Variables Exporter
   * Generates flat SCSS variables ($token-name: value;).
   *
   * @param {Array<Object>} tokens
   * @param {Object} [options={}]
   * @returns {string} SCSS variables string
   */
  function toScssVariables(tokens, options = {}) {
    const items = prepareTokens(tokens);
    if (items.length === 0) {
      return '';
    }

    const lines = items.map(item => {
      const safeSlug = item.slug.replace(/^\$/, '');
      const safeValue = escapeCssValue(item.normalizedValue || item.value);
      return `$${safeSlug}: ${safeValue};`;
    });

    return `${lines.join('\n')}\n`;
  }

  /**
   * Maps a token category to a valid Tailwind CSS theme.extend group.
   *
   * @param {string} category
   * @returns {string|null} Valid Tailwind group key or null if unmapped
   */
  function getTailwindGroup(category) {
    const cat = String(category || '').toLowerCase().trim();
    if (cat === 'color' || cat === 'colors') {
      return 'colors';
    }
    if (
      cat === 'font-family' ||
      cat === 'fonts' ||
      cat === 'font' ||
      cat === 'fontfamily' ||
      cat === 'typography'
    ) {
      return 'fontFamily';
    }
    if (cat === 'spacing' || cat === 'dimension' || cat === 'dimensions') {
      return 'spacing';
    }
    if (cat === 'radius' || cat === 'radii' || cat === 'border-radius' || cat === 'borderradius') {
      return 'borderRadius';
    }
    if (cat === 'font-size' || cat === 'font-sizes' || cat === 'fontsize' || cat === 'fontsizes') {
      return 'fontSize';
    }
    return null;
  }

  /**
   * Safely serializes a string value into JavaScript code, avoiding RCE or newline syntax errors.
   *
   * @param {any} val
   * @returns {string} Serialized string literal
   */
  function serializeJsValue(val) {
    return JSON.stringify(String(val === null || val === undefined ? '' : val))
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }

  /**
   * Safely formats an object property key for JavaScript source code.
   *
   * @param {string} key
   * @returns {string} Safe identifier or quoted string
   */
  function serializeJsKey(key) {
    const k = String(key || '');
    if (/^[A-Za-z_$][\w$]*$/.test(k)) {
      return k;
    }
    return serializeJsValue(k);
  }

  /**
   * 3. Tailwind CSS Configuration Exporter
   * Formats a complete module.exports object config for tailwind.config.js extending theme.
   * Restricts groups strictly to whitelisted valid Tailwind theme keys (colors, fontFamily,
   * spacing, borderRadius, fontSize) based on raw category.
   * Neutralizes arbitrary category injection and values with robust JS serialization.
   *
   * @param {Array<Object>} tokens
   * @param {Object} [options={}]
   * @returns {string} tailwind.config.js file content
   */
  function toTailwindConfig(tokens, options = {}) {
    const items = prepareTokens(tokens);
    const groups = {
      colors: {},
      fontFamily: {},
      spacing: {},
      borderRadius: {},
      fontSize: {}
    };

    for (const item of items) {
      const groupKey = getTailwindGroup(item.category);
      if (!groupKey || !groups[groupKey]) {
        // Unmapped categories do NOT become code in Tailwind config
        continue;
      }
      groups[groupKey][item.name] = item.value;
    }

    const lines = [
      'module.exports = {',
      '  theme: {',
      '    extend: {'
    ];

    for (const groupKey of VALID_TAILWIND_GROUPS) {
      const entries = Object.entries(groups[groupKey] || {});
      lines.push(`      ${groupKey}: {`);
      for (const [k, v] of entries) {
        lines.push(`        ${serializeJsKey(k)}: ${serializeJsValue(v)},`);
      }
      lines.push('      },');
    }

    lines.push('    }', '  }', '};');
    return `${lines.join('\n')}\n`;
  }

  /**
   * 4. JSON Design Tokens Exporter
   * Serializes tokens into a structured JSON string mapped by color, fontFamily, and dimensions.
   *
   * @param {Array<Object>} tokens
   * @param {Object} [options={}]
   * @returns {string} Serialized JSON
   */
  function toJsonTokens(tokens, options = {}) {
    const items = prepareTokens(tokens);
    const result = {
      color: Object.create(null),
      fontFamily: Object.create(null),
      dimensions: Object.create(null)
    };

    for (const item of items) {
      const cat = item.mappedCategory;
      if (!Object.prototype.hasOwnProperty.call(result, cat) && !result[cat]) {
        result[cat] = Object.create(null);
      }
      result[cat][item.name] = item.value;
    }

    return `${JSON.stringify(result, null, 2)}\n`;
  }

  /**
   * Parses font-family string or array into an array of unquoted font strings.
   *
   * @param {string|Array<string>} val
   * @returns {Array<string>}
   */
  function parseFontFamilyList(val) {
    if (Array.isArray(val)) {
      return val.map(part => String(part).trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    }
    const str = String(val || '').trim();
    if (!str) return [];
    return str
      .split(',')
      .map(part => part.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  }

  /**
   * 5. W3C Design Tokens Community Group (DTCG) Exporter
   * Formats tokens with standard $value and $type attributes.
   * Ensures fontFamily values are an array of strings per DTCG specification.
   * Omits invalid $type: 'other' for unmapped/unknown categories.
   *
   * @param {Array<Object>} tokens
   * @param {Object} [options={}]
   * @returns {string} W3C Tokens JSON string
   */
  function toW3cTokens(tokens, options = {}) {
    const items = prepareTokens(tokens);
    const typeMap = new Map([
      ['color', 'color'],
      ['fontFamily', 'fontFamily'],
      ['dimensions', 'dimension'],
      ['spacing', 'dimension'],
      ['radius', 'dimension'],
      ['dimension', 'dimension'],
      ['font-size', 'dimension']
    ]);

    const result = {
      color: {
        $type: 'color'
      },
      fontFamily: {
        $type: 'fontFamily'
      },
      dimensions: {
        $type: 'dimension'
      }
    };

    for (const item of items) {
      const cat = item.mappedCategory;
      const tokenType = typeMap.has(cat) ? typeMap.get(cat) : (VALID_DTCG_TYPES.has(cat) ? cat : undefined);

      if (!result[cat]) {
        result[cat] = Object.create(null);
        if (tokenType) {
          result[cat].$type = tokenType;
        }
      }

      let val = item.value;
      if (cat === 'fontFamily') {
        val = parseFontFamilyList(val);
      }

      const tokenObj = Object.create(null);
      tokenObj.$value = val;
      if (tokenType) {
        tokenObj.$type = tokenType;
      }

      result[cat][item.name] = tokenObj;
    }

    return `${JSON.stringify(result, null, 2)}\n`;
  }

  /**
   * 6. AI-Friendly Markdown Exporter
   * Generates a readable, copyable markdown summary for LLMs with exact values and instructions.
   * Ensures SVG/HTML characters are escaped so no executable DOM nodes can be created.
   * Includes all extracted categories, ensuring unmapped categories are not silently dropped.
   *
   * @param {Array<Object>} tokens
   * @param {Object} [options={}]
   * @returns {string} Markdown document
   */
  function toAiMarkdown(tokens, options = {}) {
    const items = prepareTokens(tokens);
    const lines = [
      '# Design tokens',
      '',
      'Extracted from a live page. Use these exact values; do not invent intermediate shades or sizes.',
      ''
    ];

    const groups = new Map();
    groups.set('color', []);
    groups.set('fontFamily', []);
    groups.set('dimensions', []);

    for (const item of items) {
      const cat = item.mappedCategory;
      if (!groups.has(cat)) {
        groups.set(cat, []);
      }
      groups.get(cat).push(item);
    }

    const sanitizeMd = (str) => {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/`/g, "'");
    };

    // Color section
    lines.push('## Colors');
    const colorGroup = groups.get('color');
    if (colorGroup.length === 0) {
      lines.push('(No color tokens found)');
    } else {
      for (const item of colorGroup) {
        const usage = item.count > 1 ? ` (${item.count}×)` : '';
        lines.push(`- \`${sanitizeMd(item.name)}\`: \`${sanitizeMd(item.value)}\`${usage}`);
      }
    }
    lines.push('');

    // Typography section
    lines.push('## Typography');
    const fontGroup = groups.get('fontFamily');
    if (fontGroup.length === 0) {
      lines.push('(No typography tokens found)');
    } else {
      for (const item of fontGroup) {
        const usage = item.count > 1 ? ` (${item.count}×)` : '';
        lines.push(`- \`${sanitizeMd(item.name)}\`: \`${sanitizeMd(item.value)}\`${usage}`);
      }
    }
    lines.push('');

    // Dimensions section
    lines.push('## Dimensions');
    const dimGroup = groups.get('dimensions');
    if (dimGroup.length === 0) {
      lines.push('(No dimension tokens found)');
    } else {
      for (const item of dimGroup) {
        const usage = item.count > 1 ? ` (${item.count}×)` : '';
        lines.push(`- \`${sanitizeMd(item.name)}\`: \`${sanitizeMd(item.value)}\`${usage}`);
      }
    }

    // Render any additional / unmapped categories
    const extraCategories = Array.from(groups.keys())
      .filter(cat => !['color', 'fontFamily', 'dimensions'].includes(cat))
      .sort();

    for (const cat of extraCategories) {
      const groupItems = groups.get(cat);
      if (groupItems.length === 0) continue;

      lines.push('');
      const heading = sanitizeMd(cat.charAt(0).toUpperCase() + cat.slice(1));
      lines.push(`## ${heading}`);
      for (const item of groupItems) {
        const usage = item.count > 1 ? ` (${item.count}×)` : '';
        lines.push(`- \`${sanitizeMd(item.name)}\`: \`${sanitizeMd(item.value)}\`${usage}`);
      }
    }

    return `${lines.join('\n')}\n`;
  }

  return {
    normalizeTokenValue,
    slugifyTokenName,
    dedupeTokens,
    escapeCssValue,
    validateCssSelector,
    limitTokens,
    mapTokenCategory,
    prepareTokens,
    toCssVariables,
    toTailwindConfig,
    toJsonTokens,
    toScssVariables,
    toW3cTokens,
    toAiMarkdown
  };
});
