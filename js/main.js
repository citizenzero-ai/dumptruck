(() => {
  const $ = (s, r = document) => r.querySelector(s);

  // ---- Settings: tons and cubic yards one truck carries in the estimator
  const TRUCK_TONS = 20, TRUCK_YARDS = 16;

  // ---- Menu
  const btn = $('.menu-btn'), nav = $('#nav');
  const setMenu = open => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); btn.textContent = open ? 'Close' : 'Menu'; };
  btn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => e.target.closest('a') && setMenu(false));
  document.addEventListener('click', e => { if (!e.target.closest('.top')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); btn.focus(); } });

  // ---- Hide the bottom bar while the page's own buttons or forms are on screen
  const dock = $('#dock'), seen = new Set();
  const io = new IntersectionObserver(es => {
    es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target));
    dock.classList.toggle('away', seen.size > 0);
  });
  document.querySelectorAll('.hero .btns, .svc-hero .btns, .svc-cta .btns, #quote, #calc').forEach(el => io.observe(el));

  // ---- Service pages pass their material to the homepage forms
  const keep = { set: v => { try { sessionStorage.material = v; } catch {} }, take: () => { try { const v = sessionStorage.material; delete sessionStorage.material; return v; } catch {} } };
  if (!$('#calc')) {
    document.addEventListener('click', e => { const a = e.target.closest('[data-material]'); if (a) keep.set(a.dataset.material); });
    return;
  }

  // ---- Load estimator
  const status = $('#status');
  const calc = $('#calc'), out = $('#out'), convoy = $('#fleet'), detail = $('#detail'), use = $('#use');
  let estimate = null;
  const num = id => { const v = parseFloat($(id).value.replace(/,/g, '')); return v > 0 ? v : 0; };
  // Each bar is one truck bed, filled with a photo of the chosen material
  const mini = (fill, tex) => `<span class="bed"><i style="height:${Math.round(fill * 100)}%;background-image:url(img/t-${tex}.jpg)"></i></span>`;
  function run() {
    const m = $('input[name=m]:checked', calc), L = num('#len'), W = num('#wid'), D = num('#dep');
    if (!L || !W || !D) {
      estimate = null; use.disabled = true; convoy.innerHTML = '';
      out.textContent = 'Enter length, width and depth'; detail.textContent = 'Use numbers above zero in all three boxes.';
      return;
    }
    const yards = L * W * D / 324, tons = yards * m.dataset.d;
    const exact = Math.max(tons / TRUCK_TONS, yards / TRUCK_YARDS), loads = Math.max(1, Math.ceil(exact - .05)) /* a load can run 5% over */;
    const last = Math.min(1, exact - (loads - 1)), show = loads > 6 ? 5 : loads;
    const f = n => n < 10 ? n.toFixed(1).replace('.0', '') : Math.round(n).toLocaleString();
    out.textContent = `${loads.toLocaleString()} ${loads === 1 ? 'load' : 'loads'} of ${m.value.toLowerCase()}`;
    convoy.innerHTML = Array.from({ length: show }, (_, i) => mini(i === loads - 1 ? Math.max(last, .08) : 1, m.dataset.t)).join('') + (loads > 6 ? `<b>+${(loads - 5).toLocaleString()} more</b>` : '');
    detail.textContent = `About ${f(tons)} tons, or ${f(yards)} cubic yards, on tri-axle trucks. Order around 10% extra if you’ll compact it.`;
    estimate = { material: m.value, loads, L, W, D, tons: f(tons) };
    use.disabled = false;
  }
  calc.addEventListener('input', run);
  calc.addEventListener('submit', e => e.preventDefault());
  const chosen = keep.take();
  if (chosen) {
    const chip = $(`input[value="${chosen}"]`, calc);
    if (chip) chip.checked = true;
    $('#t-mat').value = chosen;
    if (!$('#t-mat').value) $('#t-mat').value = 'Not sure yet';
  }
  run();
  use.addEventListener('click', () => {
    if (!estimate || !$('#t-mat')) return;
    $('#t-mat').value = estimate.material; $('#t-loads').value = estimate.loads;
    const note = $('#t-note'), line = `Area: ${estimate.L} x ${estimate.W} ft, ${estimate.D} in deep (about ${estimate.tons} tons).`;
    note.value = [line, note.value.replace(/^Area: .*? tons\)\.\s*/, '')].filter(Boolean).join('\n');
    status.textContent = `Added ${estimate.loads} ${estimate.loads === 1 ? 'load' : 'loads'} of ${estimate.material.toLowerCase()}. Now add where it’s going.`;
    $('#quote').scrollIntoView();
    $('#t-to').focus({ preventScroll: true });
  });

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-pick],[data-ticket]');
    if (!a) return;
    if (a.dataset.pick) { if ($('#t-mat')) $('#t-mat').value = a.dataset.pick; $(`input[value="${a.dataset.pick}"]`, calc).checked = true; run(); }
    else if ($('#t-mat')) $('#t-mat').value = a.dataset.ticket;
  });

  // ---- Load ticket
  const form = $('#ticket');
  form.noValidate = true;
  const now = new Date();
  $('#t-date').min = new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const ok = el => el.type === 'date' ? !el.value || el.value >= el.min : el.type === 'tel' ? /^1?\d{10}$/.test(el.value.replace(/\D/g, '')) : el.value.trim() !== '';
  function check(el) {
    const good = ok(el), id = el.id + '-err';
    let msg = document.getElementById(id);
    if (good) { msg?.remove(); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
    else if (!msg) {
      msg = Object.assign(document.createElement('span'), { id, className: 'err', textContent: el.dataset.err });
      el.after(msg); el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', id);
    }
    return good;
  }
  const required = [...form.querySelectorAll('[data-err]')];
  required.forEach(el => el.addEventListener('input', () => el.hasAttribute('aria-invalid') && check(el)));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const bad = required.filter(el => !check(el));
    if (bad.length) { bad[0].focus(); return; }
    const send = $('button[type=submit]', form);
    send.disabled = true; send.textContent = 'Sending…'; $('#fail').textContent = '';
    try {
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(form)).toString() });
      if (!r.ok) throw 0;
      const done = Object.assign(document.createElement('div'), { className: 'ticket sent', tabIndex: -1 });
      done.innerHTML = '<h2>Load ticket sent</h2><p>Dispatch will call you with a price and a delivery time.</p><p>If the job is today, call <a href="tel:+14235550142">423-555-0142</a> so we can check trucks right away.</p>';
      form.replaceWith(done); done.focus({ preventScroll: true }); $('#quote').scrollIntoView();
    } catch {
      send.disabled = false; send.textContent = 'Send load ticket';
      $('#fail').innerHTML = 'The ticket didn’t send. Check your connection and try again, or call <a href="tel:+14235550142">423-555-0142</a>.';
    }
  });
})();
