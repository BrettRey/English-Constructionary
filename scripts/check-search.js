// node scripts/check-search.js /path/to/built/constructionary
const assert = require('node:assert/strict');
const path = require('node:path');
const { prepare, find } = require('../site/cx.js');
const index = require(path.resolve(process.argv[2], 'search.json'));
const cases = [
  ['V n by n', 'grasp-person-by-body-part'],
  ['N as to wh', 'noun-as-to-question'],
  ['subject auxiliary inversion', 'subject-auxiliary-inversion'],
  ['The gate needs painted', 'need-past-participle'],
  ['see you later', 'see-you-farewell'],
  ['so much so that', 'so-much-so-result'],
  ['for Pete’s sake', 'for-sake-appeal'],
  ['say what you will', 'say-what-you-will'],
  ['a/an', 'indefinite-article-realization'],
  ['a apple', 'indefinite-article-realization'],
  ['one hour and a half', 'mixed-measure-half'],
  ['an hour and a half', 'mixed-measure-half'],
  ['one and a half hours', 'mixed-measure-half'],
  ['up to my ears', 'up-to-body-part-involvement'],
  ['as well as', 'as-well-as-addition'],
  ['two doors down', 'doors-down-place'],
  ['and/or', 'and-or-inclusive'],
  ['if anything', 'if-anything-correction'],
  ['If I were you…', 'if-i-were-you-advice'],
  ['what’s with', 'whats-with'],
  ["what's with", 'whats-with'],
  ['if only', 'if-only-wish'],
  ['only if', 'only-if-restriction'],
  ['let alone', 'let-alone'],
  ['that surprised me', 'connective-which'],
  ['on earth', 'interrogative-emotive-modifier'],
  ['rarely, if ever', 'rarely-if-ever'],
  ['not that I know of', 'not-that-x-knows-of'],
  ['would you mind', 'would-you-mind-request'],
  ['more or less', 'more-or-less-approximation'],
  ['a bit of a', 'a-bit-of-a-assessment'],
  ['from time to time', 'from-time-to-time'],
  ['so to speak', 'so-to-speak-wording'],
  ['by no means', 'by-no-means'],
];
for (const edition of ['curious', 'teacher', 'linguist', 'child']) {
  const rows = prepare(index, edition);
  for (const gap of ['*', '...', '…']) {
    const hits = find(rows, 'an ' + gap + ' and a half');
    assert.ok(hits.some(hit => hit.r.id === 'mixed-measure-half-001' && /an hour and a half/i.test(hit.example)));
  }
  // Distinct senses can have identical reader titles.
  for (const { r } of rows) {
    const title = r.t[edition] || r.name;
    assert.ok(find(rows, title).slice(0, 3).some(hit => hit.r.id === r.id),
      edition + ' title missed ' + r.id);
  }
  if (edition === 'child') {
    assert.equal(find(rows, 'COBUILD').length, 0);
    continue;
  }
  assert.equal(find(rows, 'COBUILD').length, index.filter(r => r.cobuild?.length).length);
  const atPatterns = find(rows, 'ADJ at n').map(hit => hit.r.id);
  assert.ok(atPatterns.includes('good-at-skill-001'));
  assert.ok(atPatterns.includes('comparative-at-value-001'));
  const infinitivals = find(rows, 'ADJ to-inf').map(hit => hit.r.id);
  assert.deepEqual(infinitivals.slice(0, 2).sort(),
    ['emotion-adjective-infinitival-001', 'response-quick-to-001']);
  assert.ok(infinitivals.includes('find-it-adjective-infinitival-001'));
  const ofPatterns = find(rows, 'COBUILD V n of n').map(hit => hit.r.id);
  assert.ok(ofPatterns.includes('inform-person-of-content-001'));
  assert.ok(ofPatterns.includes('verdict-person-of-offence-001'));
  for (const [query, id] of cases) {
    const first = find(rows, query)[0]?.r.id;
    assert.equal(first, id + '-001', edition + ' / ' + query + ' gave ' + first);
  }
  assert.ok(find(rows, 'if').some(hit => hit.profile === 'if'));
  assert.ok(find(rows, 'a').length);
  assert.equal(find(rows, '!!!').length, 0);
  assert.equal(find(rows, 'lone').some(hit => hit.r.id === 'let-alone-001'), false);
}
const sample = prepare([{ id: 'test', name: 'sample', x: 'a tall tree | a very tall green tree | beside the house' }], 'curious');
assert.equal(find(sample, 'a … tall … tree').length, 1);
for (const q of ['tree … house', 'green … tree', 'tall … tall', 'all … tree', 'tree … tall']) {
  assert.equal(find(sample, q).length, 0, q);
}
const child = prepare(index, 'child');
assert.equal(child.length, index.filter(row => row.u.child).length);
assert.ok(child.every(row => row.r.u.child && !row.words.length));
assert.ok(find(child, 'the').every(hit => !hit.example || hit.r.childExamples.includes(hit.example)));
console.log('Search checks passed.');
