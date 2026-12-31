// Public links only. The section citations and suggested claim matches have
// different provenance. Neither is a claim that the linked analysis is correct.
const book = require('../data/connections/book.json');
const claims = require('../data/connections/commentary.json');
const origin = 'https://brettreynolds.ca';
const connections = new Map();
const seen = new Set();
function add(id, link) {
  const key = id + '|' + link.target;
  if (seen.has(key)) throw Error('Duplicate link ' + key);
  seen.add(key);
  if (!connections.has(id)) connections.set(id, []);
  connections.get(id).push(link);
}
for (const { id, section, chapter, target } of book) {
  if (!/^[a-z0-9-]+\.html#[a-zA-Z0-9._-]+$/.test(target) || !chapter.startsWith('Chapter ') || !section)
    throw Error('Invalid section for ' + id + ' ' + target);
  add(id, { target: 'eid:' + target, kind: 'book-section', relation: 'cited-in',
    label: chapter + ' · ' + section, url: origin + '/english-in-detail/' + target });
}
for (const { id, claim, label, reviewed } of claims) {
  if (!/^CG-\d{4,}$/.test(claim) || typeof reviewed !== 'boolean' || !label)
    throw Error('Invalid claim for ' + id);
  add(id, { target: claim, kind: 'commentary', relation: 'possibly-discussed-in',
    label, reviewed, url: origin + '/cgel-commentary/' + claim + '/' });
}
module.exports = connections;
