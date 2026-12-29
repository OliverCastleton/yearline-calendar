/* Yearline data model: parsing, validation, serialisation. No DOM. Runs in the browser and in Node. */
(function (root) {
  'use strict';

  const FORMAT = 'yearline';
  const VERSION = 1;
  const PALETTE = ['#3b5bdb', '#e8590c', '#2b8a3e', '#9c36b5', '#c92a2a', '#0c8599', '#a87900', '#5f3dc4'];

  // Written into every exported file so that a person or an AI can edit it without other documentation.
  const INSTRUCTIONS = [
    'This is a Yearline linear calendar. Edit this JSON and import it back into the app.',
    'events[]: things on specific dates. Required: title, start (YYYY-MM-DD). end is the last day, inclusive; leave it out or set it equal to start for a single day.',
    'events[] optional: category (an id from categories[]), icon (one emoji), note (free text), id (keep existing ids; leave it out on new events).',
    'sometime[]: goals for a month with no fixed day. Required: title, month (YYYY-MM). Optional: category, note, done (true/false), id.',
    'categories[]: id (short, unique), name, color (#rrggbb).',
    'yearNotes: an object mapping a year to text, for example {"2027": "Theme: build"}.',
    'Return the whole file as valid JSON with no comments and no trailing commas.'
  ];

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const pad = (n) => String(n).padStart(2, '0');

  function isDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }
  const isMonth = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  const toDay = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / 86400000);
  const fromDay = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  const addDays = (s, n) => fromDay(toDay(s) + n);
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12

  const uid = (prefix) => prefix + '-' + Math.random().toString(36).slice(2, 9);
  const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || uid('cat');

  function empty() {
    return {
      title: 'My calendar',
      categories: [
        { id: 'work', name: 'Work', color: PALETTE[0] },
        { id: 'personal', name: 'Personal', color: PALETTE[1] },
        { id: 'health', name: 'Health', color: PALETTE[2] }
      ],
      events: [],
      sometime: [],
      yearNotes: {}
    };
  }

  /**
   * Turn untrusted parsed JSON into clean calendar data.
   * Any error means the caller must not use the data, so that nothing is dropped silently.
   * Unknown fields are kept as they are.
   * `known` are categories already in the calendar (used when merging), so references to them resolve.
   */
  function normalize(input, known = []) {
    const errors = [];
    const warnings = [];
    const fail = () => ({ data: null, errors, warnings });

    if (!isObject(input)) { errors.push('The file must contain a JSON object: { ... }.'); return fail(); }
    if (input.format !== undefined && input.format !== FORMAT) errors.push(`"format" is "${input.format}", expected "${FORMAT}".`);
    if (input.version !== undefined && input.version !== VERSION) errors.push(`"version" is ${JSON.stringify(input.version)}, this app reads version ${VERSION}.`);
    if (!['events', 'sometime', 'categories', 'yearNotes'].some((k) => k in input)) errors.push('No calendar content found (expected "events", "sometime", "categories" or "yearNotes").');

    const list = (key) => {
      if (input[key] === undefined || input[key] === null) return [];
      if (!Array.isArray(input[key])) { errors.push(`"${key}" must be a list: [ ... ].`); return []; }
      return input[key];
    };
    const text = (v) => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v));

    const categories = [];
    const catIds = new Set();
    list('categories').forEach((c, i) => {
      if (!isObject(c) || !text(c.name || c.id).trim()) { errors.push(`categories[${i}]: needs a "name".`); return; }
      const name = text(c.name || c.id).trim();
      const id = text(c.id).trim() || slug(name);
      if (catIds.has(id)) { errors.push(`categories[${i}]: the id "${id}" is used twice.`); return; }
      let color = c.color;
      if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) {
        if (color !== undefined) warnings.push(`Category "${name}": color ${JSON.stringify(color)} is not #rrggbb, picked another.`);
        color = PALETTE[categories.length % PALETTE.length];
      }
      catIds.add(id);
      categories.push({ ...c, id, name, color });
    });

    // Accept a category written as its id or its name; create it if it is new.
    const category = (value) => {
      const v = text(value).trim();
      if (!v) return '';
      if (catIds.has(v)) return v;
      const found = categories.find((c) => c.name.toLowerCase() === v.toLowerCase() || c.id.toLowerCase() === v.toLowerCase());
      if (found) return found.id;
      const match = known.find((c) => c.id.toLowerCase() === v.toLowerCase() || c.name.toLowerCase() === v.toLowerCase());
      if (match) {
        if (!catIds.has(match.id)) { categories.push({ ...match }); catIds.add(match.id); }
        return match.id;
      }
      categories.push({ id: v, name: v, color: PALETTE[(known.length + categories.length) % PALETTE.length] });
      catIds.add(v);
      warnings.push(`Added the missing category "${v}".`);
      return v;
    };

    const ids = new Set();
    const claim = (given, prefix, where) => {
      let id = text(given).trim();
      if (id && ids.has(id)) { warnings.push(`${where}: duplicate id "${id}", gave it a new one.`); id = ''; }
      if (!id) id = uid(prefix);
      ids.add(id);
      return id;
    };

    const events = [];
    list('events').forEach((e, i) => {
      const where = `events[${i}]` + (isObject(e) && e.title ? ` ("${e.title}")` : '');
      if (!isObject(e)) { errors.push(`${where}: must be an object.`); return; }
      const title = text(e.title).trim();
      const start = e.start === undefined ? e.date : e.start;
      const end = e.end === undefined || e.end === null || e.end === '' ? start : e.end;
      if (!title) errors.push(`${where}: needs a "title".`);
      if (!isDate(start)) { errors.push(`${where}: "start" must be a real date written YYYY-MM-DD, got ${JSON.stringify(start)}.`); return; }
      if (!isDate(end)) { errors.push(`${where}: "end" must be a real date written YYYY-MM-DD, got ${JSON.stringify(end)}.`); return; }
      if (end < start) { errors.push(`${where}: "end" (${end}) is before "start" (${start}).`); return; }
      const out = { ...e, id: claim(e.id, 'ev', where), title, start, end, category: category(e.category), icon: text(e.icon), note: text(e.note) };
      if (e.start === undefined) delete out.date;
      events.push(out);
    });

    const sometime = [];
    list('sometime').forEach((s, i) => {
      const where = `sometime[${i}]` + (isObject(s) && s.title ? ` ("${s.title}")` : '');
      if (!isObject(s)) { errors.push(`${where}: must be an object.`); return; }
      const title = text(s.title).trim();
      if (!title) errors.push(`${where}: needs a "title".`);
      if (!isMonth(s.month)) { errors.push(`${where}: "month" must be written YYYY-MM, got ${JSON.stringify(s.month)}.`); return; }
      sometime.push({ ...s, id: claim(s.id, 'st', where), title, month: s.month, category: category(s.category), note: text(s.note), done: s.done === true });
    });

    const yearNotes = {};
    if (input.yearNotes !== undefined && input.yearNotes !== null) {
      if (!isObject(input.yearNotes)) errors.push('"yearNotes" must be an object like {"2027": "text"}.');
      else for (const [year, note] of Object.entries(input.yearNotes)) {
        if (!/^\d{4}$/.test(year) || typeof note !== 'string') errors.push(`yearNotes["${year}"]: use a four digit year and a text value.`);
        else if (note) yearNotes[year] = note;
      }
    }

    if (errors.length) return fail();
    const data = { ...input, title: text(input.title).trim() || 'My calendar', categories, events, sometime, yearNotes };
    delete data.format; delete data.version; delete data._instructions;
    return { data, errors, warnings };
  }

  /** Parse text from a file or a chat reply (a surrounding ``` fence is tolerated). */
  function parse(source, known) {
    let s = String(source).replace(/^\uFEFF/, '').trim();
    const fence = s.match(/```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```/i);
    if (fence && !s.startsWith('{')) s = fence[1].trim();
    let json;
    try { json = JSON.parse(s); } catch (e) {
      return { data: null, errors: ['Not valid JSON: ' + e.message], warnings: [] };
    }
    return normalize(json, known);
  }

  function serialize(data) {
    const by = (...keys) => (a, b) => {
      for (const k of keys) { const c = String(a[k]).localeCompare(String(b[k])); if (c) return c; }
      return 0;
    };
    const clean = (o) => {
      const out = {};
      for (const [k, v] of Object.entries(o)) if (!((k === 'icon' || k === 'note' || k === 'category') && v === '')) out[k] = v;
      return out;
    };
    const { title, categories, events, sometime, yearNotes, ...extra } = data;
    return JSON.stringify({
      format: FORMAT,
      version: VERSION,
      _instructions: INSTRUCTIONS,
      title,
      ...extra,
      categories,
      events: [...events].sort(by('start', 'end', 'title')).map(clean),
      sometime: [...sometime].sort(by('month', 'title')).map(clean),
      yearNotes
    }, null, 2) + '\n';
  }

  /** Incoming items replace those with the same id, everything else is added. Nothing is deleted. */
  function merge(current, incoming) {
    const byId = (a, b) => {
      const map = new Map(a.map((x) => [x.id, x]));
      b.forEach((x) => map.set(x.id, x));
      return [...map.values()];
    };
    return {
      ...current,
      categories: byId(current.categories, incoming.categories),
      events: byId(current.events, incoming.events),
      sometime: byId(current.sometime, incoming.sometime),
      yearNotes: { ...current.yearNotes, ...incoming.yearNotes }
    };
  }

  const api = { FORMAT, VERSION, PALETTE, INSTRUCTIONS, empty, normalize, parse, serialize, merge, isDate, toDay, fromDay, addDays, daysInMonth, uid, slug, pad };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Model = api;
})(typeof window !== 'undefined' ? window : globalThis);
