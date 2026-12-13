import { test as base, expect, type Page } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { readFile } from "node:fs/promises"

export const test = base.extend<{ app: Page }>({
  app: async ({page,baseURL}, use) => {
    const failures: string[] = []
    page.on("pageerror", e => failures.push(e.message.slice(0,200)))
    page.on("console", msg => {
      if (msg.type() === "error" && !msg.text().startsWith("Failed to load resource")) failures.push(msg.text().slice(0,200))
    })
    page.on("response", r => {if (r.status()>=500) failures.push(r.status()+" "+new URL(r.url()).pathname)})
    await page.context().route("**/*", async route => {
      const u = new URL(route.request().url())
      if (u.origin === baseURL || ["blob:","data:"].includes(u.protocol)) await route.continue()
      else { failures.push("Unexpected external request to "+u.origin);await route.abort() }
    })
    await page.goto("/settings")
    await expect(page.getByText("Lumen Skin Co. · Simulated shop")).toBeVisible()
    await button(page,"Reset demo data").click()
    await button(page,"Reset shop").click()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect.poll(async () => (await data(page,"overview")).kpis.pendingApprovals).toBe(0)
    await use(page)
    expect(failures).toEqual([])
  },
})
export { expect }

export const button = (page: Page,name:string)=>page.getByRole("button",{name,exact:true})

export async function data(page:Page,path:string) {
  const response = await page.request.get("/api/v1/"+path)
  expect(response.status()).toBe(200)
  return (await response.json()).data
}

export async function csv(page:Page,name:string) {
  const pending = page.waitForEvent("download")
  await button(page,"Export CSV").click()
  const file = await pending
  expect(file.suggestedFilename()).toBe(name+".csv")
  return readFile(await file.path(),"utf8")
}

export async function checkPage(page:Page,route:string) {
  await expect(page.locator("h1")).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
  const spill = await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)
  expect(spill, "Horizontal overflow on "+route).toBeLessThanOrEqual(1)
  const {violations} = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze()
  expect(violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>[n.target,n.failureSummary])]), route).toEqual([])
}
