// node scripts/check-connections.js BUILT_DICTIONARY [PUBLIC_WEBSITE_ROOT]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(process.argv[2], file), 'utf8');
const graph = JSON.parse(read('api/graph.json'));
const records = read('api/constructions.jsonl').trim().split('\n').map(line => JSON.parse(line));
const links = JSON.parse(read('api/connections.json'));
const ids = new Set(records.map(r => r.id));
assert.equal(ids.size, records.length);
assert.deepEqual(new Set(graph.nodes.filter(n => n.kind === 'construction').map(n => n.id)), ids);
assert.deepEqual(graph, require('./export-graph'));
assert.deepEqual(links, Object.fromEntries(require('./connections')));
const home = read('linguist/connections/index.html');
const site = process.argv[3];
const claims = site && new Map(fs.readFileSync(path.join(site, 'cgel-commentary/entries.jsonl'), 'utf8')
  .trim().split('\n').map(line => { const row = JSON.parse(line); return [row.id, row]; }));
let count = 0;
for (const r of records) {
  assert.deepEqual(r.connections, links[r.id] || []);
  for (const link of r.connections) {
    count++;
    const url = new URL(link.url);
    assert.equal(url.origin, 'https://brettreynolds.ca');
    assert.ok(home.includes(link.url) && home.includes('/linguist/' + r.id + '/'));
    assert.ok(read('linguist/' + r.id + '/index.html').includes(link.url));
    assert.ok(read('api/' + r.id + '.md').includes(link.url));
    assert.ok(graph.edges.some(e => e.from === r.id && e.to === link.target && e.type === link.relation));
    if (!site) continue;
    if (link.kind === 'commentary') {
      assert.ok(claims.has(link.target), 'Inactive claim ' + link.target);
      // The commentary marks unchecked entries explicitly and omits reviewed by default.
      assert.equal(claims.get(link.target).reviewed ?? true, link.reviewed, link.target);
      assert.ok(fs.existsSync(path.join(site, url.pathname, 'index.html')));
    } else {
      const chapter = fs.readFileSync(path.join(site, url.pathname), 'utf8');
      assert.ok(chapter.includes('id="' + url.hash.slice(1) + '"'), link.url);
      assert.ok(chapter.includes('/constructionary/linguist/' + r.id + '/'), r.id);
    }
  }
}
console.log(ids.size, 'constructions,', count, 'book and commentary links verified.');
