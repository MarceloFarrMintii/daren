import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll } from "vitest"

const roots: string[] = []
const keys = ["AFILIA_DATA_DIR","AFILIA_MODE","AFILIA_API_KEY","POSTSPRIG_ADMIN_PASSWORD"]
const before = keys.map(k=>[k,process.env[k]] as const)

export function freshDataDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "afilia-test-"))
  roots.push(dir)
  process.env.AFILIA_DATA_DIR = dir
  process.env.AFILIA_MODE = "demo"
  delete process.env.AFILIA_API_KEY
  delete process.env.POSTSPRIG_ADMIN_PASSWORD
  return dir
}

afterAll(() => {
  for (const [k,v] of before) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  for (const dir of roots) fs.rmSync(dir, {recursive:true,force:true})
})
