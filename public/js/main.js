/**
 * Hasan's Nova-style start page
 * - Random accent color on every tap, page change, and refresh
 * - Greeting + date + clock
 * - Search
 * - Shortcuts (localStorage) with manage/arrange
 * - Mobile nav
 */
(function () {
  'use strict';

  // --------------------------------------------------
  // Helpers
  // --------------------------------------------------
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }

  function uid() {
    return 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeUrl(input) {
    var url = String(input || '').trim();
    if (!url) return '';
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
      if (/^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/.test(url) || /^localhost(\:\d+)?(\/.*)?$/.test(url)) {
        url = 'https://' + url;
      } else {
        return '';
      }
    }
    try {
      var u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.href;
    } catch (e) {
      return '';
    }
  }

  function domainFromUrl(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); }
    catch (e) { return ''; }
  }

  function letterFor(name, url) {
    var src = (name || domainFromUrl(url) || '?').trim();
    return src ? src.charAt(0).toUpperCase() : '?';
  }

  function faviconUrl(url) {
    try {
      var u = new URL(url);
      return 'https://www.google.com/s2/favicons?sz=64&domain_url=' + encodeURIComponent(u.origin);
    } catch (e) {
      return '';
    }
  }

  // --------------------------------------------------
  // Theme color (changes on tap, page change, refresh)
  // --------------------------------------------------
  var ACCENTS = ['mint', 'teal', 'sky', 'indigo', 'violet', 'rose', 'coral', 'amber'];
  var currentAccent = document.documentElement.getAttribute('data-accent') || 'mint';

  function pickRandomAccent(exclude) {
    var pool = ACCENTS.filter(function (a) { return a !== exclude; });
    if (pool.length === 0) pool = ACCENTS.slice();
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function applyAccent(accent, save) {
    currentAccent = accent;
    document.documentElement.setAttribute('data-accent', accent);
    // Update meta theme-color to match the dark background (keeps browser chrome nice)
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', '#0a0c10');
  }

  function randomizeAccent() {
    applyAccent(pickRandomAccent(currentAccent));
  }

  function initTheme() {
    // Ensure we have a valid accent (inline head script may have already set one)
    if (ACCENTS.indexOf(currentAccent) === -1) {
      applyAccent(pickRandomAccent(''));
    }

    // Change on every tap/click (and also on keyboard activation for accessibility)
    document.addEventListener('click', function () {
      randomizeAccent();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        randomizeAccent();
      }
    });
  }

  // --------------------------------------------------
  // Toast
  // --------------------------------------------------
  var toastEl = null;
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl) {
      toastEl = document.getElementById('toast');
      if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.className = 'toast';
        toastEl.id = 'toast';
        toastEl.setAttribute('role', 'status');
        toastEl.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastEl);
      }
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  // --------------------------------------------------
  // Mobile nav
  // --------------------------------------------------
  function initMobileNav() {
    var btn = $('#mobileMenuBtn');
    var nav = $('#mobileNav');
    if (!btn || !nav) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (a) { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('click', function (e) {
      if (!nav.classList.contains('open')) return;
      if (nav.contains(e.target) || btn.contains(e.target)) return;
      nav.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    });
  }

  // --------------------------------------------------
  // Greeting + date + clock
  // --------------------------------------------------
  function getGreeting(date) {
    var h = date.getHours();
    if (h < 5) return 'Good night';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 21) return 'Good evening';
    return 'Good night';
  }

  function formatLongDate(date) {
    try {
      return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(date);
    } catch (e) {
      var days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
      var months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      return days[date.getDay()] + ', ' + months[date.getMonth()] + ' ' + date.getDate();
    }
  }

  function formatShortDate(date) {
    try {
      return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(date);
    } catch (e) {
      return formatLongDate(date);
    }
  }

  function formatTime(date) {
    try {
      return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
    } catch (e) {
      var h = date.getHours();
      var m = date.getMinutes();
      var ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12; if (h === 0) h = 12;
      return h + ':' + (m < 10 ? '0' : '') + m + ' ' + ampm;
    }
  }

  function initClock() {
    var greetingEl = $('#greeting');
    var heroDateEl = $('#hero-date');
    var headerDateEl = $('#header-date');
    var headerTimeEl = $('#header-time');

    function render() {
      var now = new Date();
      if (greetingEl) {
        greetingEl.innerHTML = escapeHtml(getGreeting(now)) + '<span class="accent-dot">.</span>';
      }
      if (heroDateEl) {
        heroDateEl.textContent = formatLongDate(now) + ' · Make today a good one.';
      }
      if (headerDateEl) headerDateEl.textContent = formatShortDate(now);
      if (headerTimeEl) headerTimeEl.textContent = formatTime(now);
    }

    render();
    setInterval(render, 15000);
  }

  // --------------------------------------------------
  // Search
  // --------------------------------------------------
  var SEARCH_ENGINES = [
    { id: 'google', name: 'Google', url: 'https://www.google.com/search?q=' },
    { id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
    { id: 'bing', name: 'Bing', url: 'https://www.bing.com/search?q=' },
    { id: 'brave', name: 'Brave', url: 'https://search.brave.com/search?q=' }
  ];
  var ENGINE_KEY = 'hasan_start_engine_v1';

  function getSavedEngine() {
    try {
      var id = localStorage.getItem(ENGINE_KEY);
      for (var i = 0; i < SEARCH_ENGINES.length; i++) {
        if (SEARCH_ENGINES[i].id === id) return SEARCH_ENGINES[i].id;
      }
    } catch (e) {}
    return 'google';
  }
  function saveEngine(id) {
    try { localStorage.setItem(ENGINE_KEY, id); } catch (e) {}
  }
  function getEngineById(id) {
    for (var i = 0; i < SEARCH_ENGINES.length; i++) {
      if (SEARCH_ENGINES[i].id === id) return SEARCH_ENGINES[i];
    }
    return SEARCH_ENGINES[0];
  }
  function looksLikeUrl(value) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(value)) return true;
    if (/^localhost(\:\d+)?(\/.*)?$/i.test(value)) return true;
    if (/^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/.test(value)) return true;
    return false;
  }

  function initSearch() {
    var form = $('#search-form');
    var input = $('#search-input');
    var select = $('#engine-select');
    if (!form || !input || !select) return;

    select.innerHTML = '';
    SEARCH_ENGINES.forEach(function (eng) {
      var opt = document.createElement('option');
      opt.value = eng.id;
      opt.textContent = eng.name;
      select.appendChild(opt);
    });
    select.value = getSavedEngine();
    select.addEventListener('change', function () { saveEngine(select.value); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = String(input.value || '').trim();
      if (!q) { input.focus(); return; }
      if (looksLikeUrl(q) && !/\s/.test(q)) {
        var direct = normalizeUrl(q);
        if (direct) { window.location.href = direct; return; }
      }
      var engine = getEngineById(select.value);
      window.location.href = engine.url + encodeURIComponent(q);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
        var isEditable = tag === 'input' || tag === 'textarea' || tag === 'select' || (document.activeElement && document.activeElement.isContentEditable);
        if (!isEditable) { e.preventDefault(); input.focus(); }
      }
      if (e.key === 'Escape' && document.activeElement === input) {
        input.value = '';
        input.blur();
      }
    });
  }

  // --------------------------------------------------
  // Shortcuts (Nova-style)
  // --------------------------------------------------
  var SHORTCUTS_KEY = 'hasan_start_shortcuts_v2';
  var DEFAULT_SHORTCUTS = [
    { name: 'Google',    url: 'https://www.google.com/' },
    { name: 'YouTube',   url: 'https://www.youtube.com/' },
    { name: 'Gmail',     url: 'https://mail.google.com/' },
    { name: 'Drive',     url: 'https://drive.google.com/' },
    { name: 'GitHub',    url: 'https://github.com/' },
    { name: 'ChatGPT',   url: 'https://chatgpt.com/' },
    { name: 'X',         url: 'https://x.com/' },
    { name: 'Instagram', url: 'https://www.instagram.com/' },
    { name: 'WhatsApp',  url: 'https://web.whatsapp.com/' }
  ];

  var shortcuts = [];
  var manageMode = false;
  var arrangeMode = false;
  var editingId = null;
  var dragSrcIndex = null;

  function loadShortcuts() {
    try {
      var raw = localStorage.getItem(SHORTCUTS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          var clean = [];
          parsed.forEach(function (item) {
            if (!item || typeof item !== 'object') return;
            var url = normalizeUrl(item.url || '');
            var name = String(item.name || '').trim();
            if (!url) return;
            if (!name) name = domainFromUrl(url) || 'Link';
            clean.push({ id: String(item.id || uid()), name: name, url: url });
          });
          return clean;
        }
      }
    } catch (e) {}
    return DEFAULT_SHORTCUTS.map(function (s) { return { id: uid(), name: s.name, url: s.url }; });
  }

  function saveShortcuts() {
    try { localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(shortcuts)); } catch (e) {}
  }

  function getShortcutById(id) {
    for (var i = 0; i < shortcuts.length; i++) {
      if (shortcuts[i].id === id) return shortcuts[i];
    }
    return null;
  }

  function renderShortcuts() {
    var grid = $('#shortcut-grid');
    var countEl = $('#shortcut-count');
    var manageBtn = $('#manage-button');
    var manageLabel = $('#manage-button-label');
    var toolbar = $('#manage-toolbar');
    var arrangeBtn = $('#arrange-button');
    var arrangeLabel = $('#arrange-button-label');
    var arrangeHint = $('#arrange-hint');
    var touchHint = $('#touch-manage-hint');
    if (!grid) return;

    if (countEl) countEl.textContent = String(shortcuts.length);

    // State classes
    document.body.classList.toggle('editing', manageMode);
    document.body.classList.toggle('arranging', arrangeMode);
    grid.classList.toggle('active-list', manageMode);

    if (manageBtn) {
      manageBtn.setAttribute('aria-pressed', manageMode ? 'true' : 'false');
      if (manageLabel) manageLabel.textContent = manageMode ? 'Done' : 'Manage';
    }
    if (toolbar) toolbar.hidden = !manageMode;
    if (arrangeBtn) {
      arrangeBtn.setAttribute('aria-pressed', arrangeMode ? 'true' : 'false');
      if (arrangeLabel) arrangeLabel.textContent = arrangeMode ? 'Done arranging' : 'Arrange';
    }
    if (arrangeHint) arrangeHint.hidden = !arrangeMode;
    if (touchHint) {
      // shown by CSS when editing && not arranging on coarse pointer; but keep in DOM
      touchHint.style.display = (manageMode && !arrangeMode) ? '' : 'none';
    }

    var html = '';
    for (var i = 0; i < shortcuts.length; i++) {
      html += buildShortcutItem(shortcuts[i], i);
    }

    // Add shortcut tile (always visible like Nova)
    html += '<div class="shortcut-item add-shortcut-item">'
      + '<button class="add-shortcut" id="addShortcutBtn" type="button" aria-label="Add a shortcut">'
      + '<span class="add-shortcut-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"></path></svg></span>'
      + '<span class="add-shortcut-label">Add shortcut</span>'
      + '</button></div>';

    grid.innerHTML = html;
    bindShortcutEvents();
  }

  function buildShortcutItem(item, index) {
    var name = escapeHtml(item.name);
    var url = escapeHtml(item.url);
    var letter = escapeHtml(letterFor(item.name, item.url));
    var icon = faviconUrl(item.url);

    var iconInner = icon
      ? '<span class="shortcut-image-tint"><img src="' + escapeHtml(icon) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.outerHTML=\'<span class=&quot;shortcut-monogram&quot;>' + letter + '</span>\'"></span>'
      : '<span class="shortcut-monogram">' + letter + '</span>';

    var dragHandle = '<button class="drag-handle" type="button" data-drag-handle="' + index + '" aria-label="Drag to reorder" title="Drag to reorder">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="6" r="1" fill="currentColor" stroke="none"></circle><circle cx="16" cy="6" r="1" fill="currentColor" stroke="none"></circle><circle cx="8" cy="12" r="1" fill="currentColor" stroke="none"></circle><circle cx="16" cy="12" r="1" fill="currentColor" stroke="none"></circle><circle cx="8" cy="18" r="1" fill="currentColor" stroke="none"></circle><circle cx="16" cy="18" r="1" fill="currentColor" stroke="none"></circle></svg>'
      + '</button>';

    var actions = '<div class="shortcut-actions">'
      + '<button class="shortcut-action edit" type="button" data-action="edit" data-id="' + escapeHtml(item.id) + '" aria-label="Edit ' + name + '" title="Edit">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>'
      + '</button>'
      + '<button class="shortcut-action delete" type="button" data-action="remove" data-id="' + escapeHtml(item.id) + '" aria-label="Remove ' + name + '" title="Remove">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>'
      + '</button>'
      + '</div>';

    // In normal mode it's a link. In manage mode it's a button-like div (tap to edit).
    var cardInner = '<span class="shortcut-icon" aria-hidden="true">' + iconInner + '</span>'
      + '<span class="shortcut-label">' + name + '</span>';

    var card;
    if (manageMode && !arrangeMode) {
      card = '<div class="shortcut-card" role="button" tabindex="0" data-edit-id="' + escapeHtml(item.id) + '" aria-label="Edit ' + name + '">' + cardInner + '</div>';
    } else if (arrangeMode) {
      card = '<div class="shortcut-card" aria-label="' + name + '">' + cardInner + '</div>';
    } else {
      card = '<a class="shortcut-card" href="' + url + '" target="_blank" rel="noopener noreferrer" aria-label="' + name + '">' + cardInner + '</a>';
    }

    return '<div class="shortcut-item" data-id="' + escapeHtml(item.id) + '" data-index="' + index + '">'
      + dragHandle
      + actions
      + card
      + '</div>';
  }

  function bindShortcutEvents() {
    var grid = $('#shortcut-grid');
    if (!grid) return;

    // Add button
    var addBtn = $('#addShortcutBtn');
    if (addBtn) {
      addBtn.addEventListener('click', function (e) { e.preventDefault(); openShortcutModal(null); });
    }

    // Action buttons (edit/remove)
    grid.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var action = btn.getAttribute('data-action');
        var id = btn.getAttribute('data-id');
        if (action === 'edit') openShortcutModal(id);
        if (action === 'remove') removeShortcut(id);
      });
    });

    // Tap card to edit in manage mode
    if (manageMode && !arrangeMode) {
      grid.querySelectorAll('[data-edit-id]').forEach(function (card) {
        card.addEventListener('click', function (e) {
          if (e.target.closest('[data-action]')) return;
          openShortcutModal(card.getAttribute('data-edit-id'));
        });
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openShortcutModal(card.getAttribute('data-edit-id'));
          }
        });
      });
    }

    // Drag reorder in arrange mode
    if (arrangeMode) {
      var items = grid.querySelectorAll('.shortcut-item[data-index]');
      items.forEach(function (item) {
        var handle = item.querySelector('[data-drag-handle]');
        var card = item.querySelector('.shortcut-card');
        // Make the whole item draggable via handle or card
        function makeDraggable(el) {
          if (!el) return;
          el.setAttribute('draggable', 'true');
          el.addEventListener('dragstart', function (e) {
            dragSrcIndex = parseInt(item.getAttribute('data-index'), 10);
            item.classList.add('dragging');
            try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragSrcIndex)); } catch (err) {}
          });
          el.addEventListener('dragend', function () {
            item.classList.remove('dragging');
            grid.querySelectorAll('.shortcut-item').forEach(function (it) { it.classList.remove('drag-target'); });
            dragSrcIndex = null;
          });
        }
        makeDraggable(handle);
        makeDraggable(card);
        makeDraggable(item);

        item.addEventListener('dragover', function (e) {
          e.preventDefault();
          item.classList.add('drag-target');
          try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
        });
        item.addEventListener('dragleave', function () { item.classList.remove('drag-target'); });
        item.addEventListener('drop', function (e) {
          e.preventDefault();
          var toIndex = parseInt(item.getAttribute('data-index'), 10);
          item.classList.remove('drag-target');
          if (dragSrcIndex === null || isNaN(toIndex) || dragSrcIndex === toIndex) return;
          moveShortcut(dragSrcIndex, toIndex);
        });

        // Touch reorder fallback: simple up/down via long-press is complex.
        // Instead we support pointer-based reorder through drag handle on mobile too
        // by using touch drag polyfill-like behavior.
        bindPointerDrag(item, handle || card, grid);
      });
    }
  }

  function moveShortcut(fromIndex, toIndex) {
    if (toIndex < 0 || toIndex >= shortcuts.length || fromIndex < 0 || fromIndex >= shortcuts.length) return;
    if (fromIndex === toIndex) return;
    var moved = shortcuts.splice(fromIndex, 1)[0];
    shortcuts.splice(toIndex, 0, moved);
    saveShortcuts();
    renderShortcuts();
  }

  function removeShortcut(id) {
    var item = getShortcutById(id);
    if (!item) return;
    var ok = window.confirm('Remove "' + item.name + '" from your shortcuts?');
    if (!ok) return;
    shortcuts = shortcuts.filter(function (s) { return s.id !== id; });
    saveShortcuts();
    renderShortcuts();
    showToast('Shortcut removed.');
  }

  // Pointer-based drag for touch devices (mobile-first)
  function bindPointerDrag(item, handle, grid) {
    if (!handle) return;
    var pointerId = null;
    var startX = 0;
    var startY = 0;
    var dragging = false;
    var originIndex = -1;

    handle.addEventListener('pointerdown', function (e) {
      if (!arrangeMode) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      originIndex = parseInt(item.getAttribute('data-index'), 10);
      dragging = false;
      handle.setPointerCapture(e.pointerId);
    });

    handle.addEventListener('pointermove', function (e) {
      if (pointerId === null || e.pointerId !== pointerId) return;
      var dx = e.clientX - startX;
      var dy = e.clientY - startY;
      if (!dragging && Math.sqrt(dx * dx + dy * dy) > 8) {
        dragging = true;
        item.classList.add('dragging');
      }
      if (!dragging) return;
      e.preventDefault();
      // Find which item we're over
      var over = document.elementFromPoint(e.clientX, e.clientY);
      var overItem = over ? over.closest('.shortcut-item[data-index]') : null;
      grid.querySelectorAll('.shortcut-item').forEach(function (it) { it.classList.remove('drag-target'); });
      if (overItem && overItem !== item) {
        overItem.classList.add('drag-target');
      }
    });

    function endPointer(e) {
      if (pointerId === null || e.pointerId !== pointerId) return;
      if (dragging) {
        var over = document.elementFromPoint(e.clientX, e.clientY);
        var overItem = over ? over.closest('.shortcut-item[data-index]') : null;
        if (overItem) {
          var toIndex = parseInt(overItem.getAttribute('data-index'), 10);
          if (!isNaN(toIndex) && toIndex !== originIndex) {
            moveShortcut(originIndex, toIndex);
          }
        }
      }
      item.classList.remove('dragging');
      grid.querySelectorAll('.shortcut-item').forEach(function (it) { it.classList.remove('drag-target'); });
      pointerId = null;
      dragging = false;
    }

    handle.addEventListener('pointerup', endPointer);
    handle.addEventListener('pointercancel', endPointer);
  }

  // --------------------------------------------------
  // Shortcut modal
  // --------------------------------------------------
  function openShortcutModal(id) {
    var overlay = $('#shortcutModal');
    var titleEl = $('#shortcut-dialog-title');
    var nameInput = $('#shortcutNameInput');
    var urlInput = $('#shortcutUrlInput');
    var errorEl = $('#shortcutFormError');
    if (!overlay) return;

    editingId = id || null;
    var existing = editingId ? getShortcutById(editingId) : null;
    if (titleEl) titleEl.textContent = existing ? 'Edit shortcut' : 'Add a shortcut';
    if (nameInput) nameInput.value = existing ? existing.name : '';
    if (urlInput) urlInput.value = existing ? existing.url : '';
    if (errorEl) { errorEl.textContent = ''; errorEl.classList.remove('show'); }

    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(function () { if (nameInput) nameInput.focus(); }, 50);
  }

  function closeShortcutModal() {
    var overlay = $('#shortcutModal');
    var errorEl = $('#shortcutFormError');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    editingId = null;
    if (errorEl) { errorEl.textContent = ''; errorEl.classList.remove('show'); }
  }

  function showFormError(msg) {
    var errorEl = $('#shortcutFormError');
    if (!errorEl) { showToast(msg); return; }
    errorEl.textContent = msg;
    errorEl.classList.add('show');
  }

  function saveShortcutFromModal() {
    var nameInput = $('#shortcutNameInput');
    var urlInput = $('#shortcutUrlInput');
    if (!nameInput || !urlInput) return;

    var name = String(nameInput.value || '').trim();
    var rawUrl = String(urlInput.value || '').trim();
    if (!rawUrl) { showFormError('Please enter a website URL.'); urlInput.focus(); return; }
    var url = normalizeUrl(rawUrl);
    if (!url) { showFormError('That does not look like a valid URL. Try something like https://example.com'); urlInput.focus(); return; }
    if (!name) {
      name = domainFromUrl(url) || 'Link';
      name = name.charAt(0).toUpperCase() + name.slice(1);
    }

    if (editingId) {
      var item = getShortcutById(editingId);
      if (item) { item.name = name; item.url = url; showToast('Shortcut updated.'); }
    } else {
      shortcuts.push({ id: uid(), name: name, url: url });
      showToast('Shortcut added.');
    }
    saveShortcuts();
    renderShortcuts();
    closeShortcutModal();
  }

  function initShortcutModal() {
    var overlay = $('#shortcutModal');
    var closeBtn = $('#modalCloseBtn');
    var cancelBtn = $('#modalCancelBtn');
    var form = $('#shortcutForm');

    if (closeBtn) closeBtn.addEventListener('click', closeShortcutModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeShortcutModal);
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); saveShortcutFromModal(); });
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeShortcutModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (overlay && overlay.classList.contains('open')) closeShortcutModal();
      }
    });
  }

  function initShortcutControls() {
    var manageBtn = $('#manage-button');
    var toolbarAdd = $('#toolbar-add');
    var arrangeBtn = $('#arrange-button');
    var doneBtn = $('#done-button');

    if (manageBtn) {
      manageBtn.addEventListener('click', function () {
        manageMode = !manageMode;
        if (!manageMode) arrangeMode = false;
        renderShortcuts();
      });
    }
    if (toolbarAdd) {
      toolbarAdd.addEventListener('click', function () { openShortcutModal(null); });
    }
    if (arrangeBtn) {
      arrangeBtn.addEventListener('click', function () {
        arrangeMode = !arrangeMode;
        renderShortcuts();
      });
    }
    if (doneBtn) {
      doneBtn.addEventListener('click', function () {
        manageMode = false;
        arrangeMode = false;
        renderShortcuts();
      });
    }
  }

  function initAppCount() {
    var grid = $('#app-grid');
    var count = $('#app-count');
    if (grid && count) {
      var items = grid.querySelectorAll('.shortcut-item');
      count.textContent = String(items.length);
    }
  }

  function initFooterYear() {
    var el = $('#footerYear');
    if (el) el.textContent = String(new Date().getFullYear());
  }

  function init() {
    initTheme();
    initMobileNav();
    initClock();
    initSearch();
    initShortcutModal();
    initShortcutControls();
    initAppCount();
    initFooterYear();

    if ($('#shortcut-grid')) {
      shortcuts = loadShortcuts();
      saveShortcuts();
      renderShortcuts();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
