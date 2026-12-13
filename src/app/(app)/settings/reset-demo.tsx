"use client"

import { useState, useTransition } from "react"
import { Loader2Icon, RotateCcwIcon } from "lucide-react"
import { resetDemoAction } from "@/app/actions"
import { useCopy } from "@/components/app/language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"

export function ResetDemo() {
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const { t } = useCopy()
  return (
    <Dialog open={open} onOpenChange={open => { if (!pending) setOpen(open) }}>
      <DialogTrigger render={<Button variant="outline" />}><RotateCcwIcon/> {t("Reset demo data","重置模拟数据")}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Reset the simulated shop?","重置模拟店铺？")}</DialogTitle>
          <DialogDescription>{t("This permanently removes your local demo campaigns, messages, decisions and settings. The original example data will be restored.","此操作会永久删除本地模拟店铺中的活动、消息、审核记录和设置，并恢复初始示例数据。")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={pending} onClick={()=>setOpen(false)}>{t("Cancel","取消")}</Button>
          <Button variant="destructive" disabled={pending} onClick={() => start(async () => {
            const r = await resetDemoAction()
            if (!r.ok) return void toast.error(r.error)
            setOpen(false)
            toast.success(t("Demo shop reset","模拟店铺已重置"))
          })}>{pending && <Loader2Icon className="animate-spin" />}{t("Reset shop","确认重置")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
