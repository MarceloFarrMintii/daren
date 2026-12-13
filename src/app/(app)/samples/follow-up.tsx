"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, SendIcon } from "lucide-react"
import { followUpAction } from "@/app/actions"
import { useCopy } from "@/components/app/language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"

export function FollowUp({ id, creator, product, newContact }: { id:string; creator:string; product:string; newContact:boolean }) {
  const [message, setMessage] = useState("Hi "+creator.split(" ")[0]+"! How did the "+product+" sample work out for you? Happy to answer any questions.")
  const [pending,start] = useTransition()
  const [open,setOpen] = useState(false)
  const [error,setError] = useState("")
  const { t, label } = useCopy()
  const router = useRouter()
  return (
    <Dialog open={open} onOpenChange={o => {if (!pending) setOpen(o)}}>
      <DialogTrigger render={<Button size="sm" />}>{t("Draft follow-up","起草跟进消息")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Follow up with ","跟进达人 ")+creator}</DialogTitle>
          <DialogDescription>{newContact ? t("This starts a simulated conversation and uses one invitation. Check the delivery and message before sending.","这会发起模拟对话并使用一次邀约配额。请先确认签收情况和消息内容。") : t("This sends a simulated reply to the existing conversation. Check the message before sending.","这会在现有会话中发送模拟回复。请先核对消息内容。")}</DialogDescription>
        </DialogHeader>
        <textarea aria-label={t("Follow-up message","跟进消息")} maxLength={2000} rows={5} value={message} readOnly={pending}
          onChange={e=>{setMessage(e.target.value);setError("")}} className="w-full rounded-xl border bg-muted/60 p-3 text-sm leading-relaxed"/>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end">
          <Button disabled={pending || !message.trim()} onClick={() => start(async () => {
            const r = await followUpAction(id,message)
            if (!r.ok) return setError(label(r.error))
            setOpen(false)
            toast.success(t("Follow-up sent in demo","已发送模拟跟进消息"))
            if (r.data) router.push("/inbox?c="+encodeURIComponent(r.data))
          })}>{pending ? <Loader2Icon className="animate-spin"/> : <SendIcon/>}{t("Send in demo","模拟发送")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
