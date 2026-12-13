"use client"

import Link from "next/link"
import { useState, useTransition } from "react"
import { ArrowUpRightIcon, CheckIcon, Loader2Icon, PlusIcon, SearchIcon, SquarePenIcon, XIcon } from "lucide-react"
import { draftForAction } from "@/app/actions"
import { Chip } from "@/components/app/chip"
import { useCopy } from "@/components/app/language"
import { CreatorAvatar } from "@/components/app/creator-avatar"
import { DraftReview } from "@/components/app/draft-review"
import { FitPill } from "@/components/app/fit-pill"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { matchesFilters } from "@/lib/core/filters"
import type { RankedCreator } from "@/lib/core/service"
import { CATEGORIES, type Category, type PlanItem } from "@/lib/core/types"
import { compact, money, pct } from "@/lib/format"
import { cn } from "@/lib/utils"

type Props = {
  initial: RankedCreator[]
  campaigns: { id: string; name: string }[]
  pending: string[]
  blocked: string[]
  minSize: number
}

const PAGE_SIZE = 12

export function CreatorsExplorer({ initial, campaigns, pending, blocked, minSize }: Props) {
  const { t, label } = useCopy()
  const [query, setQuery] = useState("")
  const [categories, setCategories] = useState<Category[]>([])
  const [minFollowers, setMinFollowers] = useState(0)
  const [minGmv, setMinGmv] = useState(0)
  const [onlyFresh, setOnlyFresh] = useState(false)
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [drafting, startDraft] = useTransition()
  const [choice, setChoice] = useState(campaigns[0]?.id)
  const [drafts, setDrafts] = useState<PlanItem[] | null>(null)
  const campaignId = campaigns.some(c => c.id === choice) ? choice : campaigns[0]?.id
  const reason = (c: RankedCreator) =>
    blocked.includes(c.id) ? t("Do not contact","禁止联系") :
    pending.includes(c.id) ? t("Awaiting approval","待审核") :
    c.contacted ? t("In conversation","已联系") :
    c.followers < minSize ? t("Below minimum","粉丝不足") :
    !c.eligible ? t("Not eligible","不可邀约") : ""
  // Use the full shop snapshot for selections so hidden results cannot inflate a draft.
  const picked = initial.filter(c => selected.has(c.id) && !reason(c))
  const needle = query.trim().toLowerCase()
  const creators = initial.filter(c => {
    const localized = needle && c.categories.some(cat => label(cat).toLowerCase().includes(needle))
    return (!onlyFresh || !reason(c)) && matchesFilters(c,{ query: localized ? undefined : needle, categories, minFollowers, minGmv })
  })
  const filtering = !!(query || categories.length || minFollowers || minGmv || onlyFresh)
  function clearFilters() {
    setQuery("")
    setCategories([])
    setMinFollowers(0)
    setMinGmv(0)
    setOnlyFresh(false)
    setVisible(PAGE_SIZE)
  }
  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function draft() {
    if (!campaignId || !picked.length) return
    startDraft(async () => {
      const res = await draftForAction(campaignId, picked.map(c => c.id))
      if (!res.ok) return void toast.error(t("Could not draft","起草失败"), { description: res.error })
      setDrafts(res.data.items)
    })
  }

  return (
    <div className={cn("space-y-5", picked.length > 0 && "pb-36")}>
      <div className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-44 flex-1 items-center gap-2 rounded-xl bg-muted/75 px-3">
            <SearchIcon className="size-4 text-muted-foreground" />
            <input type="search" value={query} onChange={e => {setQuery(e.target.value);setVisible(PAGE_SIZE)}} aria-label={t("Search creators","搜索达人")}
              placeholder={t("Search by name, @handle or niche","输入姓名、账号或内容类别")} className="h-11 w-full bg-transparent text-sm placeholder:text-muted-foreground" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label={t("Minimum followers","最低粉丝数")} value={minFollowers} onChange={e => setMinFollowers(Number(e.target.value))} className="h-10 rounded-xl border bg-white px-2 text-sm">
              {[0, 10000, 50000, 250000, 1000000].map(n => <option key={n} value={n}>{n ? compact(n)+"+ "+t("followers","粉丝") : t("All audiences","不限粉丝数")}</option>)}
            </select>
            <select aria-label={t("Minimum GMV","最低成交额")} value={minGmv} onChange={e => setMinGmv(Number(e.target.value))} className="h-10 rounded-xl border bg-white px-2 text-sm">
              {[0,1000,5000,20000].map(n => <option key={n} value={n}>{n ? "$"+compact(n)+"+ GMV" : t("Any GMV","不限成交额")}</option>)}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map(cat => <Chip key={cat} active={categories.includes(cat)} onClick={() => setCategories(old => old.includes(cat) ? old.filter(x => x !== cat) : [...old, cat])}>{label(cat)}</Chip>)}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2 font-medium"><input type="checkbox" checked={onlyFresh} onChange={e => setOnlyFresh(e.target.checked)} className="size-4 accent-primary" />{t("Available for an invite","仅显示可邀约达人")}</label>
          {filtering && <button onClick={clearFilters} className="font-medium text-brand underline underline-offset-4">{t("Clear filters","清除筛选")}</button>}
          <p className="ml-auto text-muted-foreground tabular" role="status">{t(creators.length + " of " + initial.length + " creators · Best fit first","共 " + initial.length + " 位达人，匹配 " + creators.length + " 位 · 按匹配分排序")}</p>
        </div>
      </div>
      {!creators.length && <div className="panel space-y-4 px-4 py-10 text-center text-sm"><p>{t("No creators match these filters.","暂无符合筛选条件的达人。")}</p><Button variant="outline" onClick={clearFilters}>{t("Show all creators","查看全部达人")}</Button></div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {creators.slice(0,visible).map(c => {
          const unavailable = reason(c)
          const chosen = !unavailable && selected.has(c.id)
          const profile = "/creators/"+encodeURIComponent(c.id)
          return (
            <article key={c.id} className={cn("panel flex min-w-0 flex-col gap-4 p-4 transition lg:p-5", chosen && "ring-2 ring-brand")}>
              <div className="flex items-start gap-2.5">
                <CreatorAvatar name={c.name} hue={c.hue} size={46} />
                <div className="min-w-0 flex-1">
                  <Link prefetch={false} href={profile} className="block truncate font-semibold hover:text-brand hover:underline">{c.name}</Link>
                  <p className="truncate text-xs text-muted-foreground">@{c.handle}</p>
                </div>
                <FitPill score={c.score} />
              </div>
              <dl className="grid grid-cols-[1fr_1.25fr_1fr] gap-1 rounded-xl bg-muted/60 px-1 py-3 text-center">
                <Stat label={t("Followers","粉丝")} value={compact(c.followers)} />
                <Stat label={t("30d GMV","30 天成交额")} value={money(c.gmv30d)} />
                <Stat label={t("Engagement","互动率")} value={pct(c.engagementRate,1)} />
              </dl>
              <p className="text-xs leading-5 text-muted-foreground">{c.categories.map(label).join(" · ")}</p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                <Link prefetch={false} href={profile} aria-label={t("View profile for ","查看档案 ")+c.name} className="inline-flex items-center gap-1 py-1.5 text-xs font-medium text-brand hover:underline">{t("View profile","查看档案")} <ArrowUpRightIcon size={14}/></Link>
                {unavailable ? <span className="rounded-full bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">{unavailable}</span> :
                  <Button size="sm" variant={chosen ? "default":"secondary"} disabled={drafting || (!chosen && picked.length >= 100)}
                    aria-label={(chosen ? t("Selected ","已选 ") : t("Select ","选择 "))+c.name} aria-pressed={chosen} onClick={() => toggle(c.id)}>{chosen ? <CheckIcon/> : <PlusIcon/>}{chosen ? t("Selected","已选") : t("Select","选择")}</Button>}
              </div>
            </article>
          )
        })}
      </div>
      {visible < creators.length && <div className="text-center"><Button variant="outline" onClick={() => setVisible(v => v+PAGE_SIZE)}>{t("Show more creators","查看更多达人")}</Button></div>}
      {picked.length > 0 && <div className="fixed inset-x-3 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#102e28] p-3 text-white shadow-xl">
        <span className="px-2 text-sm font-medium tabular">{t(picked.length+" selected","已选 "+picked.length+" 位")}<span className="ml-2 text-xs text-white/80">{t(compact(picked.reduce((sum,c)=>sum+c.followers,0))+" followers","粉丝合计 "+compact(picked.reduce((sum,c)=>sum+c.followers,0)))}</span></span>
        {campaignId ? <>
          <select aria-label={t("Choose campaign","选择活动")} className="h-9 max-w-[min(230px,70vw)] truncate rounded-lg bg-white px-2 text-sm text-foreground" disabled={drafting} value={campaignId} onChange={e => setChoice(e.target.value)}>{campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <Button onClick={draft} disabled={drafting} className="bg-[#c0f887] text-[#102e28] hover:bg-white">{drafting ? <Loader2Icon className="animate-spin"/> : <SquarePenIcon/>}{t("Draft invites","起草邀约")}</Button>
        </> : <Link className="px-2 text-sm underline" href="/campaigns">{t("Create a campaign first","请先创建活动")}</Link>}
        <button onClick={() => setSelected(new Set())} className="rounded-full p-2 hover:bg-white/10" aria-label={t("Clear selection","清空选择")}><XIcon size={16}/></button>
      </div>}
      <Dialog open={drafts !== null} onOpenChange={open => {if (!open) setDrafts(null)}}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("Review invitations","检查邀约")}</DialogTitle>
            <DialogDescription>{t("Edit the drafts before sending. Dashboard sends take effect immediately.","发送前请核对并编辑草稿。从控制台发送会立即生效。")}</DialogDescription>
          </DialogHeader>
          {drafts && <DraftReview items={drafts} campaignId={campaignId} compactLayout onDone={() => setSelected(new Set())} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-col-reverse items-center gap-1">
    <dt className="text-[10px] text-muted-foreground">{label}</dt>
    <dd className="text-[13px] font-semibold tabular">{value}</dd>
  </div>
}
