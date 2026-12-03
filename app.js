/* Collector — application (vanilla, no dependencies) */
(function () {
  const VISIBILITY_LABELS = { public: 'Public', unlisted: 'Unlisted', private: 'Private' };
  const CATEGORY_PRESETS = [
    'Painting',
    'Sculpture',
    'Print',
    'Drawing',
    'Photograph',
    'Ceramic',
    'Furniture',
    'Textile',
    'Jewelry',
    'Misc',
  ];
  const ERA_PRESETS = [
    'Antiquity',
    'Medieval',
    'Renaissance',
    'Baroque',
    'Rococo',
    'Neoclassical',
    'Romanticism',
    'Victorian',
    'Impressionism',
    'Post-Impressionism',
    'Early Modern',
    'Modernism',
    'Post-War',
    'Contemporary',
    'Emerging',
  ];
  const STYLE_PRESETS = [
    'Old Master',
    'Academic',
    'Realism',
    'Impressionism',
    'Post-Impressionism',
    'Symbolism',
    'Art Nouveau',
    'Fauvism',
    'Expressionism',
    'Cubism',
    'Futurism',
    'Dada',
    'Art Deco',
    'Surrealism',
    'Abstract Expressionism',
    'Color Field',
    'Pop Art',
    'Op Art',
    'Minimalism',
    'Conceptual Art',
    'Photorealism',
    'Neo-Expressionism',
    'Street Art',
    'Digital Art',
  ];
  const YEAR_START = 1600;

  function presetOptions(presets, current) {
    const items =
      presets.includes(current) || current === ''
        ? presets
        : [current, ...presets];
    return items
      .map((v) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(v)}</option>`)
      .join('');
  }

  function yearOptions(current) {
    const now = new Date().getFullYear();
    const list = [];
    for (let y = now; y >= YEAR_START; y--) list.push(String(y));
    const cur = String(current);
    if (cur && !list.includes(cur)) list.push(cur);
    return list
      .map((y) => `<option value="${esc(y)}"${y === cur ? ' selected' : ''}>${esc(y)}</option>`)
      .join('');
  }

  const state = {
    view: 'gallery', // gallery | set | form | detail
    artworks: [],
    sets: [],
    urls: new Map(), // id -> array of object URLs (index 0 = cover)
    thumbs: new Map(), // id -> array of thumbnail URLs (poster for videos)
    filters: { query: '', artist: '', category: '', era: '', style: '', color: '' },
    filterOpen: false,
    activeId: null,
    activeSetId: null, // set currently being viewed (view === 'set')
    formSetId: null, // set a new artwork belongs to (set when opened from a set)
    notice: '',
    selecting: false,
    selected: new Set(), // keys like 'a:123' or 's:45'
    reordering: false, // grid is in reorder mode: cards can be dragged with a finger
    lastView: null, // view on the previous render — leaving a view drops reorder mode
  };

  /* ---------------- theme (dark / light) ---------------- */

  const THEME_KEY = 'collector_theme';

  function currentTheme() {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  }

  function themeIcon() {
    if (currentTheme() === 'light') {
      return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.8 1.8M6.8 17.2L5 19"/></svg>';
  }

  function themeTitle() {
    return currentTheme() === 'light' ? 'Dark mode' : 'Light mode';
  }

  function applyTheme(t) {
    const next = t === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = next === 'light' ? '#e9ebef' : '#08080a';
    for (const b of document.querySelectorAll('#btn-theme')) {
      b.innerHTML = themeIcon();
      b.title = next === 'light' ? 'Dark mode' : 'Light mode';
    }
  }

  function toggleTheme() {
    applyTheme(currentTheme() === 'light' ? 'dark' : 'light');
  }

  /* ---------------- profile (on-device for now) ----------------
     Display name + avatar live in localStorage. When real member logins
     arrive, replace Profile.load/save/clear with server calls — the UI
     (avatar button, greeting, account panel) stays exactly the same. */

  const PROFILE_KEY = 'collector_profile';

  const Profile = {
    load() {
      try {
        const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
        if (p && typeof p === 'object') {
          return {
            name: typeof p.name === 'string' ? p.name : '',
            avatar: typeof p.avatar === 'string' ? p.avatar : null,
            createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
          };
        }
      } catch {}
      return null;
    },
    save(p) {
      const prev = this.load();
      const next = {
        name: (p.name || '').trim(),
        avatar: p.avatar || null,
        createdAt: (prev && prev.createdAt) || Date.now(),
      };
      try { localStorage.setItem(PROFILE_KEY, JSON.stringify(next)); } catch {}
      return next;
    },
    clear() {
      try { localStorage.removeItem(PROFILE_KEY); } catch {}
    },
  };

  function firstName(n) {
    return String(n || '').trim().split(/\s+/)[0] || '';
  }

  function avatarButtonHTML(id) {
    const p = Profile.load();
    const inner = p && p.avatar
      ? `<img src="${p.avatar}" alt="" />`
      : p && p.name
        ? `<span aria-hidden="true">${esc(firstName(p.name)[0].toUpperCase())}</span>`
        : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>';
    return `<button class="avatar-btn" id="${id}" type="button" title="Profile" aria-label="Profile">${inner}</button>`;
  }

  function greetingHTML() {
    const p = Profile.load();
    return p && p.name ? `Hello, ${esc(firstName(p.name))} · ` : '';
  }

  // Square-crop + shrink any image to a tiny JPEG for localStorage.
  function makeAvatar(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const nw = im.naturalWidth || 1, nh = im.naturalHeight || 1;
          const side = Math.min(nw, nh);
          const c = document.createElement('canvas');
          c.width = 256; c.height = 256;
          c.getContext('2d').drawImage(im, (nw - side) / 2, (nh - side) / 2, side, side, 0, 0, 256, 256);
          c.toBlob(async (b) => {
            if (!b) { reject(new Error('bad image')); return; }
            resolve(await blobToDataURL(b));
          }, 'image/jpeg', 0.85);
        } catch (e) { reject(e); }
      };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      im.src = url;
    });
  }

  function showProfileDialog() {
    const existing = Profile.load();
    const pieces = state.artworks.length;
    const sets = state.sets.length;
    const videos = state.artworks.filter((a) => imgs(a).some(isVideo)).length;
    let avatar = (existing && existing.avatar) || null;
    const overlay = document.createElement('div');
    overlay.className = 'name-overlay';
    overlay.innerHTML = `
      <div class="name-card profile-card" role="dialog" aria-modal="true" aria-label="Profile">
        <h2>Profile</h2>
        <button class="profile-hero" id="prof-avatar" type="button" title="Change photo" aria-label="Change profile photo">
          ${avatar ? `<img src="${avatar}" alt="" />` : '<span>Add photo</span>'}
        </button>
        <input id="prof-file" type="file" accept="image/*" hidden />
        <label>Display name<input id="prof-name" value="${esc((existing && existing.name) || '')}" placeholder="e.g. Marie" autocomplete="off" maxlength="40" /></label>
        <div class="profile-stats">
          <div><b>${pieces}</b><span>Piece${pieces === 1 ? '' : 's'}</span></div>
          <div><b>${sets}</b><span>Set${sets === 1 ? '' : 's'}</span></div>
          <div><b>${videos}</b><span>Video${videos === 1 ? '' : 's'}</span></div>
        </div>
        <p class="dialog-msg">${existing ? `Member since ${esc(new Date(existing.createdAt).toLocaleDateString())} · stored on this device only.` : 'Stored on this device only.'}</p>
        <p class="dialog-msg" id="prof-status"></p>
        <div class="name-actions">
          ${existing ? '<button class="ghost small danger-ghost" id="prof-remove">Remove</button>' : ''}
          <span class="spacer"></span>
          <button class="ghost" id="prof-cancel">Cancel</button>
          <button class="primary" id="prof-save">Save</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const status = overlay.querySelector('#prof-status');
    const hero = overlay.querySelector('#prof-avatar');
    const nameInput = overlay.querySelector('#prof-name');
    const close = () => overlay.remove();
    overlay.querySelector('#prof-cancel').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    hero.addEventListener('click', () => overlay.querySelector('#prof-file').click());
    overlay.querySelector('#prof-file').addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      status.textContent = 'Processing photo…';
      try {
        avatar = await makeAvatar(f);
        hero.innerHTML = `<img src="${avatar}" alt="" />`;
        status.textContent = '';
      } catch {
        status.textContent = 'That photo could not be used.';
      }
    });
    overlay.querySelector('#prof-save').addEventListener('click', () => {
      const name = nameInput.value.trim();
      if (!name) {
        status.textContent = 'Enter a display name.';
        nameInput.focus();
        return;
      }
      Profile.save({ name, avatar });
      close();
      render();
    });
    overlay.querySelector('#prof-remove')?.addEventListener('click', async () => {
      overlay.hidden = true;
      const ok = await showConfirmDialog({ title: 'Remove profile?', message: 'Your name and photo are removed from this device. Your collection stays exactly as it is.', confirmText: 'Remove', danger: true });
      overlay.hidden = false;
      if (!ok) return;
      Profile.clear();
      close();
      render();
    });
    setTimeout(() => nameInput.focus(), 30);
  }

  function activeSet() {
    return state.sets.find((s) => s.id === state.activeSetId) || null;
  }

  const form = {
    images: [], // working set of media blobs, photo or video (index 0 = cover)
    vurls: [], // matching preview object URLs (poster for videos)
    murls: [], // playable object URLs for video items, null for photos
    posters: [], // parallel to images: poster blob for videos, null otherwise
    durations: [], // parallel to images: seconds for videos, null otherwise
    coa: [], // certificate files: [{ blob, name }]
    coaUrls: [], // preview object URLs for image COAs, null otherwise
    palette: [],
    sel: new Set(), // photo-pane slots selected for editing (indexes into images)
    titleTouched: false,
  };

  const detail = {
    index: 0,
  };

  const root = document.getElementById('root');

  const APP_VERSION = 'v53';

  function imgs(a) {
    const list = Array.isArray(a.images) && a.images.length ? a.images : [a.image];
    return list.filter(Boolean);
  }

  /* ---------------- video ----------------
     Media model: `images` holds every blob (photo or video, index 0 = cover).
     `posters` and `durations` run parallel to it — a JPEG thumbnail blob and a
     seconds number for video items, null for photos. */

  const MAX_VIDEO_SEC = 30;
  const MAX_PUBLISH_VIDEO_BYTES = 50 * 1024 * 1024;
  const THUMB_DIM = 480; // gallery cards are ~200px; 480 keeps retina cards crisp
  const THUMB_Q = 1; // bump to force a one-time rebuild of every photo thumbnail

  function isVideo(b) {
    return b instanceof Blob && typeof b.type === 'string' && b.type.startsWith('video/');
  }

  function mediaExt(b) {
    if (!isVideo(b)) return 'jpg';
    const t = (b.type || '').toLowerCase();
    if (t.includes('quicktime')) return 'mov';
    if (t.includes('webm')) return 'webm';
    if (t.includes('3gpp')) return '3gp';
    return 'mp4';
  }

  function fmtDur(s) {
    s = Math.max(0, Math.round(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function postersOf(a) {
    return Array.isArray(a.posters) ? a.posters : [];
  }

  // True when slot i has a real poster image (not just the playable file).
  function hasPoster(a, i) {
    const p = postersOf(a)[i || 0];
    return !!(p instanceof Blob && p.size);
  }

  function durationsOf(a) {
    return Array.isArray(a.durations) ? a.durations : [];
  }

  // First blob the palette extractor can read: a photo, else a video poster.
  function paletteSource(a) {
    const list = imgs(a);
    return (
      list.find((b) => b instanceof Blob && b.size && !isVideo(b)) ||
      postersOf(a).find((b) => b instanceof Blob && b.size) ||
      null
    );
  }

  // Card-sized JPEG for photos. Stored photos are up to 2000px (~1 MB each), so
  // a grid of them asks the browser to decode ~12 MB of pixels per image; Safari
  // gives up on the surplus and the cards come up blank. One small thumbnail per
  // slot keeps the gallery light. Returns null for images already small enough —
  // those are cheap to draw as-is and duplicating them would waste storage.
  async function makeThumb(blob) {
    if (!(blob instanceof Blob) || !blob.size || isVideo(blob)) return null;
    try {
      const t = await ColorUtil.resizeImage(blob, THUMB_DIM, 0.8);
      return t && t.size && t !== blob ? t : null;
    } catch {
      return null;
    }
  }

  // Duration + a JPEG poster frame (~10% in, avoids black first frames).
  // A bad thumbnail must never block a good video (some phones refuse to
  // paint HDR frames to canvas) — poster may come back null, and the video
  // is still accepted as long as its duration is known.
  function probeVideo(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      // iOS Safari decodes camera footage far more reliably for attached elements.
      v.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;opacity:0;pointer-events:none;';
      document.body.appendChild(v);
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        v.removeAttribute('src');
        try { v.load(); } catch {}
        v.remove();
      };
      const done = (fn) => {
        if (settled) return;
        settled = true;
        cleanup();
        fn();
      };
      const timer = setTimeout(() => done(() => reject(new Error('Could not read that video.'))), 25000);
      const fail = () => done(() => reject(new Error('Could not read that video.')));
      v.onerror = fail;
      // Paint one frame to a JPEG; null when the phone won't give us pixels.
      const grabFrame = () => new Promise((res) => {
        const finish = (p) => res(p && p.size ? p : null);
        try {
          const w = v.videoWidth || 0, h = v.videoHeight || 0;
          if (!w || !h) return finish(null);
          const s = Math.min(1, 1280 / Math.max(w, h));
          const c = document.createElement('canvas');
          c.width = Math.max(2, Math.round(w * s));
          c.height = Math.max(2, Math.round(h * s));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          let answered = false;
          const to = setTimeout(() => { if (!answered) { answered = true; finish(null); } }, 4000);
          c.toBlob((p) => { if (!answered) { answered = true; clearTimeout(to); finish(p); } }, 'image/jpeg', 0.9);
        } catch { finish(null); }
      });
      const beginSeek = async (dur) => {
        if (!Number.isFinite(dur) || dur <= 0) { fail(); return; }
        // Camera files need a moment before frames are seekable.
        const t0 = Date.now();
        while (v.readyState < 2 && Date.now() - t0 < 10000) {
          await new Promise((r) => setTimeout(r, 200));
          if (settled) return;
        }
        if (v.readyState < 2) { fail(); return; }
        const at = Math.min(Math.max(dur * 0.1, 0.1), Math.max(dur - 0.1, 0.1));
        let tries = 0;
        v.onseeked = async () => {
          const poster = await grabFrame();
          if (settled) return;
          done(() => resolve({ duration: dur, poster }));
        };
        const trySeek = () => {
          if (settled) return;
          tries++;
          try {
            v.currentTime = at;
          } catch {
            if (tries < 3) setTimeout(trySeek, 1000);
            else fail();
          }
        };
        trySeek();
      };
      v.onloadedmetadata = () => {
        if (v.duration === Infinity) {
          // Some containers hide the duration until a seek forces it out.
          const onDur = () => {
            if (Number.isFinite(v.duration) && v.duration > 0) {
              v.removeEventListener('durationchange', onDur);
              beginSeek(v.duration);
            }
          };
          v.addEventListener('durationchange', onDur);
          try { v.currentTime = 1e7; } catch { fail(); }
          return;
        }
        beginSeek(v.duration);
      };
      v.src = url;
    });
  }

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ---------------- brand icons ----------------
     Contemporary line icons: 24-grid, currentColor, round caps — they pick
     up the theme text color automatically, dark and light. */
  const ICONS = {
    camera: '<circle cx="12" cy="13" r="3.5"/><path d="M4 8h3l2-2.5h6L17 8h3a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19V9.5A1.5 1.5 0 0 1 4 8z"/>',
    video: '<rect x="1.5" y="6" width="14" height="12" rx="2.5"/><path d="M15.5 10.5l7-3.5v10l-7-3.5z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M4.5 18.5l5-5 3.5 3.5 3-3 3.5 3.5"/>',
    tag: '<path d="M20.6 13.4L11 3.8A2 2 0 0 0 9.6 3.2H4a1 1 0 0 0-1 1v5.6c0 .5.2 1 .6 1.4l9.6 9.6a2 2 0 0 0 2.8 0l4.6-4.6a2 2 0 0 0 0-2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4"/>',
    link: '<path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7"/><path d="M14 10.5a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    frame: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><rect x="7.5" y="9" width="9" height="6"/>',
    arrow: '<path d="M7 17L17 7M8.5 7H17v8.5"/>',
    mic: '<path d="M12 1.5a3 3 0 0 0-3 3v7.5a3 3 0 0 0 6 0V4.5a3 3 0 0 0-3-3z"/><path d="M19 10.5v1.5a7 7 0 0 1-14 0v-1.5M12 19v3.5M8.5 22.5h7"/>',
    upload: '<path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 20h16"/>',
    trash: '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
  };

  function icon(name, size) {
    const s = size || 17;
    return `<svg class="bi" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  // Dictation (Web Speech API). Only exposed where the browser has it —
  // notably absent on insecure origins, where the button stays hidden.
  const CanDictate = !!(
    window.SpeechRecognition || window.webkitSpeechRecognition
  );

  function attachDictation(btnId, areaId) {
    const btn = document.getElementById(btnId);
    const area = document.getElementById(areaId);
    if (!btn || !area) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { btn.hidden = true; return; }
    let rec = null, wantOn = false, quickFails = 0, sessionStart = 0;
    const setUI = (on) => {
      btn.classList.toggle('recording', on);
      btn.title = on ? 'Stop dictation' : 'Dictate notes';
      btn.setAttribute('aria-label', on ? 'Stop dictation' : 'Dictate notes');
    };
    // Fresh recognizer per session; base text captured at session start so
    // resumed sessions never duplicate what's already written.
    const begin = (base) => {
      try {
        rec = new SR();
      } catch {
        wantOn = false;
        setUI(false);
        return;
      }
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      let committed = '';
      sessionStart = Date.now();
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) committed += t;
          else interim += t;
        }
        area.value = (base + committed + interim).replace(/^\s+/, '');
        area.dispatchEvent(new Event('input', { bubbles: true }));
      };
      rec.onend = () => {
        if (!wantOn) { setUI(false); return; }
        // iPhones end sessions on pauses — resume transparently. Give up if
        // sessions keep dying instantly (no mic, no network, …).
        if (Date.now() - sessionStart < 1500) quickFails++;
        else quickFails = 0;
        if (quickFails >= 3) {
          wantOn = false;
          setUI(false);
          return;
        }
        setTimeout(() => {
          if (wantOn) begin(area.value ? area.value.replace(/\s+$/, '') + ' ' : '');
        }, 300);
      };
      rec.onerror = (e) => {
        if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) {
          wantOn = false;
          quickFails = 99;
          setUI(false);
        }
        // other errors end the session next, where resume is handled
      };
      try {
        rec.start();
      } catch {
        wantOn = false;
        setUI(false);
      }
    };
    const start = () => {
      wantOn = true;
      quickFails = 0;
      setUI(true);
      begin(area.value ? area.value.replace(/\s+$/, '') + ' ' : '');
    };
    const stop = () => {
      wantOn = false;
      try { rec && rec.stop(); } catch {}
      setUI(false);
    };
    btn.addEventListener('click', () => (wantOn ? stop() : start()));
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  // Chunked base64 decode: a single atob() over a whole video-sized string
  // (tens of MB) blows up on iPhones — decode in 32KB slices instead.
  // Throws on corrupt input; callers decide whether to skip or abort.
  function dataURLToBlob(dataUrl) {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      throw new Error('bad data URL');
    }
    const comma = dataUrl.indexOf(',');
    const meta = dataUrl.slice(0, comma);
    const data = dataUrl.slice(comma + 1);
    const mime = (meta.match(/data:(.*?);/) || [])[1] || 'image/jpeg';
    const slice = 32768; // multiple of 4 keeps base64 quantum intact
    const out = new Uint8Array(data.length);
    let offset = 0;
    for (let i = 0; i < data.length; i += slice) {
      const bin = atob(data.slice(i, i + slice));
      for (let j = 0; j < bin.length; j++) out[offset++] = bin.charCodeAt(j);
    }
    return new Blob([out.subarray(0, offset)], { type: mime });
  }

  function download(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* ---------------- selection + export ---------------- */

  function toggleSelecting() {
    state.selecting = !state.selecting;
    if (!state.selecting) state.selected.clear();
    render();
  }

  function toggleSelect(key) {
    if (state.selected.has(key)) state.selected.delete(key);
    else state.selected.add(key);
    syncSelActions();
  }

  // Selection bar state: counts, which actions are available, and whether the
  // single selected piece can be opened in the editor.
  function syncSelActions() {
    const n = state.selected.size;
    const keys = [...state.selected];
    const count = root.querySelector('.sel-count');
    if (count) count.textContent = `${n} selected`;
    root.querySelectorAll('.sel-action').forEach((b) => {
      if (b.id !== 'sel-edit') b.disabled = n === 0;
    });
    const edit = root.querySelector('#sel-edit');
    if (edit) {
      edit.disabled = !(n === 1 && keys[0].startsWith('a:'));
      edit.title = edit.disabled ? 'Select exactly one piece to edit' : 'Edit the selected piece';
    }
    const all = root.querySelector('#sel-all');
    if (all) all.textContent = n && n >= selectableCount() ? 'None' : 'All';
  }

  // "Active images can be edited": with exactly one piece selected, open it
  // straight in the editor.
  function editSelection() {
    const keys = [...state.selected].filter((k) => k.startsWith('a:'));
    if (keys.length !== 1 || state.selected.size !== 1) return;
    const id = Number(keys[0].slice(2));
    state.selecting = false;
    state.selected.clear();
    // Back from the editor should land on the same grid the piece was picked from.
    state.returnTo = { view: state.view, activeSetId: state.activeSetId };
    openEdit(id);
  }

  function getSelectedArtworks() {
    const ids = [];
    for (const k of state.selected) {
      if (k.startsWith('a:')) ids.push(Number(k.slice(2)));
    }
    return state.artworks.filter((a) => ids.includes(a.id));
  }

  function getSelectedSets() {
    const ids = [];
    for (const k of state.selected) {
      if (k.startsWith('s:')) ids.push(Number(k.slice(2)));
    }
    return state.sets.filter((s) => ids.includes(s.id));
  }

  function artToText(a) {
    const parts = [a.title || 'Untitled'];
    if (a.artist) parts.push(`by ${a.artist}`);
    if (a.year) parts.push(`(${a.year})`);
    if (a.era) parts.push(a.era);
    if (a.style) parts.push(a.style);
    if (a.category) parts.push(a.category);
    if (a.medium) parts.push(a.medium);
    if (a.dimensions) parts.push(a.dimensions);
    if (a.location) parts.push(`@ ${a.location}`);
    if (a.price != null) parts.push(`$${Number(a.price).toLocaleString()}`);
    return parts.join(' — ');
  }

  function artToXml(a) {
    const tag = (t, v) => v ? `<${t}>${esc(String(v))}</${t}>` : '';
    return `<artwork>\n${tag('title', a.title)}${tag('artist', a.artist)}${tag('year', a.year)}${tag('era', a.era)}${tag('style', a.style)}${tag('category', a.category)}${tag('medium', a.medium)}${tag('materials', a.materials)}${tag('dimensions', a.dimensions)}${tag('location', a.location)}${tag('edition', a.edition)}${tag('price', a.price)}${tag('notes', a.notes)}${tag('ownership', a.owned)}${tag('sku', a.sku)}</artwork>`;
  }

  async function exportSelectedText() {
    const arts = getSelectedArtworks();
    const sets = getSelectedSets();
    let lines = [];
    if (sets.length) {
      lines.push('=== SETS ===');
      for (const s of sets) {
        const members = setMembers(s.id);
        lines.push(`\n${s.name} (${members.length} pieces)`);
        for (const a of members) lines.push(`  - ${artToText(a)}`);
      }
    }
    if (arts.length) {
      if (sets.length) lines.push('\n=== INDIVIDUAL PIECES ===');
      for (const a of arts) lines.push(artToText(a));
    }
    download(`collector-selected-${new Date().toISOString().slice(0, 10)}.txt`, new Blob([lines.join('\n')], { type: 'text/plain' }));
  }

  async function exportSelectedXml() {
    const arts = getSelectedArtworks();
    const sets = getSelectedSets();
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<collection>\n';
    if (sets.length) {
      xml += '<sets>\n';
      for (const s of sets) {
        const members = setMembers(s.id);
        xml += `<set name="${esc(s.name)}">\n`;
        for (const a of members) xml += artToXml(a) + '\n';
        xml += '</set>\n';
      }
      xml += '</sets>\n';
    }
    if (arts.length) {
      xml += '<individual>\n';
      for (const a of arts) xml += artToXml(a) + '\n';
      xml += '</individual>\n';
    }
    xml += '</collection>';
    download(`collector-selected-${new Date().toISOString().slice(0, 10)}.xml`, new Blob([xml], { type: 'application/xml' }));
  }

  async function exportSelectedPdf() {
    const arts = getSelectedArtworks();
    const sets = getSelectedSets();
    const lines = [];
    if (sets.length) {
      lines.push({ text: 'SETS', bold: true });
      for (const s of sets) {
        const members = setMembers(s.id);
        lines.push({ text: `${s.name} (${members.length} pieces)`, bold: true });
        for (const a of members) lines.push({ text: '  ' + artToText(a) });
      }
      lines.push({ text: '' });
    }
    if (arts.length) {
      lines.push({ text: 'INDIVIDUAL PIECES', bold: true });
      for (const a of arts) lines.push({ text: artToText(a) });
    }
    const el = document.createElement('div');
    el.id = 'print-area';
    el.innerHTML = '<h1>Collector — Selected Items</h1>' + lines.map((l) => l.bold ? `<h3>${esc(l.text)}</h3>` : `<p>${esc(l.text)}</p>`).join('');
    el.style.cssText = 'display:none;font-family:sans-serif;padding:20px;color:#111';
    document.body.appendChild(el);
    el.style.display = 'block';
    window.print();
    setTimeout(() => el.remove(), 500);
  }

  async function shareSelected() {
    const arts = getSelectedArtworks();
    const sets = getSelectedSets();
    let text = 'Collector — Selected Items\n\n';
    if (sets.length) {
      text += 'SETS\n';
      for (const s of sets) {
        const members = setMembers(s.id);
        text += `\n${s.name} (${members.length} pieces)\n`;
        for (const a of members) text += `  - ${artToText(a)}\n`;
      }
    }
    if (arts.length) {
      if (sets.length) text += '\nINDIVIDUAL PIECES\n';
      for (const a of arts) text += artToText(a) + '\n';
    }

    // Attach the cover photo of every selected piece (and every member of selected sets).
    const seen = new Set();
    const pieces = [];
    for (const s of sets) for (const a of setMembers(s.id)) if (!seen.has(a.id)) { seen.add(a.id); pieces.push(a); }
    for (const a of arts) if (!seen.has(a.id)) { seen.add(a.id); pieces.push(a); }
    const files = pieces.map((a) => coverFile(a)).filter(Boolean);

    await shareContent({ title: 'Collector Selection', subject: 'From my Collector catalog', text, files });
  }

  /* ---------------- sharing ---------------- */

  function safeName(s) {
    return (String(s || '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40)) || 'artwork';
  }

  function toFile(blob, name) {
    if (!(blob instanceof Blob) || !blob.size) return null;
    return new File([blob], name, { type: blob.type || 'image/jpeg' });
  }

  function coverFile(a) {
    const b = imgs(a)[0];
    return toFile(b, safeName(a.title) + '.' + mediaExt(b));
  }

  function allFiles(a) {
    const list = imgs(a);
    return list.map((b, i) => toFile(b, safeName(a.title) + (list.length > 1 ? `-${i + 1}` : '') + '.' + mediaExt(b))).filter(Boolean);
  }

  // navigator.clipboard only exists on https; fall back to the legacy copy command.
  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); return true; } catch {}
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }

  // The iOS share sheet (navigator.share) is only exposed on https pages.
  function canNativeShare(files) {
    if (!navigator.share) return false;
    if (files.length) return !!(navigator.canShare && navigator.canShare({ files }));
    return true;
  }

  async function shareContent({ title, subject, text, files }) {
    files = (files || []).filter(Boolean);
    if (canNativeShare(files)) {
      try {
        await navigator.share(files.length ? { title, text, files } : { title, text });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // user dismissed the sheet
      }
    }
    showShareSheet({ title, subject, text, files });
  }

  function showShareSheet({ title, subject, text, files }) {
    const overlay = document.createElement('div');
    overlay.className = 'name-overlay';
    const subj = encodeURIComponent(subject || title || 'From my Collector catalog');
    const body = encodeURIComponent(text || '');
    const n = files.length;
    overlay.innerHTML = `
      <div class="name-card" role="dialog" aria-modal="true" aria-label="Share">
        <h2>Share</h2>
        <div class="share-list">
          <a class="share-opt" id="share-sms" href="sms:&body=${body}">
            <span class="share-ico">💬</span><span>Messages<small>Sends the details as text</small></span>
          </a>
          <a class="share-opt" id="share-mail" href="mailto:?subject=${subj}&body=${body}">
            <span class="share-ico">✉️</span><span>Email<small>Sends the details as text</small></span>
          </a>
          ${n ? `<button class="share-opt" type="button" id="share-save">
            <span class="share-ico">🖼</span><span>Save photo${n > 1 ? 's' : ''}<small>${n > 1 ? n + ' photos' : 'Photo'} → Files, then share from there</small></span>
          </button>` : ''}
          <button class="share-opt" type="button" id="share-copy">
            <span class="share-ico">⎘</span><span>Copy details<small>Paste anywhere</small></span>
          </button>
        </div>
        <p class="share-note">Photos attach to Messages and Email automatically when the app is opened over https.</p>
        <div class="name-actions"><button class="ghost" id="share-close">Close</button></div>
      </div>`;
    document.body.appendChild(overlay);

    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);

    overlay.querySelector('#share-close').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('#share-sms').addEventListener('click', () => setTimeout(close, 300));
    overlay.querySelector('#share-mail').addEventListener('click', () => setTimeout(close, 300));
    overlay.querySelector('#share-copy').addEventListener('click', async () => {
      const ok = await copyText(text || '');
      close();
      alert(ok ? 'Copied.' : text);
    });
    overlay.querySelector('#share-save')?.addEventListener('click', async () => {
      const btn = overlay.querySelector('#share-save');
      btn.disabled = true;
      for (let i = 0; i < files.length; i++) {
        download(files[i].name, files[i]);
        if (i < files.length - 1) await new Promise((r) => setTimeout(r, 600));
      }
      close();
    });
  }

  /* ---------------- publish links ----------------
     A published "share" is a self-contained static page + JPEGs uploaded to a
     host. `Publisher` is the only thing that knows about the host (GitHub Pages
     for now); swap it for a real server later without touching the UI. */

  const GH_KEY = 'collector_gh';
  const LINKS_KEY = 'collector_links';

  function ghConfig() {
    try { return JSON.parse(localStorage.getItem(GH_KEY) || 'null'); } catch { return null; }
  }
  function saveGhConfig(c) { localStorage.setItem(GH_KEY, JSON.stringify(c)); }
  function savedLinks() {
    try { return JSON.parse(localStorage.getItem(LINKS_KEY) || '[]'); } catch { return []; }
  }
  function saveLinks(list) { localStorage.setItem(LINKS_KEY, JSON.stringify(list)); }

  const GitHubPublisher = {
    name: 'GitHub Pages',
    configured() {
      const c = ghConfig();
      return !!(c && c.owner && c.repo && c.token);
    },
    base(c = ghConfig()) {
      const o = c.owner.toLowerCase(), r = c.repo.toLowerCase();
      return r === `${o}.github.io` ? `https://${o}.github.io/` : `https://${o}.github.io/${r}/`;
    },
    async api(method, path, body, cfg = ghConfig()) {
      const resp = await fetch(`https://api.github.com${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: 'application/vnd.github+json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (resp.status === 204) return null;
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const err = new Error(json.message || `GitHub error ${resp.status}`);
        err.status = resp.status;
        throw err;
      }
      return json;
    },
    // Verifies the token can see the repo; returns { branch }.
    async check(cfg) {
      const repo = await this.api('GET', `/repos/${cfg.owner}/${cfg.repo}`, null, cfg);
      return { branch: repo.default_branch || 'main', isPrivate: !!repo.private };
    },
    async ensurePages(cfg) {
      try {
        await this.api('POST', `/repos/${cfg.owner}/${cfg.repo}/pages`, { source: { branch: cfg.branch || 'main', path: '/' } }, cfg);
        return true;
      } catch (e) {
        if (e.status === 409) return true; // already enabled
        return false; // token lacks Pages permission — user can enable it once in repo settings
      }
    },
    async putFile(path, base64, message) {
      const c = ghConfig();
      const call = () => this.api('PUT', `/repos/${c.owner}/${c.repo}/contents/${path}`, { message, content: base64, branch: c.branch || undefined }, c);
      try { return await call(); } catch (e) {
        if (e.status === 409 || e.status === 422) { await new Promise((r) => setTimeout(r, 1200)); return call(); }
        throw e;
      }
    },
    async deleteFolder(prefix) {
      const c = ghConfig();
      const walk = async (p) => {
        let items;
        try { items = await this.api('GET', `/repos/${c.owner}/${c.repo}/contents/${p}`, null, c); } catch (e) { if (e.status === 404) return; throw e; }
        for (const it of Array.isArray(items) ? items : [items]) {
          if (it.type === 'dir') await walk(it.path);
          else await this.api('DELETE', `/repos/${c.owner}/${c.repo}/contents/${it.path}`, { message: `Unpublish ${prefix}`, sha: it.sha, branch: c.branch || undefined }, c);
        }
      };
      await walk(prefix);
    },
  };

  const Publisher = GitHubPublisher;

  function randomId() {
    const chars = 'abcdefghijkmnpqrstuvwxyz23456789';
    let s = '';
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    for (const b of bytes) s += chars[b % chars.length];
    return s;
  }

  // Re-encode to a web-friendly JPEG (max 1600px) before uploading.
  function toJpeg(blob, max = 1600, quality = 0.86) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => {
        URL.revokeObjectURL(url);
        const s = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
        const w = Math.max(1, Math.round((im.naturalWidth || 1) * s));
        const h = Math.max(1, Math.round((im.naturalHeight || 1) * s));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(im, 0, 0, w, h);
        c.toBlob((b) => resolve(b || blob), 'image/jpeg', quality);
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(blob); };
      im.src = url;
    });
  }

  async function blobToBase64(blob) {
    const dataUrl = await blobToDataURL(blob);
    return dataUrl.slice(dataUrl.indexOf(',') + 1);
  }

  // Public fields only — notes, provenance, acquisition, location and visibility never leave the phone.
  function publicPiece(a, includePrices) {
    return {
      title: a.title || 'Untitled', artist: a.artist || '', year: a.year || '', era: a.era || '', style: a.style || '',
      category: a.category || '', medium: a.medium || '', materials: a.materials || '', dimensions: a.dimensions || '',
      edition: a.edition || '', tags: Array.isArray(a.tags) ? a.tags : [],
      price: includePrices && a.price != null && a.price !== '' ? `$${Number(a.price).toLocaleString()}` : '',
    };
  }

  function sharePageHTML({ title, groups, pageUrl, coverUrl }) {
    const total = groups.reduce((n, g) => n + g.pieces.length, 0);
    const desc = `${total} ${total === 1 ? 'piece' : 'pieces'} · shared from Collector`;
    const card = (p) => {
      const sub = [p.artist, p.year].filter(Boolean).join(', ');
      const line = [p.medium, p.materials, p.dimensions].filter(Boolean).join(' · ');
      const meta = [p.era, p.style, p.category, p.edition ? `Edition ${p.edition}` : ''].filter(Boolean).join(' · ');
      const shot = (m) => m.kind === 'video'
        ? `<video class="cover" src="${esc(m.src)}"${m.poster ? ` poster="${esc(m.poster)}"` : ''} preload="metadata" controls playsinline></video>`
        : `<a class="cover" href="${esc(m.src)}" data-lb><img src="${esc(m.src)}" alt="${esc(p.title)}" loading="lazy"></a>`;
      const mini = (m) => m.kind === 'video'
        ? `<span class="more-vid">▶${m.dur ? ` ${esc(fmtDur(m.dur))}` : ''}</span>`
        : `<a href="${esc(m.src)}" data-lb><img src="${esc(m.src)}" alt="" loading="lazy"></a>`;
      const media = p.media || [];
      const extra = media.slice(1).map(mini).join('');
      return `<figure class="card">
  ${shot(media[0])}
  ${extra ? `<div class="more">${extra}</div>` : ''}
  <figcaption>
    <b>${esc(p.title)}</b>
    ${sub ? `<span>${esc(sub)}</span>` : ''}
    ${line ? `<span class="dim">${esc(line)}</span>` : ''}
    ${meta ? `<span class="dim">${esc(meta)}</span>` : ''}
    ${p.tags.length ? `<span class="tags">${p.tags.map((t) => `<i>${esc(t)}</i>`).join('')}</span>` : ''}
    ${p.price ? `<span class="price">${esc(p.price)}</span>` : ''}
  </figcaption>
</figure>`;
    };
    const sections = groups.map((g) => `<section>${g.name ? `<h2>${esc(g.name)} <small>${g.pieces.length}</small></h2>` : ''}<div class="grid">${g.pieces.map(card).join('\n')}</div></section>`).join('\n');
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(pageUrl)}">
${coverUrl ? `<meta property="og:image" content="${esc(coverUrl)}">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${esc(coverUrl)}">` : ''}
<meta name="robots" content="noindex">
<style>
:root{--bg:#0c0e15;--elev:#141828;--border:#28304a;--text:#e8ecf4;--dim:#97a0b6;--accent:#dbe1e4}
*{box-sizing:border-box}html,body{margin:0}
body{background:linear-gradient(180deg,#0c0e15 0%,#161d30 100%) fixed;color:var(--text);font:15px/1.45 -apple-system,BlinkMacSystemFont,"Helvetica Neue",Inter,system-ui,sans-serif;padding:0 14px 60px}
header{max-width:1100px;margin:0 auto;padding:calc(env(safe-area-inset-top) + 28px) 0 18px}
header h1{margin:0;font-size:22px;font-weight:600;letter-spacing:.02em}
header p{margin:6px 0 0;color:var(--dim);font-size:13px}
main{max-width:1100px;margin:0 auto}
section{margin:0 0 30px}
h2{font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--dim);margin:0 0 12px}
h2 small{font-weight:400;letter-spacing:0;margin-left:6px;opacity:.7}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}
@media(min-width:700px){.grid{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}}
.card{margin:0;min-width:0;background:var(--elev);border:1px solid var(--border);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}
.cover{position:relative;aspect-ratio:1/1;overflow:hidden;background:#0a0c12}
figcaption{min-width:0;overflow-wrap:anywhere}
.card a{display:block}
.cover img{display:block;width:100%;height:100%;object-fit:cover}
.card video.cover{display:block;width:100%;aspect-ratio:1/1;background:#0a0c12}
.more-vid{display:inline-flex;align-items:center;font-size:11px;color:var(--dim);border:1px solid var(--border);border-radius:8px;padding:6px 8px}
.more{display:flex;gap:4px;padding:6px 8px 0}
.more img{width:44px;height:44px;object-fit:cover;border-radius:8px;border:1px solid var(--border);display:block}
figcaption{padding:10px 12px 12px;display:flex;flex-direction:column;gap:2px;font-size:13px}
figcaption b{font-size:14px;font-weight:600}
figcaption span{color:var(--dim)}
figcaption .dim{font-size:12px}
.tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.tags i{font-style:normal;font-size:11px;padding:2px 7px;border:1px solid var(--border);border-radius:999px}
.price{margin-top:6px;color:var(--accent);font-weight:600}
footer{max-width:1100px;margin:30px auto 0;color:var(--dim);font-size:12px;text-align:center}
#lb{position:fixed;inset:0;background:rgba(6,8,14,.94);display:none;align-items:center;justify-content:center;padding:14px;z-index:9;cursor:zoom-out}
#lb.on{display:flex}#lb img{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px}
</style>
</head>
<body>
<header><h1>${esc(title)}</h1><p>${esc(desc)}</p></header>
<main>
${sections}
</main>
<footer>Shared with Collector</footer>
<div id="lb" role="dialog" aria-label="Photo"><img alt=""></div>
<script>
(function(){var lb=document.getElementById('lb'),im=lb.querySelector('img');
document.addEventListener('click',function(e){var a=e.target.closest('a[data-lb]');if(a){e.preventDefault();im.src=a.getAttribute('href');lb.classList.add('on');}else if(e.target===lb||e.target===im){lb.classList.remove('on');im.removeAttribute('src');}});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){lb.classList.remove('on');}});})();
</script>
</body>
</html>`;
  }

  /* ---- setup dialog ---- */

  function showPublishSettings() {
    return new Promise((resolve) => {
      const c = ghConfig() || { owner: '', repo: 'collector', token: '' };
      const overlay = document.createElement('div');
      overlay.className = 'name-overlay';
      overlay.innerHTML = `
        <div class="name-card" role="dialog" aria-modal="true" aria-label="Link hosting">
          <h2>Link hosting</h2>
          <p class="dialog-msg">Published pages are uploaded to your own free GitHub web space. One-time setup — ask Carl for the walkthrough.</p>
          <label>GitHub username<input id="gh-owner" value="${esc(c.owner)}" placeholder="e.g. artstar" autocomplete="off" autocapitalize="off" /></label>
          <label>Repository name<input id="gh-repo" value="${esc(c.repo)}" placeholder="collector" autocomplete="off" autocapitalize="off" /></label>
          <label>Access token<input id="gh-token" type="password" value="${esc(c.token)}" placeholder="ghp_…" autocomplete="off" /></label>
          <p class="dialog-msg" id="gh-status"></p>
          <div class="name-actions">
            <button class="ghost" id="gh-cancel">Cancel</button>
            <button class="primary" id="gh-save">Check &amp; save</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      const status = overlay.querySelector('#gh-status');
      const done = (v) => { overlay.remove(); resolve(v); };
      overlay.querySelector('#gh-cancel').addEventListener('click', () => done(null));
      overlay.addEventListener('click', (e) => { if (e.target === overlay) done(null); });
      overlay.querySelector('#gh-save').addEventListener('click', async () => {
        const cfg = {
          owner: overlay.querySelector('#gh-owner').value.trim().replace(/^@/, ''),
          repo: overlay.querySelector('#gh-repo').value.trim() || 'collector',
          token: overlay.querySelector('#gh-token').value.trim(),
        };
        if (!cfg.owner || !cfg.token) { status.textContent = 'Username and token are required.'; return; }
        const btn = overlay.querySelector('#gh-save');
        btn.disabled = true;
        status.textContent = 'Checking…';
        try {
          const info = await Publisher.check(cfg);
          cfg.branch = info.branch;
          saveGhConfig(cfg);
          const pages = await Publisher.ensurePages(cfg);
          status.textContent = pages
            ? 'Connected. Links will start with ' + Publisher.base(cfg)
            : 'Connected. One more step: in the repository on github.com open Settings → Pages and set Source to "Deploy from a branch", branch ' + info.branch + '.';
          if (info.isPrivate) status.textContent += ' Note: the repository is private — GitHub Pages on a free plan needs it public.';
          btn.textContent = 'Done';
          btn.disabled = false;
          btn.onclick = () => done(cfg);
        } catch (e) {
          btn.disabled = false;
          status.textContent = e.status === 401 ? 'Token was rejected. Check it and try again.'
            : e.status === 404 ? `Could not find github.com/${cfg.owner}/${cfg.repo}. Check the names, and that the token has access to it.`
            : 'Could not connect: ' + (e.message || 'unknown error');
        }
      });
      setTimeout(() => overlay.querySelector(c.owner ? '#gh-token' : '#gh-owner').focus(), 30);
    });
  }

  /* ---- publish dialog ---- */

  // groups: [{ name, pieces: [artwork] }]
  async function publishLink({ title, groups }) {
    if (!Publisher.configured()) {
      const cfg = await showPublishSettings();
      if (!cfg) return;
    }
    const total = groups.reduce((n, g) => n + g.pieces.length, 0);
    if (!total) { alert('Nothing to publish — the selected items have no pieces.'); return; }
    const mediaList = groups.flatMap((g) => g.pieces.flatMap((a) => imgs(a).filter((b) => b instanceof Blob && b.size).slice(0, 6)));
    const photoCount = mediaList.filter((b) => !isVideo(b)).length;
    const videoCount = mediaList.length - photoCount;
    const mediaSummary = [
      photoCount ? `${photoCount} ${photoCount === 1 ? 'photo' : 'photos'}` : '',
      videoCount ? `${videoCount} ${videoCount === 1 ? 'video' : 'videos'}` : '',
    ].filter(Boolean).join(', ');
    const anyPrice = groups.some((g) => g.pieces.some((a) => a.price != null && a.price !== ''));

    const overlay = document.createElement('div');
    overlay.className = 'name-overlay';
    overlay.innerHTML = `
      <div class="name-card" role="dialog" aria-modal="true" aria-label="Get link">
        <h2>Get link</h2>
        <label>Page title<input id="pub-title" value="${esc(title)}" autocomplete="off" /></label>
        <label class="check-row"><input type="checkbox" id="pub-prices" ${anyPrice ? '' : 'disabled'} /> <span>Include prices${anyPrice ? '' : ' (none set)'}</span></label>
        <p class="dialog-msg">${total} ${total === 1 ? 'piece' : 'pieces'}${mediaSummary ? `, ${mediaSummary}` : ''}. Notes, provenance, location and acquisition details are never published.</p>
        <p class="dialog-msg" id="pub-status"></p>
        <div class="name-actions" id="pub-actions">
          <button class="ghost" id="pub-cancel">Cancel</button>
          <button class="primary" id="pub-go">Publish</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const status = overlay.querySelector('#pub-status');
    let busy = false;
    const close = () => { if (!busy) overlay.remove(); };
    overlay.querySelector('#pub-cancel').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    overlay.querySelector('#pub-go').addEventListener('click', async () => {
      const pageTitle = overlay.querySelector('#pub-title').value.trim() || title;
      const includePrices = overlay.querySelector('#pub-prices').checked;
      busy = true;
      overlay.querySelector('#pub-go').disabled = true;
      overlay.querySelector('#pub-cancel').disabled = true;
      const id = randomId();
      const dir = `s/${id}`;
      const pageUrl = Publisher.base() + dir + '/';
      try {
        // 1. media (photos → JPEG; videos → original file + poster, skipped over 50MB)
        let done = 0;
        const outGroups = [];
        const skippedBig = [];
        const totalUploads = mediaList.length;
        for (const g of groups) {
          const pieces = [];
          for (let pi = 0; pi < g.pieces.length; pi++) {
            const a = g.pieces[pi];
            const srcs = imgs(a).filter((b) => b instanceof Blob && b.size).slice(0, 6);
            const posters = postersOf(a);
            const durs = durationsOf(a);
            const media = [];
            for (let i = 0; i < srcs.length; i++) {
              done++;
              const b = srcs[i];
              const tag = `${outGroups.length + 1}-${pi + 1}-${i + 1}`;
              if (isVideo(b)) {
                if (b.size > MAX_PUBLISH_VIDEO_BYTES) { skippedBig.push(a.title || 'Untitled'); continue; }
                status.textContent = `Uploading video ${done} of ${totalUploads}…`;
                const name = `vid/${tag}.${mediaExt(b)}`;
                await Publisher.putFile(`${dir}/${name}`, await blobToBase64(b), `Publish ${id}`);
                const p = posters[imgs(a).indexOf(b)];
                let posterName = null;
                if (p && p.size) {
                  posterName = `img/${tag}-poster.jpg`;
                  await Publisher.putFile(`${dir}/${posterName}`, await blobToBase64(p), `Publish ${id}`);
                }
                media.push({ kind: 'video', src: name, poster: posterName, dur: durs[imgs(a).indexOf(b)] ?? null });
              } else {
                status.textContent = `Uploading photo ${done} of ${totalUploads}…`;
                const jpg = await toJpeg(b);
                const name = `img/${tag}.jpg`;
                await Publisher.putFile(`${dir}/${name}`, await blobToBase64(jpg), `Publish ${id}`);
                media.push({ kind: 'image', src: name });
              }
            }
            if (!media.length) continue;
            pieces.push({ ...publicPiece(a, includePrices), media });
          }
          if (pieces.length) outGroups.push({ name: g.name, pieces });
        }
        if (!outGroups.length) throw new Error('No media to publish.');
        // 2. page
        status.textContent = 'Building page…';
        const first = outGroups[0].pieces[0].media[0];
        const coverUrl = pageUrl + (first.kind === 'video' ? first.poster || '' : first.src);
        const html = sharePageHTML({ title: pageTitle, groups: outGroups, pageUrl, coverUrl: first.kind === 'video' && !first.poster ? '' : coverUrl });
        await Publisher.putFile(`${dir}/index.html`, await blobToBase64(new Blob([html], { type: 'text/html' })), `Publish ${id}`);
        // 3. remember
        const links = savedLinks();
        links.unshift({ id, title: pageTitle, url: pageUrl, count: total, createdAt: Date.now() });
        saveLinks(links);
        busy = false;
        overlay.querySelector('h2').textContent = 'Link ready';
        status.innerHTML = `<a class="pub-url" href="${esc(pageUrl)}" target="_blank" rel="noopener">${esc(pageUrl)}</a><br><span>Goes live in about a minute (first time can take a few).${skippedBig.length ? `<br>Skipped ${skippedBig.length} video${skippedBig.length === 1 ? '' : 's'} over 50MB: ${esc([...new Set(skippedBig)].join(', '))}.` : ''}</span>`;
        overlay.querySelector('#pub-actions').innerHTML = `
          <button class="ghost" id="pub-copy">Copy</button>
          <button class="primary" id="pub-share">Share link</button>
          <button class="ghost" id="pub-close">Close</button>`;
        overlay.querySelector('#pub-close').addEventListener('click', () => overlay.remove());
        overlay.querySelector('#pub-copy').addEventListener('click', async () => {
          const ok = await copyText(pageUrl);
          overlay.querySelector('#pub-copy').textContent = ok ? 'Copied' : 'Copy failed';
        });
        overlay.querySelector('#pub-share').addEventListener('click', () => {
          overlay.remove();
          shareContent({ title: pageTitle, subject: pageTitle, text: `${pageTitle}\n${pageUrl}`, files: [] });
        });
      } catch (e) {
        busy = false;
        overlay.querySelector('#pub-go').disabled = false;
        overlay.querySelector('#pub-cancel').disabled = false;
        status.textContent = 'Publish failed: ' + (e.message || 'unknown error') + (e.status === 401 ? ' — open Links → Settings and re-enter the token.' : '');
      }
    });
    setTimeout(() => overlay.querySelector('#pub-title').focus(), 30);
  }

  /* ---- links manager ---- */

  function showLinksDialog() {
    const overlay = document.createElement('div');
    overlay.className = 'name-overlay';
    const renderList = () => {
      const links = savedLinks();
      overlay.innerHTML = `
        <div class="name-card" role="dialog" aria-modal="true" aria-label="Published links">
          <h2>Published links</h2>
          ${links.length ? `<div class="link-list">${links.map((l) => `
            <div class="link-item" data-id="${esc(l.id)}">
              <div class="link-text">
                <b>${esc(l.title)}</b>
                <small>${esc(new Date(l.createdAt).toLocaleDateString())} · ${l.count} ${l.count === 1 ? 'piece' : 'pieces'}</small>
              </div>
              <div class="link-btns">
                <button class="tool-btn" data-act="copy" title="Copy link" aria-label="Copy link">⎘</button>
                <button class="tool-btn" data-act="share" title="Share link" aria-label="Share link">${icon('arrow', 15)}</button>
                <button class="tool-btn" data-act="open" title="Open" aria-label="Open">↑</button>
                <button class="tool-btn" data-act="remove" title="Unpublish" aria-label="Unpublish">${icon('trash', 15)}</button>
              </div>
            </div>`).join('')}</div>`
          : `<p class="dialog-msg">No links yet. Open a piece and tap <b>Get link</b>, or select items and tap the link icon.</p>`}
          <p class="dialog-msg" id="links-status"></p>
          <div class="name-actions">
            <button class="ghost" id="links-settings">Settings</button>
            <button class="primary" id="links-close">Close</button>
          </div>
        </div>`;
      overlay.querySelector('#links-close').addEventListener('click', () => overlay.remove());
      overlay.querySelector('#links-settings').addEventListener('click', async () => { overlay.remove(); await showPublishSettings(); });
      for (const item of overlay.querySelectorAll('.link-item')) {
        const link = links.find((l) => l.id === item.dataset.id);
        item.addEventListener('click', async (e) => {
          const act = e.target.closest('[data-act]')?.dataset.act;
          if (!act) return;
          if (act === 'copy') { const ok = await copyText(link.url); overlay.querySelector('#links-status').textContent = ok ? 'Copied.' : link.url; }
          if (act === 'open') window.open(link.url, '_blank', 'noopener');
          if (act === 'share') { overlay.remove(); shareContent({ title: link.title, subject: link.title, text: `${link.title}\n${link.url}`, files: [] }); }
          if (act === 'remove') {
            overlay.hidden = true;
            const ok = await showConfirmDialog({ title: 'Unpublish this link?', message: 'The page and its photos are removed from the web. Anyone with the link will get "not found".', confirmText: 'Unpublish', danger: true });
            overlay.hidden = false;
            if (!ok) return;
            const st = overlay.querySelector('#links-status');
            st.textContent = 'Removing…';
            try {
              await Publisher.deleteFolder(`s/${link.id}`);
              saveLinks(savedLinks().filter((l) => l.id !== link.id));
              renderList();
            } catch (err) {
              st.textContent = 'Could not remove: ' + (err.message || 'unknown error');
            }
          }
        });
      }
    };
    renderList();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
  }

  function selectionGroups() {
    const sets = getSelectedSets();
    const arts = getSelectedArtworks();
    const groups = [];
    const seen = new Set();
    for (const s of sets) {
      const members = state.artworks.filter((a) => a.setId === s.id);
      members.forEach((a) => seen.add(a.id));
      groups.push({ name: s.name, pieces: members });
    }
    const loose = arts.filter((a) => !seen.has(a.id));
    if (loose.length) groups.push({ name: sets.length ? 'Individual pieces' : '', pieces: loose });
    return groups;
  }

  function publishSelected() {
    const groups = selectionGroups();
    const everything = state.selected.size >= state.sets.length + state.artworks.filter((a) => !a.setId).length;
    publishLink({ title: everything ? 'My Collection' : (groups.length === 1 && groups[0].name ? groups[0].name : 'Selected pieces'), groups });
  }

  function selectAll() {
    const all = selectableCount();
    if (state.selected.size >= all) state.selected.clear();
    else if (state.view === 'set') {
      for (const a of state.artworks) if (a.setId === state.activeSetId) state.selected.add('a:' + a.id);
    } else {
      for (const s of state.sets) state.selected.add('s:' + s.id);
      for (const a of state.artworks) if (!a.setId) state.selected.add('a:' + a.id);
    }
    render();
  }

  /* ---------------- drag reorder ----------------
     One pointer engine for every grid: photo tiles (drag by the grip) and the
     gallery / set cards (drag with a mouse, or with a finger while the grid is
     in reorder mode, where touch-action:none keeps the page from scrolling
     instead). The item is lifted onto <body>, a placeholder holds its slot, and
     the drop index is read back from where the placeholder ended up. */

  function enableReorder(container, selector, onDrop, opts) {
    if (!container || container.dataset.reorderBound) return;
    container.dataset.reorderBound = '1';
    const finger = (opts && opts.finger) || 'mode'; // 'mode' | 'grip' | 'always'
    let drag = null;

    const kids = () => Array.from(container.children);

    const clearLift = (el) => {
      el.classList.remove('dragging');
      el.style.removeProperty('position');
      el.style.removeProperty('left');
      el.style.removeProperty('top');
      el.style.removeProperty('width');
      el.style.removeProperty('height');
      el.style.removeProperty('z-index');
      el.style.removeProperty('pointer-events');
      el.style.removeProperty('margin');
    };

    const suppressNextClick = () => {
      const stop = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      container.addEventListener('click', stop, { capture: true });
      setTimeout(() => container.removeEventListener('click', stop, { capture: true }), 450);
    };

    container.addEventListener('pointerdown', (e) => {
      if (drag || state.selecting || (e.button != null && e.button > 0)) return;
      if (e.target.closest('.sel-check')) return;
      const item = e.target.closest(selector);
      if (!item || item.parentElement !== container) return;
      const isFinger = e.pointerType !== 'mouse';
      if (isFinger) {
        if (finger === 'never') return;
        if (finger === 'grip' && !e.target.closest('.tile-grip')) return;
        if (finger === 'mode' && !state.reordering) return;
      }

      const startX = e.clientX;
      const startY = e.clientY;
      let started = false;

      const begin = (ev) => {
        if (started) return;
        // The grid re-renders on remove/select — a slot that has since been
        // rebuilt can't be lifted from this stale reference.
        if (!item.isConnected || item.parentElement !== container) {
          cleanup();
          return;
        }
        started = true;
        const rect = item.getBoundingClientRect();
        const from = kids().indexOf(item);
        const ph = document.createElement('div');
        ph.className = 'drop-ph';
        ph.style.width = rect.width + 'px';
        ph.style.height = rect.height + 'px';
        container.insertBefore(ph, item);
        document.body.appendChild(item);
        item.classList.add('dragging');
        item.style.position = 'fixed';
        item.style.left = rect.left + 'px';
        item.style.top = rect.top + 'px';
        item.style.width = rect.width + 'px';
        item.style.height = rect.height + 'px';
        item.style.zIndex = '70';
        item.style.pointerEvents = 'none';
        item.style.margin = '0';
        drag = { item, ph, from, ox: ev.clientX - rect.left, oy: ev.clientY - rect.top };
        document.body.classList.add('dragging-body');
        try { container.setPointerCapture(e.pointerId); } catch {}
      };

      const onMove = (ev) => {
        if (!drag) {
          if (Math.abs(ev.clientX - startX) < 6 && Math.abs(ev.clientY - startY) < 6) return;
          // 'mode' and 'grip' start on movement — the page can't scroll from
          // that gesture anyway (touch-action:none), so nothing is stolen.
          begin(ev);
          return;
        }
        if (ev.cancelable) ev.preventDefault();
        drag.item.style.left = ev.clientX - drag.ox + 'px';
        drag.item.style.top = ev.clientY - drag.oy + 'px';
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        const card = under && under.closest(selector);
        if (!card || card === drag.item || card.parentElement !== container) return;
        const r = card.getBoundingClientRect();
        const midX = r.left + r.width / 2;
        const midY = r.top + r.height / 2;
        const sameRow = Math.abs(ev.clientY - midY) <= r.height / 2;
        const before = sameRow ? ev.clientX < midX : ev.clientY < midY;
        const ref = before ? card : card.nextElementSibling;
        if (ref !== drag.ph) container.insertBefore(drag.ph, ref || null);
      };

      const finish = () => {
        if (!drag) {
          cleanup();
          return;
        }
        const { item: el, ph, from } = drag;
        // A re-render mid-drag can take the placeholder away; fall back to
        // leaving the piece where it started rather than losing it.
        let to = from;
        if (ph.isConnected) {
          to = kids().indexOf(ph);
          container.insertBefore(el, ph);
          ph.remove();
        } else if (el.parentElement !== container) {
          container.appendChild(el);
        }
        clearLift(el);
        document.body.classList.remove('dragging-body');
        drag = null;
        cleanup();
        suppressNextClick();
        if (to !== from && from >= 0 && to >= 0) onDrop(from, to);
      };

      function cleanup() {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
      }

      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    });
  }

  // Bound on every gallery / set grid (fresh nodes after each render).
  function bindReorder() {
    const grid = root.querySelector('main.grid');
    if (!grid) return;
    grid.classList.toggle('reordering', state.reordering);
    // In reorder mode a plain tap means "I meant to drag" — don't open the piece.
    if (state.reordering && !state.selecting && !grid.dataset.tapsBlocked) {
      grid.dataset.tapsBlocked = '1';
      const block = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      grid.addEventListener('click', block, { capture: true });
    }
    enableReorder(grid, '.card, .set-card', onCardDrop, { finger: 'mode' });
  }

  async function onCardDrop(from, to) {
    const list = filteredArtworks();
    if (from === to || from < 0 || to < 0 || to >= list.length) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    await persistOrder(list, scopeOrderKey());
    refreshResultArea();
  }

  function toggleReorder() {
    if (!state.reordering && activeFilterCount()) {
      state.notice = 'Clear the filters first — rearranging needs the whole list in view.';
      render();
      return;
    }
    state.reordering = !state.reordering;
    render();
  }

  /* ---------------- AI label scan (Tesseract.js — free, offline) ---------------- */

  let _tesseractReady = null;
  async function loadTesseract() {
    if (_tesseractReady) return _tesseractReady;
    _tesseractReady = new Promise((resolve, reject) => {
      if (window.Tesseract) return resolve(window.Tesseract);
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = () => resolve(window.Tesseract);
      s.onerror = () => reject(new Error('Could not load OCR engine'));
      document.head.appendChild(s);
    });
    return _tesseractReady;
  }

  function parseLabelText(raw) {
    const text = raw.replace(/\r/g, '').trim();
    const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
    const full = lines.join(' ');

    const result = { title: '', artist: '', year: '', era: '', style: '', category: '', medium: '', materials: '', dimensions: '', price: '', location: '', notes: '' };

    /* --- price: $X,XXX or EUR X,XXX --- */
    const priceMatch = full.match(/[$€£]\s?[\d,]+(?:\.\d{2})?|\b(?:USD|EUR|GBP)\s?[\d,]+(?:\.\d{2})?/i);
    if (priceMatch) result.price = priceMatch[0].trim();

    /* --- dimensions: 10 x 20 cm --- */
    const dimMatch = full.match(/\d+(?:\.\d+)?\s*[x×]\s*\d+(?:\.\d+)?(?:\s*[x×]\s*\d+(?:\.\d+)?)?\s*(?:cm|in|mm|m|inches|centimeters|millimeters|met(?:er|res))?/i);
    if (dimMatch) result.dimensions = dimMatch[0].trim();

    /* --- medium: oil, acrylic, bronze, etc. --- */
    const mediumKw = /\b(oil|acrylic|watercolor|watercolour|gouache|tempera|encaustic|pastel|charcoal|pencil|ink|graphite|etching|lithograph|screenprint|serigraph|woodcut|linocut|bronze|marble|stone|clay|ceramic|glass|wood|metal|steel|iron|copper|brass|aluminum|aluminium|plastic|resin|fabric|textile|silk|cotton|wool|leather|canvas|panel|paper|cardboard|photograph|digital|print|mixed media|collage|assemblage|sculpture|installation|video|projection)\b/i;
    const mediumMatch = full.match(mediumKw);
    if (mediumMatch) result.medium = mediumMatch[0];

    /* --- era / category from full text --- */
    const eraKw = { 'Antiquity': /antiqu(?:ity|e|ian)/i, 'Medieval': /medieval|middle\s*ages/i, 'Renaissance': /renaissance/i, 'Baroque': /baroque/i, 'Rococo': /rococo/i, 'Neoclassical': /neoclassic/i, 'Romanticism': /romantic/i, 'Victorian': /victorian/i, 'Impressionism': /impressionis/i, 'Post-Impressionism': /post.?impressionis/i, 'Early Modern': /early\s*modern/i, 'Modernism': /modern(?:ism|ist)/i, 'Post-War': /post.?war/i, 'Contemporary': /contempor(?:ary|aire)/i, 'Emerging': /emerging/i };
    for (const [era, re] of Object.entries(eraKw)) { if (re.test(full)) { result.era = era; break; } }
    const catKw = { 'Painting': /\bpaint(?:ing|s)?\b/i, 'Sculpture': /sculpt(?:ure|ural)/i, 'Print': /\bprint(?:s)?\b/i, 'Drawing': /draw(?:ing|s)?\b/i, 'Photograph': /photograph/i, 'Ceramic': /ceramic/i, 'Furniture': /furniture/i, 'Textile': /textile/i, 'Jewelry': /jewel(?:ry|lery)/i };
    for (const [cat, re] of Object.entries(catKw)) { if (re.test(full)) { result.category = cat; break; } }

    /* --- location --- */
    const locMatch = full.match(/(?:@|at|gallery|museum|collection|exhibition)\s+(.{3,40})/i);
    if (locMatch) result.location = locMatch[1].replace(/[,;]$/, '').trim();

    /* ============================================================
       LINE-BASED TITLE / ARTIST / YEAR — standard gallery format:
         Line 1  →  Title
         Line 2  →  Artist, Year  (or Year, Artist)
         Lines 3+ →  medium, dimensions, price, etc.
       ============================================================ */

    /* helper: is this line just noise (price, dimensions, short junk)? */
    function isNoiseLine(l) {
      if (!l || l.length < 1) return true;
      if (/^[\d$,.\-x×/\s'"!?:;]+$/.test(l)) return true;   // purely numeric / punctuation
      if (/[$€£]/.test(l)) return true;                       // price line
      if (dimMatch && l === dimMatch[0]) return true;          // exact dimension line
      return false;
    }

    /* helper: 4-digit year anywhere in line */
    function extractYear(l) {
      const m = l.match(/\b(1[5-9]\d{2}|20[0-2]\d)\b/);
      return m ? m[1] : '';
    }

    /* helper: extract artist name (before the comma next to a year, or "by X") */
    function extractArtist(l) {
      const byM = l.match(/\bby\s+([A-Z][a-z]+(?:\s+[A-Z]\.?)+(?:\s+[A-Z][a-z]+)?)/);
      if (byM) return byM[1];
      const commaM = l.match(/^(.+?),\s*(?:1[5-9]\d{2}|20[0-2]\d)/);
      if (commaM) return commaM[1].trim();
      const nameM = l.match(/^([A-Z][a-z]+(?:\s+[A-Z]\.?)+(?:\s+[A-Z][a-z]+)?)/);
      if (nameM) return nameM[1];
      return '';
    }

    /* find the title: first non-noise line */
    let titleLine = '';
    let titleIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (!isNoiseLine(lines[i])) {
        titleLine = lines[i];
        titleIdx = i;
        break;
      }
    }

    /* find artist+year: look in the line after the title, or any line with a year */
    let artistLine = '';
    let artistIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (i === titleIdx) continue;
      const y = extractYear(lines[i]);
      if (y && !result.year) result.year = y;
      const a = extractArtist(lines[i]);
      if (a && !result.artist) {
        result.artist = a;
        artistLine = lines[i];
        artistIdx = i;
        break;
      }
    }

    /* if no artist found via patterns, check the line after title */
    if (!result.artist && titleIdx >= 0 && titleIdx + 1 < lines.length) {
      const next = lines[titleIdx + 1];
      if (next !== artistLine) {
        const y = extractYear(next);
        if (y && !result.year) result.year = y;
        const a = extractArtist(next);
        if (a) result.artist = a;
      }
    }

    /* title: use titleLine, but strip trailing ", Year" or " (Year)" if present */
    if (titleLine) {
      let t = titleLine;
      t = t.replace(/,\s*(?:1[5-9]\d{2}|20[0-2]\d)\s*$/, '');
      t = t.replace(/\s*\((?:1[5-9]\d{2}|20[0-2]\d)\)\s*$/, '');
      result.title = t.replace(/[,;]$/, '').trim();
    }

    /* if title contains " by Artist", split it */
    if (result.title && !result.artist) {
      const byParts = result.title.split(/\s+by\s+/i);
      if (byParts.length === 2) {
        result.title = byParts[0].trim();
        result.artist = byParts[1].trim();
      }
    }

    /* fallback: if no title yet, take the first line that's not noise */
    if (!result.title && lines.length > 0) {
      for (const l of lines) {
        if (!isNoiseLine(l)) { result.title = l.replace(/[,;]$/, ''); break; }
      }
    }

    /* fallback: if still no year, grab any 4-digit number */
    if (!result.year) {
      const ym = full.match(/\b(1[5-9]\d{2}|20[0-2]\d)\b/);
      if (ym) result.year = ym[1];
    }

    /* fallback: artist from "by Name" anywhere */
    if (!result.artist) {
      const byM = full.match(/\bby\s+([A-Z][a-z]+(?:\s+[A-Z]\.?)+(?:\s+[A-Z][a-z]+)?)/);
      if (byM) result.artist = byM[1];
    }

    result.notes = full;
    return result;
  }

  async function scanLabel() {
    const input = document.getElementById('label-capture');
    if (!input) return;

    input.onchange = async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;

      const btn = document.getElementById('btn-scan');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Loading OCR...';
      }

      try {
        const Tesseract = await loadTesseract();
        if (btn) btn.textContent = '⏳ Scanning label...';

        const reader = new FileReader();
        const dataUrl = await new Promise((resolve, reject) => {
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        const { data } = await Tesseract.recognize(dataUrl, 'eng', {
          logger: (m) => {
            if (m.status === 'recognizing text' && btn) {
              const pct = Math.round((m.progress || 0) * 100);
              btn.textContent = `⏳ Reading... ${pct}%`;
            }
          },
        });

        const raw = data.text || '';
        if (!raw.trim()) {
          throw new Error('No text detected. Try a clearer photo of the label.');
        }

        const parsed = parseLabelText(raw);

        const fieldMap = {
          title: 'f-title', artist: 'f-artist', year: 'f-year',
          era: 'f-era', style: 'f-style', category: 'f-category',
          medium: 'f-medium', materials: 'f-materials', dimensions: 'f-dimensions',
          price: 'f-price', location: 'f-location', notes: 'f-notes',
        };

        let filled = 0;
        for (const [key, id] of Object.entries(fieldMap)) {
          const val = parsed[key];
          if (val && String(val).trim()) {
            const el = document.getElementById(id);
            if (el) {
              el.value = String(val).trim();
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
              filled++;
            }
          }
        }

        alert(`Label scanned — filled ${filled} field${filled === 1 ? '' : 's'}. Review and save.`);
      } catch (e) {
        alert('Scan failed: ' + (e.message || 'Unknown error'));
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = `${icon('tag')}Scan Label`;
        }
      }
    };

    input.click();
  }

  function activeFilterCount() {
    const f = state.filters;
    return (
      (f.query.trim() ? 1 : 0) +
      (f.artist ? 1 : 0) +
      (f.category ? 1 : 0) +
      (f.era ? 1 : 0) +
      (f.style ? 1 : 0) +
      (f.color ? 1 : 0)
    );
  }

  /* ---------------- custom order ----------------
     Three sequences, kept independently: photos inside an artwork (slot 0 is
     the cover), pieces inside a set (slot 0 is the set's cover image), and
     loose pieces on the gallery. Order values are written only for items the
     user has actually moved — everything untouched keeps falling back to
     newest-first, so an untouched library behaves exactly as before. */

  function orderedFirst(list, key) {
    return list
      .map((a, i) => ({ a, i, o: Number.isFinite(a[key]) ? a[key] : null }))
      .sort((x, y) => {
        if (x.o != null && y.o != null && x.o !== y.o) return x.o - y.o;
        if ((x.o == null) !== (y.o == null)) return x.o == null ? 1 : -1;
        const d = (y.a.createdAt || 0) - (x.a.createdAt || 0);
        return d || x.i - y.i;
      })
      .map((x) => x.a);
  }

  function setMembers(setId) {
    return orderedFirst(state.artworks.filter((a) => a.setId === setId), 'setOrder');
  }

  // Order field for whatever grid is on screen.
  function scopeOrderKey() {
    return state.view === 'set' ? 'setOrder' : 'galleryOrder';
  }

  function selectableCount() {
    return state.view === 'set'
      ? state.artworks.filter((a) => a.setId === state.activeSetId).length
      : state.sets.length + state.artworks.filter((a) => !a.setId).length;
  }

  // Writes only the rows whose position actually changed.
  async function persistOrder(list, key) {
    const writes = [];
    list.forEach((a, i) => {
      if (a[key] === i) return;
      a[key] = i;
      writes.push(CollectorDB.updateArt(a.id, { [key]: i }));
    });
    if (!writes.length) return;
    try {
      await Promise.all(writes);
    } catch (e) {
      console.error('order could not be saved:', e);
      state.notice = 'The new order could not be saved — check storage in the Backup row.';
      await reload();
    }
  }

  function filteredArtworks() {
    const f = state.filters;
    const q = f.query.trim().toLowerCase();
    const out = state.artworks.filter((a) => {
      if (state.view === 'set' && a.setId !== state.activeSetId) return false;
      if (state.view === 'gallery' && a.setId != null) return false;
      if (f.color && !(a.palette || []).includes(f.color)) return false;
      if (f.artist && a.artist !== f.artist) return false;
      if (f.category && a.category !== f.category) return false;
      if (f.era && a.era !== f.era) return false;
      if (f.style && a.style !== f.style) return false;
      if (q) {
        const hay = [
          a.title,
          a.artist,
          a.year,
          a.era,
          a.style,
          a.medium,
          a.materials,
          a.category,
          a.location,
          (a.tags || []).join(' '),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return orderedFirst(out, scopeOrderKey());
  }

  function facets() {
    const artists = new Set();
    const categories = new Set();
    const eras = new Set();
    const styles = new Set();
    const colors = new Set();
    for (const a of state.artworks) {
      if (a.artist) artists.add(a.artist);
      if (a.category) categories.add(a.category);
      if (a.era) eras.add(a.era);
      if (a.style) styles.add(a.style);
      for (const c of a.palette || []) colors.add(c);
    }
    return {
      artists: [...artists].sort(),
      categories: [...categories].sort(),
      eras: [...eras].sort(),
      styles: [...styles].sort(),
      colors: [...colors].sort(),
    };
  }

  function cardTitle(a) {
    const re = /error|placeholder|missing|not found|no image|preview|thumb|upload|scan|capture|img_\d+/i;
    const title = re.test(a.title) ? '' : a.title;
    const rest = [];
    if (a.artist) rest.push(a.artist);
    if (a.year) rest.push(a.year);
    else if (a.era) rest.push(a.era);
    return { title, rest: rest.join(' · '), sub: rest.join(' · ') || a.category || 'Uncategorized' };
  }

  function urlForId(id, index) {
    const urls = state.urls.get(id);
    if (!urls || !urls.length) return undefined;
    return urls[index || 0];
  }

  function validHex(c) {
    return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
  }

  async function extractFrom(a) {
    const src = paletteSource(a);
    if (!src || !src.size) return [];
    const fresh = await ColorUtil.extractPalette(src, 4);
    return fresh.filter(validHex);
  }

  // In earlier builds, palette hex values were written corrupted; repair them
  // in place by re-extracting colors from the stored photo. Partial patches are
  // MERGED by updateArt, so the images and metadata are preserved.
  async function repairPalettes(rows) {
    for (const a of rows) {
      const images = imgs(a);
      const paletteBad = (a.palette || []).some((c) => !validHex(c));
      const primaryBad = a.primaryColor && !validHex(a.primaryColor);
      const imagesMissing = !Array.isArray(a.images) || a.images.length === 0;

      if (imagesMissing) {
        await CollectorDB.updateArt(a.id, { images });
        a.images = images;
      }
      if (!paletteBad && !primaryBad) continue;

      const palette = await extractFrom(a);
      const patch = { palette };
      if (primaryBad) patch.primaryColor = palette[0];
      await CollectorDB.updateArt(a.id, patch);
      a.palette = palette;
      if (primaryBad) a.primaryColor = patch.primaryColor;
    }
  }

  // Records damaged by an earlier bug have no image and no metadata; remove
  // those empty shells. Returns how many were purged.
  async function purgeShells(rows) {
    let purged = 0;
    for (const a of rows) {
      if (
        imgs(a).length === 0 &&
        !a.title &&
        !a.artist &&
        !a.category &&
        !a.year &&
        !a.medium
      ) {
        await CollectorDB.deleteArt(a.id);
        purged++;
      }
    }
    return purged;
  }

  /* ---------------- data ---------------- */

  async function reload() {
    const [rows, sets] = await Promise.all([CollectorDB.getAll(), CollectorDB.getAllSets()]);
    const rowsSorted = rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    await backfillMedia(rowsSorted);
    state.urls = refreshUrls(rowsSorted);
    state.artworks = rowsSorted;
    state.sets = (sets || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    render();
  }

  function refreshUrls(rows) {
    const next = new Map();
    const nextThumbs = new Map();
    const prev = state.urls;
    const prevThumbs = state.thumbs || new Map();
    for (const row of rows) {
      const media = imgs(row);
      const posters = postersOf(row);
      const photoUrls = [];
      const thumbUrls = [];
      for (let i = 0; i < media.length; i++) {
        const b = media[i];
        photoUrls.push(b && b.size ? URL.createObjectURL(b) : undefined);
        const p = posters[i];
        thumbUrls.push(p && p.size ? URL.createObjectURL(p) : photoUrls[i]);
      }
      next.set(row.id, photoUrls);
      nextThumbs.set(row.id, thumbUrls);
    }
    for (const [id, urls] of prev) {
      if (!next.has(id)) for (const u of urls) if (u) URL.revokeObjectURL(u);
    }
    for (const [id, urls] of prevThumbs) {
      if (!nextThumbs.has(id)) for (const u of urls) if (u) URL.revokeObjectURL(u);
    }
    state.thumbs = nextThumbs;
    return next;
  }

  function thumbForId(id, index) {
    const t = state.thumbs && state.thumbs.get(id);
    if (t && t[index || 0]) return t[index || 0];
    return urlForId(id, index);
  }

  // Older video clips saved before posters/durations existed get them now
  // (grandfathered in regardless of length — the 30s cap applies to new adds),
  // and photos saved before thumbnails existed get a card-sized one.
  async function backfillMedia(rows) {
    let changed = false;
    for (const a of rows) {
      const media = imgs(a);
      const posters = postersOf(a).slice();
      const durations = durationsOf(a).slice();
      while (posters.length < media.length) posters.push(null);
      while (durations.length < media.length) durations.push(null);
      let dirty = posters.length !== postersOf(a).length || durations.length !== durationsOf(a).length;
      const vUpgrade = a.posterQ !== 2; // regenerate old low-res video posters once
      const tUpgrade = a.thumbQ !== THUMB_Q; // photos without a thumbnail, once
      if (!media.length || (!media.some(isVideo) && !tUpgrade && !dirty)) continue;
      for (let i = 0; i < media.length; i++) {
        const b = media[i];
        if (!(b instanceof Blob) || !b.size) continue;
        if (isVideo(b)) {
          if (posters[i] && durations[i] != null && !vUpgrade) continue;
          try {
            const p = await probeVideo(b);
            posters[i] = p.poster;
            durations[i] = p.duration;
            dirty = true;
          } catch { /* stays playable, just without a poster */ }
        } else {
          if (posters[i] && !tUpgrade) continue;
          const t = await makeThumb(b);
          if (t) {
            posters[i] = t;
            dirty = true;
          }
        }
      }
      // Persist whenever anything changed, or when a version stamp is stale —
      // otherwise the stamp is retried on every single load.
      if (dirty || tUpgrade || vUpgrade) {
        a.posters = posters;
        a.durations = durations;
        a.posterQ = 2;
        a.thumbQ = THUMB_Q;
        changed = true;
        try {
          await CollectorDB.updateArt(a.id, { posters, durations, posterQ: 2, thumbQ: THUMB_Q });
        } catch {}
      }
    }
    return changed;
  }

  /* ---------------- gallery ---------------- */

  // Pill that switches a grid into reorder mode so pieces can be dragged with
  // a finger (a mouse can already drag without it).
  function reorderToggleHTML(id, count) {
    if (count < 2) return '';
    return `<button class="filter-toggle${state.reordering ? ' on' : ''}" id="${id}" type="button">${state.reordering ? '✓ Done' : '⇄ Reorder'}</button>`;
  }

  function galleryHTML() {
    const fc = activeFilterCount();
    const list = filteredArtworks();
    const fac = facets();

    const options = (values, current) =>
      `<option value="">All</option>` +
      values.map((v) => `<option value="${esc(v)}"${v === current ? ' selected' : ''}>${esc(v)}</option>`).join('');

    const colorChips = fac.colors
      .map(
        (c) =>
          `<button class="color-opt${state.filters.color === c ? ' on' : ''}" data-color="${esc(c)}" style="--sw:${esc(c)}" aria-label="Filter by ${esc(c)}"></button>`
      )
      .join('');

    const accordion = state.filterOpen
      ? `
      <div class="filter-sheet">
        <div class="fgroup"><label>Color</label><div class="colors">${
          fac.colors.length
            ? colorChips
            : '<span class="muted small">No colors cataloged yet</span>'
        }</div></div>
        <div class="fcols">
          <div class="fgroup"><label>Artist</label><select id="f-artist">${options(fac.artists, state.filters.artist)}</select></div>
          <div class="fgroup"><label>Category</label><select id="f-category">${options(fac.categories, state.filters.category)}</select></div>
          <div class="fgroup"><label>Era</label><select id="f-era">${options(fac.eras, state.filters.era)}</select></div>
          <div class="fgroup"><label>Style</label><select id="f-style">${options(fac.styles, state.filters.style)}</select></div>
        </div>
        <div class="fgroup row-actions">
          ${fc ? '<button class="ghost small" id="clear-filters">Clear all filters</button>' : ''}
        </div>
      </div>`
      : '';

    const grid = buildResultAreaHTML(list);

    const filterToggle = `<button class="filter-toggle${state.filterOpen ? ' on' : ''}" id="filter-toggle">Filter${fc ? ' ✓' : ''}</button>`;
    const reorderToggle = reorderToggleHTML('btn-reorder', list.length);

    return `
      <div class="app">
        <header class="topbar">
          <button class="brand brand-home" id="brand-home" type="button" aria-label="Go to home">
            <img class="brand-mark" src="./logo.svg" alt="Collector" title="Collector" />
            <div>
              <h1>Collector</h1>
              <p class="count">${greetingHTML()}${countText()}</p>
            </div>
          </button>
          <div class="top-actions">
            ${avatarButtonHTML('btn-profile')}
            <button class="tool-btn" id="btn-theme" title="${themeTitle()}">${themeIcon()}</button>
            <button class="tool-btn" id="btn-select" title="Select items">${state.selecting ? '✕' : '☑'}</button>
            <button class="add-btn" id="btn-add" title="Create a new set"><span class="add-icon">+</span><span class="add-label">Set</span></button>
          </div>
        </header>

        <div class="filterbar">
          <div class="row">
            <input class="search" id="search" type="search" placeholder="Search title, artist, material…" value="${esc(state.filters.query)}" />
            ${filterToggle}
            ${reorderToggle}
          </div>
          ${accordion}
        </div>

        ${state.notice ? `<div class="notice" id="notice"><span>${esc(state.notice)}</span><button class="ghost small" id="notice-dismiss">OK</button></div>` : ''}

        ${grid}

        ${state.selecting ? '' : `
        <div class="backup-row">
          <span class="backup-label">Backup · ${APP_VERSION}</span>
          <span class="backup-space" id="backup-space" title="Space this collection occupies"></span>
          <button class="ghost small" id="btn-export" type="button">↓ Export</button>
          <button class="ghost small" id="btn-import" type="button">↑ Import</button>
          <span class="backup-sep"></span>
          <button class="ghost small" id="btn-links" type="button">${icon('link', 15)}Links</button>
        </div>`}

        ${state.selecting ? selBarHTML() : `
        <nav class="bottomnav">
          <button class="primary wide" id="btn-add2"><span class="add-icon">+</span> New</button>
        </nav>`}

        <input type="file" id="import-file" accept="application/json" hidden />
      </div>`;
  }

  // Shared by the gallery and set views: counts update through syncSelActions.
  function selBarHTML() {
    const n = state.selected.size;
    const editOn = n === 1 && [...state.selected][0].startsWith('a:');
    return `
        <nav class="sel-bar">
          <button class="sel-all" id="sel-all" type="button">${n && n >= selectableCount() ? 'None' : 'All'}</button>
          <span class="sel-count">${n} selected</span>
          <div class="sel-actions">
            <button class="sel-action sel-edit" id="sel-edit" type="button" ${editOn ? '' : 'disabled'} title="Edit the selected piece">Edit</button>
            <button class="tool-btn sel-action" id="sel-link" title="Get link" aria-label="Get link" ${n ? '' : 'disabled'}>${icon('link', 16)}</button>
            <button class="tool-btn sel-action" id="sel-share" title="Share" aria-label="Share" ${n ? '' : 'disabled'}>${icon('arrow', 16)}</button>
            <button class="tool-btn sel-action" id="sel-txt" title="Download text" aria-label="Download text" ${n ? '' : 'disabled'}>.txt</button>
            <button class="tool-btn sel-action" id="sel-xml" title="Download XML" aria-label="Download XML" ${n ? '' : 'disabled'}>XML</button>
            <button class="tool-btn sel-action" id="sel-pdf" title="Save as PDF" aria-label="Save as PDF" ${n ? '' : 'disabled'}>PDF</button>
          </div>
        </nav>`;
  }

  function bindSelBar() {
    root.querySelector('#sel-all')?.addEventListener('click', selectAll);
    root.querySelector('#sel-edit')?.addEventListener('click', editSelection);
    root.querySelector('#sel-link')?.addEventListener('click', publishSelected);
    root.querySelector('#sel-share')?.addEventListener('click', shareSelected);
    root.querySelector('#sel-txt')?.addEventListener('click', exportSelectedText);
    root.querySelector('#sel-xml')?.addEventListener('click', exportSelectedXml);
    root.querySelector('#sel-pdf')?.addEventListener('click', exportSelectedPdf);
  }

  function cardHTML(a, pos) {
    const t = cardTitle(a);
    const first = imgs(a)[0];
    const coverUrl = thumbForId(a.id, 0);
    const thumb = !coverUrl
      ? '<div class="no-img"></div>'
      : isVideo(first) && !hasPoster(a, 0)
        ? '<div class="no-img vid-fallback"><span>▶</span></div>'
        : `<img src="${esc(coverUrl)}" alt="${esc(a.title || 'artwork')}" loading="lazy" />`;
    const playBadge = isVideo(first)
      ? `<span class="play-badge">▶${durationsOf(a)[0] ? ` ${esc(fmtDur(durationsOf(a)[0]))}` : ''}</span>`
      : '';
    const badges = VISIBILITY_LABELS[a.visibility]
      ? `<span class="badge badge-${esc(a.visibility)}">${VISIBILITY_LABELS[a.visibility]}</span>`
      : '';
    const photoCount = imgs(a).length;
    // Inside a set every piece carries its position, so an arrangement reads at
    // a glance; it sits top-right, pushing the photo-count chip down a row.
    const posChip =
      state.view === 'set' && Number.isFinite(pos)
        ? `<span class="pos-chip">${pos + 1}</span>`
        : '';
    const countChip =
      photoCount > 1
        ? `<span class="count-chip${posChip ? ' pushed' : ''}">${photoCount}</span>`
        : '';
    const swatches = a.palette?.length
      ? `<div class="swatches">${a.palette
          .slice(0, 4)
          .map((c) => `<span style="background:${esc(c)}"></span>`)
          .join('')}</div>`
      : '';
    const selCheck = state.selecting
      ? `<span class="sel-check${state.selected.has('a:' + a.id) ? ' on' : ''}" data-key="a:${a.id}">✓</span>`
      : '';
    return `<button class="card${state.selecting ? ' selecting' : ''}" data-id="${a.id}">
      <div class="thumb">${selCheck}${thumb}${badges}${posChip}${countChip}${playBadge}${swatches}</div>
      <div class="card-body">
        <div class="card-title">${esc(t.title || 'Untitled')}</div>
        <div class="card-sub">${esc(t.sub)}</div>
      </div>
    </button>`;
  }

  function emptyArtHTML() {
    const folder = "M122.5 676L466 676.5L486.5 691L527.5 749L547 762.5L921 762.5L937 767.5L952.5 783L957.5 801L957.5 1200L948.5 1224L939 1232.5L920 1240.5L119 1240.5L107 1236.5L93.5 1225L86.5 1210L27.5 781L35.5 764L50 752.5L89.5 749L89.5 712L92.5 700L105 683.5L122 676.5ZM62.5 758L396 757.5L414.5 767L467 837.5L489 845.5L861 845.5L871 849.5L879.5 857L885.5 869L944.5 1198L943.5 1211L938.5 1220L932 1226.5L919 1230.5L122 1232.5L110 1228.5L99.5 1219L94.5 1207L35.5 792L35.5 783L41.5 770L53 760.5L62 758.5ZM125.5 684L463 684.5L480.5 697L531 764.5L551 771.5L924 771.5L934 775.5L941.5 782L948.5 797L948.5 1172L893.5 866L888.5 855L876 842.5L858 836.5L485 836.5L473 831.5L465.5 824L424.5 766L412 754.5L399 749.5L99 749.5L99.5 705L111 689.5L125 684.5Z";
    const portrait = "M281.5 38L294 37.5L327 49.5L368 45.5L404 45.5L432 49.5L481 45.5L517 45.5L545 49.5L629 45.5L671 49.5L703 37.5L715 37.5L727.5 47L736.5 64L736.5 76L724.5 111L728.5 175L724.5 238L728.5 315L724.5 419L728.5 477L721.5 519L726.5 548L738.5 581L737.5 594L727.5 611L715 620.5L703 620.5L671 608.5L628 612.5L593 612.5L565 608.5L516 612.5L481 612.5L453 608.5L369 612.5L326 608.5L294 620.5L282 620.5L270.5 612L261.5 597L260.5 583L272.5 548L268.5 470L272.5 423L268.5 330L272.5 283L268.5 191L272.5 110L261.5 79L260.5 65L270.5 46L281 38.5ZM283.5 44L291 43.5L323 55.5L373 51.5L427 55.5L485 51.5L570 55.5L625 51.5L674 55.5L706 43.5L713 43.5L722.5 51L729.5 63L730.5 74L718.5 109L722.5 186L718.5 234L722.5 325L718.5 424L722.5 470L715.5 525L719.5 547L732.5 584L722.5 607L713 614.5L706 614.5L674 602.5L625 606.5L570 602.5L512 606.5L427 602.5L373 606.5L323 602.5L285 614.5L272.5 604L266.5 586L279.5 543L275.5 490L279.5 411L275.5 350L279.5 272L275.5 168L279.5 115L266.5 68L272.5 54L283 44.5ZM315.5 94L680.5 94L680.5 567L515 567.5L511 571.5L501 567.5L438 567.5L434 593.5L426 593.5L422.5 590L421.5 579L417 578.5L410 567.5L315.5 567L315.5 95ZM321.5 101L674.5 101L674 561.5L525 561.5L519.5 550L505.5 536L524 544.5L534.5 542L533.5 534L513.5 520L520.5 516L522.5 511L520 508.5L495 500.5L464 484.5L435 480.5L409 465.5L406 469.5L433 484.5L468 490.5L493 504.5L516 512.5L505 515.5L496 509.5L495.5 515L528 534.5L530 540.5L520 538.5L494 522.5L489.5 525L520.5 561L514 560.5L481 532.5L479.5 535L507.5 561L499 561.5L474 544.5L471.5 548L490.5 561L482 561.5L460 546.5L443.5 522L436 516.5L412 519.5L412 523.5L425.5 522L405 534.5L379 561.5L321.5 561L321.5 102ZM501.5 122L522 122.5L544 130.5L555.5 142L565.5 160L570.5 180L566.5 238L569.5 268L581 285.5L593 291.5L608.5 306L622.5 339L637.5 361L648.5 430L661.5 460L659 462.5L655.5 459L646.5 440L635.5 370L630.5 356L612 334.5L593 323.5L569 330.5L536 350.5L488 390.5L446 433.5L433.5 407L431 358.5L425.5 408L419.5 432L423.5 443L423.5 460L422 464.5L418 463.5L419.5 446L414.5 431L419.5 418L427.5 349L433.5 346L427.5 329L429 309.5L413.5 325L403.5 370L393.5 397L369.5 417L349.5 448L340.5 488L340.5 504L348 515.5L368 520.5L368.5 525L349 521.5L337.5 509L335.5 492L346.5 443L364.5 416L389.5 395L397.5 375L409.5 323L419 310.5L434.5 302L440.5 289L442.5 272L430.5 233L430.5 213L442.5 184L436.5 171L437.5 155L446.5 140L458 129.5L474 123.5L501 122.5ZM494.5 127L519 126.5L534 130.5L542 134.5L556.5 152L566.5 184L562.5 233L564.5 267L571.5 282L603.5 307L615.5 331L597 319.5L577 322.5L549 336.5L500.5 371L498.5 362L501.5 353L526.5 333L532.5 317L531.5 288L521.5 241L521.5 225L528.5 199L527.5 174L519 160.5L494 154.5L483 144.5L453.5 159L448 181.5L440.5 168L445.5 149L460 133.5L471 128.5L494 127.5ZM447.5 184L447.5 224L466.5 255L485 265.5L501 265.5L520.5 258L528.5 299L527.5 320L522.5 331L508 339.5L498 350.5L440.5 343L449.5 331L458.5 308L486.5 291L489.5 271L485 270.5L482.5 289L465 296.5L455.5 305L445.5 329L435.5 340L431.5 322L445.5 288L446.5 269L434.5 231L434.5 216L447 184.5ZM480.5 151L497 160.5L517 164.5L522.5 173L524.5 196L517.5 222L518.5 251L503 260.5L481 259.5L467.5 249L452.5 225L450.5 213L454 196.5L462 201.5L473.5 199L469.5 218L472 226.5L485 228.5L489.5 224L489 219.5L481 223.5L472.5 222L476.5 188L469 183.5L460 184.5L454 190.5L452.5 187L456.5 163L480 151.5ZM437.5 348L496 354.5L494.5 367L497.5 374L446 426.5L435.5 391L437.5 349ZM430.5 521L437 521.5L451.5 544L466 556.5L447 561.5L427 561.5L432.5 550L425 547.5L420.5 560L415 561.5L420 537.5L386 561.5L407 538.5L431 521.5ZM498.5 184L511 185.5L518.5 196L503 203.5L490 201.5L485.5 191L498 184.5ZM484.5 236L500.5 239L487 246.5L479 246.5L469.5 239L484 236.5ZM497.5 188L504 187.5L512.5 195L498 199.5L491.5 193L497 188.5ZM425.5 568L432.5 568L431 589.5L426.5 588L425.5 569ZM463.5 187L470 187.5L473.5 194L463 196.5L457 193.5L463 187.5ZM410.5 549L410.5 561L396.5 561L410 549.5ZM467.5 558L473.5 561L468 561.5L467.5 559ZM414.5 568L418 567.5L418 573.5L415 568.5Z";
    const sheet = "M51.5 748L407 747.5L425.5 758L477 827.5L496 834.5L870 834.5L880 838.5L889.5 847L895.5 859L953.5 1182L953.5 1220L948.5 1229L941 1236.5L928 1240.5L109 1241.5L100 1238.5L88.5 1228L83.5 1216L24.5 801L24.5 773L30.5 760L43 749.5L51 748.5Z";
    // The collector's own drop animation, matte removed so the ink sits
    // directly on the app background. The trace underneath is the fallback:
    // reduced motion never renders the animation, and a failed load swaps it
    // back in.
    const introAnim = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? ''
      : '<img class="intro-anim" src="./intro.png" alt="" width="468" height="603">';
    return `
    <div class="empty-art" aria-hidden="true">
      <svg viewBox="0 0 1000 1286" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="art-front-sheet" clipPathUnits="userSpaceOnUse"><path d="${sheet}" /></clipPath>
        </defs>
        <g class="art-wipe">
          <path class="art-ink" fill-rule="evenodd" d="${folder}" />
        </g>
        <g class="art-file">
          <g class="art-wipe">
            <path class="art-ink" fill-rule="evenodd" d="${portrait}" />
          </g>
        </g>
        <g class="art-wipe">
          <path class="art-sheet" fill-rule="evenodd" d="${sheet}" />
          <g clip-path="url(#art-front-sheet)">
            <path class="art-ink" fill-rule="evenodd" d="${folder}" />
          </g>
        </g>
      </svg>
      ${introAnim}
    </div>`;
  }

  function bindIntro(root) {
    const art = root.querySelector('.empty-art');
    const anim = art?.querySelector('.intro-anim');
    if (!anim) return;
    const trace = art.querySelector('svg');
    const hide = () => { trace.style.display = 'none'; };
    if (anim.complete && anim.naturalWidth) hide();
    else anim.addEventListener('load', hide, { once: true });
    anim.addEventListener('error', () => {
      anim.remove();
      trace.style.display = '';
    }, { once: true });
  }

  function emptyFilterHTML() {
    return `
    <div class="empty-icon empty-icon-filter" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="10" cy="10" r="6" />
        <path d="M15 15 L21 21" />
      </svg>
    </div>`;
  }

  function countText() {
    const n = state.artworks.length;
    let t = `${n} ${n === 1 ? 'piece' : 'pieces'}`;
    if (state.sets.length) t += ` · ${state.sets.length} ${state.sets.length === 1 ? 'set' : 'sets'}`;
    return t;
  }

  function setCardHTML(s) {
    const name = typeof s.name === 'string' ? s.name : '';
    const members = setMembers(s.id); // custom order decides the set's cover image
    const m0 = members[0];
    const m0First = m0 ? imgs(m0)[0] : null;
    const cover = m0 ? thumbForId(m0.id, 0) : null;
    const thumb = !cover
      ? `<div class="set-mono" aria-hidden="true">${esc(name[0] || '')}</div>`
      : m0First && isVideo(m0First) && !hasPoster(m0, 0)
        ? `<div class="no-img vid-fallback"><span>▶</span></div><span class="play-badge">▶</span>`
        : `<img src="${esc(cover)}" alt="" loading="lazy" />${m0First && isVideo(m0First) ? '<span class="play-badge">▶</span>' : ''}`;
    const selCheck = state.selecting
      ? `<span class="sel-check${state.selected.has('s:' + s.id) ? ' on' : ''}" data-key="s:${s.id}">✓</span>`
      : '';
    return `<button class="set-card${state.selecting ? ' selecting' : ''}" data-sid="${s.id}">
      <div class="set-thumb">${selCheck}${thumb}<span class="set-count-chip">${members.length}</span></div>
      <div class="set-body">
        <span class="set-name">${esc(name || 'Untitled set')}</span>
        <span class="set-count">${members.length} ${members.length === 1 ? 'piece' : 'pieces'}</span>
      </div>
    </button>`;
  }

  function setGridHTML(list) {
    return `<main class="grid">${list.map((a, i) => cardHTML(a, i)).join('')}</main>`;
  }

  function homeSectionsHTML(list) {
    const n = state.artworks.length;
    const fc = activeFilterCount();
    const hasSets = state.sets.length > 0;
    const setsHTML = hasSets
      ? `<section class="home-sec" data-sec="sets"><h2 class="section-label">Sets</h2><div class="set-grid">${state.sets.map(setCardHTML).join('')}</div></section>`
      : '';
    let piecesHTML;
    if (list.length) {
      piecesHTML = hasSets
        ? `<section class="home-sec" data-sec="pieces"><h2 class="section-label">Pieces</h2>${setGridHTML(list)}</section>`
        : setGridHTML(list);
    } else if (n === 0) {
      piecesHTML = `<div class="empty empty-hero">
        ${emptyArtHTML()}
        <p class="empty-title">Your collection starts here</p>
        <p class="empty-sub">Add a photo and watch your catalog come alive.</p>
        <button class="primary" id="empty-add">Add your first artwork</button>
      </div>`;
    } else {
      piecesHTML = `<div class="empty">
        ${emptyFilterHTML()}
        <p>${hasSets && !fc ? 'No individual pieces yet — add one with the + New button.' : 'Nothing matches the current filters.'}</p>
        ${fc ? '<button class="ghost" id="empty-clear">Clear filters</button>' : ''}
      </div>`;
    }
    return `<div class="home-content" id="home-content">${setsHTML}${piecesHTML}</div>`;
  }

  function buildResultAreaHTML(list) {
    if (state.view === 'set') {
      if (list.length === 0) {
        const set = activeSet();
        if (state.filters.query || activeFilterCount()) {
          return `<div class="empty">
            ${emptyFilterHTML()}
            <p>Nothing matches in this set.</p>
            <button class="ghost" id="empty-clear">Clear filters</button>
          </div>`;
        }
        return `<div class="empty">
          <div class="empty-icon empty-set-icon" aria-hidden="true">${set ? esc(set.name[0] || '') : ''}</div>
          <p class="empty-title">${set ? esc(set.name) : 'This set'}</p>
          <p class="empty-sub">No pieces here yet — add the first one.</p>
          <button class="primary" id="empty-set-add">Add to this set</button>
        </div>`;
      }
      return setGridHTML(list);
    }
    return homeSectionsHTML(list);
  }

  function bindResultArea() {
    for (const card of root.querySelectorAll('.card')) {
      card.addEventListener('click', () => {
        if (state.selecting) {
          toggleSelect('a:' + card.dataset.id);
          const chk = card.querySelector('.sel-check');
          if (chk) chk.classList.toggle('on');
          return;
        }
        state.activeId = Number(card.dataset.id);
        detail.index = 0;
        state.returnTo = { view: state.view, activeSetId: state.activeSetId };
        state.view = 'detail';
        render();
      });
    }
    for (const sc of root.querySelectorAll('.set-card')) {
      sc.addEventListener('click', () => {
        if (state.selecting) {
          toggleSelect('s:' + sc.dataset.sid);
          const chk = sc.querySelector('.sel-check');
          if (chk) chk.classList.toggle('on');
          return;
        }
        state.view = 'set';
        state.activeSetId = Number(sc.dataset.sid);
        render();
      });
    }
    root.querySelector('#empty-add')?.addEventListener('click', openNew);
    root.querySelector('#empty-set-add')?.addEventListener('click', () => openNewInSet(activeSet().id));
    root.querySelector('#empty-clear')?.addEventListener('click', clearFilters);
    bindIntro(root);
    bindReorder();
  }

  function refreshResultArea() {
    const list = filteredArtworks();
    const container = root.querySelector('#home-content, main.grid, .empty');
    if (container) container.outerHTML = buildResultAreaHTML(list);
    bindResultArea();
    const toggle = root.querySelector('#filter-toggle');
    if (toggle) toggle.textContent = `Filter${activeFilterCount() ? ' ✓' : ''}`;
    const countEl = root.querySelector('.count');
    if (countEl) {
      countEl.textContent = countText();
    }
  }

  /* ---------------- sets ---------------- */

  function setChipsHTML() {
    const current = state.view === 'set' ? state.activeSetId : null;
    const all = `<button class="set-chip${current == null ? ' on' : ''}" data-sid="">All pieces</button>`;
    const chips = state.sets
      .map((s) => `<button class="set-chip${current === s.id ? ' on' : ''}" data-sid="${s.id}">${esc(s.name)}</button>`)
      .join('');
    return all + chips;
  }

  function bindSetChips() {
    for (const chip of root.querySelectorAll('.set-chip')) {
      chip.addEventListener('click', () => {
        const sid = chip.dataset.sid;
        if (sid === '') {
          state.view = 'gallery';
          state.activeSetId = null;
        } else {
          state.view = 'set';
          state.activeSetId = Number(sid);
        }
        render();
      });
    }
  }

  function showNameDialog({ title, label, placeholder, initial, confirmText }) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'name-overlay';
      overlay.innerHTML = `
        <div class="name-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
          <h2>${esc(title)}</h2>
          <label>${esc(label || 'Name')}<input id="name-input" value="${esc(initial || '')}" placeholder="${esc(placeholder || '')}" autocomplete="off" /></label>
          <div class="name-actions">
            <button class="ghost" id="name-cancel">Cancel</button>
            <button class="primary" id="name-ok">${esc(confirmText || 'Create')}</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      const input = overlay.querySelector('#name-input');
      const done = (v) => {
        overlay.remove();
        resolve(v);
      };
      const ok = () => {
        const v = input.value.trim();
        if (v) done(v);
        else input.focus();
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          ok();
        } else if (e.key === 'Escape') {
          done(null);
        }
      });
      overlay.querySelector('#name-cancel').addEventListener('click', () => done(null));
      overlay.querySelector('#name-ok').addEventListener('click', ok);
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) done(null);
      });
      setTimeout(() => {
        input.focus();
        if (initial) input.select();
      }, 30);
    });
  }

  function showConfirmDialog({ title, message, confirmText, danger }) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'name-overlay';
      overlay.innerHTML = `
        <div class="name-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
          <h2>${esc(title)}</h2>
          <p class="dialog-msg">${esc(message || '')}</p>
          <div class="name-actions">
            <button class="ghost" id="confirm-cancel">Cancel</button>
            <button class="${danger ? 'danger' : 'primary'}" id="confirm-ok">${esc(confirmText || 'OK')}</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
      const done = (v) => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(v);
      };
      const onKey = (e) => {
        if (e.key === 'Escape') done(false);
      };
      document.addEventListener('keydown', onKey);
      overlay.querySelector('#confirm-cancel').addEventListener('click', () => done(false));
      overlay.querySelector('#confirm-ok').addEventListener('click', () => done(true));
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) done(false);
      });
      setTimeout(() => overlay.querySelector('#confirm-ok')?.focus(), 30);
    });
  }

  async function openNewSet() {
    const name = await showNameDialog({
      title: 'New set',
      label: 'Set name',
      placeholder: 'e.g. Frieze 2026, a gallery show',
      confirmText: 'Create',
    });
    if (!name) return;
    const id = await CollectorDB.addSet({ name, createdAt: Date.now() });
    state.view = 'set';
    state.activeSetId = id;
    await reload();
  }

  function setViewHTML() {
    if (!activeSet()) {
      state.view = 'gallery';
      return galleryHTML();
    }
    const list = filteredArtworks();
    const set = activeSet();
    const setsBar = state.sets.length ? `<div class="sets-bar">${setChipsHTML()}</div>` : '';

    return `
      <div class="app set-view">
        <header class="topbar set-topbar">
          <div class="brand set-brand">
            <button class="icon-btn" id="set-back" aria-label="Back to home">←</button>
            <div class="set-title">
              <h1>${esc(set.name)}</h1>
              <p class="count">${list.length} ${list.length === 1 ? 'piece' : 'pieces'}</p>
            </div>
          </div>
          <div class="top-actions">
            ${avatarButtonHTML('set-profile')}
            <button class="tool-btn" id="set-select" title="Select items">${state.selecting ? '✕' : '☑'}</button>
            <button class="add-btn" id="set-add" title="Add to this set"><span class="add-icon">+</span><span class="add-label">Add</span></button>
            <button class="tool-btn" id="set-menu" title="Set options" aria-label="Set options" aria-haspopup="menu">···</button>
          </div>
          <div class="menu-pop" id="set-menu-pop" hidden role="menu" aria-label="Set options">
            <button type="button" id="set-rename" role="menuitem"><span aria-hidden="true">✎</span><span>Rename set</span></button>
            <button type="button" id="set-delete" class="danger-item" role="menuitem"><span aria-hidden="true">🗑</span><span>Delete set</span></button>
          </div>
        </header>

        <div class="filterbar">
          <div class="row">
            <input class="search" id="search" type="search" placeholder="Search within this set…" value="${esc(state.filters.query)}" />
            ${reorderToggleHTML('set-reorder', list.length)}
          </div>
        </div>

        ${setsBar}

        ${state.notice ? `<div class="notice" id="notice"><span>${esc(state.notice)}</span><button class="ghost small" id="notice-dismiss">OK</button></div>` : ''}

        ${buildResultAreaHTML(list)}

        ${state.selecting ? selBarHTML() : `
        <nav class="bottomnav">
          <button class="primary wide" id="set-add2"><span class="add-icon">+</span> Add piece</button>
        </nav>`}
      </div>`;
  }

  function attachSet() {
    const el = root;
    el.querySelector('#set-profile')?.addEventListener('click', showProfileDialog);
    const menuBtn = el.querySelector('#set-menu');
    const menuPop = el.querySelector('#set-menu-pop');
    const closeMenu = () => { if (menuPop) menuPop.hidden = true; };
    menuBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!menuPop.hidden) { closeMenu(); return; }
      menuPop.hidden = false;
      // Self-removing closer: any outside tap or Escape shuts the menu.
      setTimeout(() => {
        const closer = (ev) => {
          if (ev.type === 'keydown' && ev.key !== 'Escape') return;
          if (ev.type === 'click' && menuPop.contains(ev.target)) return;
          closeMenu();
          document.removeEventListener('click', closer);
          document.removeEventListener('keydown', closer);
        };
        document.addEventListener('click', closer);
        document.addEventListener('keydown', closer);
      }, 0);
    });
    el.querySelector('#set-back')?.addEventListener('click', goHome);
    el.querySelector('#set-add')?.addEventListener('click', () => openNewInSet(activeSet().id));
    el.querySelector('#set-add2')?.addEventListener('click', () => openNewInSet(activeSet().id));
    el.querySelector('#set-select')?.addEventListener('click', toggleSelecting);
    el.querySelector('#set-reorder')?.addEventListener('click', toggleReorder);
    el.querySelector('#notice-dismiss')?.addEventListener('click', () => {
      state.notice = '';
      render();
    });
    bindSelBar();
    el.querySelector('#set-rename')?.addEventListener('click', async () => {
      closeMenu();
      const set = activeSet();
      if (!set) return;
      const name = await showNameDialog({
        title: 'Rename set',
        initial: set.name,
        placeholder: 'Set name',
        confirmText: 'Save',
      });
      if (!name) return;
      await CollectorDB.renameSet(set.id, name);
      await reload();
    });
    el.querySelector('#set-delete')?.addEventListener('click', async () => {
      closeMenu();
      const ok = await showConfirmDialog({
        title: 'Delete this set?',
        message: 'Pieces stay in your catalog — only the grouping is removed.',
        confirmText: 'Delete',
        danger: true,
      });
      if (ok) await deleteActiveSet();
    });
    el.querySelector('#search')?.addEventListener('input', (e) => {
      state.filters.query = e.target.value;
      refreshResultArea();
    });

    bindSetChips();
    bindResultArea();
  }

  function goHome() {
    state.view = 'gallery';
    state.activeSetId = null;
    state.returnTo = { view: 'gallery', activeSetId: null };
    render();
  }

  async function deleteActiveSet() {
    const set = activeSet();
    if (!set) return;
    await CollectorDB.deleteSet(set.id);
    state.view = 'gallery';
    state.activeSetId = null;
    state.returnTo = { view: 'gallery', activeSetId: null };
    await reload();
  }

  function restoreAfter() {
    const rt = state.returnTo || {};
    if (rt.view === 'set' && rt.activeSetId != null) {
      state.view = 'set';
      state.activeSetId = rt.activeSetId;
    } else {
      state.view = 'gallery';
      state.activeSetId = null;
    }
  }

  function attachGallery() {
    const el = root;
    el.querySelector('#floating-overlay')?.remove();

    el.querySelector('#brand-home')?.addEventListener('click', () => {
      state.activeId = null;
      goHome();
    });
    el.querySelector('#btn-add')?.addEventListener('click', openNewSet);
    el.querySelector('#btn-add2')?.addEventListener('click', openNew);
    el.querySelector('#empty-add')?.addEventListener('click', openNew);
    bindIntro(el);

    el.querySelector('#search')?.addEventListener('input', (e) => {
      state.filters.query = e.target.value;
      refreshResultArea();
    });

    el.querySelector('#filter-toggle')?.addEventListener('click', () => {
      state.filterOpen = !state.filterOpen;
      render();
    });

    el.querySelector('#clear-filters')?.addEventListener('click', clearFilters);
    el.querySelector('#empty-clear')?.addEventListener('click', clearFilters);

    for (const id of ['f-artist', 'f-category', 'f-era', 'f-style']) {
      el.querySelector(`#${id}`)?.addEventListener('change', (e) => {
        state.filters[id.replace('f-', '')] = e.target.value;
        render();
      });
    }
    for (const chip of el.querySelectorAll('.color-opt')) {
      chip.addEventListener('click', () => {
        const c = chip.dataset.color;
        state.filters.color = state.filters.color === c ? '' : c;
        render();
      });
    }

    bindResultArea();
    bindSetChips();
    root.querySelector('#notice-dismiss')?.addEventListener('click', () => {
      state.notice = '';
      render();
    });

    el.querySelector('#btn-profile')?.addEventListener('click', showProfileDialog);
    el.querySelector('#btn-theme')?.addEventListener('click', toggleTheme);
    el.querySelector('#btn-select')?.addEventListener('click', toggleSelecting);
    el.querySelector('#btn-reorder')?.addEventListener('click', toggleReorder);
    el.querySelector('#btn-links')?.addEventListener('click', showLinksDialog);
    bindSelBar();
    el.querySelector('#btn-export')?.addEventListener('click', exportBackup);
    el.querySelector('#btn-import')?.addEventListener('click', () =>
      el.querySelector('#import-file').click()
    );
    el.querySelector('#import-file')?.addEventListener('change', importBackup);

    // Filled after paint: the estimate is async and not worth blocking render on.
    storageSummary().then((s) => {
      const box = el.querySelector('#backup-space');
      if (!box) return;
      const secure = !!window.isSecureContext;
      const where = `${location.protocol}//${location.host} · ${secure ? 'secure' : 'insecure origin, storage unavailable'}`;
      const blocked = !!s && s.blocked;
      box.textContent = !s ? (secure ? '' : 'No storage') : blocked ? 'No storage' : `${fmtBytes(s.usage)} / ${fmtBytes(s.quota)}`;
      box.classList.toggle('blocked', blocked || !s);
      box.classList.toggle('tight', !!s && !blocked && s.free < s.quota * 0.25);
      box.title = !s
        ? `Running on ${where}. This browser cannot report storage usage.`
        : blocked
          ? `Running on ${where}. 0 B available — writes to this site are blocked (private window, website data turned off, or an http address).`
          : `Running on ${where}. Space this collection occupies, and what this site is allowed to use.`;
    });
  }

  /* ---------------- form ---------------- */

  function blankArt() {
    return {
      title: '',
      artist: '',
      year: '',
      era: '',
      style: '',
      medium: '',
      materials: '',
      dimensions: '',
      location: '',
      category: '',
      edition: '',
      tags: [],
      primaryColor: '',
      palette: [],
      visibility: 'private',
      price: undefined,
      acquired: '',
      provenance: '',
      notes: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  function resetForm() {
    for (const u of form.vurls) if (u) URL.revokeObjectURL(u);
    for (const u of form.murls) if (u) URL.revokeObjectURL(u);
    for (const u of form.coaUrls) if (u) URL.revokeObjectURL(u);
    Object.assign(form, { images: [], vurls: [], murls: [], posters: [], durations: [], coa: [], coaUrls: [], palette: [], titleTouched: false });
    form.sel = new Set();
    detail.index = 0;
  }

  // Remove one working-media slot, revoking its preview/playable URLs.
  function formSpliceMedia(i) {
    if (form.vurls[i]) URL.revokeObjectURL(form.vurls[i]);
    if (form.murls[i]) URL.revokeObjectURL(form.murls[i]);
    form.images.splice(i, 1);
    form.vurls.splice(i, 1);
    form.murls.splice(i, 1);
    form.posters.splice(i, 1);
    form.durations.splice(i, 1);
    form.sel = new Set(); // surviving slots shifted — stale indexes select nothing
  }

  function openNew() {
    state.returnTo = { view: 'gallery', activeSetId: null };
    state.view = 'form';
    state.activeId = null;
    state.formSetId = null;
    resetForm();
    render();
  }

  function openNewInSet(setId) {
    state.returnTo = { view: 'set', activeSetId: setId };
    state.view = 'form';
    state.activeId = null;
    state.formSetId = setId;
    resetForm();
    render();
  }

  function openEdit(id) {
    const art = state.artworks.find((a) => a.id === id);
    if (!art) return;
    resetForm();
    state.view = 'form';
    state.activeId = id;
    state.formSetId = art.setId ?? null;
    state.returnTo = state.returnTo && state.returnTo.view === 'set'
      ? state.returnTo
      : { view: 'gallery', activeSetId: null };
    const images = imgs(art);
    const posters = postersOf(art);
    const durations = durationsOf(art);
    form.images = images.slice();
    form.posters = images.map((_, i) => posters[i] || null);
    form.durations = images.map((_, i) => durations[i] ?? null);
    form.vurls = images.map((b, i) => {
      const p = form.posters[i];
      // Video slots preview their poster frame; photo slots always show the
      // real image, so the thumbnail never hides detail in the editor.
      if (p && p.size && isVideo(b)) return URL.createObjectURL(p);
      return b && b.size ? URL.createObjectURL(b) : undefined;
    });
    form.murls = images.map((b) => (isVideo(b) && b.size ? URL.createObjectURL(b) : null));
    form.coa = (art.coa || []).map((c) => ({ blob: c.blob, name: c.name }));
    form.coaUrls = form.coa.map((c) => (c.blob && c.blob.type && c.blob.type.startsWith('image/') ? URL.createObjectURL(c.blob) : null));
    form.palette = (art.palette || []).filter(validHex);
    form.titleTouched = true;
    render();
  }

  function formHTML() {
const editing = state.activeId != null;
const art = editing
  ? state.artworks.find((a) => a.id === state.activeId) || blankArt()
  : null;

const field = (id, defaults) => {
  const val = art ? art[id] ?? '' : defaults ?? '';
  return esc(val);
};

const paletteRow = form.palette.length
  ? `<div class="palette-row" id="palette-row">${form.palette
      .map(
        (c) =>
          `<button type="button" class="chip${field('primaryColor', '') === c ? ' on' : ''}" data-color="${esc(c)}" style="background:${esc(c)}" title="${esc(c)}"></button>`
      )
      .join('')}</div>`
  : '';

    const seg = Object.entries(VISIBILITY_LABELS)
      .map(
        ([v, label]) =>
          `<button type="button" class="seg-opt${art ? (art.visibility === v ? ' on' : '') : v === 'private' ? ' on' : ''}" data-vis="${v}">${label}</button>`
      )
      .join('');

    const catOptions =
      `<option value="">Select category…</option>` +
      CATEGORY_PRESETS.map(
        (c) => `<option value="${esc(c)}"${art && art.category === c ? ' selected' : ''}>${esc(c)}</option>`
      ).join('');

    const backLabel = editing ? 'Cancel' : '←';
    const backClass = editing ? 'text-btn' : 'icon-btn';

    // Collapsible sections (Identification always open). Smart defaults:
    // on edit, sections holding data start open; everything else collapsed.
    const hasVal = (...vals) => vals.some((v) => v !== undefined && v !== null && String(v).trim() !== '');
    const openClassification = editing && (hasVal(art.category, art.medium, art.materials, art.dimensions, art.location, art.edition, art.primaryColor) || (art.tags || []).length > 0);
    const openOwnership = !editing ? false : hasVal(art.owned, art.sku) || (art.coa || []).length > 0;
    const openValuation = !editing ? false : art.price != null || hasVal(art.acquired, art.provenance, art.notes);
    const sec = (key, title, inner, open) => `
      <div class="form-section${open ? '' : ' closed'}" data-sec="${key}">
        <button class="sec-toggle" type="button" data-sec-toggle="${key}" aria-expanded="${open ? 'true' : 'false'}">
          <h2>${title}</h2><span class="chev" aria-hidden="true">›</span>
        </button>
        <div class="sec-body"${open ? '' : ' hidden'}>${inner}</div>
      </div>`;

    return `
      <div class="app sheet" id="form-sheet">
        <header class="sheet-header">
          <button class="${backClass}" id="form-back" aria-label="Back">${backLabel}</button>
          <h1>${editing ? 'Edit artwork' : 'New artwork'}</h1>
          <button class="text-btn primary-text" id="form-save">Save</button>
        </header>

        <div class="sheet-body">
          <div class="photo-pane" id="photo-pane">
            <div class="tile-actions" id="tile-actions" hidden></div>
            <div class="photo-grid" id="photo-grid"></div>
            ${paletteRow}
            <div class="photo-actions">
              <button class="primary" type="button" id="btn-capture">${icon('camera')}Take photo</button>
              <button class="ghost" type="button" id="btn-record">${icon('video')}Record video</button>
              <button class="ghost" type="button" id="btn-pick">${icon('image')}Choose file(s)</button>
            </div>
            <p class="hint media-hint">Photos, or video clips of 30 seconds or less.</p>
            <button class="scan-label-btn" type="button" id="btn-scan">${icon('tag')}Scan Label</button>
            <input id="capture-input" type="file" accept="image/*" capture="environment" hidden />
            <input id="record-input" type="file" accept="video/*" capture hidden />
            <input id="pick-input" type="file" accept="image/*,video/*" multiple hidden />
            <input id="label-capture" type="file" accept="image/*" capture="environment" hidden />
          </div>

          <div class="form-section">
            <h2>Identification</h2>
            ${state.formSetId
              ? `<p class="hint">Adding to set: <strong>${esc((state.sets.find((s) => s.id === state.formSetId) || {}).name || '')}</strong></p>`
              : ''}
            <label>Title<input id="f-title" value="${field('title')}" placeholder="Untitled" autocomplete="off" /></label>
            <label>Artist<input id="f-artist" value="${field('artist')}" placeholder="e.g. Kara Walker" autocomplete="off" /></label>
            <div class="grid2">
              <label>Year<select id="f-year"><option value="">Unknown</option>${yearOptions(field('year'))}</select></label>
              <label>Era<select id="f-era"><option value="">Select…</option>${presetOptions(ERA_PRESETS, field('era'))}</select></label>
            </div>
            <label>Style / Movement<select id="f-style"><option value="">Select…</option>${presetOptions(STYLE_PRESETS, field('style'))}</select></label>
          </div>

          ${sec('classification', 'Classification', `
            <label>Category<select id="f-category">${catOptions}</select></label>
            <div class="grid2">
              <label>Medium<input id="f-medium" value="${field('medium')}" placeholder="Oil on canvas" autocomplete="off" /></label>
              <label>Materials<input id="f-materials" value="${field('materials')}" placeholder="Oak, brass" autocomplete="off" /></label>
            </div>
            <div class="grid2">
              <label>Dimensions (H × W × D)<input id="f-dimensions" value="${field('dimensions')}" placeholder="120 × 90 cm" autocomplete="off" /></label>
              <label>Location / Bin<input id="f-location" value="${field('location')}" placeholder="Storage B-12" autocomplete="off" /></label>
            </div>
            <label>Edition / Proof<input id="f-edition" value="${field('edition')}" placeholder="2/25" autocomplete="off" /></label>
            <label>Tags (comma separated)<input id="f-tags" value="${esc((art && art.tags || []).join(', '))}" placeholder="abstract, portrait, faded" autocomplete="off" /></label>
            <label>Main color
              <div class="colorrow">
                <span class="color-chip" id="primary-chip" style="background:${esc(field('primaryColor', '') || (form.palette[0] || '#000'))}"></span>
                <input id="f-primarycolor" value="${field('primaryColor', form.palette[0] || '')}" placeholder="${esc(form.palette[0] || '#C9A227')}" autocomplete="off" />
                ${form.palette.map((c) => `<button type="button" class="chip-opt${field('primaryColor', '') === c ? ' on' : ''}" data-color="${esc(c)}" style="background:${esc(c)}"></button>`).join('')}
              </div>
            </label>
          `, openClassification)}

          ${sec('visibility', 'Visibility', `
            <div class="seg">${seg}</div>
            <p class="hint">Private: only you · Unlisted: anyone with the link · Public: shown on your portfolio</p>
          `, false)}

          ${sec('ownership', 'Ownership', `
            <div class="grid2">
              <label>Ownership<select id="f-owned">
                <option value="">Select…</option>
                <option value="Yes"${art && art.owned === 'Yes' ? ' selected' : ''}>Yes</option>
                <option value="No"${art && art.owned === 'No' ? ' selected' : ''}>No</option>
              </select></label>
              <label>Item # / SKU<input id="f-sku" value="${field('sku')}" placeholder="e.g. AW-0042" autocomplete="off" /></label>
            </div>
            <div class="coa-block">
              <span class="coa-label">Certificate of authenticity (COA)</span>
              <div class="coa-list" id="coa-list"></div>
              <button class="ghost" type="button" id="btn-coa">${icon('upload')}Upload COA</button>
            </div>
            <input id="coa-input" type="file" accept="image/*,.pdf,application/pdf" multiple hidden />
          `, openOwnership)}

          ${sec('valuation', 'Valuation &amp; history', `
            <div class="grid2">
              <label>Purchase price (USD)<input id="f-price" inputmode="decimal" value="${art && art.price != null ? esc(art.price) : ''}" placeholder="12500" autocomplete="off" /></label>
              <label>Acquired<input id="f-acquired" value="${field('acquired')}" placeholder="2019-06-12" autocomplete="off" /></label>
            </div>
            <label>Provenance<textarea id="f-provenance" rows="2" placeholder="Estate of…, Christie’s lot 42, 2018">${field('provenance')}</textarea></label>
            <label>Notes<div class="dict-row"><textarea id="f-notes" rows="3" placeholder="Condition notes, repairs, framing…">${field('notes')}</textarea>${CanDictate ? `<button class="mic-btn" type="button" id="btn-dictate" title="Dictate notes" aria-label="Dictate notes">${icon('mic', 20)}</button>` : ''}</div></label>
          `, openValuation)}

          <div class="form-error" id="form-error" hidden></div>

          <div class="sheet-footer">
            <button class="primary wide" id="form-save2">${editing ? 'Update artwork' : 'Add to collection'}</button>
          </div>
        </div>
      </div>`;
  }

  /* ---------------- in-app video recorder ----------------
     Records straight from the camera (1080p, high bitrate) instead of going
     through the file picker, where iOS recompresses clips to low resolution.
     Needs https + camera permission; otherwise falls back to the OS camera. */

  function openRecorder() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      document.getElementById('record-input')?.click();
      return;
    }
    const overlay = document.createElement('div');
    overlay.className = 'name-overlay';
    overlay.innerHTML = `
      <div class="name-card rec-card" role="dialog" aria-modal="true" aria-label="Record video">
        <div class="rec-top">
          <span class="rec-timer" id="rec-timer">0:00 / ${esc(fmtDur(MAX_VIDEO_SEC))}</span>
          <button type="button" class="viewer-close" id="rec-close" aria-label="Close">✕</button>
        </div>
        <div class="rec-stage">
          <video id="rec-live" muted playsinline autoplay></video>
          <video id="rec-review" controls playsinline hidden></video>
          <div class="rec-progress"><span id="rec-bar"></span></div>
        </div>
        <p class="dialog-msg" id="rec-status">Starting camera…</p>
        <div class="name-actions rec-actions">
          <button class="ghost" id="rec-cancel">Cancel</button>
          <button class="danger" id="rec-go" disabled>● Record</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const live = overlay.querySelector('#rec-live');
    const review = overlay.querySelector('#rec-review');
    const timerEl = overlay.querySelector('#rec-timer');
    const bar = overlay.querySelector('#rec-bar');
    const status = overlay.querySelector('#rec-status');
    const go = overlay.querySelector('#rec-go');
    const cancelBtn = overlay.querySelector('#rec-cancel');
    let stream = null, rec = null, chunks = [], tick = null, startT = 0, blobUrl = null, mime = '';
    let mode = 'starting'; // starting | live | recording | review

    const showTime = (sec) => { timerEl.textContent = `${fmtDur(sec)} / ${fmtDur(MAX_VIDEO_SEC)}`; };
    const showProgress = (sec) => { bar.style.width = `${Math.min(100, (sec / MAX_VIDEO_SEC) * 100)}%`; };
    const cleanup = () => {
      clearInterval(tick);
      if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch {} }
      for (const t of (stream && stream.getTracks()) || []) { try { t.stop(); } catch {} }
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      overlay.remove();
    };
    const setActions = (html) => {
      const box = overlay.querySelector('.rec-actions');
      box.innerHTML = html;
      box.querySelector('#rec-cancel')?.addEventListener('click', cleanup);
      box.querySelector('#rec-again')?.addEventListener('click', toLive);
      box.querySelector('#rec-use')?.addEventListener('click', useClip);
      box.querySelector('#rec-go')?.addEventListener('click', onGo);
    };
    const toLive = () => {
      mode = 'live';
      if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
      review.removeAttribute('src');
      review.hidden = true;
      live.hidden = false;
      showTime(0); showProgress(0);
      status.textContent = 'HD recording, up to 30 seconds. Tap Record.';
      setActions(`<button class="ghost" id="rec-cancel">Cancel</button>
        <button class="danger" id="rec-go">● Record</button>`);
    };
    const stopRec = () => {
      clearInterval(tick);
      if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch {} }
    };
    const onStopped = () => {
      if (mode !== 'recording') return;
      const type = mime || 'video/mp4';
      const blob = new Blob(chunks, { type });
      const secs = Math.min(MAX_VIDEO_SEC, (Date.now() - startT) / 1000);
      blobUrl = URL.createObjectURL(blob);
      review.src = blobUrl;
      review.hidden = false;
      live.hidden = true;
      mode = 'review';
      showTime(secs); showProgress(secs);
      status.textContent = 'Looking good? Use it, or record again.';
      setActions(`<button class="ghost" id="rec-cancel">Cancel</button>
        <button class="ghost" id="rec-again">Re-record</button>
        <button class="primary" id="rec-use">Use video</button>`);
    };
    const useClip = () => {
      const type = mime || 'video/mp4';
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const d = new Date();
      const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
      const file = new File([new Blob(chunks, { type })], `recording-${stamp}.${ext}`, { type });
      cleanup();
      void handleFiles([file]);
    };
    const onGo = () => {
      if (mode === 'live') {
        chunks = [];
        try {
          rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8000000 } : { videoBitsPerSecond: 8000000 });
        } catch {
          try { rec = new MediaRecorder(stream); } catch (e) { status.textContent = 'This browser refused to record.'; return; }
        }
        rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = onStopped;
        rec.onerror = () => { status.textContent = 'Recording failed — try again.'; toLive(); };
        try { rec.start(250); } catch { status.textContent = 'Recording failed — try again.'; return; }
        mode = 'recording';
        startT = Date.now();
        status.textContent = 'Recording… tap Stop to finish.';
        setActions(`<button class="ghost" id="rec-cancel">Cancel</button>
          <button class="danger" id="rec-go">■ Stop</button>`);
        tick = setInterval(() => {
          const secs = (Date.now() - startT) / 1000;
          showTime(secs); showProgress(secs);
          if (secs >= MAX_VIDEO_SEC) stopRec(); // onStopped fires next
        }, 200);
      } else if (mode === 'recording') {
        stopRec();
      }
    };

    go.addEventListener('click', onGo);
    cancelBtn.addEventListener('click', cleanup);
    overlay.querySelector('#rec-close').addEventListener('click', cleanup);

    (async () => {
      try {
        const hd = { width: { ideal: 1920 }, height: { ideal: 1080 } };
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { ...hd, facingMode: 'environment' }, audio: true });
        } catch (e) {
          // No rear camera (laptops, desktops, some browsers) — take any camera.
          if (e && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError')) {
            stream = await navigator.mediaDevices.getUserMedia({ video: hd, audio: true });
          } else {
            throw e;
          }
        }
      } catch {
        status.textContent = 'Camera blocked. Allow access and reopen, or use the camera app instead.';
        setActions(`<button class="ghost" id="rec-cancel">Cancel</button>
          <button class="ghost" id="rec-go">Open camera app</button>`);
        overlay.querySelector('#rec-go').addEventListener('click', () => {
          cleanup();
          document.getElementById('record-input')?.click();
        }, { once: true });
        return;
      }
      if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported('video/mp4')) mime = 'video/mp4';
      live.srcObject = stream;
      try { await live.play(); } catch {}
      toLive();
    })();
  }

  /* ---------------- hang on wall (AR-style preview) ----------------
     iOS Safari has no WebXR, so this is a camera-passthrough preview: the
     live rear camera with the artwork corner-pinned on top, adjustable
     horizontal/vertical perspective, all composited on one canvas. Snap
     captures the composite as a still to keep, download or share. */

  // Affine-slice perspective: maps an image onto any quad (trapezoids =
  // walls in perspective). Same renderer for preview and stills.
  function drawTexturedQuad(ctx, img, quad, slices) {
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return;
    const n = slices || 36;
    const sw = w / n;
    const at = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const [tl, tr, br, bl] = quad;
    for (let i = 0; i < n; i++) {
      const p0t = at(tl, tr, i / n), p1t = at(tl, tr, (i + 1) / n);
      const p0b = at(bl, br, i / n);
      ctx.setTransform(p1t.x - p0t.x, p1t.y - p0t.y, p0b.x - p0t.x, p0b.y - p0t.y, p0t.x, p0t.y);
      ctx.drawImage(img, i * sw, 0, sw, h, 0, 0, 1, 1);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function openHang(art) {
    const src = imgs(art)[0];
    if (!(src instanceof Blob) || !src.size) { alert('Add a photo to this piece first.'); return; }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      const secureUrl = `https://${location.hostname}:8443${location.pathname}`;
      alert(`Virtual View needs the camera, which Apple only allows over a secure connection.\n\nOpen this app at:\n${secureUrl}\n\nTip: if that address shows a different collection, move it over with ↓ Export / ↑ Import — each address keeps its own copy.`);
      return;
    }
    const overlay = document.createElement('div');
    overlay.className = 'hang';
    overlay.innerHTML = `
      <div class="hang-top">
        <span class="hang-title">Virtual View</span>
        <button type="button" class="viewer-close" id="hang-close" aria-label="Close">✕</button>
      </div>
      <div class="hang-stage"><canvas id="hang-canvas"></canvas></div>
      <div class="hang-controls" id="hang-controls">
        <div class="hang-row"><span>↔ Wall angle</span><input type="range" id="hang-skewh" min="-1" max="1" step="0.01" value="0" /></div>
        <div class="hang-row"><span>↕ Tilt</span><input type="range" id="hang-skewv" min="-1" max="1" step="0.01" value="0" /></div>
        <div class="hang-row hang-presets">
          <button type="button" data-preset="flat">Straight</button>
          <button type="button" data-preset="left">Left wall</button>
          <button type="button" data-preset="right">Right wall</button>
          <button type="button" data-preset="up">Above</button>
        </div>
        <p class="hang-hint" id="hang-hint">Drag to move · pinch to resize</p>
        <div class="hang-actions">
          <button class="ghost" id="hang-cancel">Cancel</button>
          <button class="primary" id="hang-snap">${icon('camera')}Snap still</button>
        </div>
      </div>
      <div class="hang-result" id="hang-result" hidden>
        <img id="hang-shot" alt="Wall preview still" />
        <div class="hang-actions">
          <button class="ghost" id="hang-retake">Retake</button>
          <button class="ghost" id="hang-save">Save to piece</button>
          <button class="primary" id="hang-share">Share</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const canvas = overlay.querySelector('#hang-canvas');
    const ctx = canvas.getContext('2d');
    const hint = overlay.querySelector('#hang-hint');
    const skewhEl = overlay.querySelector('#hang-skewh');
    const skewvEl = overlay.querySelector('#hang-skewv');

    // Quad params in normalized canvas units.
    const P = { cx: 0.5, cy: 0.42, scale: 0.52, skewH: 0, skewV: 0 };
    let stream = null, raf = 0, alive = true, snapBlob = null, shotUrl = null;
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    video.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;opacity:0;pointer-events:none;';
    const artUrl = URL.createObjectURL(src);
    const img = new Image();
    let aspect = 1;
    img.onload = () => { aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1); };
    img.src = artUrl;

    const cleanup = () => {
      alive = false;
      cancelAnimationFrame(raf);
      for (const t of (stream && stream.getTracks()) || []) { try { t.stop(); } catch {} }
      video.removeAttribute('src');
      try { video.load(); } catch {}
      video.remove();
      URL.revokeObjectURL(artUrl);
      if (shotUrl) URL.revokeObjectURL(shotUrl);
      overlay.remove();
    };

    const quadFor = () => {
      const cw = canvas.width, ch = canvas.height;
      const w = Math.max(10, P.scale * cw);
      const h = w / aspect;
      const cx = P.cx * cw, cy = P.cy * ch;
      const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
      return [
        { x: x0 + P.skewH * w * 0.25, y: y0 + P.skewV * h * 0.25 },
        { x: x1 - P.skewH * w * 0.25, y: y0 - P.skewV * h * 0.25 },
        { x: x1 - P.skewH * w * 0.25, y: y1 - P.skewV * h * 0.25 },
        { x: x0 + P.skewH * w * 0.25, y: y1 - P.skewV * h * 0.25 },
      ];
    };

    const frame = () => {
      if (!alive || !document.body.contains(canvas)) return;
      const cw = canvas.width, ch = canvas.height;
      const vw = video.videoWidth, vh = video.videoHeight;
      if (vw && vh && video.readyState >= 2) {
        const s = Math.max(cw / vw, ch / vh);
        const dw = vw * s, dh = vh * s;
        ctx.drawImage(video, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, cw, ch);
      }
      if (img.complete && img.naturalWidth) {
        const q = quadFor();
        drawTexturedQuad(ctx, img, q);
        // thin frame edge sells the hang
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = Math.max(1.5, cw / 500);
        ctx.beginPath();
        ctx.moveTo(q[0].x, q[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(q[i].x, q[i].y);
        ctx.closePath();
        ctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    };

    const fitCanvas = () => {
      const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
      const s = Math.min(1, 1600 / vw);
      canvas.width = Math.max(2, Math.round(vw * s));
      canvas.height = Math.max(2, Math.round(vh * s));
    };

    // drag to move, pinch to resize
    const pts = new Map();
    let pinchD0 = 0, scale0 = 1;
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinchD0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        scale0 = P.scale;
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const r = canvas.getBoundingClientRect();
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        P.scale = Math.max(0.08, Math.min(1.4, (scale0 * d) / pinchD0));
      } else if (pts.size === 1) {
        P.cx = Math.max(-0.3, Math.min(1.3, P.cx + (e.clientX - prev.x) / Math.max(1, r.width)));
        P.cy = Math.max(-0.3, Math.min(1.3, P.cy + (e.clientY - prev.y) / Math.max(1, r.height)));
      }
    });
    const endPt = (e) => { pts.delete(e.pointerId); };
    canvas.addEventListener('pointerup', endPt);
    canvas.addEventListener('pointercancel', endPt);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    skewhEl.addEventListener('input', () => { P.skewH = Number(skewhEl.value); });
    skewvEl.addEventListener('input', () => { P.skewV = Number(skewvEl.value); });
    const presets = { flat: [0, 0], left: [0, 0.7], right: [0, -0.7], up: [0.6, 0] };
    for (const b of overlay.querySelectorAll('[data-preset]')) {
      b.addEventListener('click', () => {
        const [h, v] = presets[b.dataset.preset] || [0, 0];
        P.skewH = h; P.skewV = v;
        skewhEl.value = String(h); skewvEl.value = String(v);
      });
    }

    overlay.querySelector('#hang-cancel').addEventListener('click', cleanup);
    overlay.querySelector('#hang-close').addEventListener('click', cleanup);
    overlay.querySelector('#hang-snap').addEventListener('click', () => {
      canvas.toBlob((b) => {
        if (!b) { hint.textContent = 'Snap failed — try again.'; return; }
        snapBlob = b;
        if (shotUrl) URL.revokeObjectURL(shotUrl);
        shotUrl = URL.createObjectURL(b);
        overlay.querySelector('#hang-shot').src = shotUrl;
        overlay.querySelector('#hang-controls').hidden = true;
        overlay.querySelector('#hang-result').hidden = false;
      }, 'image/jpeg', 0.92);
    });
    overlay.querySelector('#hang-retake').addEventListener('click', () => {
      snapBlob = null;
      overlay.querySelector('#hang-result').hidden = true;
      overlay.querySelector('#hang-controls').hidden = false;
    });
    overlay.querySelector('#hang-save').addEventListener('click', async () => {
      if (!snapBlob) return;
      const rec = state.artworks.find((a) => a.id === art.id);
      if (!rec) { cleanup(); return; }
      const images = [...imgs(rec), snapBlob];
      const thumb = await makeThumb(snapBlob);
      try {
        await CollectorDB.updateArt(art.id, {
          images, image: images[0],
          posters: [...postersOf(rec), thumb],
          durations: [...durationsOf(rec), null],
          thumbQ: THUMB_Q,
        });
        state.notice = 'Wall preview saved to this piece.';
      } catch (e) {
        console.error('wall still save failed:', e);
        state.notice = isQuotaError(e)
          ? 'Storage is full — the still was not saved.'
          : `Could not save the still: ${describeErr(e)}`;
      }
      cleanup();
      await reload();
    });
    overlay.querySelector('#hang-share').addEventListener('click', () => {
      if (!snapBlob) return;
      shareContent({
        title: art.title || 'Untitled',
        subject: `Virtual view: ${art.title || 'Untitled'}`,
        text: artToText(art),
        files: [new File([snapBlob], safeName(art.title) + '-wall.jpg', { type: 'image/jpeg' })],
      });
    });

    (async () => {
      try {
        const hd = { width: { ideal: 1920 }, height: { ideal: 1080 } };
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { ...hd, facingMode: 'environment' }, audio: false });
        } catch (e) {
          if (e && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError')) {
            stream = await navigator.mediaDevices.getUserMedia({ video: hd, audio: false });
          } else {
            throw e;
          }
        }
      } catch {
        hint.textContent = 'Camera blocked. Allow access and reopen.';
        overlay.querySelector('#hang-snap').disabled = true;
        return;
      }
      document.body.appendChild(video);
      video.srcObject = stream;
      video.onloadedmetadata = () => { fitCanvas(); };
      try { await video.play(); } catch {}
      fitCanvas();
      raf = requestAnimationFrame(frame);
    })();
  }

  async function handleFile(file) {
    await handleFiles([file]);
  }

  async function handleFiles(files) {
    const list = Array.from(files || []).filter(
      (f) => f && f.type && (f.type.startsWith('image/') || f.type.startsWith('video/'))
    );
    if (!list.length) return;
    const shell = document.getElementById('form-sheet');
    const pane = shell && shell.querySelector('#photo-pane');
    if (!pane) return;
    const analyzing = document.createElement('div');
    analyzing.className = 'analyzing';
    analyzing.textContent = 'Adding media…';
    pane.appendChild(analyzing);

    const firstBefore = form.images.length === 0;
    const rejected = [];
    // Every throw in here used to strand the "Adding media…" label forever and
    // leave the photo picker looking broken, so the loop is fenced and the
    // parallel arrays are pushed only after every fallible call has succeeded.
    try {
      for (const f of list) {
        if (f.type.startsWith('video/')) {
          analyzing.textContent = 'Checking video…';
          let probe;
          try {
            probe = await probeVideo(f);
          } catch {
            rejected.push(`${f.name || 'Video'}: could not be read. Try a shorter clip, or lower the camera resolution.`);
            continue;
          }
          if (probe.duration > MAX_VIDEO_SEC + 0.5) {
            rejected.push(`${f.name || 'Video'} is ${fmtDur(probe.duration)} — keep clips to 30 seconds or less.`);
            continue;
          }
          const posterUrl = probe.poster ? URL.createObjectURL(probe.poster) : undefined;
          const mediaUrl = URL.createObjectURL(f);
          form.images.push(f);
          form.posters.push(probe.poster);
          form.durations.push(probe.duration);
          form.vurls.push(posterUrl);
          form.murls.push(mediaUrl);
        } else {
          analyzing.textContent = 'Analyzing photos…';
          const resized = await ColorUtil.resizeImage(f, 2000, 0.9);
          const thumb = await makeThumb(resized);
          const url = URL.createObjectURL(resized);
          form.images.push(resized);
          form.posters.push(thumb);
          form.durations.push(null);
          form.vurls.push(url);
          form.murls.push(null);
          if (firstBefore && !form.titleTouched) {
            const rawTitle = (f.name || '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
            if (rawTitle) {
              const t = shell.querySelector('#f-title');
              if (t) { t.value = rawTitle; form.titleTouched = true; }
            }
          }
        }
      }

      const src = paletteSource(form);
      form.palette = src ? await ColorUtil.extractPalette(src, 4) : [];
    } catch (e) {
      console.error('attaching media failed:', e);
      rejected.push(`That file could not be added: ${describeErr(e)}`);
    } finally {
      analyzing.remove();
    }
    if (rejected.length) alert(rejected.join('\n'));
    renderPhotoPane();
    syncFormPalette();
    renderPaletteArea();
  }

  function renderPhotoPane() {
    const shell = document.getElementById('form-sheet');
    if (!shell) return;
    const grid = shell.querySelector('#photo-grid');
    if (!grid) return;

    if (form.vurls.length) {
      grid.innerHTML = form.vurls
        .map((u, i) => {
          const video = isVideo(form.images[i]);
          const dur = form.durations[i];
          const media = video
            ? `<video class="tile-vid" src="${esc(form.murls[i] || '')}"${u ? ` poster="${esc(u)}"` : ''} muted playsinline preload="metadata"></video>
               <span class="tile-badge">▶${dur ? ` ${esc(fmtDur(dur))}` : ''}</span>`
            : u
              ? `<img class="tile-img" src="${esc(u)}" alt="Photo ${i + 1}" loading="lazy" />`
              : '<div class="no-img tile-empty"></div>';
          return `
        <div class="photo-tile${i === 0 ? ' cover' : ''}${video ? ' is-video' : ''}${form.sel.has(i) ? ' on' : ''}" data-i="${i}">
          ${media}
          <button type="button" class="tile-grip" data-grip="${i}" aria-label="Drag photo ${i + 1} to reorder" title="Drag to reorder">⠿</button>
          <button type="button" class="tile-remove" data-i="${i}" aria-label="Remove ${video ? 'video' : 'photo'}">×</button>
          ${i === 0 ? '<span class="tile-cover">Cover</span>' : `<span class="tile-pos">${i + 1}</span>`}
        </div>`;
        })
        .join('');
    } else {
      grid.innerHTML =
        `<div class="photo-placeholder"><span class="photo-icon">${icon('camera', 40)}</span><p>Add photos or a video clip (30 sec max) — colors are detected automatically</p></div>`;
    }

    for (const v of grid.querySelectorAll('.tile-vid')) {
      v.addEventListener('click', () => {
        for (const other of grid.querySelectorAll('.tile-vid')) {
          if (other !== v) other.pause();
        }
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      });
    }
    for (const btn of grid.querySelectorAll('.tile-remove')) {
      btn.addEventListener('click', async () => {
        const i = Number(btn.dataset.i);
        formSpliceMedia(i);
        if (form.images.length) {
          const src = paletteSource(form);
          form.palette = src ? await ColorUtil.extractPalette(src, 4) : [];
        } else {
          form.palette = [];
          form.titleTouched = false;
        }
        renderPhotoPane();
        syncFormPalette();
        renderPaletteArea();
      });
    }

    // Tap a photo to select it — selected photos are the ones you can move,
    // promote to cover, or remove from the bar above the grid.
    for (const tile of grid.querySelectorAll('.photo-tile')) {
      tile.addEventListener('click', (e) => {
        // Videos keep their own tap (play/pause) — they reorder by the grip.
        if (e.target.closest('.tile-remove, .tile-grip, .tile-vid')) return;
        const i = Number(tile.dataset.i);
        if (form.sel.has(i)) form.sel.delete(i);
        else form.sel.add(i);
        renderPhotoPane();
      });
    }

    enableReorder(grid, '.photo-tile', (from, to) => {
      void moveFormMedia(from, to, false);
    }, { finger: 'grip' });

    renderTileActions(shell);
  }

  // Slots move together: images, previews, playable URLs, posters and durations
  // are spliced as one so nothing gets attached to the wrong photo.
  async function moveFormMedia(from, to, keepSelected) {
    if (from === to || from < 0 || to < 0 || from >= form.images.length || to >= form.images.length) return;
    for (const key of ['images', 'vurls', 'murls', 'posters', 'durations']) {
      const [moved] = form[key].splice(from, 1);
      form[key].splice(to, 0, moved);
    }
    form.sel = keepSelected && Number.isFinite(to) ? new Set([to]) : new Set();
    renderPhotoPane();
    if (form.images.length) {
      const src = paletteSource(form);
      form.palette = src ? await ColorUtil.extractPalette(src, 4) : [];
    } else {
      form.palette = [];
    }
    syncFormPalette();
    renderPaletteArea();
  }

  function renderTileActions(shell) {
    const box = shell.querySelector('#tile-actions');
    if (!box) return;
    const n = form.sel.size;
    if (!n) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const ids = [...form.sel].sort((a, b) => a - b);
    const one = n === 1 ? ids[0] : -1;
    const last = form.images.length - 1;
    box.hidden = false;
    box.innerHTML = `
      <span class="tile-sel-count">${n} selected</span>
      <button type="button" class="ghost small" id="tile-left"${one <= 0 ? ' disabled' : ''}>← Move</button>
      <button type="button" class="ghost small" id="tile-right"${one < 0 || one >= last ? ' disabled' : ''}>Move →</button>
      <button type="button" class="ghost small" id="tile-cover"${one < 0 || one === 0 ? ' disabled' : ''}>Make cover</button>
      <button type="button" class="ghost small" id="tile-remove-sel">Remove</button>
      <button type="button" class="ghost small" id="tile-clear">Done</button>`;
    box.querySelector('#tile-left')?.addEventListener('click', () => void moveFormMedia(one, one - 1, true));
    box.querySelector('#tile-right')?.addEventListener('click', () => void moveFormMedia(one, one + 1, true));
    box.querySelector('#tile-cover')?.addEventListener('click', () => void moveFormMedia(one, 0, true));
    box.querySelector('#tile-remove-sel')?.addEventListener('click', async () => {
      for (const i of [...form.sel].sort((a, b) => b - a)) formSpliceMedia(i);
      form.sel.clear();
      if (form.images.length) {
        const src = paletteSource(form);
        form.palette = src ? await ColorUtil.extractPalette(src, 4) : [];
      } else {
        form.palette = [];
        form.titleTouched = false;
      }
      renderPhotoPane();
      syncFormPalette();
      renderPaletteArea();
    });
    box.querySelector('#tile-clear')?.addEventListener('click', () => {
      form.sel.clear();
      renderPhotoPane();
    });
  }

  function syncFormPalette() {
    const shell = document.getElementById('form-sheet');
    if (!shell) return;
    const primaryInput = shell.querySelector('#f-primarycolor');
    if (form.palette.length && !primaryInput.value.trim()) {
      primaryInput.value = form.palette[0];
    }
    const chip = shell.querySelector('#primary-chip');
    if (chip) chip.style.background = form.palette[0] || '#000';
  }

  function renderPaletteArea() {
    const shell = document.getElementById('form-sheet');
    if (!shell) return;
    const pane = shell.querySelector('#photo-pane');
    const row = pane.querySelector('#palette-row');
    if (!form.palette.length) {
      row?.remove();
      return;
    }
    if (!row) {
      const newRow = document.createElement('div');
      newRow.className = 'palette-row';
      newRow.id = 'palette-row';
      pane.querySelector('#photo-grid')?.after(newRow);
    }
    const target = pane.querySelector('#palette-row');
    target.innerHTML = form.palette
      .map(
        (c) =>
          `<button type="button" class="chip${shell.querySelector('#f-primarycolor')?.value === c ? ' on' : ''}" data-color="${esc(c)}" style="background:${esc(c)}" title="${esc(c)}"></button>`
      )
      .join('');
    for (const c of target.querySelectorAll('.chip')) {
      c.addEventListener('click', () => {
        shell.querySelector('#f-primarycolor').value = c.dataset.color;
        shell.querySelector('#primary-chip').style.background = c.dataset.color;
        target.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === c));
      });
    }
  }

  function attachForm() {
    const shell = document.getElementById('form-sheet');
    if (!shell) return;

    shell.querySelector('#form-back')?.addEventListener('click', () => {
      restoreAfter();
      render();
    });

    const saveClick = () => saveForm();
    shell.querySelector('#form-save')?.addEventListener('click', saveClick);
    shell.querySelector('#form-save2')?.addEventListener('click', saveClick);
    shell.querySelector('#form-sheet')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input')) e.preventDefault();
    });

    shell.querySelector('#btn-capture')?.addEventListener('click', () => shell.querySelector('#capture-input').click());
    shell.querySelector('#btn-record')?.addEventListener('click', openRecorder);
    shell.querySelector('#btn-pick')?.addEventListener('click', () => shell.querySelector('#pick-input').click());
    shell.querySelector('#btn-scan')?.addEventListener('click', scanLabel);
    shell.querySelector('#capture-input')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) void handleFile(f);
      e.target.value = '';
    });
    shell.querySelector('#record-input')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) void handleFile(f);
      e.target.value = '';
    });
    shell.querySelector('#pick-input')?.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length) void handleFiles(files);
      e.target.value = '';
    });

    shell.querySelector('#f-title')?.addEventListener('input', (e) => {
      if (e.target.value.trim()) form.titleTouched = true;
    });

    const pane = shell.querySelector('#photo-pane');
    pane?.addEventListener('paste', (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const f = item.getAsFile();
          if (f) void handleFile(f);
        }
      }
    });

    for (const chip of shell.querySelectorAll('.chip-opt')) {
      chip.addEventListener('click', () => {
        shell.querySelector('#f-primarycolor').value = chip.dataset.color;
        shell.querySelector('#primary-chip').style.background = chip.dataset.color;
        shell.querySelectorAll('.chip-opt').forEach((x) => x.classList.toggle('on', x === chip));
      });
    }

    for (const seg of shell.querySelectorAll('.seg-opt')) {
      seg.addEventListener('click', () => {
        shell.querySelectorAll('.seg-opt').forEach((x) => x.classList.toggle('on', x === seg));
      });
    }

    // Collapsible sections toggle in place (no re-render, so typed input survives).
    for (const t of shell.querySelectorAll('[data-sec-toggle]')) {
      t.addEventListener('click', () => {
        const section = t.closest('.form-section');
        if (!section) return;
        const body = section.querySelector('.sec-body');
        if (!body) return;
        const open = body.hidden;
        body.hidden = !open;
        section.classList.toggle('closed', !open);
        t.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    shell.querySelector('#btn-coa')?.addEventListener('click', () => shell.querySelector('#coa-input').click());
    shell.querySelector('#coa-input')?.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      for (const f of files) {
        if (!f) continue;
        form.coa.push({ blob: f, name: f.name || 'Document' });
        form.coaUrls.push(f.type && f.type.startsWith('image/') ? URL.createObjectURL(f) : null);
      }
      renderCoaList();
    });

    renderPhotoPane();
    renderCoaList();
    attachDictation('btn-dictate', 'f-notes');
  }

  function renderCoaList() {
    const shell = document.getElementById('form-sheet');
    if (!shell) return;
    const list = shell.querySelector('#coa-list');
    if (!list) return;
    list.innerHTML = form.coa.length
      ? form.coa.map((c, i) => {
          const thumb = c.blob && c.blob.type && c.blob.type.startsWith('image/') && form.coaUrls[i]
            ? `<img class="coa-thumb" src="${esc(form.coaUrls[i])}" alt="" />`
            : '<span class="coa-doc" aria-hidden="true">📄</span>';
          return `<div class="coa-item" data-i="${i}">${thumb}<span class="coa-name">${esc(c.name || 'Document')}</span><button type="button" class="coa-x" data-i="${i}" aria-label="Remove document">×</button></div>`;
        }).join('')
      : '<p class="hint">No certificate attached.</p>';
    for (const btn of list.querySelectorAll('.coa-x')) {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.i);
        if (form.coaUrls[i]) URL.revokeObjectURL(form.coaUrls[i]);
        form.coa.splice(i, 1);
        form.coaUrls.splice(i, 1);
        renderCoaList();
      });
    }
  }

  async function saveForm() {
    const shell = document.getElementById('form-sheet');
    const errBox = shell.querySelector('#form-error');
    errBox.hidden = true;

    const val = (id) => (shell.querySelector(id)?.value || '').trim();

    if (!form.images.length || !form.images[0].size) {
      errBox.hidden = false;
      errBox.textContent = 'Add a photo or video first.';
      return;
    }

    const priceRaw = val('#f-price').replace(/,/g, '');
    let price = undefined;
    if (priceRaw) {
      price = Number(priceRaw);
      if (Number.isNaN(price)) {
        errBox.hidden = false;
        errBox.textContent = 'Price must be a number.';
        return;
      }
    }

    const visible = Array.from(shell.querySelectorAll('.seg-opt.on')).map((s) => s.dataset.vis)[0];
    const tags = val('#f-tags')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const now = Date.now();
    const isNew = state.activeId == null;
    const art = {
      title: val('#f-title'),
      artist: val('#f-artist'),
      year: val('#f-year'),
      era: val('#f-era'),
      style: val('#f-style'),
      medium: val('#f-medium'),
      materials: val('#f-materials'),
      dimensions: val('#f-dimensions'),
      location: val('#f-location'),
      category: val('#f-category'),
      edition: val('#f-edition'),
      tags,
      primaryColor: val('#f-primarycolor') || form.palette[0] || undefined,
      palette: form.palette,
      visibility: visible || 'private',
      price: price,
      acquired: val('#f-acquired'),
      provenance: val('#f-provenance'),
      notes: val('#f-notes'),
      owned: val('#f-owned') || undefined,
      sku: val('#f-sku') || undefined,
      coa: form.coa.map((c) => ({ blob: c.blob, name: c.name })),
      images: form.images.slice(),
      image: form.images[0],
      posters: form.posters.slice(),
      durations: form.durations.slice(),
      posterQ: 2, // poster quality version — backfill upgrades older ones
      thumbQ: THUMB_Q, // photo thumbnails — bumped to force a one-time rebuild
      setId: state.formSetId || undefined,
      createdAt: isNew ? now : undefined,
      updatedAt: now,
    };

    const saveBtn = shell.querySelector('#form-save');
    const saveBtn2 = shell.querySelector('#form-save2');
    const disable = (flag) => {
      saveBtn.disabled = flag;
      saveBtn2.disabled = flag;
      saveBtn2.textContent = flag ? 'Saving…' : state.activeId != null ? 'Update artwork' : 'Add to collection';
    };

    try {
      disable(true);
      if (state.activeId != null) {
        art.createdAt = state.artworks.find((a) => a.id === state.activeId)?.createdAt ?? now;
        await CollectorDB.updateArt(state.activeId, art);
      } else {
        await CollectorDB.addArt(art);
      }
    } catch (e) {
      // The write itself failed. Report the actual error plus measured usage —
      // the old copy said "storage may be full" for every possible failure.
      disable(false);
      const store = await storageSummary();
      const insecure = insecureHint();
      const pad = insecure ? ` ${insecure}` : '';
      errBox.hidden = false;
      if (isQuotaError(e)) {
        errBox.textContent =
          store && store.blocked
            ? `No storage available — this browser reports 0 B for this site and refuses writes, so nothing can be saved. Private/incognito windows block writes; reopen Collector in a normal window and import your backup there.${pad}`
            : `Storage is full — nothing was saved. Export a backup, free some space, then try again.${storageLine(store)}${pad}`;
      } else {
        errBox.textContent = `Could not save: ${describeErr(e)}.${storageLine(store)}${pad}`;
      }
      console.error('save failed:', e, store);
      return;
    }
    // The record is committed; a failure from here on is only a redraw problem.
    try {
      resetForm();
      state.formSetId = null;
      restoreAfter();
      await reload();
    } catch (e) {
      console.error('view refresh failed after save:', e);
      state.notice = 'Saved, but the view could not refresh — reload the page.';
      render();
    }
  }

  /* ---------------- detail ---------------- */

  /* ---------------- full-screen photo viewer ----------------
     Swipe left/right between photos, pinch or double-tap to zoom, drag to pan
     while zoomed, swipe down (or ✕ / Esc) to close. Pointer Events only. */

  function openViewer(art, startIndex, onChange) {
    const n = imgs(art).length;
    if (!n) return;
    const ov = document.createElement('div');
    ov.className = 'viewer';
    ov.innerHTML = `
      <div class="viewer-top">
        <span class="viewer-count"></span>
        <button type="button" class="viewer-close" aria-label="Close">✕</button>
      </div>
      <div class="viewer-track">${imgs(art).map((b, i) => {
        if (isVideo(b)) {
          const t = thumbForId(art.id, i);
          const d = durationsOf(art)[i];
          return `<div class="viewer-slide"><video src="${esc(urlForId(art.id, i) || '')}"${t ? ` poster="${esc(t)}"` : ''} controls playsinline preload="metadata" data-i="${i}"></video>${d ? `<span class="viewer-dur">${esc(fmtDur(d))}</span>` : ''}</div>`;
        }
        return `<div class="viewer-slide"><img src="${esc(urlForId(art.id, i) || '')}" alt="" draggable="false" /></div>`;
      }).join('')}</div>
      ${n > 1 ? `<button type="button" class="viewer-arrow prev" aria-label="Previous">‹</button>
                 <button type="button" class="viewer-arrow next" aria-label="Next">›</button>` : ''}`;
    document.body.appendChild(ov);

    const track = ov.querySelector('.viewer-track');
    const counter = ov.querySelector('.viewer-count');
    const W = () => ov.clientWidth || 1;
    const H = () => ov.clientHeight || 1;
    let index = Math.max(0, Math.min(n - 1, startIndex || 0));
    let scale = 1, tx = 0, ty = 0;

    const zoomEl = () => {
      const el = track.children[index].querySelector('img');
      return el && el.tagName === 'IMG' ? el : null; // zoom applies to photos only
    };
    const curIsVideo = () => !!track.children[index].querySelector('video');
    const pauseAll = () => track.querySelectorAll('video').forEach((v) => v.pause());
    const applyZoom = (animate) => {
      const el = zoomEl();
      if (!el) return;
      el.style.transition = animate ? 'transform .2s ease' : 'none';
      el.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    };
    const resetZoom = (animate) => { scale = 1; tx = 0; ty = 0; applyZoom(animate); };
    const clampPan = () => {
      const el = zoomEl();
      if (!el) { tx = 0; ty = 0; return; }
      const mx = Math.max(0, (el.offsetWidth * scale - W()) / 2);
      const my = Math.max(0, (el.offsetHeight * scale - H()) / 2);
      tx = Math.max(-mx, Math.min(mx, tx));
      ty = Math.max(-my, Math.min(my, ty));
    };
    const goTo = (i, animate = true) => {
      i = Math.max(0, Math.min(n - 1, i));
      if (i !== index) { pauseAll(); resetZoom(false); index = i; onChange?.(index); }
      track.style.transition = animate ? 'transform .28s ease' : 'none';
      track.style.transform = `translateX(${-index * 100}%)`;
      counter.textContent = `${index + 1} / ${n}`;
      ov.classList.toggle('at-start', index === 0);
      ov.classList.toggle('at-end', index === n - 1);
    };
    const close = () => {
      pauseAll();
      document.removeEventListener('keydown', onKey);
      ov.remove();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') goTo(index - 1);
      else if (e.key === 'ArrowRight') goTo(index + 1);
    };
    document.addEventListener('keydown', onKey);
    ov.querySelector('.viewer-close').addEventListener('click', close);
    ov.querySelector('.viewer-arrow.prev')?.addEventListener('click', () => goTo(index - 1));
    ov.querySelector('.viewer-arrow.next')?.addEventListener('click', () => goTo(index + 1));
    goTo(index, false);

    /* gestures */
    const pts = new Map();
    let mode = null;     // 'drag' (swipe between photos) | 'pan' (move zoomed photo) | 'pinch'
    let start = null;
    let lastTap = 0, lastTapAt = null;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const rel = (p) => ({ x: p.x - W() / 2, y: p.y - H() / 2 }); // relative to slide centre
    const zoomAt = (p, s) => {
      // keep the photo point under `p` fixed while scaling from the current transform
      const px = (p.x - tx) / scale, py = (p.y - ty) / scale;
      scale = s; tx = p.x - px * s; ty = p.y - py * s;
      clampPan(); applyZoom(true);
    };

    ov.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      if (e.target.closest('video')) return; // native playback controls own the tap
      e.preventDefault();
      try { ov.setPointerCapture(e.pointerId); } catch {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      track.style.transition = 'none';
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        mode = 'pinch';
        start = { dist: dist(a, b), mid: rel(mid(a, b)), scale, tx, ty };
      } else if (pts.size === 1) {
        mode = scale > 1 ? 'pan' : 'drag';
        start = { x: e.clientX, y: e.clientY, tx, ty, t: Date.now() };
      }
    });

    ov.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (mode === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const s = Math.max(1, Math.min(6, start.scale * dist(a, b) / Math.max(1, start.dist)));
        const m = rel(mid(a, b));
        const px = (start.mid.x - start.tx) / start.scale, py = (start.mid.y - start.ty) / start.scale;
        scale = s; tx = m.x - px * s; ty = m.y - py * s;
        clampPan(); applyZoom(false);
      } else if (mode === 'pan') {
        tx = start.tx + (e.clientX - start.x);
        ty = start.ty + (e.clientY - start.y);
        clampPan(); applyZoom(false);
      } else if (mode === 'drag') {
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (Math.abs(dy) > Math.abs(dx)) {
          track.style.transform = `translate(${-index * 100}%, ${Math.max(0, dy)}px)`;
          ov.style.background = `rgba(0,0,0,${Math.max(0.4, 1 - Math.max(0, dy) / 400)})`;
        } else {
          track.style.transform = `translateX(calc(${-index * 100}% + ${dx}px))`;
        }
      }
    });

    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (mode === 'pinch') {
        if (pts.size === 1) {
          const q = [...pts.values()][0];
          if (scale <= 1.02) resetZoom(true);
          mode = scale > 1 ? 'pan' : 'drag';
          start = { x: q.x, y: q.y, tx, ty, t: Date.now() };
          return;
        }
        if (scale <= 1.02) resetZoom(true);
        mode = null;
        return;
      }
      if (mode === 'drag' || mode === 'pan') {
        const dx = e.clientX - start.x, dy = e.clientY - start.y, dt = Date.now() - start.t;
        const isTap = Math.abs(dx) < 8 && Math.abs(dy) < 8 && dt < 350;
        if (isTap) {
          const now = Date.now();
          if (now - lastTap < 300 && lastTapAt && dist(lastTapAt, p) < 40) {
            lastTap = 0;
            if (!curIsVideo()) {
              if (scale > 1) resetZoom(true);
              else zoomAt(rel(p), 2.5);
            }
          } else {
            lastTap = now; lastTapAt = p;
          }
          if (mode === 'drag') goTo(index, true);
        } else if (mode === 'drag') {
          ov.style.background = '';
          if (Math.abs(dy) > Math.abs(dx) && dy > 90) { close(); return; }
          const fast = Math.abs(dx) > 40 && dt < 250;
          if (Math.abs(dx) > W() * 0.2 || fast) goTo(index + (dx < 0 ? 1 : -1));
          else goTo(index);
        }
      }
      mode = null;
    };
    ov.addEventListener('pointerup', end);
    ov.addEventListener('pointercancel', end);
    ov.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function detailHTML() {
    const art = state.artworks.find((a) => a.id === state.activeId);
    if (!art) return '<div class="app empty"><button class="ghost" id="back-empty">Back</button></div>';

    const photos = imgs(art);
    if (detail.index >= photos.length) detail.index = 0;

    const row = (label, value) =>
      value !== undefined && value !== null && String(value).trim() !== ''
        ? `<div class="meta-row"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`
        : '';

    const hasUrls = !!urlForId(art.id, 0);
    const durs = durationsOf(art);
    const stageMedia = (b, i) => {
      if (isVideo(b)) {
        const t = thumbForId(art.id, i);
        return `<video src="${esc(urlForId(art.id, i) || '')}"${t ? ` poster="${esc(t)}"` : ''} preload="metadata" playsinline controls data-i="${i}"></video>
          <button type="button" class="stage-expand" data-i="${i}" aria-label="View video full screen">⤢</button>
          ${durs[i] ? `<span class="stage-dur">${esc(fmtDur(durs[i]))}</span>` : ''}`;
      }
      return `<img src="${esc(urlForId(art.id, i) || '')}" alt="${esc(art.title || 'artwork')}" data-i="${i}" draggable="false" />`;
    };
    const slides = photos
      .map((b, i) => `<div class="stage-slide">${stageMedia(b, i)}</div>`)
      .join('');
    const dots = photos.length > 1
      ? `<div class="stage-dots" id="stage-dots">${photos.map((_, i) => `<span class="${i === detail.index ? 'on' : ''}"></span>`).join('')}</div>`
      : '';
    const arrows = photos.length > 1
      ? `<button type="button" class="stage-arrow prev" id="stage-prev" aria-label="Previous photo">‹</button>
         <button type="button" class="stage-arrow next" id="stage-next" aria-label="Next photo">›</button>`
      : '';
    const strip =
      photos.length > 1
      ? `<div class="thumb-strip">${photos
          .map(
            (b, i) => {
              const video = isVideo(b);
              const shot = !video || hasPoster(art, i)
                ? `<img src="${esc(thumbForId(art.id, i) || '')}" alt="" loading="lazy" />`
                : '<span class="strip-fallback">▶</span>';
              return `<button type="button" class="strip-thumb${i === detail.index ? ' on' : ''}${video ? ' is-video' : ''}" data-i="${i}" aria-label="${video ? 'Video' : 'Photo'} ${i + 1}">${shot}${video ? '<span class="strip-play">▶</span>' : ''}</button>`;
            }
            )
            .join('')}</div>`
      : '';

    const setMeta = art.setId ? (state.sets.find((s) => s.id === art.setId) || {}).name : '';
    const meta =
      (setMeta ? row('Set', setMeta) : '') +
      row('Artist', art.artist) +
      row('Year', art.year) +
      row('Era', art.era) +
      row('Style', art.style) +
      row('Category', art.category) +
      row('Medium', art.medium) +
      row('Materials', art.materials) +
      row('Dimensions', art.dimensions) +
      row('Edition', art.edition) +
      row('Location', art.location) +
      (art.tags?.length ? `<div class="meta-row"><dt>Tags</dt><dd class="tags">${art.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</dd></div>` : '') +
      row('Price (USD)', art.price != null ? `$${Number(art.price).toLocaleString()}` : undefined) +
      row('Acquired', art.acquired) +
      row('Provenance', art.provenance) +
      row('Notes', art.notes) +
      row('Ownership', art.owned) +
      row('Item #', art.sku) +
      (art.coa?.length ? `<div class="meta-row"><dt>Certificate</dt><dd class="coa-links">${art.coa.map((c, i) => `<button class="ghost small" data-coa="${i}">${esc(c.name || 'Certificate')} ${icon('arrow', 13)}</button>`).join('')}</dd></div>` : '');
    return `
      <div class="app detail">
        <header class="sheet-header detail-header">
          <button class="icon-btn" id="detail-back" aria-label="Back">←</button>
          <h1>${esc(art.title || 'Untitled')}</h1>
          <button class="text-btn" id="detail-edit">Edit</button>
        </header>
        <div class="detail-scroll">
          <div class="stage">
            ${hasUrls ? `<div class="stage-track" id="stage-track">${slides}</div>${dots}${arrows}` : '<div class="no-img stage-empty"></div>'}
            ${VISIBILITY_LABELS[art.visibility] ? `<span class="badge badge-${esc(art.visibility)}">${VISIBILITY_LABELS[art.visibility]}</span>` : ''}
          </div>
          ${strip}
          ${art.palette?.length ? `<div class="palette-row big">${art.palette.map((c) => `<span style="background:${esc(c)}" title="${esc(c)}"></span>`).join('')}</div>` : ''}
          <div class="meta">${meta}</div>
          <div class="detail-actions">
            <button class="ghost wide" id="detail-edit2">${icon('edit')}Edit</button>
            <button class="ghost wide" id="detail-share">${icon('share')}Share photos</button>
            <button class="ghost wide" id="detail-link">${icon('link')}Get link</button>
            <button class="ghost wide" id="detail-hang">${icon('frame')}Virtual View</button>
            <button class="ghost danger-ghost wide" id="detail-delete">Delete</button>
            <div class="confirm-row" id="confirm-row" hidden>
              <span>Delete this piece?</span>
              <button class="danger" id="confirm-delete">Yes, delete</button>
              <button class="ghost" id="confirm-cancel">Cancel</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  function attachDetail() {
    const shell = root;
    shell.querySelector('#detail-back')?.addEventListener('click', () => {
      restoreAfter();
      render();
    });
    shell.querySelector('#back-empty')?.addEventListener('click', () => {
      restoreAfter();
      render();
    });
    const edit = () => openEdit(state.activeId);
    shell.querySelector('#detail-edit')?.addEventListener('click', edit);
    shell.querySelector('#detail-edit2')?.addEventListener('click', edit);
    const track = shell.querySelector('#stage-track');
    if (track) {
      const art = state.artworks.find((a) => a.id === state.activeId);
      const count = track.children.length;
      const syncUI = () => {
        shell.querySelectorAll('.strip-thumb').forEach((t) => t.classList.toggle('on', Number(t.dataset.i) === detail.index));
        shell.querySelectorAll('#stage-dots span').forEach((d, i) => d.classList.toggle('on', i === detail.index));
        shell.querySelector('.strip-thumb.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      };
      const setIndex = (i, smooth = true) => {
        i = Math.max(0, Math.min(count - 1, i));
        track.querySelectorAll('video').forEach((v) => v.pause());
        track.scrollTo({ left: i * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
        if (i !== detail.index) { detail.index = i; syncUI(); }
      };
      if (detail.index) requestAnimationFrame(() => setIndex(detail.index, false));
      let timer;
      track.addEventListener('scroll', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
          if (i !== detail.index && i >= 0 && i < count) {
            track.querySelectorAll('video').forEach((v) => v.pause());
            detail.index = i; syncUI();
          }
        }, 60);
      }, { passive: true });
      for (const thumb of shell.querySelectorAll('.strip-thumb')) {
        thumb.addEventListener('click', () => setIndex(Number(thumb.dataset.i)));
      }
      shell.querySelector('#stage-prev')?.addEventListener('click', () => setIndex(detail.index - 1));
      shell.querySelector('#stage-next')?.addEventListener('click', () => setIndex(detail.index + 1));
      track.addEventListener('click', (e) => {
        if (!art) return;
        // Taps on video go to its own playback controls — ⤢ opens full screen.
        const exp = e.target.closest('.stage-expand');
        if (exp) { openViewer(art, Number(exp.dataset.i), (i) => setIndex(i, false)); return; }
        const img = e.target.closest('img');
        if (img) openViewer(art, Number(img.dataset.i), (i) => setIndex(i, false));
      });
    }
    shell.querySelector('#detail-delete')?.addEventListener('click', () => {
      shell.querySelector('#confirm-row').hidden = false;
    });
    shell.querySelector('#confirm-cancel')?.addEventListener('click', () => {
      shell.querySelector('#confirm-row').hidden = true;
    });
    shell.querySelector('#confirm-delete')?.addEventListener('click', async () => {
      await CollectorDB.deleteArt(state.activeId);
      state.activeId = null;
      state.view = 'gallery';
      await reload();
    });
    shell.querySelector('#detail-share')?.addEventListener('click', () => {
      const art = state.artworks.find((a) => a.id === state.activeId);
      if (!art) return;
      shareContent({
        title: art.title || 'Untitled',
        subject: art.title || 'Untitled',
        text: artToText(art),
        files: allFiles(art),
      });
    });
    shell.querySelector('#detail-link')?.addEventListener('click', () => {
      const art = state.artworks.find((a) => a.id === state.activeId);
      if (!art) return;
      publishLink({ title: art.title || 'Untitled', groups: [{ name: '', pieces: [art] }] });
    });
    shell.querySelector('#detail-hang')?.addEventListener('click', () => {
      const art = state.artworks.find((a) => a.id === state.activeId);
      if (!art) return;
      openHang(art);
    });
    for (const b of shell.querySelectorAll('[data-coa]')) {
      b.addEventListener('click', () => {
        const art = state.artworks.find((a) => a.id === state.activeId);
        const c = art?.coa?.[Number(b.dataset.coa)];
        if (!c?.blob) return;
        const u = URL.createObjectURL(c.blob);
        window.open(u, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(u), 60000);
      });
    }
  }

  /* ---------------- storage diagnostics ---------------- */

  function fmtBytes(n) {
    if (!Number.isFinite(n)) return '';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
  }

  // Real numbers behind any "storage is full" claim: what this origin uses and
  // how much it is allowed.
  //
  //   blocked:true → quota is 0, so the browser is flatly refusing writes for
  //                  this site (private/incognito window, website data turned
  //                  off, or a device with no space left). Worth distinguishing
  //                  from "nearly full": it never fills up, it is already empty.
  //   null         → the browser cannot measure storage at all.
  async function storageSummary() {
    try {
      const est =
        navigator.storage && typeof navigator.storage.estimate === 'function'
          ? await navigator.storage.estimate()
          : null;
      if (!est || !Number.isFinite(est.usage)) return null;
      const quota = Number.isFinite(est.quota) ? est.quota : 0;
      if (quota <= 0) return { usage: est.usage, quota: 0, free: 0, blocked: true };
      return { usage: est.usage, quota, free: Math.max(0, quota - est.usage), blocked: false };
    } catch {
      return null;
    }
  }

  function isQuotaError(e) {
    return !!(e && (e.name === 'QuotaExceededError' || e.code === 22));
  }

  // Errors get reported verbatim — guessing the cause hides the real one.
  function describeErr(e) {
    if (!e) return 'unknown error';
    const name = e.name && e.name !== 'Error' ? `${e.name}: ` : '';
    return name + (e.message || String(e));
  }

  function storageLine(store) {
    if (!store) return '';
    if (store.blocked) return ' Storage: none available (0 B) — this browser is refusing writes to this site.';
    return ` Storage: ${fmtBytes(store.usage)} of ${fmtBytes(store.quota)} used.`;
  }

  // Where the page is actually running. This is the first thing to check when
  // the same build behaves differently on GitHub Pages and on a laptop: they
  // are different origins, with different databases and different rules.
  const SECURE_PORT = '8443';

  function secureOriginURL() {
    return `https://${location.hostname || 'localhost'}:${SECURE_PORT}/`;
  }

  function insecureHint() {
    if (window.isSecureContext) return '';
    return `This page is running over ${location.protocol}//${location.host} — browsers give plain http pages no storage, so the save was refused. Use the secure address instead (${secureOriginURL()}).`;
  }

  // Shown above every view (form included) while the origin is insecure, so the
  // failure explains itself instead of looking like a broken Save button.
  function insecureBannerHTML() {
    if (window.isSecureContext) return '';
    const why = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
      ? 'localhost is normally allowed over http, but this page is not on localhost.'
      : 'Browsers give plain http pages no storage and no service worker, so photos cannot be saved here.';
    return `<div class="origin-warn" role="alert">
      <div><strong>Insecure address</strong> — ${esc(location.protocol)}//${esc(location.host)} cannot store your photos.</div>
      <div class="origin-warn-why">${esc(why)}</div>
      <a class="origin-warn-link" href="${esc(secureOriginURL())}">Open the secure version →</a>
    </div>`;
  }

  /* ---------------- export / import ---------------- */

  async function exportBackup() {
    const [rows, sets] = await Promise.all([CollectorDB.getAll(), CollectorDB.getAllSets()]);
    const out = await Promise.all(
      rows.map(async (a) => {
        const { image, ...rest } = a;
        const dataUrls = await Promise.all(
          imgs(a).map((b) => (b && b.size ? blobToDataURL(b) : null))
        );
        const posterUrls = await Promise.all(
          postersOf(a).map((b) => (b && b.size ? blobToDataURL(b) : null))
        );
        const coaUrls = await Promise.all(
          (a.coa || []).map(async (c) => (c?.blob?.size ? { name: c.name || 'Document', dataUrl: await blobToDataURL(c.blob) } : null))
        );
        return {
          ...rest,
          // nulls preserved so posters/durations stay index-aligned
          imagesDataUrl: dataUrls,
          imageDataUrl: dataUrls[0] || null,
          postersDataUrl: posterUrls,
          durations: durationsOf(a),
          coaDataUrl: coaUrls.filter(Boolean),
        };
      })
    );
    const name = `collector-backup-${new Date().toISOString().slice(0, 10)}.json`;
    download(name, new Blob([JSON.stringify({ sets, artworks: out }, null, 2)], { type: 'application/json' }));
  }

  async function importBackup(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    // Parsing, shape and storage failures are three different problems — report
    // each one for what it is instead of a single "could not read that file".
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      alert('Could not read that file. It is not valid JSON.');
      return;
    }
    const list = Array.isArray(data) ? data : data && data.artworks;
    if (!Array.isArray(list)) {
      alert('Could not read that file. Expected a Collector backup JSON.');
      return;
    }

    // A backup is base64-heavy: the JSON is ~1.37x the image bytes it carries,
    // so the database grows by roughly 0.73x the size of the file itself.
    let store = await storageSummary();
    const growth = file.size * 0.73;
    if (store && store.free < growth) {
      const go = confirm(
        `Storage looks full — ${fmtBytes(store.usage)} of ${fmtBytes(store.quota)} used, ` +
          `and this backup needs about ${fmtBytes(growth)} more.\n\n` +
          `Importing will likely stop partway through. Continue anyway?`
      );
      if (!go) return;
    }

    const setIdMap = {};
    const newSetIds = [];
    const newArtIds = [];
    let setCount = 0;
    let count = 0;
    let skippedFiles = 0;
    let skippedRecords = 0;

    // Undo everything this run created, so a failed import can be retried
    // cleanly instead of leaving half a backup behind to duplicate the next one.
    const rollBack = async () => {
      for (const id of newArtIds) {
        try {
          await CollectorDB.deleteArt(id);
        } catch {}
      }
      for (const id of newSetIds) {
        try {
          await CollectorDB.deleteSet(id);
        } catch {}
      }
      await reload();
    };

    try {
      if (!Array.isArray(data) && Array.isArray(data.sets)) {
        for (const s of data.sets) {
          if (!s || !s.name) continue;
          const newId = await CollectorDB.addSet({
            name: s.name,
            createdAt: s.createdAt || Date.now(),
          });
          newSetIds.push(newId);
          setIdMap[s.id] = newId;
          setCount++;
        }
      }

      for (const item of list) {
        const sources = Array.isArray(item.imagesDataUrl) && item.imagesDataUrl.length
          ? item.imagesDataUrl
          : item.imageDataUrl
            ? [item.imageDataUrl]
            : [];
        // Decode each file on its own: one corrupt/unreadable entry skips
        // that file instead of killing the whole import. kept[] remembers
        // original indexes so posters/durations stay aligned.
        const images = [];
        const kept = [];
        sources.forEach((s, i) => {
          if (!s) return;
          try {
            const b = dataURLToBlob(s);
            if (b.size) { images.push(b); kept.push(i); }
            else skippedFiles++;
          } catch { skippedFiles++; }
        });
        if (!images.length) continue;
        const srcPosters = Array.isArray(item.postersDataUrl) ? item.postersDataUrl : [];
        const srcDurs = Array.isArray(item.durations) ? item.durations : [];
        const posters = images.map((_, k) => {
          try { return srcPosters[kept[k]] ? dataURLToBlob(srcPosters[kept[k]]) : null; } catch { return null; }
        });
        const durations = images.map((_, k) => (typeof srcDurs[kept[k]] === 'number' ? srcDurs[kept[k]] : null));
        const coa = (Array.isArray(item.coaDataUrl) ? item.coaDataUrl : []).map((c) => {
          try { return { blob: dataURLToBlob(c.dataUrl), name: c.name || 'Document' }; } catch { return null; }
        }).filter((c) => c && c.blob.size);
        const { imagesDataUrl, imageDataUrl, postersDataUrl, durations: _d, coaDataUrl, id, ...rest } = item;
        let newId;
        try {
          newId = await CollectorDB.addArt({
            ...rest,
            images,
            image: images[0],
            posters,
            durations,
            coa,
            setId: setIdMap[item.setId] || undefined,
            createdAt: item.createdAt || Date.now(),
          });
        } catch (err) {
          if (isQuotaError(err)) {
            store = (await storageSummary()) || store;
            if (newArtIds.length || newSetIds.length) {
              const clean = confirm(
                `Import stopped — storage is full (${newArtIds.length} of ${list.length} artworks made it in).` +
                  `${storageLine(store)}\n\nRemove what did import, so you can free space and retry later?`
              );
              if (clean) await rollBack();
              else await reload();
            } else {
              alert(`Storage is full — nothing could be imported.${storageLine(store)}`);
              await reload();
            }
            return;
          }
          skippedRecords++;
          console.error('import skipped a record:', err);
          continue;
        }
        newArtIds.push(newId);
        count++;
      }
    } catch (err) {
      console.error('import failed:', err);
      store = (await storageSummary()) || store;
      if (newArtIds.length || newSetIds.length) {
        const clean = confirm(
          `Import failed: ${describeErr(err)}.${storageLine(store)}\n\n` +
            `Remove the ${newArtIds.length} artwork${newArtIds.length === 1 ? '' : 's'} added before it failed?`
        );
        if (clean) await rollBack();
        else await reload();
      } else {
        await reload();
      }
      return;
    }

    const extra = setCount ? ` and ${setCount} set${setCount === 1 ? '' : 's'}` : '';
    const skipped = skippedFiles || skippedRecords
      ? ` (${skippedFiles} unreadable file${skippedFiles === 1 ? '' : 's'} and ${skippedRecords} artwork${skippedRecords === 1 ? '' : 's'} skipped)`
      : '';
    alert(`Imported ${count} artwork${count === 1 ? '' : 's'}${extra}${skipped}.`);
    await reload();
  }

  /* ---------------- filters ---------------- */

  function clearFilters() {
    state.filters = { query: '', artist: '', category: '', era: '', style: '', color: '' };
    render();
  }

  /* ---------------- render / init ---------------- */

  function render() {
    const el = root;
    const warn = insecureBannerHTML();
    if (state.lastView !== state.view) {
      state.reordering = false;
      state.lastView = state.view;
    }
    if (state.view === 'form') {
      el.innerHTML = warn + formHTML();
      attachForm();
    } else if (state.view === 'detail') {
      el.innerHTML = warn + detailHTML();
      attachDetail();
    } else if (state.view === 'set') {
      el.innerHTML = warn + setViewHTML();
      attachSet();
    } else {
      el.innerHTML = warn + galleryHTML();
      attachGallery();
    }
    window.scrollTo(0, 0);
  }

  async function init() {
    applyTheme(currentTheme());
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker
        .register('./sw.js')
        .catch(() => {});
    }
    let rows = [];
    try {
      rows = await CollectorDB.getAll();
    } catch (err) {
      const hint = !window.isSecureContext
        ? `This page is on ${location.origin}, where this browser refuses to open its database. Open ${secureOriginURL()} instead (run start.command first), or serve the folder from a server whose address starts with https.`
        : "This browser can't use its local database here. Serve the folder over HTTP and reload, e.g. open a terminal in this folder and run:<br><code>ruby -run -e httpd . -p 8000</code><br><code>python3 -m http.server 8000</code>";
      root.innerHTML = `<div class="app empty"><div class="empty-icon">⚠️</div><p>${hint}</p></div>`;
      return;
    }
    const purged = await purgeShells(rows);
    await repairPalettes(rows);
    rows = await CollectorDB.getAll();
    state.artworks = rows;
    state.urls = refreshUrls(rows);
    let sets = [];
    try {
      sets = await CollectorDB.getAllSets();
    } catch {
      sets = [];
    }
    state.sets = (sets || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    // Say this up front: a blocked quota looks like random save failures until
    // someone checks the numbers, and it never resolves on its own.
    const store = await storageSummary();
    if (!window.isSecureContext) {
      state.notice = `Running on ${location.origin} — an http address with no storage, so Save and Import are rejected. Open ${secureOriginURL()} instead and photos will save normally.`;
    } else if (store && store.blocked) {
      state.notice = 'Storage unavailable — this browser reports 0 B for Collector, so saves are rejected. Private/incognito windows block writes; reopen in a normal window. Your backup file is safe either way.';
    } else if (purged) {
      state.notice = `Removed ${purged} damaged record${purged === 1 ? '' : 's'} — photos erased by an earlier bug can't be restored. Anything you add from now on is saved safely.`;
    }
    render();
    // Thumbnailing is the slow part of an upgrade, so it runs after the first
    // paint — an older collection shouldn't sit on a blank screen while it works.
    if (await backfillMedia(rows)) await reload();
  }

  init();
})();