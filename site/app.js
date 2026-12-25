{
  const graph = document.getElementById('graph');
  const svg = graph.querySelector('svg');
  const nodes = new Map([...graph.querySelectorAll('.node')].map(el => [el.id.slice(2), {
    el,
    from: el.dataset.from.split(' ').filter(Boolean),
    why: el.dataset.why,
    name: `${el.closest('.stage').querySelector('h4').textContent}: ${el.children[0].textContent}, ${el.children[1].textContent}`
  }]));
  const say = document.getElementById('say');
  for (const n of nodes.values()) n.el.disabled = false;
  let current = 'c4';
  const edges = [...nodes].flatMap(([id, n]) => n.from.map(f => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('pathLength', 1);
    svg.append(path);
    return { a: f, b: id, path };
  }));

  const walk = (id, next, seen = new Set([id])) => {
    for (const n of next(id)) if (!seen.has(n)) { seen.add(n); walk(n, next, seen); }
    return seen;
  };
  const up = id => nodes.get(id).from;
  const down = id => edges.filter(e => e.a === id).map(e => e.b);

  const select = id => {
    current = id;
    graph.classList.remove('play');
    const fed = walk(id, up), led = walk(id, down);
    for (const [k, n] of nodes) {
      n.el.classList.toggle('on', fed.has(k) || led.has(k));
      n.el.classList.toggle('sel', k === id);
      n.el.setAttribute('aria-pressed', k === id);
    }
    for (const e of edges) e.path.classList.toggle('on', (fed.has(e.a) && fed.has(e.b)) || (led.has(e.a) && led.has(e.b)));
  };

  // Follow the payment back through `depth` stages, one stage at a time
  const stages = [...graph.querySelectorAll('.stage')];
  const stageOf = id => stages.indexOf(nodes.get(id).el.closest('.stage'));
  const follow = depth => {
    const lit = id => stageOf(id) >= stages.length - depth;
    graph.classList.remove('play');
    for (const [k, n] of nodes) {
      n.el.classList.toggle('on', lit(k));
      n.el.classList.toggle('sel', k === 'p1');
      n.el.setAttribute('aria-pressed', k === 'p1');
      n.el.style.setProperty('--d', `${(stages.length - 1 - stageOf(k)) * 220}ms`);
    }
    for (const e of edges) {
      e.path.classList.toggle('on', lit(e.a));
      e.path.style.setProperty('--d', `${(stages.length - 1 - stageOf(e.b)) * 220}ms`);
    }
    graph.getBoundingClientRect(); // restart the animation
    graph.classList.add('play');
  };

  const draw = () => {
    const o = graph.getBoundingClientRect();
    const vertical = matchMedia('(max-width:860px)').matches;
    for (const e of edges) {
      const a = nodes.get(e.a).el.getBoundingClientRect(), b = nodes.get(e.b).el.getBoundingClientRect();
      if (vertical) {
        const x1 = a.left + a.width / 2 - o.left, y1 = a.bottom - o.top, x2 = b.left + b.width / 2 - o.left, y2 = b.top - o.top, m = (y1 + y2) / 2;
        e.path.setAttribute('d', `M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2}`);
      } else {
        const x1 = a.right - o.left, y1 = a.top + a.height / 2 - o.top, x2 = b.left - o.left, y2 = b.top + b.height / 2 - o.top, m = (x1 + x2) / 2;
        e.path.setAttribute('d', `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`);
      }
    }
  };

  graph.addEventListener('click', ev => {
    const el = ev.target.closest('.node');
    if (!el) return;
    select(el.id.slice(2));
    following();
    clearTimeout(timer);
    say.textContent = `${nodes.get(current).name}. ${nodes.get(current).why}`;
  });
  const watcher = new ResizeObserver(draw);
  watcher.observe(graph);
  document.fonts.ready.then(draw);

  const $ = id => document.getElementById(id);

  // A hand-picked amount replaces the question
  const following = () => {
    for (const x of askers) x.setAttribute('aria-pressed', 'false');
    $('ask-q').textContent = `Following ${nodes.get(current).el.children[0].textContent}`;
    $('ask-a').textContent = '';
  };

  // What-if calculator
  const calc = $('calc'), model = JSON.parse(calc.dataset.model);
  const usd = n => '$' + n.toLocaleString('en-US');
  const compute = (orders, split) => {
    const credit = { c1: orders.t1, c2: orders.t2, c3: orders.t3, c4: orders.t4 * split / 100 };
    const line = (sum, quota) => {
      const met = sum >= quota, rate = met ? model.rate.at : model.rate.below;
      return { sum, quota, met, rate, pct: Math.floor(sum / quota * 100), pay: Math.round(sum * rate / 100) };
    };
    const m1 = line(credit.c1 + credit.c2, model.quota.m1), m2 = line(credit.c3 + credit.c4, model.quota.m2);
    return { orders, credit, m1, m2, total: m1.pay + m2.pay };
  };
  const base = compute(model.orders, model.split);
  const set = (id, value, why) => {
    const n = nodes.get(id);
    n.el.children[1].textContent = usd(value);
    n.name = `${n.el.closest('.stage').querySelector('h4').textContent}: ${n.el.children[0].textContent}, ${usd(value)}`;
    if (why) n.why = why;
  };
  const update = () => {
    const split = +$('sp').value;
    const r = compute({ ...model.orders, t2: +$('o2').value, t4: +$('o4').value }, split);
    $('o2-out').textContent = usd(r.orders.t2);
    $('o4-out').textContent = usd(r.orders.t4);
    $('sp-out').textContent = split + '%';
    $('o2').setAttribute('aria-valuetext', usd(r.orders.t2));
    $('o4').setAttribute('aria-valuetext', usd(r.orders.t4));
    $('sp').setAttribute('aria-valuetext', split + '%');
    for (const k in r.orders) set(k, r.orders[k]);
    for (const k in r.credit) set(k, r.credit[k], k === 'c4' ? (split === 100 ? 'Full credit for order 1004.' : split ? `${split}% credit on order 1004.` : 'No credit on order 1004.') : '');
    for (const [m, i, from] of [['m1', 'i1', 'A + B'], ['m2', 'i2', 'C + D']]) {
      const x = r[m];
      set(m, x.sum, `Credits ${from}, which is ${x.pct}% of the ${usd(x.quota)} quota.`);
      set(i, x.pay, `${usd(x.sum)} × ${x.rate}%, the rate ${x.met ? 'at or above' : 'below'} quota.`);
    }
    set('d1', r.total, `Hardware ${usd(r.m1.pay)} + services ${usd(r.m2.pay)}.`);
    set('p1', r.total);
    const diff = r.total - base.total;
    $('pay').textContent = usd(r.total);
    $('delta').textContent = diff ? `${usd(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than the original ${usd(base.total)}` : 'Move a slider to change it';
    const crossed = [['Hardware', 'm1'], ['Services', 'm2']].filter(([, m]) => r[m].met !== base[m].met)
      .map(([n, m]) => r[m].met ? `${n} has reached quota, so all of it now earns ${r[m].rate}%.` : `${n} has fallen below quota, so all of it now earns ${r[m].rate}%.`);
    $('reason').textContent = crossed.join(' ') || `Hardware is at ${r.m1.pct}% of quota and earns ${r.m1.rate}%. Services is at ${r.m2.pct}% and earns ${r.m2.rate}%.`;
    select(current);
  };
  let timer;
  const announce = () => { clearTimeout(timer); timer = setTimeout(() => { say.textContent = `Payout ${$('pay').textContent}. ${$('reason').textContent}`; }, 500); };
  const put = (o2, o4, sp) => { $('o2').value = o2; $('o4').value = o4; $('sp').value = sp; update(); };
  calc.addEventListener('input', ev => { current = ev.target.id === 'o2' ? 't2' : 'c4'; update(); following(); });
  calc.addEventListener('change', announce);
  $('full').addEventListener('click', () => { current = 'c4'; put(model.orders.t2, model.orders.t4, 100); following(); announce(); });
  $('reset').addEventListener('click', () => { put(model.orders.t2, model.orders.t4, model.split); ask(askers[0]); announce(); });
  calc.hidden = $('how').hidden = false;
  put(model.orders.t2, model.orders.t4, model.split);

  // Who is asking
  const asks = $('asks'), askers = [...asks.querySelectorAll('button')];
  const ask = b => {
    for (const x of askers) x.setAttribute('aria-pressed', x === b);
    follow(+b.dataset.depth);
    $('ask-q').textContent = b.dataset.q;
    $('ask-a').textContent = b.dataset.a;
  };
  asks.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) ask(b); });
  asks.hidden = false;
  ask(askers[0]);
  asks.querySelector('.answer').setAttribute('role', 'status');

  // Design approach: one question open, its part of the drawing lit
  const qs = [...document.querySelectorAll('.qs button')], parts = [...document.querySelectorAll('.plan .part')];
  const settle = b => {
    for (const q of qs) {
      q.setAttribute('aria-expanded', q === b);
      $('qa' + q.dataset.part).classList.toggle('shut', q !== b);
    }
    for (const p of parts) p.classList.toggle('lit', p.dataset.part === b.dataset.part);
  };
  for (const q of qs) {
    q.disabled = false;
    q.setAttribute('aria-controls', 'qa' + q.dataset.part);
    q.addEventListener('click', () => settle(q));
  }
  $('q-how').hidden = false;
  settle(qs[1]);

  // Career filter
  const filter = $('filter'), chips = [...filter.querySelectorAll('button')];
  const roles = [...document.querySelectorAll('.roles li')], strip = [...document.querySelectorAll('.strip i')];
  filter.hidden = false;
  filter.addEventListener('click', ev => {
    const chip = ev.target.closest('button');
    if (!chip) return;
    const proof = JSON.parse(chip.dataset.roles), count = Object.keys(proof).length;
    for (const c of chips) c.setAttribute('aria-pressed', c === chip);
    if (count) $('earlier').open = true;
    roles.forEach((li, i) => {
      const off = count > 0 && !(i in proof), p = li.querySelector('.proofline');
      li.classList.toggle('off', off);
      strip[i].classList.toggle('off', off);
      p.textContent = proof[i] || '';
      p.hidden = !(i in proof);
    });
    $('matches').textContent = count ? `${chip.textContent}: ${count} of ${roles.length} roles.` : 'Pick a capability to see the evidence in each role.';
  });

  document.querySelector('.skills').addEventListener('click', ev => {
    const a = ev.target.closest('a[data-chip]');
    if (!a) return;
    chips[a.dataset.chip].click();
    // The filter changes the page height, so scroll again once it has settled
    setTimeout(() => { filter.scrollIntoView(); chips[a.dataset.chip].focus({ preventScroll: true }); }, 60);
  });

  // Hero: run the three jobs again
  const runs = document.querySelector('.scale').getAnimations?.({ subtree: true }) ?? [];
  if (runs.length) {
    $('again').hidden = false;
    $('again').addEventListener('click', () => { for (const a of runs) { a.cancel(); a.play(); } });
  }

  // The first button on the page starts the full trace
  document.querySelector('.hero a[href="#trace"]').addEventListener('click', () => setTimeout(() => ask(askers[3]), 700));

  // Phones start with the shared responsibilities folded away
  if ($('duties') && matchMedia('(max-width:620px)').matches) $('duties').open = false;

  // Phone menu: close it after choosing a section
  const nav = $('nav');
  nav.addEventListener('click', ev => {
    const a = ev.target.closest('a');
    if (!a || !nav.hidePopover || !nav.matches(':popover-open')) return;
    nav.hidePopover();
    // Closing the menu moves focus, which can cancel the jump, so scroll once that has settled
    setTimeout(() => $(a.hash.slice(1)).scrollIntoView(), 60);
  });

  // Copy email
  const copy = $('copy');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(copy.dataset.email); copy.textContent = 'Copied'; say.textContent = 'Email address copied'; setTimeout(() => { copy.textContent = 'Copy email address'; }, 3000); }
      catch { copy.textContent = copy.dataset.email; }
    });
  }

  // Mark the current section in the menu
  const links = new Map([...document.querySelectorAll('nav a')].map(a => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver(es => {
    for (const x of es) {
      const a = links.get(x.target.id);
      if (a) x.isIntersecting ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    }
  }, { rootMargin: '-45% 0px -54% 0px' });
  for (const id of links.keys()) spy.observe($(id));
}
