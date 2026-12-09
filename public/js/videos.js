/**
 * Media page JS (videos + photos)
 * - Auto-detects whether a pasted link is a video or a photo
 * - Saves links in localStorage
 * - Loads links from data/videos.json and optional REMOTE_URL
 *
 * Works on videos.html (data-page="videos") and photos.html (data-page="photos").
 */
(function () {
  'use strict';

  // --------------------------------------------------
  // CONFIG
  // --------------------------------------------------
  var DATA_URL = 'data/videos.json';
  // Optional: set this to a JSON endpoint that returns an array of media objects.
  // Example: a small API that reads from MongoDB and returns JSON.
  var REMOTE_URL = '';
  var LOCAL_KEY = 'hasan_start_media_v1';
  var LEGACY_KEY = 'hasans_start_videos_v1'; // migrate old saved links

  // --------------------------------------------------
  // Helpers
  // --------------------------------------------------
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid() {
    return 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function normalizeUrl(input) {
    var url = String(input || '').trim();
    if (!url) return '';
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
      if (/^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/.test(url)) {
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

  function pathnameFromUrl(url) {
    try { return new URL(url).pathname || ''; }
    catch (e) { return String(url || ''); }
  }

  function isYouTube(url) {
    try {
      var h = new URL(url).hostname.replace(/^www\./, '');
      return h === 'youtube.com' || h === 'm.youtube.com' || h === 'youtu.be' || h === 'youtube-nocookie.com';
    } catch (e) { return false; }
  }

  function isVimeo(url) {
    try {
      var h = new URL(url).hostname.replace(/^www\./, '');
      return h === 'vimeo.com' || h === 'player.vimeo.com';
    } catch (e) { return false; }
  }

  function isGoogleDrive(url) {
    try {
      var h = new URL(url).hostname.replace(/^www\./, '');
      return h === 'drive.google.com' || h === 'docs.google.com';
    } catch (e) { return false; }
  }

  function getYouTubeId(url) {
    try {
      var u = new URL(url);
      var host = u.hostname.replace(/^www\./, '');
      if (host === 'youtu.be') return (u.pathname.replace(/^\//, '').split('/')[0]) || '';
      if (u.pathname === '/watch') return u.searchParams.get('v') || '';
      var m = u.pathname.match(/^\/(embed|shorts|live)\/([^/?#]+)/);
      if (m) return m[2];
      return '';
    } catch (e) { return ''; }
  }

  function youtubeThumb(url) {
    var id = getYouTubeId(url);
    if (!id) return '';
    return 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg';
  }

  function youtubeEmbedUrl(url) {
    var id = getYouTubeId(url);
    if (!id) return '';
    return 'https://www.youtube.com/embed/' + encodeURIComponent(id) + '?rel=0&modestbranding=1';
  }

  function isDirectVideoFile(url) {
    var p = pathnameFromUrl(url).toLowerCase();
    return /\.(mp4|webm|mov|m4v|ogg|ogv|mkv|avi|m3u8)(\?.*)?$/i.test(p) || /\.(mp4|webm|mov|m4v|ogg|ogv|mkv|avi|m3u8)(\?.*)?$/i.test(url);
  }

  function isDirectImageFile(url) {
    var p = pathnameFromUrl(url).toLowerCase();
    return /\.(jpg|jpeg|png|gif|webp|avif|bmp|svg|heic|heif)(\?.*)?$/i.test(p) || /\.(jpg|jpeg|png|gif|webp|avif|bmp|svg|heic|heif)(\?.*)?$/i.test(url);
  }

  function isLikelyImageHost(url) {
    return /images\.unsplash\.com|picsum\.photos|i\.imgur\.com|imgur\.com\/.+\.(jpg|png|gif|webp)|lh3\.googleusercontent\.com|drive\.google\.com\/thumbnail|googleusercontent\.com|cdn\.discordapp\.com\/attachments/i.test(url);
  }

  function detectMediaType(url, provided) {
    var p = String(provided || '').trim().toLowerCase();
    if (p === 'photo' || p === 'image' || p === 'img') return 'photo';
    if (p === 'video' || p === 'yt' || p === 'youtube') return 'video';

    if (isYouTube(url) || isVimeo(url)) return 'video';
    if (isDirectImageFile(url) || isLikelyImageHost(url)) return 'photo';
    if (isDirectVideoFile(url)) return 'video';
    if (isGoogleDrive(url)) return 'video'; // common case in this user's workflow
    // default: treat as video (user primarily pastes video links)
    return 'video';
  }

  function formatDate(ts) {
    if (!ts) return '';
    try {
      var d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) { return ''; }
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
        toastEl.setAttribute('role', 'status');
        toastEl.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastEl);
      }
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2400);
  }

  // --------------------------------------------------
  // Storage / data
  // --------------------------------------------------
  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var url = normalizeUrl(raw.url || raw.embedUrl || raw.link || raw.src || '');
    if (!url) return null;
    var title = String(raw.title || raw.name || '').trim() || domainFromUrl(url) || 'Untitled';
    var description = String(raw.description || raw.note || raw.caption || '').trim();
    var typeHint = raw.type || raw.mediaType || raw.kind || raw.category || raw.pageType || '';
    var type = detectMediaType(url, typeHint);
    var id = String(raw.id || uid());
    var createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : (Date.parse(raw.createdAt) || 0);
    return { id: id, title: title, url: url, description: description, type: type, createdAt: createdAt, source: 'file' };
  }

  function loadLocalItems() {
    var items = [];
    try {
      var raw = localStorage.getItem(LOCAL_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) items = parsed.map(normalizeItem).filter(Boolean);
      }
    } catch (e) { items = []; }

    // Migrate legacy key (old video-only storage)
    if (items.length === 0) {
      try {
        var legacyRaw = localStorage.getItem(LEGACY_KEY);
        if (legacyRaw) {
          var legacyParsed = JSON.parse(legacyRaw);
          if (Array.isArray(legacyParsed)) {
            items = legacyParsed.map(normalizeItem).filter(Boolean);
            if (items.length > 0) saveLocalItems(items);
          }
        }
      } catch (e) {}
    }

    items.forEach(function (it) { it.source = 'local'; });
    return items;
  }

  function saveLocalItems(list) {
    try {
      var toSave = list.map(function (it) {
        return { id: it.id, title: it.title, url: it.url, description: it.description, type: it.type, createdAt: it.createdAt };
      });
      localStorage.setItem(LOCAL_KEY, JSON.stringify(toSave));
    } catch (e) {
      showToast('Could not save in this browser.');
    }
  }

  async function fetchJsonArray(url) {
    var res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var data = await res.json();
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.videos)) return data.videos;
    if (data && Array.isArray(data.photos)) return data.photos;
    if (data && Array.isArray(data.media)) return data.media;
    if (data && Array.isArray(data.items)) return data.items;
    if (data && Array.isArray(data.data)) return data.data;
    return [];
  }

  // --------------------------------------------------
  // State
  // --------------------------------------------------
  var fileItems = [];
  var remoteItems = [];
  var localItems = [];
  var activeFilter = 'all';
  var openEmbeds = {};

  function allItems() {
    return localItems.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); })
      .concat(remoteItems)
      .concat(fileItems);
  }

  function pageMode() {
    var p = (document.body.getAttribute('data-page') || '').toLowerCase();
    if (p === 'photos') return 'photos';
    if (p === 'videos') return 'videos';
    if ($('#photoGrid')) return 'photos';
    if ($('#mediaList')) return 'videos';
    return 'videos';
  }

  function itemsForPage() {
    var mode = pageMode();
    var list = allItems().filter(function (it) { return mode === 'photos' ? it.type === 'photo' : it.type === 'video'; });
    if (mode === 'videos' && activeFilter !== 'all') {
      if (activeFilter === 'youtube') list = list.filter(function (it) { return isYouTube(it.url); });
      if (activeFilter === 'file') list = list.filter(function (it) { return !isYouTube(it.url); });
    }
    return list;
  }

  function countForPage() {
    var mode = pageMode();
    return allItems().filter(function (it) { return mode === 'photos' ? it.type === 'photo' : it.type === 'video'; }).length;
  }

  // --------------------------------------------------
  // Render
  // --------------------------------------------------
  function render() {
    if (pageMode() === 'photos') renderPhotos();
    else renderVideos();
  }

  function renderVideos() {
    var listEl = $('#mediaList');
    var countEl = $('#mediaCountLabel');
    var emptyEl = $('#mediaEmptyState');
    if (!listEl) return;

    var list = itemsForPage();
    var total = countForPage();

    if (countEl) {
      var label = list.length === 1 ? '1 video' : list.length + ' videos';
      if (activeFilter !== 'all') label += ' shown · ' + total + ' total';
      countEl.textContent = label;
    }

    if (list.length === 0) {
      listEl.innerHTML = '';
      if (emptyEl) {
        emptyEl.style.display = 'block';
        var msg = emptyEl.querySelector('[data-empty-msg]');
        if (msg) msg.textContent = activeFilter === 'all'
          ? 'No videos yet. Paste a link above, or add links in data/videos.json.'
          : 'No videos match this filter.';
      }
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';

    var html = '';
    for (var i = 0; i < list.length; i++) html += renderVideoCard(list[i]);
    listEl.innerHTML = html;
    bindVideoCardEvents();
  }

  function renderVideoCard(v) {
    var title = escapeHtml(v.title);
    var url = escapeHtml(v.url);
    var desc = v.description ? escapeHtml(v.description) : '';
    var host = escapeHtml(domainFromUrl(v.url));
    var date = formatDate(v.createdAt);
    var isYt = isYouTube(v.url);
    var isDrive = isGoogleDrive(v.url);
    var badge = isYt ? '<span class="pill video">YouTube</span>' : (isDrive ? '<span class="pill accent">Drive</span>' : '<span class="pill accent">Video</span>');
    var sourcePill = v.source === 'local' ? '<span class="pill local">Saved here</span>' : '';
    var datePill = date ? '<span class="pill">' + escapeHtml(date) + '</span>' : '';

    var thumb = '';
    if (isYt) {
      var t = youtubeThumb(v.url);
      if (t) {
        thumb = '<div class="media-thumb"><img src="' + escapeHtml(t) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>';
      } else {
        thumb = buildThumbPlaceholder('video');
      }
    } else {
      thumb = buildThumbPlaceholder('video');
    }

    var canEmbedYt = isYt && !!youtubeEmbedUrl(v.url);
    var canEmbedFile = !isYt && isDirectVideoFile(v.url);
    var isOpen = !!openEmbeds[v.id];

    var embedHtml = '';
    if (canEmbedYt || canEmbedFile) {
      embedHtml = '<div class="media-embed' + (isOpen ? ' open' : '') + '" id="embed-' + escapeHtml(v.id) + '">'
        + (isOpen ? buildVideoEmbedInner(v) : '')
        + '</div>';
    }

    var actions = '<div class="media-actions">';
    actions += '<a class="btn-small primary" href="' + url + '" target="_blank" rel="noopener noreferrer">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>'
      + '<span>Open</span></a>';

    if (canEmbedYt || canEmbedFile) {
      actions += '<button type="button" class="btn-small" data-embed-toggle="' + escapeHtml(v.id) + '" data-url="' + url + '" data-kind="' + (canEmbedYt ? 'yt' : 'file') + '">'
        + '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>'
        + '<span>' + (isOpen ? 'Hide player' : 'Play here') + '</span></button>';
    }

    actions += '<button type="button" class="btn-small" data-copy="' + url + '">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>'
      + '<span>Copy</span></button>';

    if (v.source === 'local') {
      actions += '<button type="button" class="btn-small danger" data-delete="' + escapeHtml(v.id) + '">'
        + '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>'
        + '<span>Remove</span></button>';
    }
    actions += '</div>';

    return '<article class="media-card" data-media-id="' + escapeHtml(v.id) + '">'
      + '<div class="media-card-body">'
      + thumb
      + '<div class="media-info">'
      + '<h3 class="media-title">' + title + '</h3>'
      + '<div class="media-meta">' + badge + sourcePill + datePill + '</div>'
      + '<p class="media-url" title="' + url + '">' + host + ' · ' + url + '</p>'
      + (desc ? '<p class="media-desc">' + desc + '</p>' : '')
      + '</div>'
      + '</div>'
      + actions
      + embedHtml
      + '</article>';
  }

  function buildThumbPlaceholder(kind) {
    var icon = kind === 'photo'
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"></rect><circle cx="8.5" cy="9.5" r="1.3"></circle><path d="m21 16-5.2-5.2a1 1 0 0 0-1.42 0L5 20"></path></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
    return '<div class="media-thumb"><div class="thumb-placeholder">' + icon + '</div></div>';
  }

  function buildVideoEmbedInner(v) {
    if (isYouTube(v.url)) {
      var embed = youtubeEmbedUrl(v.url);
      if (!embed) return '';
      return '<div class="media-embed-inner"><iframe src="' + escapeHtml(embed) + '" title="Video player" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>'
        + '<p class="media-embed-note">Playing inline. If it does not load, use <strong>Open</strong>.</p>';
    }
    if (isDirectVideoFile(v.url)) {
      return '<div class="media-embed-inner"><video src="' + escapeHtml(v.url) + '" controls playsinline preload="metadata"></video></div>'
        + '<p class="media-embed-note">Playing the direct video file.</p>';
    }
    return '';
  }

  function renderPhotos() {
    var grid = $('#photoGrid');
    var countEl = $('#mediaCountLabel');
    var emptyEl = $('#mediaEmptyState');
    if (!grid) return;

    var list = itemsForPage();
    if (countEl) countEl.textContent = list.length === 1 ? '1 photo' : list.length + ' photos';

    if (list.length === 0) {
      grid.innerHTML = '';
      if (emptyEl) {
        emptyEl.style.display = 'block';
        var msg = emptyEl.querySelector('[data-empty-msg]');
        if (msg) msg.textContent = 'No photos yet. Paste an image link above, or add links in data/videos.json.';
      }
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';

    var html = '';
    for (var i = 0; i < list.length; i++) html += renderPhotoCard(list[i]);
    grid.innerHTML = html;
    bindPhotoCardEvents();
  }

  function renderPhotoCard(p) {
    var title = escapeHtml(p.title);
    var url = escapeHtml(p.url);
    var host = escapeHtml(domainFromUrl(p.url));
    var sourceLabel = p.source === 'local' ? 'Saved here' : host;

    return '<article class="photo-card" data-media-id="' + escapeHtml(p.id) + '">'
      + '<button type="button" class="photo-card-media" data-lightbox="' + escapeHtml(p.id) + '" data-url="' + url + '" data-title="' + title + '" aria-label="Open ' + title + '">'
      + '<img src="' + url + '" alt="' + title + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display=\'none\';this.parentElement.style.display=\'flex\';this.parentElement.style.alignItems=\'center\';this.parentElement.style.justifyContent=\'center\';this.parentElement.innerHTML=\'<span style=&quot;color:#8d939f;font-size:12px;padding:16px;text-align:center;&quot;>Could not load image</span>\';">'
      + '</button>'
      + '<div class="photo-card-body">'
      + '<h3 class="photo-card-title" title="' + title + '">' + title + '</h3>'
      + '<p class="photo-card-meta">' + escapeHtml(sourceLabel) + '</p>'
      + '</div>'
      + '<div class="photo-card-actions">'
      + '<a class="btn-small" href="' + url + '" target="_blank" rel="noopener noreferrer">Open</a>'
      + (p.source === 'local' ? '<button type="button" class="btn-small danger" data-delete="' + escapeHtml(p.id) + '">Remove</button>' : '')
      + '</div>'
      + '</article>';
  }

  function bindVideoCardEvents() {
    var listEl = $('#mediaList');
    if (!listEl) return;

    listEl.querySelectorAll('[data-embed-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-embed-toggle');
        var container = document.getElementById('embed-' + id);
        if (!container) return;
        var item = findItemById(id);
        var isOpen = !!openEmbeds[id];
        if (isOpen) {
          openEmbeds[id] = false;
          container.classList.remove('open');
          container.innerHTML = '';
          var span = btn.querySelector('span');
          if (span) span.textContent = 'Play here';
        } else {
          openEmbeds[id] = true;
          container.innerHTML = item ? buildVideoEmbedInner(item) : '';
          container.classList.add('open');
          var span2 = btn.querySelector('span');
          if (span2) span2.textContent = 'Hide player';
        }
      });
    });

    listEl.querySelectorAll('[data-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () { copyToClipboard(btn.getAttribute('data-copy') || ''); });
    });

    listEl.querySelectorAll('[data-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteLocalItem(btn.getAttribute('data-delete')); });
    });
  }

  function bindPhotoCardEvents() {
    var grid = $('#photoGrid');
    if (!grid) return;

    grid.querySelectorAll('[data-lightbox]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openLightbox(btn.getAttribute('data-url'), btn.getAttribute('data-title') || 'Photo');
      });
    });

    grid.querySelectorAll('[data-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteLocalItem(btn.getAttribute('data-delete')); });
    });
  }

  function findItemById(id) {
    var all = allItems();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) return all[i];
    }
    return null;
  }

  function copyToClipboard(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { showToast('Link copied.'); })
        .catch(function () { fallbackCopy(text); });
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'absolute';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast('Link copied.'); }
    catch (e) { showToast('Could not copy the link.'); }
    document.body.removeChild(ta);
  }

  function deleteLocalItem(id) {
    var item = null;
    for (var i = 0; i < localItems.length; i++) {
      if (localItems[i].id === id) { item = localItems[i]; break; }
    }
    if (!item) return;
    var ok = window.confirm('Remove "' + item.title + '" from this browser?');
    if (!ok) return;
    localItems = localItems.filter(function (v) { return v.id !== id; });
    saveLocalItems(localItems);
    render();
    showToast('Removed.');
  }

  // --------------------------------------------------
  // Lightbox
  // --------------------------------------------------
  function openLightbox(url, title) {
    var lb = $('#lightbox');
    var img = $('#lightboxImg');
    var titleEl = $('#lightboxTitle');
    if (!lb || !img) return;
    img.src = url;
    img.alt = title || 'Photo';
    if (titleEl) titleEl.textContent = title || 'Photo';
    lb.classList.add('open');
    lb.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    var lb = $('#lightbox');
    var img = $('#lightboxImg');
    if (!lb) return;
    lb.classList.remove('open');
    lb.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (img) img.src = '';
  }

  function initLightbox() {
    var lb = $('#lightbox');
    var closeBtn = $('#lightboxClose');
    if (closeBtn) closeBtn.addEventListener('click', closeLightbox);
    if (lb) {
      lb.addEventListener('click', function (e) {
        if (e.target === lb || e.target.closest('.lightbox-img-wrap') === e.target) closeLightbox();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeLightbox();
    });
  }

  // --------------------------------------------------
  // Form
  // --------------------------------------------------
  function initForm() {
    var form = $('#mediaForm');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var urlInput = $('#mediaUrlInput');
      var titleInput = $('#mediaTitleInput');
      var typeInput = $('#mediaTypeInput');
      var descInput = $('#mediaDescInput');
      var errorEl = $('#mediaFormError');

      var rawUrl = urlInput ? urlInput.value : '';
      var url = normalizeUrl(rawUrl);
      if (!url) {
        if (errorEl) { errorEl.textContent = 'Please paste a valid link (for example https://...).'; errorEl.classList.add('show'); }
        if (urlInput) urlInput.focus();
        return;
      }
      if (errorEl) { errorEl.textContent = ''; errorEl.classList.remove('show'); }

      var title = String(titleInput ? titleInput.value : '').trim();
      if (!title) {
        var host = domainFromUrl(url);
        title = host ? host.charAt(0).toUpperCase() + host.slice(1) : 'Untitled';
        if (isYouTube(url)) title = 'YouTube video';
      }
      var desc = String(descInput ? descInput.value : '').trim();
      var typeChoice = typeInput ? typeInput.value : 'auto';
      var type = detectMediaType(url, typeChoice === 'auto' ? '' : typeChoice);

      var item = {
        id: uid(),
        title: title,
        url: url,
        description: desc,
        type: type,
        createdAt: Date.now(),
        source: 'local'
      };

      localItems.unshift(item);
      saveLocalItems(localItems);
      form.reset();
      if (urlInput) urlInput.focus();
      render();

      var mode = pageMode();
      if (type === 'photo' && mode === 'videos') {
        showToast('Saved as a photo — see the Photos page.');
      } else if (type === 'video' && mode === 'photos') {
        showToast('Saved as a video — see the Videos page.');
      } else {
        showToast(type === 'photo' ? 'Photo saved.' : 'Video saved.');
      }
    });

    var urlInput2 = $('#mediaUrlInput');
    var errorEl2 = $('#mediaFormError');
    if (urlInput2 && errorEl2) {
      urlInput2.addEventListener('input', function () {
        errorEl2.textContent = '';
        errorEl2.classList.remove('show');
      });
    }
  }

  function initFilter() {
    var sel = $('#mediaFilter');
    if (!sel) return;
    sel.addEventListener('change', function () {
      activeFilter = sel.value || 'all';
      render();
    });
  }

  function initClearLocal() {
    var btn = $('#clearLocalBtn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var mode = pageMode();
      var pageItems = localItems.filter(function (it) { return mode === 'photos' ? it.type === 'photo' : it.type === 'video'; });
      if (pageItems.length === 0) { showToast('No saved ' + (mode === 'photos' ? 'photos' : 'videos') + ' to clear.'); return; }
      var ok = window.confirm('Remove all ' + (mode === 'photos' ? 'photos' : 'videos') + ' saved in this browser? (Links from data/videos.json will not be affected.)');
      if (!ok) return;
      localItems = localItems.filter(function (it) { return mode === 'photos' ? it.type !== 'photo' : it.type !== 'video'; });
      saveLocalItems(localItems);
      render();
      showToast('Cleared.');
    });
  }

  // --------------------------------------------------
  // Init
  // --------------------------------------------------
  async function init() {
    localItems = loadLocalItems();
    initForm();
    initFilter();
    initClearLocal();
    initLightbox();

    // Render immediately with local data
    render();

    // Load file-based data
    try {
      var fileData = await fetchJsonArray(DATA_URL);
      fileItems = fileData.map(normalizeItem).filter(Boolean).map(function (v) { v.source = 'file'; return v; });
    } catch (e) {
      fileItems = [];
      var note = $('#dataSourceNote');
      if (note && location.protocol === 'file:') {
        note.innerHTML = '<strong>Note:</strong> The built-in <code>data/videos.json</code> file can\'t be read when you open this page directly as a file. It will work when published on GitHub Pages. Links you save here in the browser still work.';
      }
    }

    // Load remote data (optional)
    if (REMOTE_URL) {
      try {
        var remoteData = await fetchJsonArray(REMOTE_URL);
        remoteItems = remoteData.map(normalizeItem).filter(Boolean).map(function (v) { v.source = 'remote'; return v; });
      } catch (e) {
        remoteItems = [];
        console.warn('Could not load remote media:', e);
      }
    }

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
