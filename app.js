(function () {
  'use strict';
  const M = window.Model;
  const STORE = 'yearline.data';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const GREY = '#868e96';
  const LANE = 21;      // px per event lane
  const TOP = 30;       // px reserved for day numbers
  const $ = (id) => document.getElementById(id);

  const prefs = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem('yearline.' + key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem('yearline.' + key, JSON.stringify(value)); } catch { /* storage unavailable */ } }
  };

  const now = new Date();
  const today = `${now.getFullYear()}-${M.pad(now.getMonth() + 1)}-${M.pad(now.getDate())}`;
  let year = prefs.get('year', now.getFullYear());
  const hidden = new Set(prefs.get('hidden', []));
  let data = M.empty();
  const past = [];
  const future = [];

  // ---------- storage and history ----------

  function load() {
    let saved;
    try { saved = localStorage.getItem(STORE); } catch { return banner('This browser blocks local storage. Export your work before closing the tab.'); }
    if (!saved) return;
    const result = M.parse(saved);
    if (result.data) { data = result.data; return; }
    try { localStorage.setItem(STORE + '.backup', saved); } catch { /* nothing else to try */ }
    banner('The saved calendar could not be read. A copy is kept in localStorage under "yearline.data.backup".');
  }

  function persist() {
    try { localStorage.setItem(STORE, M.serialize(data)); }
    catch { banner('Could not save in the browser. Use Export JSON to keep your work.'); }
  }

  /** Every change to the calendar goes through here so it can be undone and saved. */
  function change(mutate, { write = true } = {}) {
    const before = JSON.stringify(data);
    mutate();
    if (JSON.stringify(data) === before) return;
    past.push(before);
    if (past.length > 100) past.shift();
    future.length = 0;
    persist();
    render();
    if (write) link.write();
  }

  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(data));
    data = JSON.parse(from.pop());
    persist();
    render();
    link.write();
  }

  // ---------- rendering ----------

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const catOf = (id) => data.categories.find((c) => c.id === id);
  const colorOf = (id) => (catOf(id) || {}).color || GREY;
  const visible = (item) => !hidden.has(item.category);
  const ctx = document.createElement('canvas').getContext('2d');

  function render() {
    $('thisYear').textContent = year;
    $('undo').disabled = !past.length;
    $('redo').disabled = !future.length;
    document.title = `${data.title} ${year} · Yearline`;
    $('hint').hidden = data.events.length > 0 || data.sometime.length > 0;
    const note = data.yearNotes[year];
    $('noteLine').hidden = !note;
    $('noteLine').textContent = note || '';
    renderCategories();

    const calendar = $('calendar');
    calendar.replaceChildren();
    for (let month = 1; month <= 12; month++) {
      const row = el('section', 'month');
      const days = el('div', 'days');
      days.dataset.month = month;
      row.append(el('div', 'label', MONTHS[month - 1]), days, sometimeColumn(month));
      calendar.append(row);

      const length = M.daysInMonth(year, month);
      for (let d = 1; d <= 31; d++) {
        const cell = el('div', 'day');
        cell.style.gridColumn = d;
        if (d > length) cell.classList.add('none');
        else {
          const date = `${year}-${M.pad(month)}-${M.pad(d)}`;
          const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
          cell.dataset.date = date;
          cell.append(String(d), el('span', 'weekday', 'SMTWTFS'[weekday]));
          if (weekday === 0 || weekday === 6) cell.classList.add('weekend');
          if (date === today) cell.classList.add('today');
        }
        days.append(cell);
      }
    }
    calendar.querySelectorAll('.days').forEach(placeEvents);
  }

  function placeEvents(days) {
    const month = Number(days.dataset.month);
    const first = `${year}-${M.pad(month)}-01`;
    const last = `${year}-${M.pad(month)}-${M.pad(M.daysInMonth(year, month))}`;
    const dayWidth = days.clientWidth / 31;
    ctx.font = '600 12px system-ui, "Segoe UI", sans-serif';
    const lanes = []; // each lane: list of [left, right] pixel intervals

    data.events
      .filter((e) => visible(e) && e.start <= last && e.end >= first)
      .sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))
      .forEach((event) => {
        const from = event.start < first ? 1 : Number(event.start.slice(8));
        const to = event.end > last ? Number(last.slice(8)) : Number(event.end.slice(8));
        const range = event.start !== event.end;
        const textWidth = ctx.measureText(event.title).width + 30;
        let left = (from - 1) * dayWidth;
        let width = (to - from + 1) * dayWidth;
        let flip = false;
        const needed = Math.min(textWidth + (range ? 30 : 0), 260);
        const short = width < needed;
        if (short) {
          width = needed;
          if (left + width > days.clientWidth) { flip = true; left = Math.max(0, to * dayWidth - width); }
        }
        let lane = lanes.findIndex((taken) => taken.every(([a, b]) => left >= b || left + width <= a));
        if (lane < 0) lane = lanes.push([]) - 1;
        lanes[lane].push([left, left + width]);

        const node = el('div', 'event' + (range ? ' range' : '') + (flip ? ' flip' : ''));
        node.dataset.id = event.id;
        node.tabIndex = 0;
        node.setAttribute('role', 'button');
        node.title = [event.title, range ? `${event.start} → ${event.end}` : event.start, (catOf(event.category) || {}).name, event.note].filter(Boolean).join('\n');
        node.style.setProperty('--c', colorOf(event.category));
        node.style.left = (left / days.clientWidth) * 100 + '%';
        node.style.width = (width / days.clientWidth) * 100 + '%';
        node.style.top = TOP + lane * LANE + 'px';
        node.append(el('span', 'mark' + (event.icon ? ' icon' : ''), event.icon), el('span', 'name', event.title));
        if (range) {
          // Where the real dates sit inside the node, which is wider than them when the title is long.
          const barLeft = (((from - 1) * dayWidth - left) / width) * 100;
          const barRight = ((to * dayWidth - left) / width) * 100;
          if (short) {
            const bar = el('span', 'bar');
            bar.style.left = barLeft + '%';
            bar.style.width = barRight - barLeft + '%';
            node.append(bar);
          } else {
            node.append(el('span', 'rule'));
            if (event.end <= last) node.append(el('span', 'end'));
          }
          if (event.start >= first) {
            const handle = el('span', 'handle start');
            handle.style.left = barLeft + '%';
            node.append(handle);
          }
          if (event.end <= last) {
            const handle = el('span', 'handle stop');
            handle.style.left = `calc(${barRight}% - 8px)`;
            node.append(handle);
          }
        }
        days.append(node);
      });
    const minHeight = document.body.classList.contains('printing') ? 46 : 56;
    days.style.height = Math.max(minHeight, TOP + lanes.length * LANE + 4) + 'px';
  }

  function sometimeColumn(month) {
    const key = `${year}-${M.pad(month)}`;
    const column = el('div', 'sometime');
    column.dataset.month = key;
    data.sometime.filter((s) => s.month === key && visible(s)).forEach((s) => {
      const button = el('button', 'item' + (s.done ? ' done' : ''), s.title);
      button.dataset.id = s.id;
      button.title = s.note ? `${s.title}\n${s.note}` : s.title;
      button.style.setProperty('--c', colorOf(s.category));
      column.append(button);
    });
    const add = el('button', 'add', '+ Sometime');
    add.setAttribute('aria-label', `Add a goal for ${MONTHS[month - 1]}`);
    add.onclick = () => openEditor('sometime', { month: key });
    column.append(add);
    return column;
  }

  function renderCategories() {
    const nav = $('categories');
    nav.replaceChildren();
    data.categories.forEach((c) => {
      const group = el('span', 'cat');
      const toggle = el('button');
      toggle.style.setProperty('--c', c.color);
      toggle.setAttribute('aria-pressed', String(!hidden.has(c.id)));
      toggle.title = 'Show or hide';
      toggle.append(el('span', 'dot'), c.name);
      toggle.onclick = () => {
        hidden.has(c.id) ? hidden.delete(c.id) : hidden.add(c.id);
        prefs.set('hidden', [...hidden]);
        render();
      };
      const edit = el('button', '', '✎');
      edit.setAttribute('aria-label', 'Edit ' + c.name);
      edit.onclick = () => openCategory(c);
      group.append(toggle, edit);
      nav.append(group);
    });
    const add = el('button', 'addcat', '+ Category');
    add.onclick = () => openCategory(null);
    nav.append(add);
  }

  // ---------- editors ----------

  let editing = null; // { kind: 'events' | 'sometime', id }

  function openEditor(kind, values) {
    const existing = values.id ? values : null;
    editing = { kind, id: values.id || null };
    const isEvent = kind === 'events';
    $('editorHeading').textContent = `${existing ? 'Edit' : 'New'} ${isEvent ? 'event' : 'sometime goal'}`;
    $('dateFields').hidden = $('iconField').hidden = !isEvent;
    $('monthField').hidden = $('doneField').hidden = isEvent;
    $('fStart').required = $('fEnd').required = isEvent;
    $('fMonth').required = !isEvent;
    $('fTitle').value = values.title || '';
    $('fStart').value = values.start || '';
    $('fEnd').value = values.end || values.start || '';
    $('fMonth').value = values.month || '';
    $('fIcon').value = values.icon || '';
    $('fNote').value = values.note || '';
    $('fDone').checked = values.done === true;
    const select = $('fCategory');
    select.replaceChildren(new Option('None', ''), ...data.categories.map((c) => new Option(c.name, c.id)));
    select.value = values.category ?? (data.categories.find((c) => !hidden.has(c.id)) || {}).id ?? '';
    $('fDelete').hidden = $('fDuplicate').hidden = $('fConvert').hidden = !existing;
    $('fConvert').textContent = isEvent ? 'Move to Sometime' : 'Give it a date';
    $('editor').showModal();
    $('fTitle').select();
  }

  function formValues() {
    const common = { title: $('fTitle').value.trim(), category: $('fCategory').value, note: $('fNote').value };
    if (editing.kind === 'sometime') return { ...common, month: $('fMonth').value, done: $('fDone').checked };
    let start = $('fStart').value;
    let end = $('fEnd').value || start;
    if (end < start) [start, end] = [end, start];
    return { ...common, start, end, icon: $('fIcon').value.trim() };
  }

  function formIsValid() {
    if (!$('editorForm').reportValidity()) return false;
    if ($('fTitle').value.trim()) return true;
    $('fTitle').value = '';
    $('editorForm').reportValidity();
    return false;
  }

  $('editorForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!formIsValid()) return;
    const values = formValues();
    const { kind, id } = editing;
    const scheduled = pendingSometime;
    pendingSometime = null;
    $('editor').close();
    change(() => {
      if (scheduled) data.sometime = data.sometime.filter((s) => s.id !== scheduled);
      const item = data[kind].find((x) => x.id === id);
      if (item) Object.assign(item, values);
      else data[kind].push({ id: M.uid(kind === 'events' ? 'ev' : 'st'), ...values });
    });
    if (values.start && !values.start.startsWith(year + '-')) toast(`Saved in ${values.start.slice(0, 4)}.`);
  });

  $('fDelete').onclick = () => {
    const { kind, id } = editing;
    $('editor').close();
    change(() => { data[kind] = data[kind].filter((x) => x.id !== id); });
    toast('Deleted. Ctrl+Z brings it back.');
  };

  $('fDuplicate').onclick = () => {
    if (!formIsValid()) return;
    const { kind, id } = editing;
    const values = formValues();
    $('editor').close();
    change(() => data[kind].push({ ...data[kind].find((x) => x.id === id), ...values, id: M.uid(kind === 'events' ? 'ev' : 'st') }));
  };

  $('fConvert').onclick = () => {
    const { kind, id } = editing;
    const source = data[kind].find((x) => x.id === id);
    if (!source || !formIsValid()) return;
    const values = formValues();
    $('editor').close();
    if (kind === 'events') {
      change(() => {
        data.events = data.events.filter((x) => x.id !== id);
        data.sometime.push({ id, title: values.title, month: values.start.slice(0, 7), category: values.category, note: values.note, done: false });
      });
    } else {
      // Nothing changes until the dated event is saved.
      openEditor('events', { title: values.title, category: values.category, note: values.note, start: values.month + '-01' });
      pendingSometime = id;
    }
  };
  let pendingSometime = null;
  $('editor').addEventListener('close', () => setTimeout(() => { if (!$('editor').open) pendingSometime = null; }));

  let editingCategory = null;
  function openCategory(category) {
    editingCategory = category && category.id;
    $('catHeading').textContent = category ? 'Edit category' : 'New category';
    $('cName').value = category ? category.name : '';
    $('cColor').value = category ? category.color : M.PALETTE[data.categories.length % M.PALETTE.length];
    $('cDelete').hidden = !category;
    $('catEditor').showModal();
    $('cName').select();
  }

  $('catForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('cName').value.trim();
    if (!name) return;
    const color = $('cColor').value;
    $('catEditor').close();
    change(() => {
      const existing = catOf(editingCategory);
      if (existing) return Object.assign(existing, { name, color });
      let id = M.slug(name);
      while (catOf(id)) id += '-2';
      data.categories.push({ id, name, color });
    });
  });

  $('cDelete').onclick = () => {
    const id = editingCategory;
    $('catEditor').close();
    change(() => {
      data.categories = data.categories.filter((c) => c.id !== id);
      [...data.events, ...data.sometime].forEach((x) => { if (x.category === id) x.category = ''; });
    });
    toast('Category deleted; its items are now uncategorised.');
  };

  $('yearNote').onclick = () => {
    $('noteHeading').textContent = `Note for ${year}`;
    $('nText').value = data.yearNotes[year] || '';
    $('noteEditor').showModal();
  };
  $('noteForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('nText').value.trim();
    $('noteEditor').close();
    change(() => { if (text) data.yearNotes[year] = text; else delete data.yearNotes[year]; });
  });

  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });

  // ---------- pointer: create, move, resize ----------

  /** The date under a screen point. Between or past the cells, the x position is clamped into the month. */
  function dateAt(x, y) {
    for (const days of document.querySelectorAll('.days')) {
      const box = days.getBoundingClientRect();
      if (y < box.top || y >= box.bottom) continue;
      const month = Number(days.dataset.month);
      const day = Math.floor(((x - box.left) / box.width) * 31) + 1;
      return `${year}-${M.pad(month)}-${M.pad(Math.min(Math.max(day, 1), M.daysInMonth(year, month)))}`;
    }
    return null;
  }

  function highlight(start, end) {
    document.querySelectorAll('.day[data-date]').forEach((c) => c.classList.toggle('selected', !!start && c.dataset.date >= start && c.dataset.date <= end));
  }

  let drag = null;

  $('calendar').addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const eventNode = e.target.closest('.event');
    const goal = e.target.closest('.sometime .item');
    const at = dateAt(e.clientX, e.clientY);
    if (eventNode) {
      const event = data.events.find((x) => x.id === eventNode.dataset.id);
      const mode = e.target.classList.contains('start') ? 'start' : e.target.classList.contains('stop') ? 'end' : 'move';
      drag = { mode, event, from: at };
    } else if (goal) {
      drag = { mode: 'schedule', goal: data.sometime.find((s) => s.id === goal.dataset.id), from: null };
    } else if (e.target.closest('.days') && e.target.closest('.day[data-date]')) {
      // Touch drags scroll the page, so touch only creates single days.
      drag = { mode: 'create', from: at, touch: e.pointerType === 'touch' };
    } else return;
    Object.assign(drag, { x: e.clientX, y: e.clientY, to: at, moved: false });
  });

  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    drag.moved = true;
    $('calendar').classList.add('dragging');
    drag.to = dateAt(e.clientX, e.clientY);
    const range = drag.to && dragResult();
    highlight(range && range.start, range && range.end);
  });

  /** The start and end the current drag would produce. */
  function dragResult() {
    const { mode, event, from, to } = drag;
    if (mode === 'create') return from <= to ? { start: from, end: to } : { start: to, end: from };
    if (mode === 'schedule') return { start: to, end: to };
    if (mode === 'start') return { start: to < event.end ? to : event.end, end: event.end };
    if (mode === 'end') return { start: event.start, end: to > event.start ? to : event.start };
    const shift = M.toDay(to) - M.toDay(from);
    return { start: M.addDays(event.start, shift), end: M.addDays(event.end, shift) };
  }

  let suppressClick = false;
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag;
    const range = d.moved && d.to ? dragResult() : null;
    drag = null;
    $('calendar').classList.remove('dragging');
    highlight();
    if (d.moved) { suppressClick = true; setTimeout(() => { suppressClick = false; }); }

    if (d.mode === 'create') {
      if (d.touch && d.moved) return;
      if (!d.moved) openEditor('events', { start: d.from });
      else if (range) openEditor('events', range);
    } else if (d.mode === 'schedule') {
      if (!d.moved) openEditor('sometime', d.goal);
      else if (range) change(() => {
        data.sometime = data.sometime.filter((s) => s.id !== d.goal.id);
        data.events.push({ id: d.goal.id, title: d.goal.title, ...range, category: d.goal.category, icon: '', note: d.goal.note });
      });
    } else if (!d.moved) {
      openEditor('events', d.event);
    } else if (range) {
      change(() => Object.assign(data.events.find((x) => x.id === d.event.id), range));
    }
  });
  window.addEventListener('pointercancel', () => { drag = null; $('calendar').classList.remove('dragging'); highlight(); });

  $('calendar').addEventListener('keydown', (e) => {
    const node = e.target.closest('.event');
    if (node && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openEditor('events', data.events.find((x) => x.id === node.dataset.id));
    }
  });
  // Keyboard activation of a goal button arrives as a click with detail 0.
  $('calendar').addEventListener('click', (e) => {
    const goal = e.target.closest('.sometime .item');
    if (goal && e.detail === 0 && !suppressClick) openEditor('sometime', data.sometime.find((s) => s.id === goal.dataset.id));
  });

  // ---------- import and export ----------

  function download(name, text) {
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  $('exportBtn').onclick = () => download(`yearline-${today}.json`, M.serialize(data));

  $('copyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(M.serialize(data));
      toast('Copied. Paste it into an AI chat, ask for changes, then Import the reply.');
    } catch {
      toast('Clipboard is blocked here. Use Export JSON instead.');
    }
  };

  function report(errors, warnings = []) {
    $('iReport').replaceChildren(...errors.map((m) => el('li', 'error', m)), ...warnings.map((m) => el('li', '', m)));
  }

  $('importBtn').onclick = () => {
    $('iText').value = '';
    $('iFile').value = '';
    report([]);
    $('importer').showModal();
  };

  $('iFile').onchange = async () => {
    const file = $('iFile').files[0];
    if (!file) return;
    $('iText').value = await file.text();
    const result = M.parse($('iText').value);
    report(result.errors, result.data ? [`Ready: ${result.data.events.length} events, ${result.data.sometime.length} sometime goals.`, ...result.warnings] : []);
  };

  function runImport(mode) {
    const result = M.parse($('iText').value, mode === 'merge' ? data.categories : []);
    if (!result.data) return report(result.errors);
    $('importer').close();
    change(() => { data = mode === 'merge' ? M.merge(data, result.data) : result.data; });
    const first = result.data.events.map((e) => e.start.slice(0, 4)).sort();
    if (first.length && !first.includes(String(year))) setYear(Number(first[0]));
    toast(`Imported ${result.data.events.length} events and ${result.data.sometime.length} goals. Ctrl+Z undoes it.` + (result.warnings.length ? ' ' + result.warnings.join(' ') : ''));
  }
  $('iMerge').onclick = () => runImport('merge');
  $('iReplace').onclick = () => runImport('replace');

  // ---------- linked file (Chrome and Edge) ----------

  const link = {
    handle: null, stamp: 0, text: '', broken: false, queue: Promise.resolve(),

    // All file access is queued so a poll never runs in the middle of a write.
    run(task) {
      this.queue = this.queue.then(task).catch((e) => this.drop(`Lost the linked file (${e.message}). Link it again.`));
      return this.queue;
    },
    write() {
      if (!this.handle) return;
      this.run(async () => {
        if (!this.handle) return;
        // The file changed under us (an AI or an editor saved it): take that version. Ours stays in Undo.
        if ((await this.handle.getFile()).lastModified !== this.stamp && await this.read()) return;
        if (this.broken) return toast('The linked file has errors, so it was not overwritten.');
        const text = M.serialize(data);
        const writer = await this.handle.createWritable();
        await writer.write(text);
        await writer.close();
        this.text = text;
        this.stamp = (await this.handle.getFile()).lastModified;
      });
    },
    async read() {
      const file = await this.handle.getFile();
      const text = await file.text();
      this.stamp = file.lastModified;
      if (text === this.text) return false;
      this.text = text;
      const result = M.parse(text);
      this.broken = !result.data;
      if (this.broken) {
        banner(`${file.name} was not loaded. Fix it, and it reloads by itself:\n${result.errors.slice(0, 8).join('\n')}`);
        return true;
      }
      banner('');
      document.querySelectorAll('dialog[open]').forEach((d) => d.close());
      change(() => { data = result.data; }, { write: false });
      toast(`Loaded changes from ${file.name}.`);
      return true;
    },
    poll() {
      if (!this.handle || drag) return;
      this.run(async () => {
        if (this.handle && (await this.handle.getFile()).lastModified !== this.stamp) await this.read();
      });
    },
    // An existing file must come from the open picker: the save picker empties whatever it is given.
    async attach(isNew) {
      const types = [{ description: 'JSON', accept: { 'application/json': ['.json'] } }];
      let handle;
      try {
        if (isNew) handle = await window.showSaveFilePicker({ suggestedName: 'calendar.json', types });
        else {
          [handle] = await window.showOpenFilePicker({ types, mode: 'readwrite' });
          if (await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') return toast('Write access was not granted, so the file is not linked.');
        }
      } catch (e) {
        if (e.name !== 'AbortError') toast('Could not link the file: ' + e.message);
        return;
      }
      await this.run(async () => {
        const file = await handle.getFile();
        Object.assign(this, { handle, stamp: file.lastModified, text: '', broken: false });
        banner('');
        if (file.size) await this.read();
      });
      if (!this.handle) return;
      if (!(await handle.getFile()).size) this.write();
      $('linkBtn').textContent = `Linked: ${handle.name} ✕`;
      $('linkBtn').classList.add('linked');
    },
    drop(message) {
      this.handle = null;
      $('linkBtn').textContent = 'Link file';
      $('linkBtn').classList.remove('linked');
      banner(message || '');
    }
  };

  $('linkBtn').onclick = () => {
    if (link.handle) return link.drop();
    if (!window.showOpenFilePicker) return toast('Linking a file needs Chrome or Edge. Import and Export work everywhere.');
    $('linker').showModal();
  };
  $('lOpen').onclick = () => { $('linker').close(); link.attach(false); };
  $('lNew').onclick = () => { $('linker').close(); link.attach(true); };
  setInterval(() => link.poll(), 1500);

  // ---------- the rest ----------

  function banner(message) {
    $('banner').textContent = message;
    $('banner').hidden = !message;
  }

  let toastTimer;
  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000);
  }

  function setYear(value) {
    year = Math.min(Math.max(value, 1900), 2200);
    prefs.set('year', year);
    render();
  }

  $('prevYear').onclick = () => setYear(year - 1);
  $('nextYear').onclick = () => setYear(year + 1);
  $('thisYear').onclick = () => setYear(now.getFullYear());
  $('newEvent').onclick = () => openEditor('events', { start: today.startsWith(year + '-') ? today : `${year}-01-01` });
  $('undo').onclick = () => step(past, future);
  $('redo').onclick = () => step(future, past);
  $('printBtn').onclick = () => window.print();
  $('exampleBtn').onclick = () => change(() => { data = M.normalize(window.exampleCalendar(year)).data; });

  const theme = prefs.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  $('themeBtn').onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    prefs.set('theme', next);
  };

  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (key === 'z') { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); }
    else if (key === 'y') { e.preventDefault(); step(future, past); }
  });

  // Another tab saved: show its version instead of overwriting it later.
  window.addEventListener('storage', (e) => {
    if (e.key !== STORE || !e.newValue) return;
    const result = M.parse(e.newValue);
    if (result.data) { data = result.data; past.length = future.length = 0; render(); }
  });

  let resizeTimer;
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 100); });
  // Lay out at paper width before printing, so titles are spaced for the page rather than the screen.
  const printLayout = (on) => { document.body.classList.toggle('printing', on); render(); };
  window.addEventListener('beforeprint', () => printLayout(true));
  window.addEventListener('afterprint', () => printLayout(false));

  load();
  render();
})();
