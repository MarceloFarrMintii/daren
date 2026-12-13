import Link from "next/link"
import { headers } from "next/headers"
import { ArrowDownIcon, BotIcon, EyeIcon, PencilIcon, ShieldCheckIcon } from "lucide-react"
import { ActivityFeed } from "@/components/app/activity-feed"
import { CopyBlock } from "@/components/app/copy-block"
import { PageHeader } from "@/components/app/page-header"
import * as svc from "@/lib/core/service"
import type { Source } from "@/lib/core/types"
import { listToolInfo } from "@/lib/mcp/server"
import { getCopy } from "@/lib/locale"
import { cn } from "@/lib/utils"
import { GuardrailsForm } from "./guardrails-form"

const descriptions: Record<string,string> = {
  shop_overview:"查看近 30 天业绩、邀约配额和待办事项。",
  search_creators:"按内容类别、粉丝数和成交额筛选达人。",
  get_creator:"查看达人档案、历史邀约、样品和会话。",
  list_products:"列出可用于推广活动的商品及基础佣金。",
  list_campaigns:"列出推广活动及统计数据。",
  create_campaign:"创建推广活动，保存商品、佣金和邀约模板。",
  plan_outreach:"筛选达人并起草邀约。写入日志，不发送消息。",
  send_outreach:"按当前限制发送邀约，或提交人工审核。",
  list_inbox:"按更新时间列出会话和待回复状态。",
  read_conversation:"读取会话，并将其标记为已读。",
  reply_to_creator:"在现有会话中直接发送回复。",
  list_sample_requests:"按状态列出样品申请和达人信息。",
  review_sample_requests:"立即通过或拒绝样品申请。发货需另行处理。",
  get_report:"按天查看成交额、订单和邀约数据。",
  get_guardrails:"读取当前限制，无法通过此工具修改。",
}

export default async function AgentPage({ searchParams }: PageProps<"/agent">) {
  const [sp, h, {t,zh}] = await Promise.all([searchParams,headers(),getCopy()])
  const sources: {key?:Source; label:string}[] = [{label:t("All","全部")},{key:"mcp",label:"MCP"},{key:"api",label:"API"},{key:"cli",label:"CLI"},{key:"ui",label:t("You","你")},{key:"system",label:t("System","系统")}]
  const source = sources.find(s=>s.key === sp.source)?.key
  const host = h.get("host") ?? ""
  // Examples only target loopback. Never copy a forwarded host into a shell command.
  const origin = "http://" + (/^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(host) ? host : "127.0.0.1:3000")
  const keyed = !!process.env.AFILIA_API_KEY
  const demo = svc.provider().mode === "demo"
  const approval = svc.getGuardrails().requireApproval
  const auth = keyed ? ' -H "Authorization: Bearer $AFILIA_API_KEY"' : ""
  const tools = listToolInfo()
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={t("Agent & API","智能体与 API")} description={t("Connect a client, set outreach limits and inspect recorded actions.","连接客户端、配置邀约限制并查看操作记录。")}>
        <Link href="#guardrails" className="flex items-center gap-1.5 rounded-xl border bg-white px-3 py-2 text-sm font-medium hover:bg-muted"><ShieldCheckIcon size={16}/>{t("Guardrails","发送限制")}</Link>
        <Link href="#audit" className="flex items-center gap-1.5 rounded-xl border bg-white px-3 py-2 text-sm font-medium hover:bg-muted"><ArrowDownIcon size={16}/>{t("Audit log","操作日志")}</Link>
      </PageHeader>
      <section className="grid items-center gap-5 rounded-[18px] bg-[#143e35] p-5 text-white sm:p-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center gap-2 text-xs font-medium text-[#c0f887]"><BotIcon size={18}/>MCP · Streamable HTTP</div>
          <h2 className="text-2xl font-semibold tracking-tight">{t(tools.length+" tools for your shop","店铺可用的 "+tools.length+" 个工具")}</h2>
          <p className="text-sm leading-relaxed text-white/90">{approval ? t("Agent invitations wait in Approvals. Ask your agent to confirm with you before replying to a creator or deciding a sample request. Those actions apply immediately.","智能体发起的邀约会进入待审列表。回复达人和审核样品会立即生效，请要求智能体先征得你的确认。") : t("Approval is off. Invitations, inbox replies and sample decisions can take effect immediately.","邀约审核已关闭。发出邀约、消息回复和样品审核均可立即生效。")}</p>
          <p className="text-xs leading-relaxed text-white/80">{keyed ? t("Clients need a bearer token. Set AFILIA_API_KEY in the client environment.","客户端需使用 Bearer 令牌，请在客户端环境中设置 AFILIA_API_KEY。") : t("Local access without a key. To require sign-in, set both POSTSPRIG_ADMIN_PASSWORD and AFILIA_API_KEY to distinct values, then restart.","目前仅限本机免密使用。启用认证时，请为 POSTSPRIG_ADMIN_PASSWORD 和 AFILIA_API_KEY 设置不同的值并重启。")}</p>
        </div>
        <div className="min-w-0 space-y-3">
          <CopyBlock label={t("MCP endpoint","MCP 端点")} code={origin + "/api/mcp"}/>
          {demo && approval ? <CopyBlock label={t("Try the approval queue · Terminal","体验邀约审核 · 终端")} code={"AFILIA_URL="+origin+" npm run demo:agent"}/> :
          <CopyBlock label={t("Read shop status · Terminal","查看店铺状态 · 终端")} code={"AFILIA_URL="+origin+" npm run cli -- status"}/>}
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel min-w-0 space-y-3 p-5">
          <h2 className="font-semibold">REST API</h2>
          <p className="text-sm text-muted-foreground">{t("Explore a filtered creator list. The route index is at /api/v1.","筛选达人列表。可在 /api/v1 查看接口目录。")}</p>
          <CopyBlock label={t("Find creators","查找达人")} code={"curl -fsS"+auth+" '"+origin+"/api/v1/creators?category=Fashion&minFollowers=50000&limit=3'"}/>
          {demo && <CopyBlock label={t("Plan only · no messages sent","仅起草 · 不发送消息")} code={"curl -fsS"+auth+" '"+origin+"/api/v1/outreach/plan' -H 'Content-Type: application/json' -d '{\"campaignId\":\"cmp_vitc\",\"limit\":3}'"}/>}
        </section>
        <section className="panel min-w-0 space-y-3 p-5">
          <h2 className="font-semibold">{t("Command line","命令行")}</h2>
          <p className="text-sm text-muted-foreground">{t("Run from the project folder in a second terminal.","在项目目录中另开终端运行。")}</p>
          <CopyBlock label="CLI" code={["export AFILIA_URL="+origin,'npm run cli -- creators --category "Beauty & Personal Care" --min-gmv 5000',...(demo ? ["npm run cli -- plan cmp_vitc --limit 3"] : []),"npm run cli -- inbox --unread"].join("\n")}/>
          <p className="text-xs leading-5 text-muted-foreground">{t("MCP clients can also call the weekly_affiliate_routine prompt. Review the suggested steps before running them.","支持提示词的 MCP 客户端还可以调用 weekly_affiliate_routine。执行前请核对建议的操作。")}</p>
        </section>
      </div>
      <details className="panel group p-5">
        <summary className="cursor-pointer font-semibold">{t("Explore all MCP tools","查看全部 MCP 工具")} · {tools.length}</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {tools.map(tool => <div key={tool.name} className="flex min-w-0 gap-3 rounded-xl bg-muted/50 p-3">
            <div className="pt-1 text-primary">{tool.readOnly ? <EyeIcon size={15}/> : <PencilIcon size={15}/>}</div>
            <div className="min-w-0 space-y-1">
              <p className="font-mono text-[13px] font-medium wrap-anywhere">{tool.name}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{zh ? descriptions[tool.name] ?? tool.description : tool.description}</p>
            </div>
          </div>)}
        </div>
      </details>
      <div className="grid items-start gap-5 lg:grid-cols-[1.12fr_1fr]">
        <section id="guardrails" className="panel min-w-0 scroll-mt-6 space-y-4 p-5">
          <h2 className="flex items-center gap-2 font-semibold"><ShieldCheckIcon size={18} className="text-primary"/>{t("Guardrails","发送限制")}</h2>
          <GuardrailsForm initial={svc.getGuardrails()} />
        </section>
        <section id="audit" className="panel min-w-0 scroll-mt-6 space-y-4 p-5">
          <h2 className="font-semibold">{t("Audit log","操作日志")}</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("Shows up to 30 recent events. Source labels describe the calling tool and do not verify identity.","最多显示最近 30 条记录。来源标识调用工具，无法验证操作者身份。")}</p>
          <nav aria-label={t("Filter audit log","筛选操作日志")} className="flex flex-wrap gap-1.5">
            {sources.map(s => <Link key={s.label} href={(s.key ? "/agent?source="+s.key : "/agent")+"#audit"} aria-current={s.key === source ? "page":undefined} className={cn("rounded-full px-3 py-1.5 text-xs font-medium",s.key === source ? "bg-foreground text-background":"bg-muted hover:bg-secondary")}>{s.label}</Link>)}
          </nav>
          <div tabIndex={0} role="region" aria-label={t("Recent events","近期记录")} className="max-h-[480px] overflow-y-auto py-1 pr-2"><ActivityFeed items={svc.activity(30,source)}/></div>
        </section>
      </div>
    </div>
  )
}
