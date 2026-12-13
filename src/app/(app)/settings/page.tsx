import Link from "next/link"
import { ArrowUpRightIcon, DatabaseIcon, LockKeyholeIcon, ShieldCheckIcon, StoreIcon } from "lucide-react"
import { PageHeader } from "@/components/app/page-header"
import { TryDemo } from "@/components/app/try-demo"
import { CreatorAvatar } from "@/components/app/creator-avatar"
import { ProductArt } from "@/components/app/product-art"
import { getCopy } from "@/lib/locale"
import { load } from "@/lib/core/store"
import { money } from "@/lib/format"
import * as svc from "@/lib/core/service"
import { ResetDemo } from "./reset-demo"

export default async function SettingsPage() {
  const shop = svc.provider()
  const [{t,label}, name, products] = await Promise.all([getCopy(), shop.shopName(), shop.listProducts()])
  const state = load()
  const blocked = await Promise.all(state.doNotContact.map(id => shop.getCreator(id)))
  const demo = shop.mode === "demo"
  const auth = !!process.env.AFILIA_API_KEY
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title={t("Shop settings","店铺设置")} description={t("Check the shop, local storage and access rules for this workspace.","查看当前店铺、存储方式和访问规则。")} />
      <section className="flex flex-wrap items-center gap-4 rounded-[18px] bg-[#143e35] p-6 text-white">
        <div className="grid size-12 place-items-center rounded-xl bg-[#c0f887] text-[#103c33]"><StoreIcon/></div>
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-xl font-semibold tracking-tight">{name.replace(" (demo)", "")} · {demo ? t("Simulated shop","模拟店铺") : t("Experimental adapter","实验性接口")}</h2>
          <p className="mt-1 text-sm leading-relaxed text-white/85">{demo ? t("Practice with 180 fictional creators. Messages, sample shipments and sales stay in the simulator. No TikTok account is required.","使用 180 位虚构达人体验合作流程。消息、寄样和销售数据均为模拟，无需 TikTok 账号。") : t("This adapter is unverified. Actions may affect an authorized shop. Keep production data out of this preview.","此接口尚未完成验证。操作可能影响已授权店铺，请勿在预览版中使用真实业务数据。")}</p>
        </div>
        {demo && !state.connection && state.guardrails.requireApproval && <TryDemo className="bg-[#c0f887] text-[#103c33] hover:bg-white"/>}
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="panel divide-y">
          <h2 className="p-5 font-semibold">{t("Products","商品")} · {products.length}</h2>
          {products.map(p => <div key={p.id} className="flex items-center gap-3 p-4 sm:px-5">
            <ProductArt id={p.id} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{p.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{label(p.category)} · {money(p.price,2)}</p>
            </div>
            <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-primary">{p.commissionRate}% {t("base","基础佣金")}</span>
          </div>)}
          <Link href="/campaigns" className="flex items-center justify-between p-5 text-sm font-medium text-brand hover:underline">{t("Manage campaigns","管理推广活动")}<ArrowUpRightIcon size={16}/></Link>
        </section>
        <div className="space-y-5">
          <section className="panel space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-semibold"><LockKeyholeIcon size={17}/>{t("Workspace access","工作区访问权限")}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{auth ? t("The dashboard uses a password. Scripts and MCP clients need a separate API key.","控制台使用密码，脚本和 MCP 客户端需要独立的 API 密钥。") : t("Local demo with no sign-in. Keep the server on 127.0.0.1. To require authentication, set both variables below to different values and restart.","本地演示无需登录。服务器仅应监听 127.0.0.1。如需认证，请将下方两个变量设为不同的值并重启服务。")}</p>
            {!auth && <div className="rounded-xl bg-muted p-3 font-mono text-xs wrap-anywhere">POSTSPRIG_ADMIN_PASSWORD<br/>AFILIA_API_KEY</div>}
          </section>
          <section className="panel space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-semibold"><ShieldCheckIcon size={17}/>{t("Outreach rules","邀约规则")}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{state.guardrails.requireApproval ? t("New agent invitations wait for approval. Replies and sample decisions apply immediately.","智能体发起的邀约需先审核，消息回复和样品审核立即生效。") : t("Approval is off. New agent invitations can be sent immediately.","审核已关闭。智能体的新邀约可立即发出。")}</p>
            <Link className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline" href="/agent#guardrails">{t("Edit guardrails","修改发送限制")} <ArrowUpRightIcon size={16}/></Link>
            {blocked.length > 0 && <div className="space-y-3 border-t pt-3">
              <h3 className="text-sm font-medium">{t("Do not contact","禁止联系名单")} · {blocked.length}</h3>
              {blocked.map(c => c && <Link key={c.id} className="flex items-center gap-2 text-sm hover:text-brand" href={"/creators/"+encodeURIComponent(c.id)}><CreatorAvatar name={c.name} hue={c.hue} size={26}/>{c.name}<ArrowUpRightIcon size={14}/></Link>)}
            </div>}
          </section>
          {demo && <section className="panel space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-semibold"><DatabaseIcon size={17}/>{t("Demo data","模拟数据")}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("One server process stores changes in afilia.json. Stop it before backing up the file. Never share this file or commit it to Git.","更改由单个服务进程写入 afilia.json。备份前请先停止服务。请勿分享此文件或提交至 Git。")}</p>
            {state.connection ? <p className="text-sm text-destructive">{t("An older shop connection is stored in this file. Reset is disabled.","文件中包含旧的授权记录，已停用重置功能。")}</p> : <ResetDemo/>}
          </section>}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("PostSprig is independent and is not affiliated with or endorsed by TikTok. The live integration has not been verified.","PostSprig 为独立项目，与 TikTok 无关联，也未获得其背书。真实店铺接口尚未验证。")}</p>
    </div>
  )
}
