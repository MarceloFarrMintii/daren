"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { ArrowUpIcon, Loader2Icon, SparklesIcon } from "lucide-react"
import { openConversationAction, replyAction, suggestReplyAction } from "@/app/actions"
import { useCopy } from "@/components/app/language"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

// Rendering a link preview or the list-only mobile view must not consume an unread message.
export function ReadReceipt({id, url, explicit, unread, updatedAt}: {id:string; url:string; explicit:boolean; unread:number; updatedAt:number}) {
  const router = useRouter()
  const last = useRef<number | null>(null)
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)")
    function check() {
      if (document.visibilityState !== "visible") return
      if (!explicit) {
        if (desktop.matches) router.replace(url,{scroll:false})
        return
      }
      if (!unread || last.current === updatedAt) return
      last.current = updatedAt
      void openConversationAction(id).then(r => { if(!r.ok) { last.current = null; toast.error(r.error) } })
    }
    check()
    document.addEventListener("visibilitychange",check)
    desktop.addEventListener("change",check)
    return () => {
      document.removeEventListener("visibilitychange",check)
      desktop.removeEventListener("change",check)
    }
  },[id,unread,updatedAt,url,explicit,router])
  return null
}

export function Composer({ conversationId, remaining, blocked }: { conversationId: string; remaining: number; blocked: boolean }) {
  const {t,label} = useCopy()
  const [text, setText] = useState("")
  const [sending, startSend] = useTransition()
  const [suggesting, startSuggest] = useTransition()
  const composing = useRef(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const busy = sending || suggesting

  if (blocked || remaining < 1) return <p className="border-t bg-muted p-5 text-sm font-medium" role="status">{blocked ? t("Do not contact is on for this creator.","该达人已加入禁止联系名单。") : t("Wait for the creator to reply before sending another message.","请等待达人回复后再发消息。")}</p>
  function send() {
    if (composing.current || !text.trim() || busy) return
    composing.current = true
    startSend(async () => {
      try {
        const res = await replyAction(conversationId, text)
        if (!res.ok) return void toast.error(t("Reply not sent","回复失败"),{description:label(res.error)})
        setText("")
        toast.success(t("Reply sent","回复已发送"))
      } finally { composing.current = false }
    })
  }
  const suggest = () => startSuggest(async () => {
    const res = await suggestReplyAction(conversationId)
    if (!res.ok) return void toast.error(t("Could not draft a reply","无法生成回复草稿"),{description:res.error})
    setText(res.data)
    input.current?.focus()
  })
  return (
    <div className="space-y-2 border-t p-3 sm:p-4">
      <textarea ref={input} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => {
        if (!e.nativeEvent.isComposing && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {e.preventDefault();send()}
      }} aria-label={t("Write a reply","撰写回复")} readOnly={busy} rows={2} maxLength={2000}
        placeholder={t("Write a reply…","撰写回复…")}
        className="block max-h-36 min-h-14 w-full resize-y rounded-xl bg-muted/60 px-3 py-2.5 text-sm placeholder:text-muted-foreground"/>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground tabular">{t(remaining+" left before a reply","对方回复前还可发 "+remaining+" 条")}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={suggest} disabled={busy || !!text.trim()} className="text-brand-2">
            {suggesting ? <Loader2Icon className="animate-spin"/> : <SparklesIcon/>}{t("Suggest","建议回复")}
          </Button>
          <Button size="sm" onClick={send} disabled={!text.trim() || busy}>{sending ? <Loader2Icon className="animate-spin"/> : <ArrowUpIcon/>}{t("Send","发送")}</Button>
        </div>
      </div>
    </div>
  )
}
