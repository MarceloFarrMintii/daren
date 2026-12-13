"use client"

import { useTransition } from "react"
import { BanIcon, Loader2Icon, Undo2Icon } from "lucide-react"
import { contactPreferenceAction } from "@/app/actions"
import { useCopy } from "@/components/app/language"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

export function Preference({ id, blocked }: { id: string; blocked: boolean }) {
  const { t } = useCopy()
  const [pending,start] = useTransition()
  return (
    <Button variant={blocked ? "outline":"destructive"} disabled={pending} onClick={() => start(async () => {
      const r = await contactPreferenceAction(id,!blocked)
      if (!r.ok) return void toast.error(t("Could not update preference","无法更新联系设置"),{description:r.error})
      toast.success(blocked ? t("Contact allowed again","已恢复联系") : t("Added to do-not-contact","已加入禁止联系名单"))
    })}>
      {pending ? <Loader2Icon className="animate-spin"/> : blocked ? <Undo2Icon/> : <BanIcon/>}
      {blocked ? t("Allow contact","允许联系") : t("Do not contact","禁止联系")}
    </Button>
  )
}
