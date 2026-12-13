import { spawn } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// Never run browser tests against a developer's store or use credentials from .env.
const dir = mkdtempSync(join(tmpdir(), "postsprig-browser-"))
const env = {
  PATH:process.env.PATH, HOME:process.env.HOME, SYSTEMROOT:process.env.SYSTEMROOT,
  NODE_ENV:"production", NEXT_TELEMETRY_DISABLED:"1", VERCEL:"",
  AFILIA_MODE:"demo", AFILIA_DATA_DIR:dir, AFILIA_API_KEY:"", POSTSPRIG_ADMIN_PASSWORD:"",
  TIKTOK_APP_KEY:"", TIKTOK_APP_SECRET:"", TIKTOK_SERVICE_ID:"", TIKTOK_REGION:"",
  TIKTOK_ACCESS_TOKEN:"", TIKTOK_SHOP_CIPHER:"", TIKTOK_SHOP_NAME:"",
}
const child = spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",process.argv[2]],{env, stdio:"inherit"})
for (const signal of ["SIGINT","SIGTERM"]) process.on(signal,()=>child.kill("SIGTERM"))
child.on("exit", code=>{
  rmSync(dir,{recursive:true,force:true})
  process.exitCode = code ?? 0
})
