const { default: test } = await import('node:test')
const { default: assert } = await import('node:assert/strict')
const { app, clock } = await import('./server.js')
const day = new Date(Date.parse(clock().day) + 86400000)
  .toISOString()
  .slice(0, 10)
async function setup(t) {
  const s = app(':memory:')
  await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve))
  t.after(() => s.close())
  async function call(path, body, code = 200, shop = slug, session = cookie) {
    const r = await fetch(
      `http://127.0.0.1:${s.address().port}/api/${path}?s=${shop}&d=${day}`,
      {
        method: body ? 'POST' : 'GET',
        headers: {
          cookie: session,
          'content-type': 'application/json',
          'x-food': '1',
        },
        body: JSON.stringify(body),
      },
    )
    const json = await r.json()
    assert.ok(
      [].concat(code).includes(r.status),
      JSON.stringify(json).slice(0, 100),
    )
    return { ...json, cookie: r.headers.get('set-cookie')?.split(';')[0] }
  }
  let slug = '',
    cookie = ''
  ;({ slug, cookie } = await call('demo', {}))
  const { cfg } = await call('shop')
  const order = () => ({
    rev: 1,
    slot: 720,
    key: crypto.randomUUID(),
    name: 'Prova',
    phone: '123456789',
    kind: 'pickup',
    items: [{ id: cfg.menu[0].id, qty: 1, extra: [0] }],
  })
  return { call, order, slug, cfg }
}
test('accesso separato tra locali e visitatori', async (t) => {
  const { call, slug } = await setup(t)
  const other = await call('demo', {}, 200, '', '')
  await call('desk', undefined, 403, slug, other.cookie)
  await call('desk', undefined, 403, slug, '')
  assert.equal((await call('shop')).orders, undefined)
})
test('un solo ordine per chiave, prezzo deciso dal server, stato concorrente', async (t) => {
  const { call, order } = await setup(t),
    b = { ...order(), total: 1 }
  const ids = await Promise.all(
    Array.from({ length: 15 }, () => call('submit', b)),
  )
  assert.equal(new Set(ids.map((x) => x.id)).size, 1)
  const { orders } = await call('desk')
  assert.equal(orders.length, 1)
  assert.equal(orders[0].total, 950)
  const state = { id: ids[0].id, from: 'new', to: 'working' }
  await call('state', state)
  await call('state', state, 409)
  await call('state', { ...state, from: 'working', to: 'ready' })
  await call('state', { ...state, from: 'ready', to: 'done' })
})
test('ultima fascia contesa e recupero dopo annullamento', async (t) => {
  const { call, order } = await setup(t)
  const b = order()
  b.items[0].qty = 9
  const id = (await call('submit', b)).id
  await call('submit', order(), 409)
  await call('state', { id, from: 'new', to: 'cancelled' })
  await call('submit', order())
})
test('tavolo da sei occupato per 90 minuti e carico cucina condiviso', async (t) => {
  const { call, order } = await setup(t)
  const table = (slot) => ({ ...order(), kind: 'table', party: 6, slot })
  await call('submit', table(720))
  await call('submit', table(795), 409)
  await call('submit', table(810))
  const b = order()
  b.items[0].qty = 6
  await call('submit', b, 409)
})
test('registrazione, pausa, menu, login e revisione', async (t) => {
  const { call, order } = await setup(t)
  const u = {
    email: 'test@example.org',
    password: 'test-password',
    name: 'Test',
    slug: 'test',
  }
  const { cookie } = await call('register', u)
  const admin = (p, b, c = 200) => call(p, b, c, u.slug, cookie)
  await admin('submit', { ...order(), kind: 'table', party: 2 }, 409)
  const p = {
    rev: 1,
    name: 'Piatto',
    active: true,
    min: 1,
    category: 'Cena',
    extras: [],
    cents: 500,
  }
  await admin('product', p)
  await admin('product', p, 409)
  await admin('settings', {
    name: 'Test',
    rev: 2,
    open: 600,
    close: 1200,
    capacity: 10,
    tables: [2],
    paused: false,
  })
  await admin('submit', { ...order(), rev: 3, kind: 'table', party: 2 })
  await admin('logout', {})
  await admin('desk', undefined, 403)
  await call('login', { ...u, password: 'wrong-password' }, 401)
  assert.equal((await call('login', u)).slug, 'test')
})

for (const kind of ['table', 'pickup'])
  test(`20 richieste simultanee per una sola disponibilità ${kind}`, async (t) => {
    const { call, order } = await setup(t)
    const b = order()
    b.items[0].qty = 9
    const responses = await Promise.all(
      Array.from({ length: 20 }, async () => {
        const q = { ...b, kind, party: 6, key: crypto.randomUUID() }
        return call('submit', q, [200, 409])
      }),
    )
    assert.equal(responses.filter((x) => x.id).length, 1)
    assert.equal((await call('desk')).orders.length, 1)
  })
