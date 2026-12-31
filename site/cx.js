// English Constructionary on brettreynolds.ca. MIT licence: see code-license.txt.
// Progressive enhancement only: every page works without this script.
// 1. Remembers the reader's edition and offers it back on the landing page.
// 2. Runs search over search.json on the edition landing pages.
(function () {
  // Match complete words. Keep examples separate so an apparent phrase cannot
  // be assembled from the tail of one example and the start of another.
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[’‘ʼ]/g, "'").replace(/\b(can)'t\b/g, 'cannot').replace(/\bwon't\b/g, 'will not')
      .replace(/n't\b/g, ' not').replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function prepare(index, edition) {
    const child = edition === 'child';
    const fields = (values) => [...new Set(values.filter(Boolean))].map(text => ({ text, value: norm(text) }));
    return index.filter(r => !child || r.u.child).map(r => {
      const uses = child ? [] : r.uses || [];
      const titles = fields([r.t?.[edition], r.t?.curious, child ? '' : r.name]);
      const examples = fields(child ? r.childExamples || [] : r.x.split(' | '));
      const labels = fields(uses.map(u => u[1]));
      const words = fields(uses.map(u => u[0]));
      const patterns = fields(child ? [] : (r.cobuild || []).map(p => 'COBUILD ' + p));
      // A whole frame (ADJ to-inf) outranks the same sequence inside a
      // longer frame (v it ADJ to-inf). Retain the longer matches too.
      for (const p of patterns) p.frames = p.text.split(/[,;/:]/).slice(1).map(norm);
      const context = fields(child ? [] : [r.s, r.p, r.id, r.f, r.definitions, ...uses.map(u => u[2])]);
      const tokens = new Set([...titles, ...examples, ...labels, ...words, ...context].flatMap(f => f.value.split(' ')));
      return { r, titles, examples, labels, words, context, patterns, tokens };
    });
  }
  // A gap stands for one or more words in one example. Keep sentence-final
  // ellipses in ordinary lookups, e.g. "If I were you…".
  function gapExample(examples, chunks) {
    for (const { text, value } of examples) {
      const line = ' ' + value + ' ';
      let start = 0;
      if (chunks.every(chunk => {
        const at = line.indexOf(' ' + chunk + ' ', start);
        if (at < 0) return false;
        start = at + chunk.length + 2;
        return true;
      })) return text;
    }
  }
  function find(rows, q) {
    const phrase = norm(q);
    if (!phrase) return [];
    const terms = [...new Set(phrase.split(' '))];
    const contains = f => (' ' + f.value + ' ').includes(' ' + phrase + ' ');
    const matches = [];
    const chunks = String(q).split(/…|\.{3,}|\*/).map(norm).filter(Boolean);
    if (chunks.length > 1) {
      for (const { r, examples, titles, tokens } of rows) {
        if (!terms.every(t => tokens.has(t))) continue;
        const literal = titles.some(t => t.value === phrase && /…|\.{3,}|\*/.test(t.text));
        const example = gapExample(examples, chunks);
        if (literal || example) matches.push({ r, example, score: literal ? 1 : 0 });
      }
      return matches.sort((a, b) => b.score - a.score ||
        (a.example || '').length - (b.example || '').length || a.r.name.localeCompare(b.r.name));
    }
    const sourceQuery = terms[0] === 'cobuild';
    const patternQuery = sourceQuery ? phrase.slice('cobuild'.length).trim() : phrase;
    const searchPatterns = sourceQuery || phrase.includes(' ');
    for (const row of rows) {
      const exact = searchPatterns && patternQuery && row.patterns.find(f => f.frames.includes(patternQuery));
      const pattern = exact || searchPatterns && row.patterns.find(f =>
        !patternQuery || (' ' + f.value + ' ').includes(' ' + patternQuery + ' '));
      if (!pattern && (sourceQuery || !terms.every(t => row.tokens.has(t)))) continue;
      const { r, titles, examples, labels, words, context } = row;
      const example = examples.find(contains);
      const profile = words.find(f => f.value === phrase);
      const score = (exact ? 95 : pattern ? 65 : 0) + (titles.some(f => f.value === phrase) ? 150 : 0)
        + (titles.some(contains) ? 80 : 0) + (example ? 45 : 0)
        + (profile ? 55 : 0) + (labels.some(contains) ? 30 : 0)
        + (context.some(contains) ? 12 : 0)
        + terms.filter(t => titles.some(f => f.value.split(' ').includes(t))).length * 3;
      matches.push({ r, score, pattern: pattern?.text, example: example?.text, profile: profile?.text });
    }
    return matches.sort((a, b) => b.score - a.score || a.r.name.localeCompare(b.r.name));
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { prepare, find };
    return;
  }

  const body = document.body;
  const base = body.dataset.base || '/constructionary/';
  const edition = body.dataset.edition || 'curious';
  const KEY = 'cx-edition';
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const write = (v) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } };

  document.querySelectorAll('.editions a[data-edition]').forEach((a) => {
    a.addEventListener('click', () => write(a.dataset.edition));
  });
  if (body.dataset.page === 'entry' || body.dataset.page === 'landing') {
    if (edition !== 'curious' || read()) write(edition);
  }

  // Landing page for curious readers: offer the edition chosen last time.
  const resume = document.querySelector('.resume');
  const saved = read();
  if (resume && saved && saved !== edition && body.dataset.page === 'landing') {
    const link = document.querySelector(`.editions a[data-edition="${saved}"]`);
    if (link) {
      resume.innerHTML = '';
      const a = document.createElement('a');
      a.href = link.getAttribute('href');
      a.textContent = `Continue in the ${link.textContent.trim()} edition →`;
      resume.appendChild(a);
      resume.hidden = false;
    }
  }

  // Search
  const form = document.querySelector('form.search');
  if (!form) return;
  const input = form.querySelector('input[type=search]');
  const topic = form.elements.topic;
  const status = document.getElementById('search-status');
  const results = document.getElementById('search-results');
  const more = document.getElementById('search-more');
  const word = document.getElementById('search-word');
  let loading;
  let revision = 0;
  function load() {
    if (!loading) loading = fetch(base + 'search.json')
      .then(res => {
        if (!res.ok) throw new Error('Search index unavailable');
        return res.json();
      })
      .then(data => prepare(data, edition))
      .catch(error => { loading = null; throw error; });
    return loading;
  }
  function append(parent, tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    parent.appendChild(el);
    return el;
  }
  function render(list, q) {
    const lemma = list.find(m => m.profile)?.profile;
    if (lemma) {
      word.hidden = false;
      append(word, 'a', 'Compare uses of “' + lemma + '” in the word list').href =
        base + 'linguist/words/#word-' + encodeURIComponent(lemma);
    }
    let shown = 0;
    function next() {
      const batch = list.slice(shown, shown + 20);
      for (const { r, example, pattern } of batch) {
        const li = append(results, 'li', '');
        const a = append(li, 'a', r.t?.[edition] || r.name);
        a.href = r.u[edition] || r.u.linguist;
        if (r.unreviewed) append(li, 'span', ' unreviewed', 'tag');
        if (!r.u[edition]) append(li, 'span', 'Available in the linguist edition.', 'sum');
        if (pattern) append(li, 'span', pattern, 'sum');
        if (example) append(li, 'span', example, 'sum');
        else if (edition !== 'child') append(li, 'span', edition === 'linguist' ? r.p : r.s || r.p, 'sum');
      }
      shown += batch.length;
      more.hidden = shown >= list.length;
      const scope = topic.value ? ' in ' + topic.selectedOptions[0].text.replace(/ \(\d+\)$/, '') : '';
      status.textContent = list.length
        ? 'Showing ' + shown + ' of ' + list.length + (q ? ' for “' + q + '”' : '') + scope + '.'
        : 'Nothing matches “' + q + '”' + scope + '. ' +
          (topic.value ? 'Try All topics.' : 'Try a shorter phrase or a single word.');
      if (shown > batch.length) results.children[shown - batch.length].querySelector('a').focus();
    }
    more.onclick = next;
    next();
  }
  async function run(q) {
    const current = ++revision;
    results.replaceChildren();
    word.replaceChildren();
    more.hidden = word.hidden = true;
    status.textContent = '';
    if (!q && !topic.value) return;
    status.textContent = 'Searching…';
    try {
      const index = await load();
      if (current !== revision) return;
      const rows = topic.value ? index.filter(row => row.r.topics?.includes(topic.value)) : index;
      render(q ? find(rows, q) : rows.slice().sort((a, b) =>
        (a.r.t[edition] || a.r.name).localeCompare(b.r.t[edition] || b.r.name)), q);
    } catch {
      if (current === revision) status.textContent = 'Search is unavailable. Try again or browse the lists below.';
    }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    const url = new URL(location.href);
    if (q) url.searchParams.set('q', q); else url.searchParams.delete('q');
    if (topic.value) url.searchParams.set('topic', topic.value); else url.searchParams.delete('topic');
    history.replaceState(null, '', url);
    run(q);
  });
  topic.addEventListener('change', () => form.requestSubmit());
  const params = new URL(location.href).searchParams;
  topic.value = params.get('topic') || '';
  if (!topic.value) topic.selectedIndex = 0;
  input.value = params.get('q') || '';
  if (input.value || topic.value) run(input.value);
})();
