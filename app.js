// Pantallas de la app. Los cálculos están en proyeccion.js y el guardado en datos.js.
(function () {
  const P = window.Proyeccion;
  const $ = (sel, el = document) => el.querySelector(sel);
  const root = $('#root'), dlg = $('#dlg');

  const TYPES = {
    expense: 'Gasto',
    income: 'Ingreso',
    withdraw: 'Retiro de la caja de ahorro',
    deposit: 'Depósito a la caja de ahorro',
    savings: 'Ahorro descontado de nómina',
    fuelload: 'Recarga de la tarjeta de gasolina',
  };
  const CATS = {
    expense: ['Comida', 'Gasolina', 'Escuela', 'Casa', 'Luz', 'Agua', 'Gas', 'Internet y celular', 'Tarjetas', 'Clases',
      'Salud', 'Ropa', 'Regalos y fiestas', 'Transporte', 'Viajes', 'Otros'],
    income: ['Nómina', 'Bono', 'Aguinaldo', 'Fondo de ahorro', 'Reembolso', 'Otros ingresos'],
    caja: ['Caja de ahorro'],
    fuelload: [P.FUEL],
  };
  const catsFor = (type) => CATS[type] || CATS.caja;
  const FREQ = {
    semimonthly: 'Quincenal', monthly: 'Cada mes', bimonthly: 'Cada dos meses', weekly: 'Cada semana',
    biweekly: 'Cada 14 días', yearly: 'Cada año', once: 'Una sola vez',
  };
  const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const VIEWS = {
    resumen: 'Resumen', calendario: 'Calendario', movimientos: 'Movimientos', proyeccion: 'Proyección', fijos: 'Fijos', ajustes: 'Ajustes',
  };

  const ICONS = {
    resumen: '<path d="M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5"/>',
    calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2.5V7M16 2.5V7"/>',
    movimientos: '<path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4"/>',
    proyeccion: '<path d="M3 3v18h18M7 15l4-5 4 3 6-7"/>',
    fijos: '<path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/>',
    ajustes: '<path d="M3 6h8M17 6h4M3 12h2M11 12h10M3 18h10M19 18h2"/><circle cx="14" cy="6" r="2.5"/><circle cx="8" cy="12" r="2.5"/><circle cx="16" cy="18" r="2.5"/>',
  };

  let data = null, store = null, email = null, days = null, weeks = null, deltas = null;
  let now = P.today();
  const ui = { view: 'resumen', month: now.slice(0, 7), day: now, range: now.slice(0, 4), open: null, filter: '' };
  if (now.slice(5) >= '12-01') ui.range = String(+now.slice(0, 4) + 1); // en diciembre interesa el año que sigue

  // ---------- Formato ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const f0 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
  const f2 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  const money = (c) => (c % 100 ? f2 : f0).format(c / 100);
  const round = (c) => f0.format(Math.round(c / 100));
  const short = (c) => { const n = c / 100; return Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n)); };
  const dfmt = (opts) => { const f = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', ...opts }); return (d) => f.format(new Date(d + 'T00:00:00Z')); };
  const dShort = dfmt({ day: 'numeric', month: 'short' });
  const dFull = dfmt({ day: 'numeric', month: 'short', year: 'numeric' });
  const dLong = dfmt({ weekday: 'long', day: 'numeric', month: 'long' });
  const dMonth = dfmt({ month: 'long', year: 'numeric' });
  const dMon = dfmt({ month: 'short' });
  // t: movimiento, pago fijo o renglón de la proyección
  const amountHtml = (t, c) => {
    const e = P.effect(t).main || P.effect(t).gas;
    return `<span class="num ${e > 0 ? 'good' : ''}">${e > 0 ? '+' : e < 0 ? '−' : ''}${money(c)}</span>`;
  };
  const person = (i) => [`Ambos`, data.settings.person1, data.settings.person2][i || 0];
  const options = (obj, sel) => Object.entries(obj).map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const listOptions = (arr, sel) => options(Object.fromEntries(arr.map((a) => [a, a])), sel);
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, '0')).join('');

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3500);
  }
  function save(updates, msg) {
    store.update(updates).then(() => msg && toast(msg), (e) => toast('No se pudo guardar: ' + e.message));
  }

  // ---------- Pantallas ----------
  function recompute() {
    now = P.today();
    let until = P.dayInMonth(+now.slice(0, 4) + 1, 11, 31);
    const [y, m] = ui.month.split('-').map(Number);
    const monthEnd = P.dayInMonth(y, m - 1, 31);
    if (monthEnd > until) until = monthEnd;
    until = P.addDays(P.weekStart(until), 6);
    days = P.buildDays(data, now, until);
    weeks = P.buildWeeks(days);
    deltas = new Map(); // lo que cada movimiento registrado tomó de cada saldo
    days.forEach((d) => d.items.forEach((i) => { if (i.id) deltas.set(i.id, i.delta); }));
  }

  function render() {
    if (!data) return;
    if (!data.settings) return renderSetup();
    recompute();
    const body = { resumen, calendario, movimientos, proyeccion, fijos, ajustes }[ui.view]();
    root.innerHTML = `<div class="shell">
      <nav><strong>Control de gastos</strong>${Object.entries(VIEWS).map(([v, t]) =>
        `<button data-act="view" data-v="${v}" aria-label="${t}" title="${t}" ${ui.view === v ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[v]}</svg><span>${t}</span></button>`).join('')}</nav>
      <main>${Datos.remote ? '' : '<div class="notice small">Modo de prueba: los datos se guardan solo en este navegador.</div>'}${body}</main>
    </div>`;
    if (ui.view === 'proyeccion') drawChart();
  }

  // Hasta cuándo alcanza la tarjeta con el gasto estimado
  function fuelNote(gas) {
    if (gas <= 0) return 'la gasolina sale de la cuenta';
    const out = [...days.values()].find((d) => d.date >= now && d.items.some((i) => i.category === P.FUEL && i.delta.main < 0));
    if (out) return `se acaba el ${dFull(out.date)}; después, sale de la cuenta`;
    return `alcanza todo ${+now.slice(0, 4) + 1}`;
  }

  const header = (title, extra = '') => `<div class="top"><h1>${title}</h1><div class="btns">${extra}<button class="btn primary" data-act="add">Agregar movimiento</button></div></div>`;

  function resumen() {
    const bal = P.balancesAt(data, now);
    const week = weeks.find((w) => w.start === P.weekStart(now));
    const ahead = weeks.filter((w) => w.end >= now).slice(0, 13);
    const low = ahead.reduce((a, b) => (b.main < a.main ? b : a));
    const late = P.pending(data, now);
    const upcoming = data.plans.map((p) => ({ plan: p, ...P.next(p, data, P.addDays(now, 0)) }))
      .filter((o) => o.date && o.date > now && o.date <= P.addDays(now, 21)).sort((a, b) => a.date.localeCompare(b.date));

    return header('Resumen') + `
      <div class="stats">
        <div class="card"><span class="muted small">Saldo hoy</span><b class="num ${bal.main < 0 ? 'bad' : ''}">${money(bal.main)}</b></div>
        <div class="card"><span class="muted small">Caja de ahorro</span><b class="num ${bal.caja < 0 ? 'bad' : ''}">${money(bal.caja)}</b></div>
        <div class="card"><span class="muted small">Tarjeta de gasolina</span><b class="num">${money(bal.gas)}</b><span class="muted small">${fuelNote(bal.gas)}</span></div>
        <div class="card"><span class="muted small">Al terminar la semana</span><b class="num ${week.main < 0 ? 'bad' : ''}">${round(week.main)}</b><span class="muted small">estimado al ${dShort(week.end)}</span></div>
        <div class="card"><span class="muted small">Semana más baja en 3 meses</span><b class="num ${low.main < 0 ? 'bad' : ''}">${round(low.main)}</b><span class="muted small">semana del ${dShort(low.start)}</span></div>
      </div>
      ${low.main < 0 ? `<div class="alert">⚠ Con lo planeado, faltarían ${round(-low.main)} la semana del ${dShort(low.start)}.</div>` : ''}
      ${late.length ? `<section class="card"><h2>Por registrar</h2><p class="muted small">Ya tocaban. Confirma el monto real o márcalos como omitidos.</p><ul class="list">${late.map((o) => `
        <li><div class="grow">${esc(o.plan.name)}<div class="muted small">${dShort(o.date)}</div></div>${amountHtml(o.plan, P.cents(o.plan.amount))}
        <button class="btn" data-act="register" data-id="${esc(o.plan.id)}" data-nominal="${o.nominal}" data-date="${o.date}">Registrar</button></li>`).join('')}</ul></section>` : ''}
      <section class="card"><h2>Gasto estimado de esta semana</h2>${data.budgets.length ? `<ul class="list">${data.budgets.map((b) => {
        const lim = P.weeklyCents(b), spent = P.spentInWeek(data, b.category, P.weekStart(now));
        return `<li><div class="grow">${esc(b.category)}<div class="bar ${spent > lim ? 'over' : ''}"><i style="width:${lim ? Math.min(100, (spent / lim) * 100) : 0}%"></i></div></div>
          <span class="num small ${spent > lim ? 'bad' : 'muted'}">${round(spent)} de ${round(lim)}</span></li>`;
      }).join('')}</ul>` : '<p class="muted">Agrega cuánto gastan en comida o gasolina desde Fijos.</p>'}</section>
      <section class="card"><h2>Próximas tres semanas</h2>${upcoming.length ? `<ul class="list">${upcoming.map((o) =>
        `<li><div class="grow">${esc(o.plan.name)}<div class="muted small">${dShort(o.date)}</div></div>${amountHtml(o.plan, P.cents(o.plan.amount))}</li>`).join('')}</ul>` : '<p class="muted">No hay pagos fijos en estas fechas.</p>'}</section>`;
  }

  function monthNav(label) {
    return `<div class="top"><button class="btn" data-act="month" data-n="-1" aria-label="Mes anterior">‹</button><h2 style="margin:0">${label}</h2><button class="btn" data-act="month" data-n="1" aria-label="Mes siguiente">›</button></div>`;
  }

  function calendario() {
    const [y, m] = ui.month.split('-').map(Number);
    const first = `${ui.month}-01`, last = P.dayInMonth(y, m - 1, 31);
    const fest = P.holidays(y).filter((h) => h.date >= first && h.date <= last);
    const long = [...P.bridges(y), ...P.bridges(y + 1)].filter((b) => b.to >= first && b.from <= last);
    const festOn = (d) => fest.filter((h) => h.date === d);
    let cells = DAYS.map((d) => `<div class="dow">${d.slice(0, 3)}</div>`).join('') + '<span></span>'.repeat(P.weekday(first));
    for (let d = first; d <= last; d = P.addDays(d, 1)) {
      const day = days.get(d);
      const cls = [d === now ? 'today' : '', d === ui.day ? 'sel' : '', day && day.main < 0 ? 'neg' : '',
        festOn(d).map((h) => h.kind).join(' '), long.some((b) => d >= b.from && d <= b.to) ? 'puente' : ''].join(' ');
      const names = festOn(d).map((h) => h.name).join(', ');
      let mv = '';
      if (day) {
        const net = (s) => day.items.reduce((a, i) => { const e = i.delta.main; return a + (Math.sign(e) === s ? e : 0); }, 0);
        const up = net(1), down = net(-1);
        mv = `${up ? `<span class="mv good num">+${round(up)}</span>` : ''}${down ? `<span class="mv num">−${round(-down)}</span>` : ''}<span class="bal num ${day.main < 0 ? 'bad' : ''}">${short(day.main)}</span>`;
      }
      cells += `<button class="${cls}" data-act="day" data-d="${d}" ${day ? '' : 'disabled'} aria-label="${dLong(d)}${day ? ', saldo ' + round(day.main) : ''}${names ? ', ' + names : ''}"><span class="d">${+d.slice(8)}</span>${names ? `<span class="fn">${names}</span>` : ''}${mv}</button>`;
    }
    const sel = ui.day.startsWith(ui.month) ? days.get(ui.day) : null;
    return header('Calendario') + monthNav(dMonth(first)) + `<div class="cal">${cells}</div>
      <p class="muted small" style="margin-top:.6rem">El número de abajo es el saldo al final del día; k son miles. Desde hoy incluye lo estimado.</p>
      ${sel ? `<section class="card"><h2>${dLong(sel.date)}</h2>${itemList(sel.items)}<p>Saldo al final del día: <strong class="num">${round(sel.main)}</strong></p>
        <button class="btn" data-act="add" data-date="${sel.date}">Agregar en este día</button></section>` : ''}
      ${fest.length || long.length ? `<section class="card"><h2>Festivos y puentes del mes</h2>
        <p class="muted small key"><span><i class="oficial"></i>Descanso oficial</span><span><i class="especial"></i>Fecha especial</span><span><i class="puente"></i>Puente</span></p>
        <ul class="list">${[...fest.map((h) => ({ at: h.date, k: h.kind, t: h.name, s: dLong(h.date) })),
          ...long.map((b) => ({ at: b.from, k: 'puente', t: (b.extra ? 'Posible puente: ' : 'Fin de semana largo: ') + b.name,
            s: `${dShort(b.from)} al ${dShort(b.to)}${b.extra ? `, si toman el ${dLong(b.extra)}` : ''}` }))]
          .sort((a, b) => a.at.localeCompare(b.at)).map((o) => `<li><i class="mark ${o.k}"></i><div class="grow">${o.t}<div class="muted small">${o.s}</div></div></li>`).join('')}</ul>
        <p class="muted small" style="margin:.6rem 0 0">Son solo avisos: no cambian la proyección.</p></section>` : ''}`;
  }

  // De dónde salió una carga de gasolina
  function fuelSource(t, delta) {
    if (t.type !== 'expense' || t.category !== P.FUEL || !delta) return '';
    if (!delta.main) return 'tarjeta de gasolina';
    return delta.gas ? `${money(-delta.gas)} de la tarjeta y ${money(-delta.main)} de la cuenta` : 'de la cuenta';
  }
  const cardTag = (i) => { const s = fuelSource(i, i.delta); return s && ` <span class="muted small">${s}</span>`; };
  const itemList = (items) => (items.length ? `<ul class="list">${items.map((i) => `<li>${i.id
    ? `<button class="grow" data-act="edit" data-id="${esc(i.id)}">${esc(i.name)}${cardTag(i)}</button>`
    : `<div class="grow">${esc(i.name)} <span class="muted small">estimado</span>${cardTag(i)}</div>`}${amountHtml(i, i.cents)}</li>`).join('')}</ul>` : '<p class="muted">Sin movimientos.</p>');

  function movimientos() {
    const rows = data.transactions.filter((t) => t.date.startsWith(ui.month) && (!ui.filter || t.category === ui.filter))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
    const all = data.transactions.filter((t) => t.date.startsWith(ui.month));
    const sum = (type) => all.filter((t) => t.type === type).reduce((s, t) => s + P.cents(t.amount), 0);
    const cats = {};
    all.filter((t) => t.type === 'expense').forEach((t) => { cats[t.category] = (cats[t.category] || 0) + P.cents(t.amount); });
    const card = all.reduce((s, t) => s + (fuelSource(t, deltas.get(t.id)) ? -deltas.get(t.id).gas : 0), 0);
    const top = Object.entries(cats).filter((c) => c[1]).sort((a, b) => b[1] - a[1]);
    return header('Movimientos') + monthNav(dMonth(ui.month + '-01')) + `
      <div class="stats"><div class="card"><span class="muted small">Ingresos</span><b class="num good">${money(sum('income'))}</b></div>
      <div class="card"><span class="muted small">Gastos</span><b class="num">${money(sum('expense') - card)}</b>${card ? `<span class="muted small">más ${money(card)} con la tarjeta de gasolina</span>` : ''}</div></div>
      ${top.length ? `<section class="card"><h2>Gastos por categoría</h2><ul class="list">${top.map(([c, v]) =>
        `<li><div class="grow">${esc(c)}<div class="bar"><i style="width:${(v / top[0][1]) * 100}%"></i></div></div><span class="num">${money(v)}</span></li>`).join('')}</ul></section>` : ''}
      <section class="card"><label>Categoría<select data-change="filter"><option value="">Todas</option>${listOptions([...new Set(all.map((t) => t.category))].sort(), ui.filter)}</select></label>
      ${rows.length ? `<ul class="list" style="margin-top:.6rem">${rows.map((t) => `<li><button class="grow" data-act="edit" data-id="${esc(t.id)}">${esc(t.note || t.category)}
        <div class="muted small">${dShort(t.date)} · ${esc(t.category)} · ${esc(person(t.person))}${[''].concat(fuelSource(t, deltas.get(t.id)) || []).join(' · ')}${t.date < data.settings.opening_date ? ' · anterior al saldo inicial, no suma' : ''}</div></button>
        ${t.skipped ? '<span class="muted small">Omitido</span>' : amountHtml(t, P.cents(t.amount))}</li>`).join('')}</ul>` : '<p class="muted" style="margin-top:.8rem">No hay movimientos en este mes.</p>'}</section>`;
  }

  function rangeWeeks() {
    if (ui.range === 'next') return weeks.filter((w) => w.end >= now).slice(0, 52);
    return weeks.filter((w) => w.end >= `${ui.range}-01-01` && w.start <= `${ui.range}-12-31`);
  }

  function proyeccion() {
    const y = +now.slice(0, 4), list = rangeWeeks();
    const low = list.reduce((a, b) => (b.main < a.main ? b : a)), end = list[list.length - 1];
    let month = '';
    const rows = list.map((w) => {
      const m = dMonth(w.end), head = m !== month ? `<tr class="month"><td colspan="4">${m}</td></tr>` : '';
      month = m;
      const open = ui.open === w.start;
      return `${head}<tr><td><button class="link" data-act="week" data-w="${w.start}" aria-expanded="${open}">${dShort(w.start)} – ${dShort(w.end)}</button></td>
        <td class="num good">${w.in ? '+' + round(w.in) : '–'}</td><td class="num">${w.out ? '−' + round(w.out) : '–'}</td>
        <td class="num ${w.main < 0 ? 'bad' : ''}"><strong>${w.main < 0 ? '⚠ ' : ''}${round(w.main)}</strong></td></tr>
        ${open ? `<tr class="detail"><td colspan="4">${itemList(w.items)}<p class="muted small">Caja de ahorro: ${round(w.caja)} · Tarjeta de gasolina: ${round(w.gas)}</p></td></tr>` : ''}`;
    }).join('');
    return header('Proyección semanal') + `
      <div class="top"><label>Periodo<select data-change="range">${options({ [y]: `Año ${y}`, [y + 1]: `Año ${y + 1}`, next: 'Próximas 52 semanas' }, ui.range)}</select></label></div>
      <div class="stats"><div class="card"><span class="muted small">Al final del periodo</span><b class="num ${end.main < 0 ? 'bad' : ''}">${round(end.main)}</b></div>
      <div class="card"><span class="muted small">Semana más baja</span><b class="num ${low.main < 0 ? 'bad' : ''}">${round(low.main)}</b><span class="muted small">del ${dShort(low.start)}</span></div></div>
      <section class="card"><h2>Saldo al cierre de cada semana</h2><div class="chart" id="chart"></div></section>
      <section class="card"><h2>Semana por semana</h2><p class="muted small">Toca una semana para ver qué incluye.</p>
      <table><thead><tr><th>Semana</th><th>Entra</th><th>Sale</th><th>Saldo</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }

  function drawChart() {
    const box = $('#chart'), list = rangeWeeks(), W = Math.max(280, box.clientWidth), H = 230;
    const L = 52, R = 10, T = 12, B = 26;
    const vals = list.map((w) => w.main / 100);
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    const raw = (hi - lo || 1) / 4, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw);
    const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step || step;
    const x = (i) => L + (list.length > 1 ? (i / (list.length - 1)) * (W - L - R) : 0);
    const y = (v) => T + ((y1 - v) / (y1 - y0)) * (H - T - B);
    let grid = '';
    for (let v = y0; v <= y1 + step / 2; v += step) {
      grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(${Math.abs(v) < step / 2 ? '--muted' : '--line'})"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${short(v * 100)}</text>`;
    }
    let labels = '', prev = '', lastX = -99;
    list.forEach((w, i) => {
      const m = w.end.slice(0, 7);
      if (m !== prev && x(i) - lastX > 34 && x(i) < W - 24) { labels += `<text x="${x(i)}" y="${H - 6}">${dMon(w.end)}</text>`; lastX = x(i); }
      prev = m;
    });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Saldo estimado por semana; los valores están en la tabla">${grid}${labels}
      <polyline points="${vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
      <g id="cross" visibility="hidden"><line y1="${T}" y2="${H - B}" stroke="var(--muted)"/><circle r="5" fill="var(--accent)" stroke="var(--card)" stroke-width="2"/></g></svg><div class="tip" hidden></div>`;
    const cross = $('#cross', box), tip = $('.tip', box);
    box.onpointermove = box.onpointerdown = (e) => {
      const px = e.clientX - box.getBoundingClientRect().left;
      const i = Math.max(0, Math.min(list.length - 1, Math.round(((px - L) / (W - L - R)) * (list.length - 1))));
      cross.setAttribute('visibility', 'visible');
      cross.firstElementChild.setAttribute('x1', x(i)); cross.firstElementChild.setAttribute('x2', x(i));
      cross.lastElementChild.setAttribute('cx', x(i)); cross.lastElementChild.setAttribute('cy', y(vals[i]));
      tip.hidden = false;
      tip.innerHTML = `${dShort(list[i].start)} – ${dShort(list[i].end)}<br><strong>${round(list[i].main)}</strong>`;
      tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) - tip.offsetWidth / 2)) + 'px';
    };
    box.onpointerleave = () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  }

  function fijos() {
    const group = (title, test) => {
      const rows = data.plans.filter(test).map((p) => ({ p, n: P.next(p, data, now) }))
        .sort((a, b) => (a.n ? a.n.date : '9').localeCompare(b.n ? b.n.date : '9'));
      return `<section class="card"><h2>${title}</h2>${rows.length ? `<ul class="list">${rows.map(({ p, n }) => `<li><button class="grow" data-act="plan" data-id="${esc(p.id)}">${esc(p.name)}
        <div class="muted small">${FREQ[p.frequency]} · ${n ? 'próximo ' + dShort(n.date) + (n.date.slice(0, 4) !== now.slice(0, 4) ? ' ' + n.date.slice(0, 4) : '') : 'terminado'}</div></button>${amountHtml(p, P.cents(p.amount))}</li>`).join('')}</ul>` : '<p class="muted">Nada todavía.</p>'}</section>`;
    };
    return `<div class="top"><h1>Fijos</h1><div class="btns"><button class="btn" data-act="budget">Agregar gasto estimado</button><button class="btn primary" data-act="plan">Agregar pago o ingreso fijo</button></div></div>
      ${group('Ingresos que se repiten', (p) => p.type === 'income')}
      ${group('Pagos que se repiten', (p) => p.type === 'expense')}
      ${data.plans.some((p) => !['income', 'expense'].includes(p.type)) ? group('Caja de ahorro y tarjeta de gasolina', (p) => !['income', 'expense'].includes(p.type)) : ''}
      <section class="card"><h2>Gastos estimados</h2><p class="muted small">Para lo que varía. Cada gasto que registren en la categoría se descuenta del estimado de esa semana. La gasolina usa primero su tarjeta y, cuando se acaba, sale de la cuenta.</p>
      ${data.budgets.length ? `<ul class="list">${data.budgets.map((b) => `<li><button class="grow" data-act="budget" data-id="${esc(b.id)}">${esc(b.category)}<div class="muted small">${round(P.weeklyCents(b))} por semana</div></button>
        <span class="num">${money(P.cents(b.amount))} al ${b.period === 'month' ? 'mes' : 'semana'}</span></li>`.replace('al semana', 'a la semana')).join('')}</ul>` : '<p class="muted">Nada todavía.</p>'}</section>`;
  }

  function ajustes() {
    return `<div class="top"><h1>Ajustes</h1></div>
      <section class="card"><h2>Saldos y nombres</h2><form data-form="settings">${settingsFields(data.settings)}<div><button class="btn primary">Guardar ajustes</button></div></form></section>
      <section class="card"><h2>Respaldo</h2><p class="muted small">Descarga una copia una vez al mes. Contiene toda su información: guárdala en un lugar privado.</p>
      <div class="btns"><button class="btn" data-act="export">Descargar respaldo</button><button class="btn" data-act="import">Cargar archivo</button></div></section>
      ${Datos.remote ? `<section class="card"><h2>Sesión</h2><p>${esc(email)}</p><button class="btn" data-act="logout">Cerrar sesión</button></section>` : ''}`;
  }

  const settingsFields = (s) => `
    <div class="two"><label>Primer nombre<input name="person1" required maxlength="30" value="${esc(s.person1)}"></label>
    <label>Segundo nombre<input name="person2" required maxlength="30" value="${esc(s.person2)}"></label></div>
    <label>Saldo inicial<input name="opening_balance" type="number" step="0.01" inputmode="decimal" required value="${esc(s.opening_balance)}"><span class="small muted">Lo que tenían en esa fecha, antes de los movimientos que registren aquí.</span></label>
    <label>Saldo inicial de la caja de ahorro<input name="opening_caja" type="number" step="0.01" inputmode="decimal" required value="${esc(s.opening_caja)}"></label>
    <label>Saldo inicial de la tarjeta de gasolina<input name="opening_gas" type="number" min="0" step="0.01" inputmode="decimal" required value="${esc(s.opening_gas || 0)}"><span class="small muted">Es un monto aparte. La gasolina se descuenta de aquí hasta que se acabe; después, de la cuenta.</span></label>
    <label>Fecha del saldo inicial<input name="opening_date" type="date" required max="${P.today()}" value="${esc(s.opening_date)}"></label>`;

  function readSettings(f) {
    const v = Object.fromEntries(new FormData(f));
    return { person1: v.person1.trim(), person2: v.person2.trim(), opening_balance: +v.opening_balance, opening_caja: +v.opening_caja, opening_gas: +v.opening_gas, opening_date: v.opening_date };
  }

  function renderSetup() {
    root.innerHTML = `<div class="center"><section class="card"><h1>Control de gastos</h1><p class="muted" style="margin-top:.5rem">Para empezar, escribe cuánto dinero tienen hoy.</p>
      <form data-form="setup">${settingsFields({ person1: '', person2: '', opening_balance: '', opening_caja: 0, opening_date: P.today() })}
      <label>Archivo de carga inicial (opcional)<input name="file" type="file" accept=".json,application/json"></label>
      <button class="btn primary">Empezar</button></form></section></div>`;
  }

  function renderLogin(msg = '') {
    root.innerHTML = `<div class="center"><section class="card"><h1>Control de gastos</h1><p class="muted">Inicia sesión</p>
      <form data-form="login"><label>Correo<input name="email" type="email" autocomplete="username" required></label>
      <label>Contraseña<input name="pass" type="password" autocomplete="current-password" required></label>
      <p class="bad small" role="alert" style="margin:0">${esc(msg)}</p><button class="btn primary">Entrar</button></form>
      <button class="link" data-act="reset">¿Olvidaste tu contraseña?</button></section></div>`;
  }

  // ---------- Formularios ----------
  function openForm(title, fields, onSubmit, extra = '') {
    dlg.innerHTML = `<h2>${title}</h2><form>${fields}<div class="btns"><button class="btn primary">Guardar</button><button type="button" class="btn" data-close>Cancelar</button>${extra}</div></form>`;
    const f = $('form', dlg);
    f.onsubmit = (e) => { e.preventDefault(); onSubmit(Object.fromEntries(new FormData(f)), f); dlg.close(); };
    $('[data-close]', dlg).onclick = () => dlg.close();
    dlg.showModal();
    return f;
  }
  const amountField = (v) => `<label>Monto<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" required value="${esc(v)}"></label>`;
  const personField = (v) => `<label>Quién<select name="person">${options({ 0: 'Ambos', 1: data.settings.person1, 2: data.settings.person2 }, v || 0)}</select></label>`;
  // Las categorías dependen del tipo elegido
  function linkCategories(f) {
    f.elements.type.addEventListener('change', () => { f.elements.category.innerHTML = listOptions(catsFor(f.elements.type.value)); });
  }

  function txForm(t, plan) {
    const isNew = !t.id || plan;
    const cats = catsFor(t.type).includes(t.category) || !t.category ? catsFor(t.type) : [...catsFor(t.type), t.category];
    const f = openForm(plan ? `Registrar ${esc(plan.name)}` : isNew ? 'Agregar movimiento' : 'Editar movimiento', `
      <label>Tipo<select name="type">${options(TYPES, t.type)}</select></label>
      ${amountField(t.skipped ? '' : t.amount == null ? '' : t.amount)}
      <div class="two"><label>Categoría<select name="category">${listOptions(cats, t.category)}</select></label>
      <label>Fecha<input name="date" type="date" required value="${t.date}"></label></div>
      <label>Nota (opcional)<input name="note" maxlength="80" value="${esc(t.note)}"></label>${personField(t.person)}`,
    (v) => {
      const id = t.id || newId();
      save({ ['transactions/' + id]: {
        id, type: v.type, amount: +v.amount, category: v.category, date: v.date, note: v.note.trim(), person: +v.person,
        plan_id: t.plan_id || null, occurrence_date: t.occurrence_date || null, created: t.created || Date.now(),
      } }, 'Movimiento guardado');
    }, plan ? '<button type="button" class="btn" data-skip>Omitir este pago</button>' : isNew ? '' : '<button type="button" class="btn danger" data-del>Eliminar</button>');
    linkCategories(f);
    if (plan) $('[data-skip]', dlg).onclick = () => {
      save({ ['transactions/' + t.id]: { ...t, amount: 0, skipped: true, created: Date.now() } }, 'Pago omitido');
      dlg.close();
    };
    else if (!isNew) confirmDelete('transactions/' + t.id, 'Movimiento eliminado');
    if (isNew && !plan) f.elements.amount.focus();
  }

  function confirmDelete(path, msg) {
    const b = $('[data-del]', dlg);
    b.onclick = () => {
      if (b.dataset.sure) { save({ [path]: null }, msg); dlg.close(); } else { b.dataset.sure = '1'; b.textContent = 'Sí, eliminar'; }
    };
  }

  function register(id, nominal, date) {
    const p = data.plans.find((x) => x.id === id);
    // El id sale del plan y la fecha: si los dos lo registran a la vez, queda uno solo
    txForm({ id: `${p.id}_${nominal}`, type: p.type, amount: p.amount, category: p.category, date, note: p.name, person: p.person || 0, plan_id: p.id, occurrence_date: nominal }, p);
  }

  function planForm(p) {
    const isNew = !p;
    p = p || { type: 'expense', frequency: 'monthly', start_date: now, day1: 15, day2: 31, category: 'Casa' };
    const f = openForm(isNew ? 'Agregar pago o ingreso fijo' : 'Editar ' + esc(p.name), `
      <label>Tipo<select name="type">${options(TYPES, p.type)}</select></label>
      <label>Nombre<input name="name" required maxlength="60" value="${esc(p.name)}"></label>
      <div class="two">${amountField(p.amount == null ? '' : p.amount)}<label>Categoría<select name="category">${listOptions(catsFor(p.type), p.category)}</select></label></div>
      <label>Cada cuándo<select name="frequency">${options(FREQ, p.frequency)}</select></label>
      <div class="two" data-semi><label>Primer día<input name="day1" type="number" min="1" max="31" required value="${p.day1 || 15}"></label><label>Segundo día<input name="day2" type="number" min="1" max="31" required value="${p.day2 || 31}"></label></div>
      <p class="muted small" data-semi style="margin:0">Usa 31 para el último día del mes.</p>
      <div class="two"><label>Desde<input name="start_date" type="date" required value="${p.start_date}"></label><label>Hasta (opcional)<input name="end_date" type="date" value="${esc(p.end_date)}"></label></div>
      <label class="check"><input type="checkbox" name="weekend_early" ${p.weekend_early ? 'checked' : ''}>Si cae en fin de semana, pasa al viernes</label>
      ${personField(p.person)}`,
    (v) => {
      const row = {
        id: p.id || newId(), type: v.type, name: v.name.trim(), amount: +v.amount, category: v.category, frequency: v.frequency, person: +v.person,
        day1: +v.day1, day2: +v.day2, start_date: v.start_date, end_date: v.end_date || null, weekend_early: !!v.weekend_early, since: p.since || null,
      };
      // Si cambian las fechas, el nuevo calendario aplica desde hoy y no revive pagos anteriores
      if (!isNew && ['frequency', 'day1', 'day2', 'start_date'].some((k) => String(row[k]) !== String(p[k] == null ? { day1: 15, day2: 31 }[k] : p[k]))) {
        const last = data.transactions.filter((t) => t.plan_id === p.id).map((t) => t.occurrence_date).sort().pop();
        row.since = last && last >= now ? P.addDays(last, 1) : now;
      }
      save({ ['plans/' + row.id]: row }, 'Guardado');
    }, isNew ? '' : '<button type="button" class="btn danger" data-del>Eliminar</button>');
    linkCategories(f);
    const sync = () => dlg.querySelectorAll('[data-semi]').forEach((el) => { el.hidden = f.elements.frequency.value !== 'semimonthly'; });
    f.elements.frequency.addEventListener('change', sync);
    sync();
    if (!isNew) confirmDelete('plans/' + p.id, 'Eliminado. Lo ya registrado se conserva');
  }

  function budgetForm(b) {
    const isNew = !b;
    const free = CATS.expense.filter((c) => !data.budgets.some((x) => x.category === c) || (b && b.category === c));
    b = b || { period: 'week', day: 0 };
    openForm(isNew ? 'Agregar gasto estimado' : 'Editar gasto estimado', `
      <label>Categoría<select name="category" required>${listOptions(free, b.category)}</select></label>
      <div class="two">${amountField(b.amount == null ? '' : b.amount)}<label>Por<select name="period">${options({ week: 'Semana', month: 'Mes' }, b.period)}</select></label></div>
      <label>Día en que suelen gastarlo<select name="day">${options({ ...DAYS }, b.day || 0)}</select></label>`,
    (v) => {
      const id = b.id || newId();
      save({ ['budgets/' + id]: { id, category: v.category, amount: +v.amount, period: v.period, day: +v.day } }, 'Guardado');
    }, isNew ? '' : '<button type="button" class="btn danger" data-del>Eliminar</button>');
    if (!isNew) confirmDelete('budgets/' + b.id, 'Eliminado');
  }

  // ---------- Respaldo ----------
  function exportFile() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'economia', version: 1, ...data }, null, 1)], { type: 'application/json' }));
    a.download = `respaldo-gastos-${now}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function parseFile(text) {
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('El archivo no es un respaldo válido.'); }
    if (!j || j.app !== 'economia') throw new Error('El archivo no es de esta app.');
    const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
    const base = (r) => r && /^[\w-]+$/.test(r.id) && Number.isFinite(r.amount) && r.amount >= 0;
    const valid = {
      transactions: (r) => base(r) && TYPES[r.type] && isDate(r.date),
      plans: (r) => base(r) && TYPES[r.type] && FREQ[r.frequency] && isDate(r.start_date),
      budgets: (r) => base(r) && ['week', 'month'].includes(r.period),
    };
    const updates = {};
    Datos.TABLES.forEach((t) => (j[t] || []).forEach((r) => {
      if (!valid[t](r)) throw new Error('El archivo tiene datos incompletos y no se cargó nada.');
      updates[`${t}/${r.id}`] = r;
    }));
    if (j.settings) {
      if (!isDate(j.settings.opening_date) || !Number.isFinite(j.settings.opening_balance)) throw new Error('El archivo tiene ajustes incompletos y no se cargó nada.');
      updates.settings = j.settings;
    }
    return updates;
  }

  function importFile() {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = async () => {
      try {
        const u = parseFile(await i.files[0].text()), n = Object.keys(u).filter((k) => k !== 'settings').length;
        dlg.innerHTML = `<h2>Cargar archivo</h2><p>Tiene ${n} registros${u.settings ? ' y reemplazará los saldos iniciales y nombres' : ''}. Los que ya existan se actualizarán con los del archivo; los demás se conservan.</p>
          <div class="btns"><button class="btn primary" data-ok>Cargar</button><button class="btn" data-close>Cancelar</button></div>`;
        $('[data-ok]', dlg).onclick = () => { save(u, 'Archivo cargado'); dlg.close(); };
        $('[data-close]', dlg).onclick = () => dlg.close();
        dlg.showModal();
      } catch (e) { toast(e.message); }
    };
    i.click();
  }

  // ---------- Eventos ----------
  const actions = {
    view: (d) => { ui.view = d.v; render(); scrollTo(0, 0); },
    add: (d) => txForm({ type: 'expense', category: 'Comida', date: d.date || now }),
    edit: (d) => txForm(data.transactions.find((t) => t.id === d.id)),
    register: (d) => register(d.id, d.nominal, d.date),
    month: (d) => {
      const [y, m] = ui.month.split('-').map(Number), n = y * 12 + m - 1 + +d.n;
      ui.month = `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`; ui.filter = ''; render();
    },
    day: (d) => { ui.day = d.d; render(); },
    week: (d) => { ui.open = ui.open === d.w ? null : d.w; const y = scrollY; render(); scrollTo(0, y); },
    plan: (d) => planForm(data.plans.find((p) => p.id === d.id)),
    budget: (d) => budgetForm(data.budgets.find((b) => b.id === d.id)),
    export: exportFile,
    import: importFile,
    logout: () => store.logout(),
    reset: () => {
      const mail = $('[name=email]').value.trim();
      if (!mail) return toast('Escribe tu correo y vuelve a tocar el enlace');
      store.reset(mail).then(() => toast('Si el correo tiene cuenta, recibirás un enlace'), () => toast('No se pudo enviar. Revisa el correo'));
    },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) actions[b.dataset.act](b.dataset);
  });
  document.addEventListener('change', (e) => {
    const k = e.target.dataset.change;
    if (k) { ui[k] = e.target.value; render(); }
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target, kind = f.dataset.form;
    if (!kind) return;
    e.preventDefault();
    if (kind === 'settings') save({ settings: readSettings(f) }, 'Ajustes guardados');
    if (kind === 'setup') {
      try {
        const file = f.elements.file.files[0];
        save({ ...(file ? parseFile(await file.text()) : {}), settings: readSettings(f) }, 'Listo');
      } catch (err) { toast(err.message); }
    }
    if (kind === 'login') {
      const btn = $('button', f), mail = f.elements.email.value.trim();
      btn.disabled = true;
      store.login(mail, f.elements.pass.value).catch((err) => {
        const wrong = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].includes(err.code);
        renderLogin(wrong ? 'El correo o la contraseña no coinciden.' : err.code === 'auth/too-many-requests' ? 'Demasiados intentos. Espera unos minutos.' : 'No se pudo entrar. Revisa tu conexión.');
        $('[name=email]').value = mail;
      });
    }
  });
  addEventListener('resize', () => { if (data && data.settings && ui.view === 'proyeccion') drawChart(); });
  // Al volver a la app otro día, se actualiza la fecha
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data && data.settings && P.today() !== now && !dlg.open) render(); });

  store = Datos.open(
    (d) => { data = d; render(); },
    (mail) => { email = mail; data = null; if (mail) root.innerHTML = '<p class="loading">Cargando…</p>'; else renderLogin(); },
    (err, uid) => {
      root.innerHTML = `<div class="center"><section class="card"><h1>Sin permiso</h1><p style="margin-top:.6rem">Tu usuario entró, pero no está en la lista de miembros. Agrega este código en “miembros” de la base de datos:</p><p><code>${esc(uid)}</code></p><button class="btn" data-act="logout">Cerrar sesión</button></section></div>`;
    });
  store.start().catch((e) => { root.innerHTML = `<div class="center"><section class="card"><p>${esc(e.message)}</p></section></div>`; });
})();
