const $ = (q) => document.querySelector(q),
  main = $('main')
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
const money = (c) =>
    (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }),
  time = (m) =>
    String(Math.floor(m / 60)).padStart(2, '0') +
    ':' +
    String(m % 60).padStart(2, '0')
const btn = (a, t, c = '') =>
  `<button type="button" class="${c}" data-a="${a}">${t}</button>`
const field = (k, l, v = '', type = 'text', attrs = 'required') =>
  `<label>${l}<input name="${k}" type="${type}" value="${esc(v)}" ${attrs}></label>`
const check = (k, l, v) =>
  `<label class="row"><input type="checkbox" name="${k}" ${v ? 'checked' : ''}>${l}</label>`
const brand = '<strong class="brand"><b>e!</b> Epressio Food</strong>'
const pub = location.pathname.startsWith('/r/'),
  params = new URLSearchParams(location.search),
  track = params.get('id')
let slug = pub ? location.pathname.split('/')[2] : '',
  day = params.get('d') || '',
  data,
  cfg,
  page = 'Cucina',
  cart = [],
  party = 2,
  table = false,
  key = crypto.randomUUID(),
  serial = 0
const status = {
  new: 'Da iniziare',
  working: 'In preparazione',
  ready: 'Pronti',
  booked: 'Prenotato',
  seated: 'Al tavolo',
  done: 'Completato',
  cancelled: 'Annullato',
}
const next = {
  new: ['working', 'Inizia'],
  working: ['ready', 'Segna pronto'],
  ready: ['done', 'Consegnato'],
  booked: ['seated', 'Fai accomodare'],
  seated: ['done', 'Libera tavolo'],
}
async function api(path, body) {
  const r = await fetch(
    '/api/' +
      path +
      '?' +
      new URLSearchParams({ s: slug, d: day, id: track || '' }),
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-food': '1' },
          body: JSON.stringify(body),
        }
      : {},
  )
  const result = await r.json()
  if (!r.ok) throw Error(result.error)
  return result
}
function auth(reg = false) {
  main.innerHTML = `<section class="intro"><div>${brand}<h1>Sala e cucina,<br>allo stesso ritmo.</h1><p>Un’unica agenda per ritiri, tavoli e comande.</p>${btn('demo', 'Prova il turno demo →', 'lime')}<p><small>Locale di prova con dati inventati</small></p></div>
 <form data-f="${reg ? 'register' : 'login'}"><h2>${reg ? 'Crea il tuo locale' : 'Accesso ristoratori'}</h2>${reg ? field('name', 'Nome locale') + field('slug', 'Indirizzo pubblico /r/…', '', 'text', 'required minlength="3" maxlength="40" pattern="[a-z0-9]+(-[a-z0-9]+)*"') : ''}
 ${field('email', 'Email', '', 'email')}${field('password', 'Password · minimo 10 caratteri', '', 'password', 'required minlength="10"')}<button>${reg ? 'Crea locale' : 'Accedi'}</button>${btn(reg ? 'login' : 'register', reg ? 'Ho già un account' : 'Registra un locale', 'light')}</form></section>`
}
function ticket(o) {
  const n = next[o.status]
  return `<article><div class="row split"><b>#${o.number} · ${esc(o.name)}</b><strong>${time(o.slot)}</strong></div><small>${esc(o.phone)} ${o.table ? `Tavolo ${o.table} · ${o.party} pers. · ${status[o.status]}` : money(o.total) + ' · ' + o.load + ' min'}</small>
 ${o.lines.map((l) => `<p><b>${l.qty} ×</b> ${esc(l.name)}<small>${esc(l.extra.join(', '))}</small></p>`).join('')}
 ${o.note ? `<aside>${esc(o.note)}</aside>` : ''}
 ${n ? `<footer>${btn('state:' + o.id + ':' + n[0], n[1])}${['new', 'working', 'booked'].includes(o.status) ? btn('state:' + o.id + ':cancelled', 'Annulla', 'light') : ''}</footer>` : status[o.status]}</article>`
}
const dateInput = () =>
  field(
    'date',
    'Giorno',
    day,
    'date',
    pub
      ? `min="${data.now.day}" max="${new Date(Date.parse(data.now.day) + 30 * 86400000).toISOString().slice(0, 10)}"`
      : 'required',
  )
function desk() {
  const orders = data.orders.slice().sort((a, b) => a.slot - b.slot),
    active = orders.filter((o) => next[o.status]),
    tables = active.filter((o) => o.table)
  let html = ''
  if (page === 'Cucina')
    html = `<div class="metrics">${[
      ['Ritiri aperti', active.length - tables.length],
      ['Coperti attivi', tables.reduce((s, o) => s + o.party, 0)],
      [
        'Consegnato',
        money(
          orders.reduce((s, o) => s + (o.status === 'done' ? o.total : 0), 0),
        ),
      ],
    ]
      .map(([l, v]) => `<section>${l}<h2>${v}</h2></section>`)
      .join('')}</div>
 <div class="board">${['new', 'working', 'ready']
   .map((s) => {
     const list = orders.filter((o) => o.status === s)
     return `<section class="${s}"><h3>${status[s]} · ${list.length}</h3>${list.map(ticket).join('') || '<small>Nessuna comanda</small>'}</section>`
   })
   .join('')}</div>`
  if (['Sala', 'Storico'].includes(page))
    html = `<div class="grid">${(page === 'Sala' ? tables : orders.filter((o) => !next[o.status])).map(ticket).join('') || 'Nessuna richiesta per questa data'}</div>`
  if (page === 'Menù')
    html =
      btn('edit', '+ Nuovo piatto') +
      `<div class="grid">${cfg.menu.map((p) => `<article><small>${esc(p.category)} · ${p.active ? 'Disponibile' : 'Nascosto'}</small><h3>${esc(p.name)}</h3><p>${money(p.cents)} · ${p.min} minuti</p>${btn('edit:' + p.id, 'Modifica', 'light')}</article>`).join('')}</div>`
  if (page === 'Locale')
    html = `<form data-f="settings">${field('name', 'Locale', cfg.name)}<div class="row">${field('open', 'Apertura', time(cfg.open))}${field('close', 'Chiusura', time(cfg.close))}</div><small>Orario giornaliero in quarti d’ora, fino alle 24:00.</small>${field('capacity', 'Minuti di lavoro disponibili ogni 15 minuti', cfg.capacity, 'number')}${field('tables', 'Posti per tavolo, separati da virgola', cfg.tables.join(', '), 'text', '')}<small>Tavoli da 90 minuti. Ogni coperto occupa 3 minuti di cucina nella fascia di arrivo.</small>${check('paused', 'Sospendi nuove richieste', cfg.paused)}<button>Salva impostazioni</button></form>`
  main.innerHTML = `<header>${brand}<b>${esc(cfg.name)} ${cfg.demo ? '· Demo' : ''}</b><a href="/r/${slug}" target="_blank" rel="noopener">Pagina clienti ↗</a>${btn('logout', 'Esci', 'light')}</header>
 <nav>${['Cucina', 'Sala', 'Storico', 'Menù', 'Locale'].map((t) => btn('page:' + t, t, t === page ? '' : 'light')).join('')}</nav>
 ${cfg.paused ? '<aside>Ricezione sospesa. Per aprire, vai su Locale.</aside>' : ''}
 <div class="row split"><h1>${page}</h1>${['Cucina', 'Sala', 'Storico'].includes(page) ? dateInput() : ''}</div>${html}`
}
function edit(id) {
  const p = cfg.menu.find((x) => x.id === id) || {
    active: true,
    extras: [],
    min: 5,
  }
  page = 'Scheda'
  main.innerHTML = `<form data-f="product:${id || ''}"><h2>Scheda piatto</h2>${field('name', 'Nome', p.name) + field('category', 'Categoria', p.category) + field('info', 'Descrizione e allergeni', p.info, 'text', 'maxlength="250"') + field('cents', 'Prezzo in euro', p.cents / 100 || 0, 'number', 'min="0" step=".01" required') + field('min', 'Minuti di cucina', p.min, 'number')}<label>Extra, uno per riga (es. Salsa = 0,50)<textarea name="extras">${esc(p.extras.map((e) => e.name + ' = ' + e.cents / 100).join('\n'))}</textarea></label>${check('active', 'Disponibile', p.active)}<button>Salva</button>${btn('page:Menù', 'Indietro', 'light')}</form>`
}

function shop() {
  const old = $('form[data-f=submit]'),
    fields = old && new FormData(old)
  const load = table ? party * 3 : cart.reduce((s, x) => s + x.qty * x.min, 0)
  const options = data.times.filter(
    (t) =>
      t.ok &&
      t.left >= load &&
      (!table || t.tables.some((x) => x.seats >= party)),
  )
  main.innerHTML = `<header>${brand}<small>${cfg.demo ? 'Locale demo · usa dati fittizi' : 'Servizio online'}</small></header><h1>${esc(cfg.name)}</h1>
 <nav>${btn('pickup', 'Ordina da asporto', table ? 'light' : '')}${btn('table', 'Prenota un tavolo', table ? '' : 'light')}</nav>
 ${cfg.paused ? '<aside>Il locale ha sospeso le richieste.</aside>' : ''}
 ${!table ? '<a class="jump" href="#cart">Carrello (' + cart.length + ') ↓</a>' : ''}<div class="store"><section>${table ? `<article><h2>Quanti siete?</h2><div class="row">${btn('minus', '−', 'light')}<b>${party}</b>${btn('plus', '+', 'light')}</div><p>Il tavolo è riservato per 90 minuti.</p></article>` : cfg.menu.map((p) => `<form data-f="add:${p.id}"><small>${esc(p.category)}</small><h2>${esc(p.name)}</h2><div>${esc(p.info)}</div>${p.extras.map((x, i) => check('e' + i, esc(x.name) + ' + ' + money(x.cents))).join('')}<div class="row">${field('qty', 'Quantità', 1, 'number', 'min="1" max="25" required')}<button class="light">+ Aggiungi · ${money(p.cents)}</button></div></form>`).join('') || 'Menù in preparazione'}</section>
 <section id="cart"><form data-f="submit"><h2>${table ? 'Prenotazione' : 'Il tuo ordine'}</h2>
 ${table ? '' : cart.map((x, i) => `<div class="row split"><span>${x.qty} × ${esc(x.name)} <small>${esc(x.caption)}</small></span>${btn('remove:' + i, '×', 'light')}</div>`).join('') + `<b>Totale ${money(cart.reduce((s, x) => s + x.price * x.qty, 0))}</b><small>Pagamento al ritiro</small>`}
 ${dateInput()}<label>${table ? 'Arrivo' : 'Ritiro'} · ora italiana<select name="slot" required>${options.map((t) => `<option value="${t.m}">${time(t.m)}</option>`).join('') || '<option value="">Nessun orario disponibile</option>'}</select></label>
 ${field('name', 'Nome')}${field('phone', 'Telefono', '', 'tel', 'minlength="6" required')}${field('note', 'Note', '', 'text', 'maxlength="250"')}
 <button ${(!table && !cart.length) || !options.length ? 'disabled' : ''}>${table ? 'Conferma prenotazione' : 'Invia ordine'}</button></form></section></div>`
  if (fields)
    for (let k of ['name', 'phone', 'note', 'slot']) {
      const el = $(`[name=${k}]`),
        v = fields.get(k)
      if (k !== 'slot' || Array.from(el.options).some((o) => o.value === v))
        el.value = v
    }
}
async function refresh(auto = false) {
  const n = ++serial
  const d = await api(track && pub ? 'track' : pub ? 'shop' : 'desk')
  if (n !== serial) return
  if (pub && track) {
    main.innerHTML = `${brand}<article><h1>${d.table ? 'Tavolo ' + d.table : 'Ritiro'} · #${d.number}</h1><h2>${{ new: 'Ricevuto', ready: 'Pronto per il ritiro' }[d.status] || status[d.status]}</h2><p>${esc(day)} · ${time(d.slot)} ${d.table ? '' : '· ' + money(d.total)}</p><p>Conserva questo link per controllare lo stato.</p><a href="/r/${encodeURIComponent(slug)}">Torna al locale</a></article>`
    return
  }
  if (
    auto &&
    (!['Cucina', 'Sala', 'Storico'].includes(page) ||
      $('input:focus') ||
      JSON.stringify([d.orders, d.cfg]) === JSON.stringify([data.orders, cfg]))
  )
    return
  data = d
  cfg = d.cfg
  day = d.day
  pub ? shop() : desk()
}
document.addEventListener('change', async (e) => {
  if (e.target.name === 'date' && e.target.value) {
    const old = day
    day = e.target.value
    try {
      await refresh()
    } catch (ex) {
      day = old
      e.target.value = old
      alert(ex.message)
    }
  }
})
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-a]')
  if (!a) return
  const [act, id, to] = a.dataset.a.split(':')
  try {
    if (act === 'register' || act === 'login') return auth(act === 'register')
    if (act === 'demo' || act === 'logout') {
      await api(act, {})
      location.href = '/'
      return
    }
    if (act === 'page') {
      page = id
      await refresh()
      return
    }
    if (act === 'edit') return edit(id)
    if (act === 'state') {
      const o = data.orders.find((x) => x.id === id)
      if (
        to === 'cancelled' &&
        !confirm('Annullare la richiesta #' + o.number + '?')
      )
        return
      await api('state', { id, to, from: o.status })
      await refresh()
      return
    }
    if (act === 'remove') cart.splice(+id, 1)
    if (act === 'pickup' || act === 'table') table = act === 'table'
    if (act === 'minus' || act === 'plus')
      party = Math.min(20, Math.max(1, party + (act === 'plus' ? 1 : -1)))
    shop()
  } catch (ex) {
    alert(ex.message)
  }
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const form = e.target,
    b = Object.fromEntries(new FormData(form)),
    [act, id] = form.dataset.f.split(':')
  const submit = form.querySelector('button:not([type])')
  submit.disabled = true
  try {
    if (['login', 'register'].includes(act)) {
      await api(act, b)
      location.href = '/'
      return
    }
    if (act === 'add') {
      const p = cfg.menu.find((x) => x.id === id),
        extra = p.extras.map((_, i) => i).filter((i) => b['e' + i])
      cart.push({
        id,
        qty: +b.qty,
        extra,
        min: p.min,
        name: p.name,
        caption: extra.map((i) => p.extras[i].name).join(', '),
        price: extra.reduce((s, i) => s + p.extras[i].cents, p.cents),
        rev: cfg.rev,
      })
      shop()
      return
    }
    if (act === 'submit') {
      if (!table && cart.some((x) => x.rev !== cfg.rev))
        throw Error('Menù cambiato. Rimuovi i piatti e aggiungili di nuovo.')
      const r = await api('submit', {
        ...b,
        rev: cfg.rev,
        slot: +b.slot,
        key,
        kind: table ? 'table' : 'pickup',
        party,
        items: cart.map(({ id, qty, extra }) => ({ id, qty, extra })),
      })
      location.href = location.pathname + '?d=' + r.day + '&id=' + r.id
      return
    }
    const minutes = (s) => {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(s))
        throw Error('Usa il formato HH:MM')
      return +s.slice(0, 2) * 60 + +s.slice(3)
    }
    const cents = (s) => Math.round(Number(s.replace(',', '.')) * 100)
    if (act === 'product')
      Object.assign(b, {
        id: id || undefined,
        min: +b.min,
        cents: cents(b.cents),
        extras: b.extras
          .split('\n')
          .filter((x) => x.trim())
          .map((x) => {
            const [name, v] = x.split('=')
            if (!v?.trim()) throw Error('Indica nome = prezzo per ogni extra')
            return { name, cents: cents(v) }
          }),
      })
    else
      Object.assign(b, {
        open: minutes(b.open),
        close: minutes(b.close),
        capacity: +b.capacity,
        tables: b.tables.trim() ? b.tables.split(',').map(Number) : [],
      })
    await api(act, { ...b, rev: cfg.rev })
    if (act === 'product') page = 'Menù'
    await refresh()
  } catch (ex) {
    alert(ex.message)
    if (act === 'submit') refresh().catch(() => {})
  } finally {
    submit.disabled = false
  }
})
try {
  if (!pub) slug = (await api('me')).owner
  if (slug) {
    await refresh()
    if (!pub || track)
      setInterval(() => {
        if (!document.hidden)
          refresh(true)
            .then(() => $('#offline')?.remove())
            .catch(() => {
              if (!$('#offline'))
                main.insertAdjacentHTML(
                  'afterbegin',
                  '<aside id="offline">Aggiornamento sospeso. Verifica la connessione o accedi di nuovo.</aside>',
                )
            })
      }, 5000)
  } else auth()
} catch (ex) {
  main.textContent = ex.message
}
