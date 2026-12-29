(() => {
  const $ = (id) => document.getElementById(id);
  const num = (n, d = 0) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: d });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // Hover labels for dots and bars
  const tip = $('tip');
  document.addEventListener('pointerover', (e) => {
    const mark = e.target.closest?.('[data-tip]');
    tip.hidden = !mark;
    if (mark) tip.textContent = mark.dataset.tip;
  });
  document.addEventListener('pointermove', (e) => {
    if (tip.hidden) return;
    tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`;
    tip.style.top = `${e.clientY < 60 ? e.clientY + 18 : e.clientY - tip.offsetHeight - 12}px`;
  });

  // What-if slider
  const cut = $('cut');
  if (cut) {
    const part = Number(cut.dataset.part);
    const total = Number(cut.dataset.total);
    const show = (v) => {
      const unit = cut.dataset.unit;
      if (unit === 'bytes') {
        const i = Math.min(3, Math.max(0, Math.floor(Math.log2(Math.max(v, 1)) / 10)));
        return `${num(v / 2 ** (10 * i), 1)} ${['B', 'KiB', 'MiB', 'GiB'][i]}`;
      }
      if (unit === 'seconds') return v < 1 ? `${num(v * 1000, 1)} ms` : `${num(v, 2)} s`;
      return `${num(v, 1)} ${unit}`.trim();
    };
    const draw = () => {
      const share = Number(cut.value) / 100;
      $('cut-is').textContent = `${num(cut.value, 1)}%`;
      $('cut-saves').textContent = `${show(part * share)} saved`;
      $('cut-leaves').textContent = `The total would go from ${show(total)} to ${show(total - part * share)}.`;
    };
    cut.addEventListener('input', draw);
    draw();
  }

  // Open and close
  const all = $('open-all');
  all?.addEventListener('click', () => {
    const boxes = [...document.querySelectorAll('.tech')];
    const open = boxes.some((d) => !d.open);
    for (const d of boxes) d.open = open;
    all.textContent = open ? 'Hide technical detail' : 'Show all technical detail';
  });
  addEventListener('beforeprint', () => {
    for (const d of document.querySelectorAll('.tech')) d.open = true;
  });
  document.addEventListener('click', async (e) => {
    const more = e.target.closest('[data-more]');
    if (more) {
      more.previousElementSibling.classList.remove('cut');
      more.remove();
    }
    const copy = e.target.closest('[data-copy]');
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.nextElementSibling.textContent);
        copy.textContent = 'Copied';
      } catch {
        getSelection().selectAllChildren(copy.nextElementSibling);
        copy.textContent = 'Selected';
      }
      setTimeout(() => (copy.textContent = 'Copy'), 1600);
    }
  });

  // Searchable index
  if (!$('items')) return;
  const PAGE = 25;
  const HEAD = ['Function', 'Kind', 'What stands out', 'Called from'];
  let items = [];
  let found = [];
  let page = 0;
  let open = null;
  const cells = (vals) => vals.map((v, i) => `<td data-l="${HEAD[i]}">${v}</td>`).join('');
  const patterns = (u) => [...new Set(u.signals.map((s) => s[0]))];

  function detail(u) {
    const list = (title, rows) => (rows.length ? `<p><b>${title}</b></p><ul>${rows.join('')}</ul>` : '');
    const calls = [u.data && `${num(u.data)} data ${u.data === 1 ? 'call' : 'calls'}`, u.http && `${num(u.http)} ${u.http === 1 ? 'request' : 'requests'} to other services`].filter(Boolean);
    return `<tr class="more"><td colspan="4">${calls.length ? `<p>In this function: ${calls.join(', ')}.</p>` : ''}${list('Patterns to check', u.signals.map(([s, l]) => `<li>${esc(s)}, line ${l}</li>`))}${list(u.uses > u.refs.length ? `First ${u.refs.length} of ${num(u.uses)} callers` : 'Called from', u.refs.map(([f, l]) => `<li><code>${esc(f)}:${l}</code></li>`))}${u.uses ? '' : '<p>The scan found no direct caller. It may be called by name at runtime.</p>'}</td></tr>`;
  }
  function draw() {
    const pages = Math.max(1, Math.ceil(found.length / PAGE));
    page = Math.max(0, Math.min(page, pages - 1));
    const at = page * PAGE;
    $('index').innerHTML = `<thead><tr>${HEAD.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${found
      .slice(at, at + PAGE)
      .map((u, i) => {
        const on = open === u;
        const name = `<button type="button" class="link" data-at="${at + i}" aria-expanded="${on}">${esc(u.name)}</button><small class="path">${esc(u.file)}:${u.line}</small>`;
        return `<tr>${cells([name, esc(u.kind), patterns(u).map(esc).join('<br>') || 'Nothing flagged', u.uses ? `${num(u.uses)} ${u.uses === 1 ? 'place' : 'places'}` : 'None found'])}</tr>${on ? detail(u) : ''}`;
      })
      .join('')}</tbody>`;
    $('count').textContent = found.length ? `${num(at + 1)} to ${num(Math.min(at + PAGE, found.length))} of ${num(found.length)}` : 'No match. Try a shorter search or reset.';
    $('back').disabled = page === 0;
    $('next').disabled = page >= pages - 1;
    $('csv').disabled = !found.length;
  }
  function search() {
    const words = $('q').value.toLowerCase().split(/\s+/).filter(Boolean);
    const [pattern, kind, where] = ['pattern', 'kind', 'where'].map((id) => $(id).value);
    found = items.filter(
      (u) => (!where || (where === 'upkeep') === u.upkeep) && (!kind || u.kind === kind) && (!pattern || u.signals.some((s) => s[0] === pattern)) && words.every((w) => u.text.includes(w)),
    );
    page = 0;
    draw();
  }
  $('index').addEventListener('click', (e) => {
    const b = e.target.closest('[data-at]');
    if (!b) return;
    const at = b.dataset.at;
    open = open === found[at] ? null : found[at];
    draw();
    $('index').querySelector(`[data-at="${at}"]`).focus();
  });
  $('q').addEventListener('input', search);
  for (const id of ['pattern', 'kind', 'where']) $(id).addEventListener('change', search);
  $('reset').addEventListener('click', () => {
    $('q').value = $('pattern').value = $('kind').value = '';
    $('where').value = 'product';
    open = null;
    search();
  });
  $('back').addEventListener('click', () => (page--, draw()));
  $('next').addEventListener('click', () => (page++, draw()));
  $('csv').addEventListener('click', () => {
    const rows = [['function', 'kind', 'file', 'line', 'patterns', 'callers'], ...found.map((u) => [u.name, u.kind, u.file, u.line, u.signals.map((s) => s.join(' ')).join('; '), u.uses])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'functions.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  const load = async () => {
    const raw = Uint8Array.from(atob($('items').textContent), (c) => c.charCodeAt(0));
    const rows = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    items = rows.map(([name, kind, file, line, signals, uses, refs, upkeep, data, http]) => ({ name, kind, file, line, signals, uses, refs, upkeep: Boolean(upkeep), data, http, text: `${name} ${file}`.toLowerCase() }));
    const options = (id, values) => $(id).insertAdjacentHTML('beforeend', [...new Set(values)].sort().map((v) => `<option>${esc(v)}</option>`).join(''));
    options('pattern', items.flatMap(patterns));
    options('kind', items.map((u) => u.kind));
    search();
  };
  window.fastaReady = load().catch(() => {
    $('count').textContent = 'This browser could not open the list. Try a current version of Chrome, Safari or Firefox.';
  });
})();
