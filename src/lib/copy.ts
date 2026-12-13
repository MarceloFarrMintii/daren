export type Locale = "en" | "zh"
export const localeCookie = "postsprig_locale"

const zhLabels: Record<string, string> = {
  "Beauty & Personal Care": "美妆个护", Fashion: "时尚服饰", "Home & Kitchen": "家居厨具",
  Health: "健康", "Sports & Outdoors": "运动户外", "Food & Beverage": "食品饮料",
  "Pet Supplies": "宠物用品", Electronics: "数码电子", "Baby & Maternity": "母婴用品",
  "Contacted": "已联系", "Replied": "已回复", "Samples shipped": "已寄样", Posted: "已发布",
  active: "进行中", draft: "草稿", done: "已结束", sent: "已发送", pending_approval: "待审核",
  rejected: "已拒绝", blocked: "已拦截", Agent: "智能体", You: "你", System: "系统",
  PENDING: "待审核", APPROVED: "已通过", SHIPPED: "已寄样", REJECTED: "已拒绝", CONTENT_POSTED: "已发布",
  "Creator is on the do-not-contact list": "达人已加入禁止联系名单",
  "A message to this creator is already awaiting approval": "该达人已有待审核的消息",
  "Message is empty": "消息不能为空",
  "Message has an unfilled {{placeholder}}": "消息中有未填写的模板变量",
  "TikTok marks this creator as not eligible for outreach this week": "该达人本周不符合邀约条件",
  "Not outreach-eligible this week": "本周不可邀约",
}

export function copy(locale: Locale) {
  const zh = locale === "zh"
  const t = (english: string, chinese: string) => zh ? chinese : english
  function label(value: string): string {
    if (!zh) return value.replaceAll("_", " ")
    if (zhLabels[value]) return zhLabels[value]
    if (value.startsWith("Posts in ")) return "内容分类为" + label(value.slice(9))
    return value.replace(/^Daily cap of (\d+) reached$/, "已达每日 $1 条上限")
      .replace(/^Contains blocked phrase (.+)$/, "含屏蔽词 $1")
      .replace(/^Below the (.+) follower minimum$/, "粉丝数不足 $1")
      .replace(/^Already (\d+) unanswered messages \(limit (\d+)\)$/, "已有 $1 条未回复的消息（上限 $2 条）")
      .replace(/(.+) avg views$/, "平均播放 $1")
      .replace(/(.+)% engagement$/, "互动率 $1%")
      .replace(/^Top (\d+)% GMV/, "成交额排名前 $1%")
  }
  function ago(at: number, now = Date.now()) {
    const s = Math.max(0, Math.round((now - at) / 1000))
    if (s < 45) return t("just now", "刚刚")
    const m = Math.max(1, Math.round(s / 60))
    if (m < 60) return t(m + "m ago", m + " 分钟前")
    const h = Math.round(m / 60)
    if (h < 24) return t(h + "h ago", h + " 小时前")
    const d = Math.round(h / 24)
    return t(d + "d ago", d + " 天前")
  }
  return { t, label, ago, locale, zh }
}

/** Keep the stored event intact. Translate the known display patterns only. */
export function activitySummary(locale: Locale, text: string) {
  if (locale === "en") return text
  return text
    .replace(/^Reset the demo shop$/, "已重置模拟店铺")
    .replace(/^Replied to @(.+)$/, "已回复 @$1")
    .replace(/^Created campaign “(.+)”$/, "已创建活动“$1”")
    .replace(/^Planned outreach for (\d+) creators( in “(.+)”)?$/, (_, n, __, campaign) =>
      (campaign ? "活动“" + campaign + "”" : "") + "已为 " + n + " 位达人生成邀约草稿")
    .replace(/^Outreach: (\d+) sent, (\d+) awaiting approval, (\d+) blocked$/, "邀约已发送 $1 条，待审核 $2 条，拦截 $3 条")
    .replace(/^Approved (\d+) agent messages?/, "已通过 $1 条智能体邀约")
    .replace(/^Rejected (\d+) agent messages?/, "已拒绝 $1 条智能体邀约")
    .replace(/\((\d+) sent, (\d+) blocked by guardrails\)$/, "（已发送 $1 条，拦截 $2 条）")
    .replace(/^Approved (\d+) sample requests?$/, "已通过 $1 条样品申请")
    .replace(/^Declined (\d+) sample requests?$/, "已拒绝 $1 条样品申请")
    .replace(/^Marked sample as shipped · /, "已标记样品发货 · ")
    .replace(/^Recorded sample delivery · /, "已记录签收 · ")
    .replace(/^Recorded creator post · /, "已记录达人发布 · ")
    .replace(/^Sent sample follow-up · /, "已发送样品跟进消息 · ")
    .replace(/^Added (\S+) to do-not-contact$/, "已将 $1 加入禁止联系名单")
    .replace(/^Removed (\S+) from do-not-contact$/, "已将 $1 移出禁止联系名单")
    .replace(/^Updated guardrails.*$/, "已更新发送限制")
}
