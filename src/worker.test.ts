import { describe, it, expect, vi } from 'vitest'
import { env as _env } from 'cloudflare:workers'

// @jsquash WASM packages don't run in Miniflare — mock them
const fakeImageData = { data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]), width: 2, height: 1 }
vi.mock('@jsquash/jpeg/decode', () => ({ default: async () => fakeImageData }))
vi.mock('@jsquash/png/decode', () => ({ default: async () => fakeImageData }))

// @supabase/realtime-js uses net.Socket (Node.js) which isn't available in Miniflare
// Mock at the module level; the Supabase tests run against the deployed worker instead
const mockSingle = vi.fn().mockResolvedValue({ data: null, error: null })
const mockRange = vi.fn().mockResolvedValue({ data: [], error: null })
const mockIlike = vi.fn(() => ({ range: mockRange }))
const mockOrder = vi.fn(() => ({ range: mockRange, order: vi.fn(() => ({ range: mockRange })), ilike: mockIlike }))
const mockEq = vi.fn(() => ({ eq: mockEq, order: mockOrder, single: mockSingle, select: vi.fn(() => ({ single: mockSingle })) }))
const mockSelect = vi.fn(() => ({ eq: mockEq, order: mockOrder, single: mockSingle }))
const mockQuery = { select: mockSelect, eq: mockEq, order: mockOrder, range: mockRange, ilike: mockIlike, single: mockSingle }
const mockFrom = vi.fn(() => mockQuery)
const mockGetUser = vi.fn().mockResolvedValue({ data: { user: { id: 'test-user-id', email: 'test@test.com' } }, error: null })
const mockInsert = vi.fn(() => ({
  select: vi.fn(() => ({ single: vi.fn().mockResolvedValue({ data: { palette_id: 'new-id' }, error: null }) })),
}))
const mockUpdate = vi.fn(() => ({
  eq: vi.fn().mockReturnThis(),
  select: vi.fn(() => ({ single: vi.fn().mockResolvedValue({ data: { palette_id: 'test-id', is_shared: true }, error: null }) })),
}))
const mockDelete = vi.fn(() => ({
  eq: vi.fn().mockReturnThis(),
  select: vi.fn(() => ({ single: vi.fn().mockResolvedValue({ data: { palette_id: 'test-id' }, error: null }) })),
}))
const mockClient = { from: mockFrom, auth: { getUser: mockGetUser, signInWithPassword: vi.fn() } }

vi.mock('./supabase', () => ({
  createSupabaseClient: vi.fn(() => ({ ...mockClient, from: vi.fn(() => ({ ...mockQuery, data: [], error: null })) })),
  createSupabaseClientWithToken: vi.fn(() => ({
    ...mockClient,
    from: vi.fn(() => ({ ...mockQuery, insert: mockInsert, update: mockUpdate, delete: mockDelete })),
  })),
  extractBearerToken: vi.fn((req: Request) => req.headers.get('Authorization')?.slice(7) ?? null),
  verifyToken: vi.fn().mockResolvedValue({ id: 'test-user-id', email: 'test@test.com' }),
}))

const mockComplete = vi.fn()
vi.mock('@mistralai/mistralai', () => ({
  Mistral: class {
    agents = { complete: mockComplete }
  },
}))

import worker from './worker'

type Env = Parameters<typeof worker.fetch>[1]
const env = _env as unknown as Env

const ctx = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
} as unknown as ExecutionContext

function call(path: string, init?: RequestInit) {
  return worker.fetch(new Request(`http://localhost${path}`, init), env, ctx)
}

// ─── CORS ─────────────────────────────────────────────────────────────────────

describe('CORS preflight', () => {
  it('OPTIONS returns 204 with CORS headers', async () => {
    const res = await call('/', { method: 'OPTIONS' })
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
})

// ─── Palette ──────────────────────────────────────────────────────────────────

const paletteBody = {
  base: {
    preset: { id: 'preset-1', name: 'Material', stops: [100, 200, 300, 400, 500, 600, 700, 800, 900], min: 10, max: 90, easing: 'NONE' },
    colors: [
      {
        name: 'Blue',
        rgb: { r: 0, g: 0.47, b: 1 },
        hue: { shift: { min: 0, max: 0, value: 0, curve: 'LINEAR' }, isLocked: false },
        chroma: { shift: { min: 100, max: 100, value: 100, curve: 'LINEAR' }, isLocked: false },
        alpha: { isEnabled: false, backgroundColor: '#FFFFFF' },
      },
    ],
  },
  themes: [{ name: 'Default' }],
}

describe('POST /get-palette', () => {
  it('returns full PaletteData (compact: false)', async () => {
    const res = await call('/get-palette', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...paletteBody, compact: false }),
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { themes: unknown[] }
    expect(data).toHaveProperty('themes')
    expect(Array.isArray(data.themes)).toBe(true)
  })

  it('returns a flat array (compact: true)', async () => {
    const res = await call('/get-palette', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...paletteBody, compact: true }),
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as Array<{ shade: string; hex: string }>
    expect(Array.isArray(data)).toBe(true)
    expect(data.length).toBeGreaterThan(0)
    expect(data[0]).toHaveProperty('shade')
    expect(data[0]).toHaveProperty('hex')
    expect(data[0]).not.toHaveProperty('rgb')
  })
})

// ─── Generate code ────────────────────────────────────────────────────────────
describe('POST /generate-code — tailwind-v4', () => {
  const generate = async (colorSpace?: string) => {
    const res = await call('/generate-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...paletteBody, format: 'tailwind-v4', ...(colorSpace ? { colorSpace } : {}) }),
    })
    expect(res.status).toBe(200)
    return JSON.stringify(await res.json())
  }

  it('writes HEX values by default', async () => {
    const out = await generate()
    expect(out).toContain('--color-')
    expect(out).toContain('#')
    expect(out).not.toContain('oklch(')
  })

  it('keeps HEX values for a color space other than OKLCH', async () => {
    expect(await generate('RGB')).toBe(await generate())
  })

  it('writes oklch() values with colorSpace OKLCH', async () => {
    const out = await generate('OKLCH')
    expect(out).toContain('--color-')
    expect(out).toContain('oklch(')
  })
})

// ─── Color harmony ────────────────────────────────────────────────────────────

describe('POST /create-color-harmony', () => {
  it('returns all 6 harmonies when type is omitted', async () => {
    const res = await call('/create-color-harmony', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseColor: [255, 0, 0] }),
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as unknown[]
    expect(Array.isArray(data)).toBe(true)
    expect(data).toHaveLength(6)
  })

  it('returns a single COMPLEMENTARY harmony', async () => {
    const res = await call('/create-color-harmony', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseColor: [0, 128, 255], type: 'COMPLEMENTARY' }),
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { type: string; colors: unknown[] }
    expect(data.type).toBe('COMPLEMENTARY')
    expect(data.colors).toHaveLength(2)
  })
})

// ─── Dominant colors ──────────────────────────────────────────────────────────

describe('POST /extract-dominant-colors', () => {
  it('returns dominant colors from a 2x2 pixel image', async () => {
    // 2×2 RGBA: red, green, blue, white
    const pixels = [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]
    const res = await call('/extract-dominant-colors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageData: { data: pixels, width: 2, height: 2 }, colorCount: 3 }),
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as unknown[]
    expect(Array.isArray(data)).toBe(true)
  })
})

// ─── Supabase — public endpoints ──────────────────────────────────────────────

describe('GET /list-published-palettes', () => {
  it('returns 200 with an array', async () => {
    const res = await call('/list-published-palettes')
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(Array.isArray(data)).toBe(true)
  })

  it('respects the limit param', async () => {
    const res = await call('/list-published-palettes?page=1&limit=3')
    expect(res.status).toBe(200)
  })
})

describe('GET /get-published-palette/:id', () => {
  it('returns 404 when palette is not found', async () => {
    const res = await call('/get-published-palette/non-existent-id-000')
    // mock returns { data: null } → worker responds 404
    expect(res.status).toBe(404)
  })
})

// ─── Supabase — authenticated endpoints ───────────────────────────────────────

describe('GET /list-my-published-palettes', () => {
  it('returns 200 with an array when authenticated', async () => {
    const res = await call('/list-my-published-palettes', {
      headers: { Authorization: 'Bearer valid-token' },
    })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(Array.isArray(data)).toBe(true)
  })
})

describe('DELETE /unpublish-palette/:id', () => {
  it('returns 200 with the deleted palette', async () => {
    const res = await call('/unpublish-palette/test-id', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer valid-token' },
    })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { palette_id: string }
    expect(data.palette_id).toBe('test-id')
  })
})

// ─── AI ───────────────────────────────────────────────────────────────────────

describe('POST /generate-colors-from-prompts', () => {
  const color = { name: 'Blue', hex: '#0000FF', rgb: { r: 0, g: 0, b: 255 } }
  const palette = { primary: color, text: color, success: color, warning: color, alert: color }

  const generate = (body: unknown, ip: string, testEnv = env) =>
    worker.fetch(
      new Request('http://localhost/v1/generate-colors-from-prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
      testEnv,
      ctx,
    )

  const reply = (content: string) =>
    mockComplete.mockResolvedValue({ choices: [{ message: { content } }], usage: { promptTokens: 40, completionTokens: 300 } })

  it('returns the five colors with the tokens consumed', async () => {
    reply('```json\n' + JSON.stringify(palette) + '\n```')
    const res = await generate({ prompt: 'ocean' }, '10.0.0.1')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ...palette, usage: { promptTokens: 40, completionTokens: 300 } })
  })

  it('does not report hidden reasoning as consumed', async () => {
    mockComplete.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(palette) } }],
      usage: { promptTokens: 40, completionTokens: 3700, completion_tokens_details: { reasoning_tokens: 3400 } },
    })
    const data = (await (await generate({ prompt: 'ocean' }, '10.0.0.8')).json()) as { usage: unknown }
    expect(data.usage).toEqual({ promptTokens: 40, completionTokens: 300 })
  })

  it('uses the lowest reasoning level that the model accepts', async () => {
    mockComplete.mockClear()
    mockComplete.mockRejectedValueOnce(Object.assign(new Error('unsupported'), { statusCode: 400 }))
    reply(JSON.stringify(palette))
    expect((await generate({ prompt: 'ocean' }, '10.0.0.9')).status).toBe(200)
    expect(mockComplete.mock.calls.map(([request]) => request.reasoningEffort)).toEqual(['none', 'low'])
  })

  it('rejects missing, blank, non-text, too long and malformed prompts', async () => {
    mockComplete.mockClear()
    for (const body of [{}, { prompt: '  ' }, { prompt: 12 }, { prompt: 'a'.repeat(2001) }, 'null', '{'])
      expect((await generate(body, '10.0.0.2')).status).toBe(400)
    expect(mockComplete).not.toHaveBeenCalled()
  })

  it('hides upstream errors and reports incomplete palettes', async () => {
    mockComplete.mockRejectedValueOnce(new Error('secret detail'))
    const failed = await generate({ prompt: 'ocean' }, '10.0.0.3')
    expect(failed.status).toBe(500)
    expect(await failed.text()).not.toContain('secret detail')

    reply(JSON.stringify({ ...palette, alert: { name: 'Red' } }))
    expect((await generate({ prompt: 'ocean' }, '10.0.0.3')).status).toBe(500)
  })

  it('returns 504 on timeout', async () => {
    mockComplete.mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'RequestTimeoutError' }))
    expect((await generate({ prompt: 'ocean' }, '10.0.0.4')).status).toBe(504)
  })

  it('limits requests per IP address', async () => {
    reply(JSON.stringify(palette))
    const statuses: number[] = []
    for (let i = 0; i < 11; i++) statuses.push((await generate({ prompt: 'ocean' }, '10.0.0.5')).status)
    expect(statuses).toContain(429)
    expect((await generate({ prompt: 'ocean' }, '10.0.0.6')).status).toBe(200)
  })

  it('leaves tracking to the app when the request comes from it', async () => {
    reply(JSON.stringify(palette))
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('1'))
    const trackedEnv = { ...env, MIXPANEL_TOKEN: 'test' }
    await generate({ prompt: 'ocean', origin: 'APP' }, '10.0.0.7', trackedEnv)
    expect(fetchSpy).not.toHaveBeenCalled()
    await generate({ prompt: 'ocean' }, '10.0.0.7', trackedEnv)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    fetchSpy.mockRestore()
  })
})

// ─── Auth guard ───────────────────────────────────────────────────────────────

describe('Protected endpoints return 401 without token', () => {
  const cases: { method: string; path: string }[] = [
    { method: 'GET', path: '/list-my-published-palettes' },
    { method: 'POST', path: '/publish-palette' },
    { method: 'PUT', path: '/share-published-palette/x' },
    { method: 'PUT', path: '/unshare-published-palette/x' },
    { method: 'PATCH', path: '/update-published-palette/x' },
    { method: 'DELETE', path: '/unpublish-palette/x' },
  ]

  for (const { method, path } of cases) {
    it(`${method} ${path} → 401`, async () => {
      const res = await call(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method !== 'DELETE' && method !== 'GET' && method !== 'PUT' ? JSON.stringify({}) : undefined,
      })
      expect(res.status).toBe(401)
    })
  }
})

// ─── Unknown route ────────────────────────────────────────────────────────────

describe('Unknown endpoint', () => {
  it('returns 400', async () => {
    const res = await call('/does-not-exist')
    expect(res.status).toBe(400)
  })
})
