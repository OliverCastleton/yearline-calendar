const test = require('node:test');
const assert = require('node:assert');
const M = require('./model.js');

const sample = () => M.normalize({
  categories: [{ id: 'work', name: 'Work', color: '#123456' }],
  events: [{ title: 'Trip', start: '2027-03-01', end: '2027-03-05', category: 'work', location: 'Rome' }],
  sometime: [{ title: 'Read', month: '2027-08' }],
  yearNotes: { 2027: 'Build' }
}).data;

test('export then import gives the same calendar, extra fields included', () => {
  const first = M.serialize(sample());
  const again = M.parse(first);
  assert.deepStrictEqual(again.errors, []);
  assert.strictEqual(M.serialize(again.data), first);
  assert.strictEqual(again.data.events[0].location, 'Rome');
});

test('a minimal AI-written event gets an id, an end and its category', () => {
  const r = M.parse('Sure!\n```json\n{"events":[{"title":"Demo","start":"2027-05-02","category":"Side quest"}]}\n```');
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.data.events[0].end, '2027-05-02');
  assert.ok(r.data.events[0].id);
  assert.strictEqual(r.data.categories[0].name, 'Side quest');
});

test('any bad item rejects the whole file and says which one', () => {
  const r = M.normalize({ events: [
    { title: 'ok', start: '2027-01-01' },
    { title: 'fake day', start: '2027-02-30' },
    { title: 'backwards', start: '2027-03-05', end: '2027-03-01' }
  ] });
  assert.strictEqual(r.data, null);
  assert.strictEqual(r.errors.length, 2);
  assert.match(r.errors[0], /events\[1\].*fake day/);
});

test('rejects files that are not calendars', () => {
  for (const text of ['', 'nope', '[]', '{}', '{"name":"x"}', '{"format":"other","events":[]}', '{"version":2,"events":[]}']) {
    assert.strictEqual(M.parse(text).data, null, text);
  }
});

test('unsafe colours are replaced', () => {
  const r = M.normalize({ categories: [{ name: 'x', color: 'url(http://a)' }] });
  assert.match(r.data.categories[0].color, /^#[0-9a-f]{6}$/);
});

test('merge updates by id and adds the rest', () => {
  const current = sample();
  const incoming = M.normalize({ events: [{ ...current.events[0], title: 'Trip 2' }, { title: 'New', start: '2027-04-01' }] }).data;
  const merged = M.merge(current, incoming);
  assert.deepStrictEqual(merged.events.map((e) => e.title), ['Trip 2', 'New']);
  assert.strictEqual(merged.sometime.length, 1);
});

test('merging events that name an existing category keeps that category', () => {
  const current = sample();
  const incoming = M.parse('{"events":[{"title":"A","start":"2027-04-01","category":"WORK"}]}', current.categories).data;
  const merged = M.merge(current, incoming);
  assert.deepStrictEqual(merged.categories, current.categories);
  assert.strictEqual(merged.events[1].category, 'work');
});

test('date arithmetic crosses months and leap days', () => {
  assert.strictEqual(M.addDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(M.addDays('2027-12-31', 1), '2028-01-01');
});
