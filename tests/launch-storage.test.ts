import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as svc from "@/lib/core/service"
import { DEFAULT_GUARDRAILS } from "@/lib/core/guardrails"
import { load, mutate, save, StorageError } from "@/lib/core/store"

const ENV_KEYS = [
  "AFILIA_DATA_DIR", "AFILIA_MODE", "AFILIA_API_KEY", "POSTSPRIG_ADMIN_PASSWORD", "VERCEL",
  "TIKTOK_APP_KEY", "TIKTOK_APP_SECRET", "TIKTOK_ACCESS_TOKEN", "TIKTOK_SHOP_CIPHER", "TIKTOK_SHOP_NAME",
] as const

let savedEnv: Record<string, string | undefined>
let dir: string
let fetchSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]))
  for (const k of ENV_KEYS) delete process.env[k]
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "afilia-launch-store-"))
  process.env.AFILIA_DATA_DIR = dir
  process.env.AFILIA_MODE = "demo"
  fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
    throw new Error("Network access is not allowed in tests")
  })
})

afterEach(() => {
  expect(fetchSpy).not.toHaveBeenCalled()
  vi.restoreAllMocks()
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k]
    else process.env[k] = savedEnv[k]
  }
  try { fs.chmodSync(dir, 0o700) } catch { /* already removed */ }
  fs.rmSync(dir, { recursive: true, force: true })
})

const demoFile = () => path.join(dir, "afilia.json")
const liveFile = () => path.join(dir, "live.json")
const leftovers = () => fs.readdirSync(dir).filter((f) => f.endsWith(".tmp"))
const asLive = () => {
  process.env.AFILIA_MODE = "live"
}
const asDemo = () => {
  process.env.AFILIA_MODE = "demo"
}

/* ------------------------------------------------------------ corrupt data is preserved */

describe("invalid shop data is never overwritten", () => {
  const validJson = () => {
    load()
    return JSON.parse(fs.readFileSync(demoFile(), "utf8"))
  }

  const cases: [string, () => string][] = [
    ["truncated JSON", () => fs.readFileSync(demoFile(), "utf8").slice(0, 200)],
    ["an empty file", () => ""],
    ["plain text", () => "not json at all"],
    ["JSON null", () => "null"],
    ["a JSON array", () => "[]"],
    ["an unknown version", () => JSON.stringify({ ...validJson(), version: 2 })],
    ["a fractional sequence", () => JSON.stringify({ ...validJson(), seq: 1.5 })],
    ["a missing sequence", () => { const j = validJson(); delete j.seq; return JSON.stringify(j) }],
    ["campaigns that are not a list", () => JSON.stringify({ ...validJson(), campaigns: {} })],
    ["a missing demo section", () => { const j = validJson(); delete j.demo; return JSON.stringify(j) }],
    ["samples that are not a list", () => { const j = validJson(); j.demo.samples = null; return JSON.stringify(j) }],
  ]

  it.each(cases)("keeps %s byte for byte", async (_label, make) => {
    load()
    const bad = make()
    fs.writeFileSync(demoFile(), bad)
    const stat = fs.statSync(demoFile())

    expect(() => load()).toThrow(StorageError)
    expect(() => load()).toThrow(/original file was preserved/)
    expect(() => mutate((s) => { s.seq += 1 })).toThrow(StorageError)
    await expect(svc.overview()).rejects.toThrow(StorageError)
    expect(() => svc.resetDemo()).toThrow(StorageError)

    expect(fs.readFileSync(demoFile(), "utf8")).toBe(bad)
    expect(fs.statSync(demoFile()).mtimeMs).toBe(stat.mtimeMs)
    expect(leftovers()).toEqual([])
    expect(fs.readdirSync(dir).sort()).toEqual(["afilia.json"])
  })

  it("does not reseed when the data file cannot be read", () => {
    load()
    const before = fs.readFileSync(demoFile(), "utf8")
    fs.chmodSync(demoFile(), 0o000)
    try {
      expect(() => load()).toThrow(/Cannot read shop data/)
    } finally {
      fs.chmodSync(demoFile(), 0o600)
    }
    expect(fs.readFileSync(demoFile(), "utf8")).toBe(before)
  })

  it("reports a failed save without leaving temporary files or changing the original", () => {
    const state = load()
    const before = fs.readFileSync(demoFile(), "utf8")
    fs.chmodSync(dir, 0o500)
    try {
      state.seq += 1
      expect(() => save(state)).toThrow(/Could not save shop data/)
    } finally {
      fs.chmodSync(dir, 0o700)
    }
    expect(fs.readFileSync(demoFile(), "utf8")).toBe(before)
    expect(leftovers()).toEqual([])
  })

  it("refuses a data directory that is actually a file", () => {
    const blocker = path.join(dir, "blocker")
    fs.writeFileSync(blocker, "keep me")
    process.env.AFILIA_DATA_DIR = blocker
    expect(() => load()).toThrow(StorageError)
    expect(fs.readFileSync(blocker, "utf8")).toBe("keep me")
  })

  it("writes private files and replaces them atomically", () => {
    load()
    expect(fs.statSync(demoFile()).mode & 0o777).toBe(0o600)
    for (let i = 0; i < 5; i++) mutate((s) => { s.doNotContact.push(`cr_${i}`) })
    expect(load().doNotContact.slice(-5)).toEqual(["cr_0", "cr_1", "cr_2", "cr_3", "cr_4"])
    expect(leftovers()).toEqual([])
    expect(fs.statSync(demoFile()).mode & 0o777).toBe(0o600)
  })

  it("fills guardrails added after the file was written, without persisting on read", () => {
    load()
    const j = JSON.parse(fs.readFileSync(demoFile(), "utf8"))
    j.guardrails = { dailyCap: 5 }
    const raw = JSON.stringify(j)
    fs.writeFileSync(demoFile(), raw)
    expect(load().guardrails).toEqual({ ...DEFAULT_GUARDRAILS, dailyCap: 5 })
    expect(fs.readFileSync(demoFile(), "utf8")).toBe(raw)
  })
})

/* ------------------------------------------------------------ live and demo stay apart */

describe("live and demo data are kept apart", () => {
  it("starts live data empty in its own file and leaves the demo file alone", () => {
    load()
    const demoBefore = fs.readFileSync(demoFile(), "utf8")
    asLive()
    const live = load()
    expect(live.campaigns).toEqual([])
    expect(live.outreach).toEqual([])
    expect(live.activity).toEqual([])
    expect(live.demo).toEqual({ conversations: [], samples: [], pendingReplies: [], quotaUsed: 0, quotaResetsAt: 0 })
    expect(live.connection).toBeUndefined()
    expect(fs.existsSync(liveFile())).toBe(true)
    expect(fs.readFileSync(demoFile(), "utf8")).toBe(demoBefore)
  })

  it("does not create demo data when live mode starts first", () => {
    asLive()
    load()
    expect(fs.readdirSync(dir)).toEqual(["live.json"])
  })

  it("writes in one mode never show up in the other", () => {
    asLive()
    mutate((s) => { s.doNotContact.push("cr_live_only") })
    asDemo()
    mutate((s) => { s.doNotContact.push("cr_demo_only") })
    expect(load().doNotContact).not.toContain("cr_live_only")
    asLive()
    expect(load().doNotContact).toEqual(["cr_live_only"])
  })

  it("a corrupt live file does not block or alter the demo shop", async () => {
    load()
    const demoBefore = fs.readFileSync(demoFile(), "utf8")
    fs.writeFileSync(liveFile(), "{broken")
    asLive()
    expect(() => load()).toThrow(StorageError)
    asDemo()
    expect((await svc.overview()).mode).toBe("demo")
    expect(fs.readFileSync(liveFile(), "utf8")).toBe("{broken")
    expect(JSON.parse(fs.readFileSync(demoFile(), "utf8")).campaigns).toEqual(JSON.parse(demoBefore).campaigns)
  })

  it("a demo reset never touches live data", () => {
    asLive()
    mutate((s) => { s.doNotContact.push("cr_keep") })
    const liveBefore = fs.readFileSync(liveFile(), "utf8")
    asDemo()
    mutate((s) => { s.campaigns = [] })
    svc.resetDemo()
    expect(load().campaigns.length).toBeGreaterThan(0)
    expect(fs.readFileSync(liveFile(), "utf8")).toBe(liveBefore)
  })
})

describe("live mode without real credentials", () => {
  const fakeConnection = {
    appKey: "test-app-key", appSecret: "test-app-secret", accessToken: "test-token", refreshToken: "test-refresh",
    accessTokenExpiresAt: 0, shopCipher: "test-cipher", shopName: "Test shop", region: "US",
  }

  it("requires separate dashboard and API secrets", () => {
    asLive()
    expect(() => svc.provider()).toThrow(/separate dashboard and API credentials/)
    process.env.POSTSPRIG_ADMIN_PASSWORD = "same-value"
    process.env.AFILIA_API_KEY = "same-value"
    expect(() => svc.provider()).toThrow(/separate dashboard and API credentials/)
    process.env.AFILIA_API_KEY = "other-value"
    expect(() => svc.provider()).toThrow(/no authorized shop/)
  })

  it("needs every shop credential before building a live adapter", () => {
    asLive()
    process.env.POSTSPRIG_ADMIN_PASSWORD = "dashboard-test"
    process.env.AFILIA_API_KEY = "api-test"
    process.env.TIKTOK_APP_KEY = "k"
    process.env.TIKTOK_APP_SECRET = "s"
    process.env.TIKTOK_ACCESS_TOKEN = "t"
    expect(() => svc.provider()).toThrow(/no authorized shop/)
    process.env.TIKTOK_SHOP_CIPHER = "c"
    expect(svc.provider().mode).not.toBe("demo")
  })

  it("never falls back to the demo shop or its data", async () => {
    load()
    const demoBefore = fs.readFileSync(demoFile(), "utf8")
    asLive()
    await expect(svc.overview()).rejects.toThrow()
    await expect(svc.samples()).rejects.toThrow()
    expect(() => svc.resetDemo()).toThrow()
    expect(fs.readFileSync(demoFile(), "utf8")).toBe(demoBefore)
    expect(load().campaigns).toEqual([])
  })

  it("refuses to reset a demo-mode store that holds a shop connection", () => {
    mutate((s) => { s.connection = fakeConnection })
    const before = fs.readFileSync(demoFile(), "utf8")
    expect(() => svc.resetDemo()).toThrow(/connected shop/)
    expect(fs.readFileSync(demoFile(), "utf8")).toBe(before)
  })

  it("keeps a stored connection in the live file only", () => {
    asLive()
    mutate((s) => { s.connection = fakeConnection })
    asDemo()
    expect(load().connection).toBeUndefined()
    expect(fs.readFileSync(demoFile(), "utf8")).not.toContain("test-app-secret")
    expect(fs.statSync(liveFile()).mode & 0o777).toBe(0o600)
  })
})
