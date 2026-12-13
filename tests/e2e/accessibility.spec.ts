import { test, expect, button, data, checkPage } from "./helpers"

const paths = ["/","/creators","/campaigns","/campaigns/cmp_vitc","/inbox","/inbox?c=cv_1","/samples","/samples?s=DUE","/approvals","/agent","/settings"]

for (const [language,width,height] of [["en",1440,960],["zh-Hans",390,844]] as const){
  test("essential screens fit "+width+"px and pass automated accessibility checks · "+language, async ({app:p})=>{
    test.setTimeout(110000)
    await p.setViewportSize({width,height})
    if(language==="zh-Hans"){
      await p.goto("/")
      await p.getByRole("button",{name:/Switch to Simplified Chinese/}).click()
      await expect(p.locator("html")).toHaveAttribute("lang","zh-Hans")
    }
    const profile = (await data(p,"creators?limit=1"))[0].id
    for (const path of [...paths,"/creators/"+profile]){
      await p.goto(path)
      await expect(p.locator("html")).toHaveAttribute("lang",language)
      await expect(p.locator("h1")).not.toHaveText(/Could not load|无法加载|Page not found|找不到此页面/)
      await checkPage(p,path)
    }
  })
}

test("mobile Chinese navigation, approval and switch back keep the same queue",async ({app:p})=>{
  await p.setViewportSize({width:375,height:812})
  await p.goto("/")
  await p.getByRole("button",{name:/Switch to Simplified Chinese/}).click()
  await button(p,"体验邀约审核").click()
  await expect(button(p,"通过并发送")).toHaveCount(3)
  await button(p,"通过并发送").first().click()
  await expect(button(p,"通过并发送")).toHaveCount(2)
  await button(p,"切换导航").click()
  const drawer=p.getByRole("dialog")
  await drawer.getByRole("link",{name:/消息/}).click()
  await expect(drawer).toHaveCount(0)
  await expect(p).toHaveURL(/\/inbox$/)
  expect((await data(p,"overview")).kpis.unread).toBe(3)
  await p.getByRole("link",{name:/Harper Rivera/}).click()
  await expect(p.getByRole("textbox",{name:"撰写回复"})).toBeVisible()
  await expect.poll(async ()=>(await data(p,"overview")).kpis.unread).toBe(2)
  await p.getByRole("link",{name:"返回会话列表"}).click()
  await expect(p).toHaveURL(/\/inbox$/)
  await p.getByRole("button",{name:/切换为英语/}).click()
  await expect(p.locator("html")).toHaveAttribute("lang","en")
  await p.goto("/approvals")
  await expect(button(p,"Approve & send")).toHaveCount(2)
})

test("the optional GitHub link appears only after a completed demo in Chinese on mobile",async ({app:p})=>{
  await p.setViewportSize({width:320,height:690})
  await p.goto("/approvals")
  const star=p.locator('a[href="https://github.com/MarceloFarrMintii/daren"]')
  await expect(star).toHaveCount(0)
  await p.getByRole("button",{name:/Switch to Simplified Chinese/}).click()
  await button(p,"体验邀约审核").click()
  await expect(button(p,"通过并发送")).toHaveCount(3)
  await expect(star).toHaveCount(0)
  p.once("dialog",d=>d.accept())
  await button(p,"全部拒绝").click()
  await expect(star).toHaveAccessibleName("在 GitHub 上点 Star")
  await expect(star).toBeVisible()
  await expect(p).toHaveTitle(/Daren/)
  await checkPage(p,"completed approval demo")
})

test("small screens keep new campaigns and batch review accessible",async ({app:p})=>{
  await p.setViewportSize({width:320,height:690})
  await p.goto("/campaigns")
  await button(p,"New campaign").click()
  await expect(p.getByRole("dialog")).toBeVisible()
  await checkPage(p,"mobile new campaign")
  await button(p,"Close").click()
  await p.goto("/creators")
  await p.getByRole("article").first().getByRole("button",{name:/Select/}).click()
  await button(p,"Draft invites").click()
  const d = p.getByRole("dialog")
  await expect(d.getByRole("textbox")).toBeVisible()
  await checkPage(p,"mobile draft")
  await expect(d.getByRole("button",{name:"Send 1 invite"})).toBeEnabled()
  await button(p,"Close").click()
  await expect(d).toHaveCount(0)
})

test("a missing campaign can return to the dashboard",async ({app:p})=>{
  await p.goto("/campaigns/missing")
  await expect(p.getByRole("heading",{name:"Page not found"})).toBeVisible()
  await p.getByRole("link",{name:"Back to overview"}).click()
  await expect(p.getByRole("heading",{name:"Overview"})).toBeVisible()
})
