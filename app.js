/* Flashcards: static site. Reads manifest.json + cards/*.json, tracks progress in localStorage. */
(() => {
  'use strict';

  const PROGRESS_KEY = 'fc-progress-v1';
  const SELECTED_KEY = 'fc-selected-v1';
  const OPTIONS_KEY = 'fc-options-v1';
  const app = document.getElementById('app');

  // ---------- storage (wrapped: storage can be blocked or throw) ----------
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    },
  };

  // ---------- state ----------
  let topics = [];                       // [{id,title,description,cards:[{id,front,back}]}]
  let progress = store.get(PROGRESS_KEY, {});   // {cardId: 'known' | 'review'}
  let selected = new Set(store.get(SELECTED_KEY, []));
  let options = Object.assign({ shuffle: true, onlyUnknown: false }, store.get(OPTIONS_KEY, {}));

  let mode = 'home';                     // 'home' | 'study' | 'done'
  let deck = [];
  let idx = 0;
  let flipped = false;
  let missed = [];
  let gotIt = 0;

  // ---------- helpers ----------
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'disabled') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  // Progress is keyed on topic id + a hash of the card's front text, so
  // reordering or adding cards doesn't lose your progress.
  function cardId(topicId, front) {
    let hash = 5381;
    for (let i = 0; i < front.length; i++) hash = ((hash << 5) + hash + front.charCodeAt(i)) | 0;
    return topicId + ':' + (hash >>> 0).toString(36);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function saveProgress() { store.set(PROGRESS_KEY, progress); }
  function saveSelected() { store.set(SELECTED_KEY, [...selected]); }
  function saveOptions() { store.set(OPTIONS_KEY, options); }

  function topicStats(t) {
    let known = 0;
    for (const c of t.cards) if (progress[c.id] === 'known') known++;
    return { known, total: t.cards.length };
  }

  // ---------- loading ----------
  async function load() {
    const res = await fetch('manifest.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('Could not load manifest.json (' + res.status + ')');
    const manifest = await res.json();

    topics = await Promise.all(manifest.topics.map(async (t) => {
      const r = await fetch(t.file, { cache: 'no-cache' });
      if (!r.ok) throw new Error('Could not load ' + t.file + ' (' + r.status + ')');
      const data = await r.json();
      return {
        id: t.id,
        title: t.title,
        description: t.description,
        cards: data.cards.map((c) => ({ id: cardId(t.id, c.front), front: c.front, back: c.back })),
      };
    }));

    // drop selections for topics that no longer exist
    const ids = new Set(topics.map((t) => t.id));
    selected = new Set([...selected].filter((id) => ids.has(id)));
  }

  // ---------- home ----------
  function renderHome() {
    mode = 'home';
    const totalCards = topics.reduce((n, t) => n + t.cards.length, 0);
    const totalKnown = topics.reduce((n, t) => n + topicStats(t).known, 0);

    const list = h('ul', { class: 'topics' }, topics.map((t) => {
      const { known, total } = topicStats(t);
      const box = h('input', {
        type: 'checkbox',
        checked: selected.has(t.id),
        'aria-label': 'Include ' + t.title,
        onchange: (e) => {
          if (e.target.checked) selected.add(t.id); else selected.delete(t.id);
          saveSelected();
          updateStartButton();
        },
      });
      return h('li', {},
        h('label', { class: 'topic' },
          box,
          h('div', { style: 'flex:1' },
            h('div', { class: 'title' }, t.title),
            t.description ? h('div', { class: 'meta' }, t.description) : null,
            h('div', { class: 'meta' }, total + ' cards · ' + known + ' known'),
            h('div', { class: 'bar' }, h('span', { style: 'width:' + (total ? (known / total) * 100 : 0) + '%' }))
          )
        )
      );
    }));

    const startBtn = h('button', { class: 'primary', onclick: () => start([...selected]) }, 'Study selected');
    function updateStartButton() { startBtn.disabled = selected.size === 0; }
    updateStartButton();

    const importInput = h('input', {
      type: 'file', accept: 'application/json', style: 'display:none',
      onchange: importProgress,
    });

    app.replaceChildren(
      h('h1', {}, 'Flashcards'),
      h('p', { class: 'muted' }, totalKnown + ' of ' + totalCards + ' cards marked known across ' + topics.length + ' topics.'),
      h('div', { class: 'row' },
        h('button', { onclick: () => { selected = new Set(topics.map((t) => t.id)); saveSelected(); renderHome(); } }, 'Select all'),
        h('button', { onclick: () => { selected = new Set(); saveSelected(); renderHome(); } }, 'Clear')
      ),
      list,
      h('div', { class: 'options' },
        h('label', {},
          h('input', { type: 'checkbox', checked: options.shuffle, onchange: (e) => { options.shuffle = e.target.checked; saveOptions(); } }),
          'Shuffle cards'),
        h('label', {},
          h('input', { type: 'checkbox', checked: options.onlyUnknown, onchange: (e) => { options.onlyUnknown = e.target.checked; saveOptions(); } }),
          'Skip cards I already know')
      ),
      h('div', { class: 'row' }, startBtn),
      h('h2', {}, 'Your progress'),
      h('p', { class: 'muted small' }, 'Progress is stored in this browser only. Export it to back it up or move it to another device.'),
      h('div', { class: 'row' },
        h('button', { onclick: exportProgress }, 'Export'),
        h('button', { onclick: () => importInput.click() }, 'Import'),
        h('button', { class: 'bad', onclick: resetProgress }, 'Reset'),
        importInput
      )
    );
  }

  // ---------- study ----------
  function start(topicIds, { cards = null } = {}) {
    let pool = cards;
    if (!pool) {
      pool = topics
        .filter((t) => topicIds.includes(t.id))
        .flatMap((t) => t.cards.map((c) => ({ ...c, topic: t.title })));
      if (options.onlyUnknown) pool = pool.filter((c) => progress[c.id] !== 'known');
    }
    if (pool.length === 0) {
      app.replaceChildren(
        h('h1', {}, 'Nothing to study'),
        h('p', { class: 'muted' }, 'Every card in the selected topics is marked known. Turn off "Skip cards I already know" or reset progress.'),
        h('button', { onclick: renderHome }, 'Back to topics')
      );
      mode = 'done';
      return;
    }
    deck = options.shuffle ? shuffle([...pool]) : [...pool];
    idx = 0; flipped = false; missed = []; gotIt = 0;
    renderStudy();
  }

  function renderStudy() {
    mode = 'study';
    const c = deck[idx];
    const card = h('button', {
      class: 'card' + (flipped ? ' flipped' : ''),
      onclick: flip,
      'aria-label': flipped ? 'Answer. Press to show question.' : 'Question. Press to show answer.',
    },
      h('span', { class: 'tag' }, flipped ? 'Answer' : 'Question'),
      h('div', { class: 'text' }, flipped ? c.back : c.front),
      h('span', { class: 'topic-name' }, c.topic)
    );

    app.replaceChildren(
      h('div', { class: 'row spread' },
        h('button', { onclick: renderHome }, '← Topics'),
        h('span', { class: 'muted' }, (idx + 1) + ' / ' + deck.length)
      ),
      h('div', { class: 'bar' }, h('span', { style: 'width:' + (idx / deck.length) * 100 + '%' })),
      card,
      h('div', { class: 'actions' },
        h('button', { class: 'bad', onclick: () => mark('review') }, 'Needs review (←)'),
        h('button', { onclick: flip }, 'Flip (space)'),
        h('button', { class: 'good', onclick: () => mark('known') }, 'Got it (→)')
      )
    );
    card.focus({ preventScroll: true });
  }

  function flip() {
    if (mode !== 'study') return;
    flipped = !flipped;
    renderStudy();
  }

  function mark(value) {
    if (mode !== 'study') return;
    const c = deck[idx];
    progress[c.id] = value;
    saveProgress();
    if (value === 'review') missed.push(c); else gotIt++;
    idx++;
    flipped = false;
    if (idx >= deck.length) renderDone(); else renderStudy();
  }

  function renderDone() {
    mode = 'done';
    app.replaceChildren(
      h('h1', {}, 'Round complete'),
      h('div', { class: 'summary' },
        h('div', {}, h('div', { class: 'num' }, gotIt), h('div', { class: 'muted' }, 'got it')),
        h('div', {}, h('div', { class: 'num' }, missed.length), h('div', { class: 'muted' }, 'need review'))
      ),
      h('div', { class: 'row' },
        h('button', { class: 'primary', disabled: missed.length === 0, onclick: () => start([], { cards: missed }) },
          'Review missed (' + missed.length + ')'),
        h('button', { onclick: renderHome }, 'Back to topics')
      )
    );
  }

  // ---------- progress export / import / reset ----------
  function exportProgress() {
    const blob = new Blob([JSON.stringify({ version: 1, progress }, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'flashcard-progress.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function importProgress(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const incoming = data && typeof data.progress === 'object' ? data.progress : null;
        if (!incoming) throw new Error('bad format');
        for (const [k, v] of Object.entries(incoming)) {
          if (v === 'known' || v === 'review') progress[k] = v;
        }
        saveProgress();
        renderHome();
      } catch (err) {
        alert('That file is not a valid progress export.');
      }
    };
    reader.readAsText(file);
  }

  function resetProgress() {
    if (!confirm('Clear all saved progress in this browser?')) return;
    progress = {};
    saveProgress();
    renderHome();
  }

  // ---------- keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (mode !== 'study' || e.metaKey || e.ctrlKey || e.altKey) return;
    // On a focused button, Space/Enter already trigger its own click, so don't double-handle.
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.target.closest && e.target.closest('button')) return;
      e.preventDefault();
      flip();
    }
    else if (e.key === 'ArrowRight') mark('known');
    else if (e.key === 'ArrowLeft') mark('review');
    else if (e.key === 'Escape') renderHome();
  });

  // ---------- boot ----------
  load().then(renderHome).catch((err) => {
    app.replaceChildren(
      h('h1', {}, 'Could not load cards'),
      h('p', { class: 'muted' }, String(err.message || err)),
      h('p', { class: 'muted small' }, 'If you opened index.html directly from disk, serve the folder instead: python3 -m http.server 8000')
    );
  });
})();
