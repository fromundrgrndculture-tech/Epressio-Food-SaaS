import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { randomUUID as uid, scryptSync, timingSafeEqual } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const assert = (ok, message = 'Dati non validi', status = 400) => {
  if (!ok) throw Object.assign(Error(message), { status })
}
const str = (v, max = 64, min = 1) => {
  assert(typeof v === 'string' && v.trim().length >= min && v.length <= max)
  return v.trim()
}
const num = (n, a, b) => {
  assert(Number.isInteger(n) && n >= a && n <= b)
  return n
}
export function clock() {
  const t = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date())
  const [day, time] = t.split(' '),
    [h, m] = time.split(':')
  return { day, minute: 60 * h + +m }
}
const seed = () =>
  [
    ['Focaccia Iblea', 'Forno', 850, 5, 'Ricotta, basilico e pomodoro confit'],
    ['Panino alla brace', 'Griglia', 1100, 7, 'Manzo, cipolla rossa e provola'],
    ['Patate novelle', 'Contorni', 450, 3, 'Rosmarino e sale marino'],
    ['Crêpe al pistacchio', 'Dolci', 650, 4, 'Crema al pistacchio e granella'],
    ['Limonata', 'Bevande', 350, 1, 'Limone, menta e ghiaccio'],
  ].map(([name, category, cents, min, info], i) => ({
    id: uid(),
    name,
    category,
    cents,
    min,
    info,
    active: true,
    extras: i < 2 ? [{ name: 'Provola extra', cents: 100 }] : [],
  }))
export function slots(cfg, orders, day, now = clock()) {
  const out = [],
    active = orders.filter((o) => o.status !== 'cancelled')
  for (let m = cfg.open; m < cfg.close; m += 15) {
    const left =
      cfg.capacity -
      active.filter((o) => o.slot === m).reduce((s, o) => s + o.load, 0)
    const tables = cfg.tables
      .map((seats, i) => ({ seats, no: i + 1 }))
      .filter(
        (t) =>
          m + 90 <= cfg.close &&
          !active.some((o) => o.table === t.no && Math.abs(o.slot - m) < 90),
      )
      .sort((a, b) => a.seats - b.seats)
    out.push({
      m,
      left,
      tables,
      ok:
        !cfg.paused &&
        (day > now.day || (day === now.day && m >= now.minute + 15)),
    })
  }
  return out
}
export function quote(menu, items) {
  assert(
    Array.isArray(items) && items.length > 0 && items.length <= 40,
    'Controlla il carrello',
  )
  let total = 0,
    load = 0
  const lines = items.map((i) => {
    let p = menu.find((x) => x.id === i?.id && x.active)
    assert(p, 'Piatto non disponibile', 409)
    let qty = num(i.qty, 1, 25)
    assert(Array.isArray(i.extra) && new Set(i.extra).size === i.extra.length)
    let extras = i.extra.map((j) => p.extras[num(j, 0, p.extras.length - 1)])
    total += qty * extras.reduce((s, x) => s + x.cents, p.cents)
    load += p.min * qty
    return { name: p.name, qty, extra: extras.map((e) => e.name) }
  })
  return { total, load, lines }
}
export function app(file = 'food.sqlite') {
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS shops(slug TEXT PRIMARY KEY,email TEXT UNIQUE,salt TEXT,hash BLOB,cfg TEXT);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,slug TEXT,expiry INTEGER);
 CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY,slug TEXT,day TEXT,rid TEXT,body TEXT,UNIQUE(slug,rid));
 CREATE INDEX IF NOT EXISTS dates ON tickets(slug,day)`)
  const one = (q, ...p) => db.prepare(q).get(...p),
    run = (q, ...p) => db.prepare(q).run(...p)
  const records = (s, d) =>
    db
      .prepare('SELECT body FROM tickets WHERE slug=? AND day=? ORDER BY rowid')
      .all(s, d)
      .map((x) => JSON.parse(x.body))
  function save(s, o, key) {
    run(
      'INSERT INTO tickets VALUES(?,?,?,?,?)',
      o.id,
      s,
      o.day,
      key,
      JSON.stringify(o),
    )
  }
  function api(req, res, path, url, b) {
    const now = clock(),
      token = req.headers.cookie?.match(/(?:^|; )ef=([a-f0-9-]+)/)?.[1] || ''
    const owner = one(
      'SELECT slug FROM sessions WHERE token=? AND expiry>?',
      token,
      Date.now(),
    )?.slug
    function session(s) {
      run('DELETE FROM sessions WHERE token=? OR expiry<=?', token, Date.now())
      const t = uid()
      if (s)
        run('INSERT INTO sessions VALUES(?,?,?)', t, s, Date.now() + 86400000)
      res.setHeader(
        'Set-Cookie',
        'ef=' +
          t +
          '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' +
          (s ? 86400 : 0) +
          (process.env.SECURE_COOKIE ? ' ; Secure' : ''),
      )
      return { slug: s }
    }
    if (path === 'me' && !b) return { owner, now }
    if (path === 'logout' && b) return session(null)
    if (path === 'demo' && b) {
      const slug = 'demo-' + uid().slice(0, 10),
        cfg = {
          name: 'Orto & Brace',
          menu: seed(),
          open: 0,
          close: 1440,
          capacity: 45,
          tables: [2, 2, 4, 4, 6],
          paused: false,
          rev: 1,
          demo: true,
        }
      run(
        'INSERT INTO shops VALUES(?,NULL,NULL,NULL,?)',
        slug,
        JSON.stringify(cfg),
      )
      const m = Math.min(1335, Math.ceil(now.minute / 15) * 15)
      ;['new', 'working', 'ready', 'new', 'table'].forEach((state, i) => {
        const table = state === 'table',
          q = table
            ? { total: 0, load: 6, lines: [] }
            : quote(cfg.menu, [
                { id: cfg.menu[i].id, qty: 2, extra: [] },
                { id: cfg.menu[4].id, qty: 1, extra: [] },
              ])
        save(
          slug,
          {
            ...q,
            id: uid(),
            day: now.day,
            number: i + 1,
            name: ['Luca', 'Sofia', 'Anna', 'Pietro', 'Clara'][i],
            phone: '',
            note: i ? '' : 'Senza basilico',
            status: table ? 'booked' : state,
            slot: m + (i % 2) * 15,
            kind: table ? 'table' : 'pickup',
            table: table ? 1 : null,
            party: table ? 2 : 0,
          },
          uid(),
        )
      })
      return session(slug)
    }
    if (['login', 'register'].includes(path) && b) {
      const email = str(b.email, 160).toLowerCase(),
        pass = str(b.password, 128, 10)
      assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      const u = one('SELECT * FROM shops WHERE email=?', email)
      if (path === 'login') {
        assert(
          u && timingSafeEqual(scryptSync(pass, u.salt, 32), u.hash),
          'Credenziali errate',
          401,
        )
        return session(u.slug)
      }
      const slug = str(b.slug, 40, 3),
        salt = uid()
      assert(
        /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && !slug.startsWith('demo-'),
        'Link non valido',
      )
      assert(
        !u && !one('SELECT slug FROM shops WHERE slug=?', slug),
        'Email o link già utilizzato',
        409,
      )
      const cfg = {
        name: str(b.name),
        open: 720,
        close: 1380,
        capacity: 30,
        tables: [2, 4, 4],
        paused: true,
        rev: 1,
        menu: [],
      }
      run(
        'INSERT INTO shops VALUES(?,?,?,?,?)',
        slug,
        email,
        salt,
        scryptSync(pass, salt, 32),
        JSON.stringify(cfg),
      )
      return session(slug)
    }
    const slug = url.searchParams.get('s') || '',
      day = url.searchParams.get('d') || now.day
    assert(
      /^\d{4}-\d\d-\d\d$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().startsWith(day),
    )
    const shop = one('SELECT cfg FROM shops WHERE slug=?', slug)
    assert(shop, 'Locale non trovato', 404)
    let cfg = JSON.parse(shop.cfg),
      orders = records(slug, day),
      times = slots(cfg, orders, day, now)
    if (path === 'shop' && !b)
      return {
        cfg: { ...cfg, menu: cfg.menu.filter((p) => p.active) },
        times,
        day,
        now,
      }
    if (path === 'track' && !b) {
      let o = orders.find((o) => o.id === url.searchParams.get('id'))
      assert(o, 'Ordine non trovato', 404)
      return {
        status: o.status,
        number: o.number,
        slot: o.slot,
        total: o.total,
        table: o.table,
      }
    }
    if (path === 'submit' && b) {
      let key = str(b.key, 64, 32),
        prior = one(
          'SELECT body FROM tickets WHERE slug=? AND rid=?',
          slug,
          key,
        )
      if (prior) {
        const { id, day } = JSON.parse(prior.body)
        return { id, day }
      }
      assert(
        day >= now.day &&
          Date.parse(day) - Date.parse(now.day) <= 30 * 86400000,
        'Scegli una data entro 30 giorni',
      )
      let t = times.find((x) => x.m === b.slot && x.ok)
      assert(
        t && b.rev === cfg.rev,
        'Orario o menù cambiato. Aggiorna la pagina.',
        409,
      )
      assert(['pickup', 'table'].includes(b.kind))
      const table = b.kind === 'table',
        party = table ? num(b.party, 1, 20) : 0
      let no = table ? t.tables.find((x) => x.seats >= party)?.no : null
      assert(!table || no, 'Tavolo non più disponibile', 409)
      let q = table
        ? { lines: [], total: 0, load: 3 * party }
        : quote(cfg.menu, b.items)
      assert(q.load <= t.left, 'Fascia piena. Scegli un altro orario.', 409)
      const id = uid(),
        phone = str(b.phone, 22, 6)
      assert(
        /^[+0-9 ()-]+$/.test(phone) && phone.replace(/[^0-9]/g, '').length >= 6,
        'Telefono non valido',
      )
      save(
        slug,
        {
          ...q,
          id,
          day,
          slot: b.slot,
          number: orders.length + 1,
          kind: table ? 'table' : 'pickup',
          party,
          table: no,
          name: str(b.name),
          phone,
          note: str(b.note || '', 250, 0),
          status: table ? 'booked' : 'new',
        },
        key,
      )
      return { id, day }
    }
    assert(owner === slug, 'Accesso al locale richiesto', 403)
    if (path === 'desk' && !b) return { cfg, orders, times, day, now }
    assert(b)
    if (path === 'state') {
      let o = orders.find((x) => x.id === b.id)
      assert(
        o &&
          o.status === b.from &&
          {
            new: ['working', 'cancelled'],
            working: ['ready', 'cancelled'],
            ready: ['done'],
            booked: ['seated', 'cancelled'],
            seated: ['done'],
          }[o.status]?.includes(b.to),
        'Stato non aggiornato',
        409,
      )
      o.status = b.to
      run(
        'UPDATE tickets SET body=? WHERE slug=? AND id=?',
        JSON.stringify(o),
        slug,
        o.id,
      )
      return {}
    }
    assert(cfg.rev === b.rev, 'Aggiorna i dati prima di salvare', 409)
    if (path === 'settings') {
      let open = num(b.open, 0, 1425),
        close = num(b.close, 15, 1440)
      assert(
        open < close && open % 15 === 0 && close % 15 === 0,
        'Usa quarti d’ora, apertura prima della chiusura',
      )
      assert(Array.isArray(b.tables) && b.tables.length <= 80)
      let tables = b.tables.map((n) => num(n, 1, 20))
      const capacity = num(b.capacity, 1, 600)
      const loads = new Map()
      for (let row of db
        .prepare('SELECT body FROM tickets WHERE slug=? AND day>=?')
        .all(slug, now.day)) {
        const o = JSON.parse(row.body)
        if (['done', 'cancelled'].includes(o.status)) continue
        const k = o.day + '-' + o.slot
        loads.set(k, (loads.get(k) || 0) + o.load)
        assert(
          o.slot >= open &&
            o.slot + (o.table ? 90 : 15) <= close &&
            loads.get(k) <= capacity &&
            (!o.table || tables[o.table - 1] >= o.party),
          'Modifica incompatibile con le richieste attive',
          409,
        )
      }
      Object.assign(cfg, {
        name: str(b.name),
        open,
        close,
        capacity,
        tables,
        paused: !!b.paused,
      })
    } else if (path === 'product') {
      let i = cfg.menu.findIndex((p) => p.id === b.id)
      assert(b.id === undefined || i >= 0)
      assert(Array.isArray(b.extras) && b.extras.length <= 24)
      const p = {
        id: b.id || uid(),
        name: str(b.name),
        category: str(b.category),
        info: str(b.info || '', 250, 0),
        active: !!b.active,
        cents: num(b.cents, 0, 100000),
        min: num(b.min, 1, 120),
        extras: b.extras.map((e) => ({
          name: str(e.name),
          cents: num(e.cents, 0, 10000),
        })),
      }
      if (i < 0) cfg.menu.push(p)
      else cfg.menu[i] = p
    } else assert(false)
    cfg.rev++
    run('UPDATE shops SET cfg=? WHERE slug=?', JSON.stringify(cfg), slug)
    return {}
  }
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
    res.setHeader('Referrer-Policy', 'no-referrer')
    let tx = false
    try {
      const url = new URL(req.url, 'http://localhost'),
        path = url.pathname
      if (!path.startsWith('/api/')) {
        const name = ['/app.js', '/style.css'].includes(path)
          ? path
          : '/index.html'
        res.setHeader(
          'Content-Type',
          ({ '/app.js': 'text/javascript', '/style.css': 'text/css' }[name] ||
            'text/html') + ';charset=utf-8',
        )
        return res.end(readFileSync(new URL('./web' + name, import.meta.url)))
      }
      res.setHeader('Content-Type', 'application/json')
      let body = null
      if (req.method === 'POST') {
        assert(
          req.headers['content-type'] === 'application/json' &&
            req.headers['x-food'] === '1',
          'Richiesta non valida',
          403,
        )
        let raw = ''
        req.setEncoding('utf8')
        for await (const part of req) {
          raw += part
          assert(raw.length <= 40000)
        }
        body = JSON.parse(raw)
        assert(body && typeof body === 'object')
        db.exec('BEGIN IMMEDIATE')
        tx = true
      } else assert(req.method === 'GET')
      const result = api(req, res, path.slice(5), url, body)
      if (tx) db.exec('COMMIT')
      tx = false
      res.end(JSON.stringify(result))
    } catch (e) {
      if (tx) db.exec('ROLLBACK')
      res.statusCode = e.status || 400
      res.end(
        JSON.stringify({
          error: e.status ? e.message : 'Richiesta non valida',
        }),
      )
    }
  })
  server.on('close', () => db.close())
  return server
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  app().listen(+process.env.PORT || 3030, process.env.HOST || '127.0.0.1')
