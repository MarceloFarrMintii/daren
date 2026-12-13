import fs from "node:fs"
import { randomUUID } from "node:crypto"
import path from "node:path"
import { DEFAULT_GUARDRAILS } from "./guardrails"
import type {
  Activity,
  Campaign,
  Conversation,
  Guardrails,
  OutreachRecord,
  SampleApplication,
} from "./types"

export type DemoState = {
  conversations: Conversation[]
  samples: SampleApplication[]
  quotaUsed: number
  quotaResetsAt: number
  pendingReplies: { conversationId: string; at: number; text: string; sample?: string }[]
}

export type Connection = {
  appKey: string
  appSecret: string
  accessToken: string
  refreshToken: string
  accessTokenExpiresAt: number
  shopCipher: string
  shopName: string
  region: string
}

export type State = {
  version: 1
  seq: number
  demo: DemoState
  campaigns: Campaign[]
  outreach: OutreachRecord[]
  doNotContact: string[]
  activity: Activity[]
  guardrails: Guardrails
  connection?: Connection
}

function dataFile() {
  const dir = process.env.AFILIA_DATA_DIR?.trim() || (process.env.VERCEL ? "/tmp/afilia" : path.join(process.cwd(), ".data"))
  return path.join(dir, process.env.AFILIA_MODE === "live" ? "live.json" : "afilia.json")
}

let seeder: (() => State) | null = null
/** The demo seed registers itself here to avoid an import cycle. */
export function setSeeder(fn: () => State) {
  seeder = fn
}

export class StorageError extends Error {}

export function load(): State {
  const file = dataFile()
  let json: string
  try {
    json = fs.readFileSync(file, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new StorageError("Cannot read shop data. Check the data directory permissions.")
    }
    if (!seeder) throw new StorageError("No shop data source is configured.")
    const fresh = seeder()
    if (process.env.AFILIA_MODE === "live") {
      fresh.campaigns = []
      fresh.activity = []
      fresh.outreach = []
      fresh.demo = { conversations: [], samples: [], pendingReplies: [], quotaUsed: 0, quotaResetsAt: 0 }
    }
    save(fresh)
    return fresh
  }
  try {
    const parsed: State = JSON.parse(json)
    if (parsed.version !== 1 || !Number.isSafeInteger(parsed.seq) ||
      ![parsed.campaigns, parsed.outreach, parsed.doNotContact, parsed.activity, parsed.demo?.conversations,
        parsed.demo?.samples, parsed.demo?.pendingReplies].every(Array.isArray)) throw new Error()
    parsed.guardrails = { ...DEFAULT_GUARDRAILS, ...parsed.guardrails }
    return parsed
  } catch {
    throw new StorageError("Invalid shop data. The original file was preserved. Restore a valid backup before continuing.")
  }
}

// Replace the file only after a complete write. Single local process, no distributed lock.
export function save(state: State) {
  const file = dataFile()
  const temp = file + "." + randomUUID() + ".tmp"
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
    fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600, flag: "wx", flush: true })
    fs.renameSync(temp, file)
  } catch {
    try { fs.unlinkSync(temp) } catch { /* No temporary file was written. */ }
    throw new StorageError("Could not save shop data. Check disk space and directory permissions.")
  }
}

/** Read-modify-write. Synchronous so concurrent requests in one process cannot interleave. */
export function mutate<T>(fn: (s: State) => T): T {
  const s = load()
  const out = fn(s)
  save(s)
  return out
}

export function nextId(s: State, prefix: string) {
  s.seq += 1
  return `${prefix}_${s.seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}
