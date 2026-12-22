// Cálculo de fechas y proyección. No toca la pantalla ni los datos guardados.
// Las fechas son textos 'AAAA-MM-DD' y las sumas se hacen en centavos.
(function () {
  const DAY = 86400000;
  const ms = (iso) => Date.parse(iso + 'T00:00:00Z');
  const iso = (n) => new Date(n).toISOString().slice(0, 10);
  const addDays = (d, n) => iso(ms(d) + n * DAY);
  const cents = (n) => Math.round(Number(n || 0) * 100);
  const max = (...d) => d.reduce((a, b) => (a > b ? a : b));

  function today() {
    const d = new Date();
    return iso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  }
  const weekday = (d) => (new Date(ms(d)).getUTCDay() + 6) % 7; // 0 = lunes
  const weekStart = (d) => addDays(d, -weekday(d));

  // El día 31 pasa a 28, 29 o 30 si el mes es más corto
  function dayInMonth(year, month, day) {
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return iso(Date.UTC(year, month, Math.min(day, last)));
  }

  // Cómo mueve cada tipo de movimiento la cuenta (main), la caja de ahorro (caja) y la tarjeta de gasolina (gas)
  const EFFECT = {
    income: { main: 1, caja: 0, gas: 0 },
    expense: { main: -1, caja: 0, gas: 0 },
    withdraw: { main: 1, caja: -1, gas: 0 },
    deposit: { main: -1, caja: 1, gas: 0 },
    savings: { main: 0, caja: 1, gas: 0 }, // aportación que se descuenta antes de recibir la nómina
    fuelload: { main: 0, caja: 0, gas: 1 }, // recarga que no sale de la cuenta
  };
  const FUEL = 'Gasolina';
  const FUEL_EFFECT = { main: 0, caja: 0, gas: -1 };
  const effect = (t) => (t.type === 'expense' && t.category === FUEL ? FUEL_EFFECT : EFFECT[t.type]);

  // Centavos que un movimiento mueve en cada saldo.
  // La gasolina usa primero su tarjeta; lo que ya no alcanza sale de la cuenta.
  function split(t, c, run) {
    const e = effect(t);
    if (e !== FUEL_EFFECT) return { main: e.main * c, caja: e.caja * c, gas: e.gas * c };
    const card = Math.min(c, Math.max(0, run.gas));
    return { main: card - c, caja: 0, gas: -card };
  }
  const apply = (run, delta) => Object.keys(run).forEach((k) => { run[k] += delta[k]; });
  const loadsFirst = (a, b) => (b.type === 'fuelload') - (a.type === 'fuelload');

  const EVERY = { monthly: 1, bimonthly: 2, yearly: 12 };

  // Fechas de un plan entre from y to. 'nominal' identifica el pago; 'date' es cuando cae.
  function occurrences(plan, from, to) {
    const first = max(plan.since || plan.start_date, plan.start_date);
    const out = [];
    const upTo = addDays(to, 2); // un pago del domingo puede adelantarse al viernes
    const push = (nominal) => {
      if (nominal < first || (plan.end_date && nominal > plan.end_date)) return;
      const wd = weekday(nominal);
      const date = plan.weekend_early && wd > 4 ? addDays(nominal, 4 - wd) : nominal;
      if (date >= from && date <= to) out.push({ nominal, date });
    };

    if (plan.frequency === 'once') {
      push(plan.start_date);
    } else if (plan.frequency === 'weekly' || plan.frequency === 'biweekly') {
      const step = plan.frequency === 'weekly' ? 7 : 14;
      const skip = Math.max(0, Math.ceil((ms(from) - ms(plan.start_date)) / DAY / step));
      for (let d = addDays(plan.start_date, skip * step); d <= upTo; d = addDays(d, step)) push(d);
    } else {
      const s = new Date(ms(plan.start_date));
      const startM = s.getUTCFullYear() * 12 + s.getUTCMonth();
      const lo = new Date(ms(max(from, first))), hi = new Date(ms(upTo));
      const last = hi.getUTCFullYear() * 12 + hi.getUTCMonth();
      for (let m = lo.getUTCFullYear() * 12 + lo.getUTCMonth(); m <= last; m++) {
        const y = Math.floor(m / 12), mo = m % 12;
        if (plan.frequency === 'semimonthly') {
          push(dayInMonth(y, mo, plan.day1 || 15));
          push(dayInMonth(y, mo, plan.day2 || 31));
        } else if ((m - startM) % EVERY[plan.frequency] === 0) {
          push(dayInMonth(y, mo, s.getUTCDate()));
        }
      }
    }
    return out;
  }

  const key = (planId, nominal) => planId + '|' + nominal;
  const registered = (txs) => new Set(txs.filter((t) => t.plan_id).map((t) => key(t.plan_id, t.occurrence_date)));

  // Saldos reales a una fecha, solo con lo registrado
  function balancesAt(data, date) {
    const s = data.settings;
    const out = { main: cents(s.opening_balance), caja: cents(s.opening_caja), gas: cents(s.opening_gas) };
    // En orden de fecha, porque la gasolina depende de lo que quede en la tarjeta
    data.transactions.filter((t) => t.date >= s.opening_date && t.date <= date)
      .sort((a, b) => a.date.localeCompare(b.date) || loadsFirst(a, b))
      .forEach((t) => apply(out, split(t, cents(t.amount), out)));
    return out;
  }

  // Pagos planeados que ya tocaban y nadie ha registrado
  function pending(data, now) {
    const done = registered(data.transactions);
    return data.plans
      .flatMap((plan) => occurrences(plan, data.settings.opening_date, now).map((o) => ({ plan, ...o })))
      .filter((o) => !done.has(key(o.plan.id, o.nominal)))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  // Próximo pago sin registrar de un plan
  function next(plan, data, now) {
    const done = registered(data.transactions);
    return occurrences(plan, data.settings.opening_date, addDays(now, 800))
      .find((o) => !done.has(key(plan.id, o.nominal))) || null;
  }

  const weeklyCents = (b) => (b.period === 'month' ? Math.round((cents(b.amount) * 12) / 52) : cents(b.amount));

  // Gasto de una categoría en una semana, sin contar pagos fijos
  function spentInWeek(data, category, start) {
    const end = addDays(start, 6);
    return data.transactions
      .filter((t) => t.type === 'expense' && !t.plan_id && t.category === category && t.date >= start && t.date <= end)
      .reduce((s, t) => s + cents(t.amount), 0);
  }

  // Día por día, desde el saldo inicial hasta 'until': lo registrado más lo que se espera.
  // Lo pendiente de registrar se cuenta hoy, para no perderlo ni duplicarlo.
  function buildDays(data, now, until) {
    const s = data.settings, open = s.opening_date;
    const days = new Map();
    for (let d = open; d <= until; d = addDays(d, 1)) days.set(d, { date: d, items: [] });
    const add = (date, item) => { if (item.cents > 0 && days.has(date)) days.get(date).items.push(item); };

    data.transactions.forEach((t) =>
      add(t.date, { type: t.type, category: t.category, name: t.note || t.category, cents: cents(t.amount), estimated: false, id: t.id }));

    const done = registered(data.transactions);
    data.plans.forEach((p) => occurrences(p, open, until).forEach((o) => {
      if (!done.has(key(p.id, o.nominal))) {
        add(max(o.date, now), { type: p.type, category: p.category, name: p.name, cents: cents(p.amount), estimated: true });
      }
    }));

    const byWeek = new Map();
    data.transactions.forEach((t) => {
      if (t.type !== 'expense' || t.plan_id) return;
      const k = t.category + '|' + weekStart(t.date);
      byWeek.set(k, (byWeek.get(k) || 0) + cents(t.amount));
    });
    for (let w = weekStart(now); w <= until; w = addDays(w, 7)) {
      data.budgets.forEach((b) => add(max(addDays(w, Number(b.day || 0)), now, open), {
        type: 'expense', category: b.category, name: b.category, estimated: true,
        cents: weeklyCents(b) - (byWeek.get(b.category + '|' + w) || 0),
      }));
    }

    const run = { main: cents(s.opening_balance), caja: cents(s.opening_caja), gas: cents(s.opening_gas) };
    days.forEach((day) => {
      day.items.sort((a, b) => a.estimated - b.estimated || loadsFirst(a, b));
      day.items.forEach((i) => { i.delta = split(i, i.cents, run); apply(run, i.delta); });
      Object.assign(day, run);
    });
    return days;
  }

  // Agrupa los días en semanas de lunes a domingo
  function buildWeeks(days) {
    const weeks = [];
    days.forEach((day) => {
      const start = weekStart(day.date);
      let w = weeks[weeks.length - 1];
      if (!w || w.start !== start) {
        w = { start, end: addDays(start, 6), in: 0, out: 0, low: Infinity, items: [] };
        weeks.push(w);
      }
      day.items.forEach((i) => {
        const e = i.delta.main;
        if (e > 0) w.in += e; else w.out -= e;
        w.items.push({ ...i, date: day.date });
      });
      w.low = Math.min(w.low, day.main);
      w.main = day.main;
      w.caja = day.caja;
      w.gas = day.gas;
    });
    return weeks;
  }

  window.Proyeccion = {
    FUEL, effect, today, addDays, weekday, weekStart, dayInMonth, occurrences, cents, balancesAt, pending, next,
    weeklyCents, spentInWeek, buildDays, buildWeeks,
  };
})();
