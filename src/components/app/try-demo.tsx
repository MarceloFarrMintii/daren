"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, PlayIcon } from "lucide-react"
import { queueExampleAction } from "@/app/actions"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { useCopy } from "./language"

export function TryDemo({ className }: { className?: string }) {
  const [pending, start] = useTransition()
  const router = useRouter()
  const { t } = useCopy()
  return (
    <Button className={className} disabled={pending} onClick={() => start(async () => {
      const r = await queueExampleAction()
      if (!r.ok) return void toast.error(t("Could not queue drafts", "无法生成待审邀约"), { description: r.error })
      router.push("/approvals")
    })}>
      {pending ? <Loader2Icon className="animate-spin" /> : <PlayIcon size={15} />}
      {t("Try approval demo", "体验邀约审核")}
    </Button>
  )
}
