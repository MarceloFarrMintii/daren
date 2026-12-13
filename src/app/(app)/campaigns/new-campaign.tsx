"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, PlusIcon } from "lucide-react"
import { createCampaignAction } from "@/app/actions"
import { useCopy } from "@/components/app/language"
import { ProductArt } from "@/components/app/product-art"
import { Chip } from "@/components/app/chip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { DEFAULT_TEMPLATE } from "@/lib/core/outreach"
import type { Product } from "@/lib/core/types"

export function NewCampaign({ products }: { products: Product[] }) {
  const { t } = useCopy()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [productId, setProductId] = useState(products[0]?.id)
  const product = products.find((p) => p.id === productId)
  const [name, setName] = useState("")
  const [commission, setCommission] = useState<number | undefined>()
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE)
  const [pending, start] = useTransition()

  const submit = () =>
    start(async () => {
      const res = await createCampaignAction({ name: name.trim() || `${product?.title} creators`, productId, commissionRate: commission ?? product?.commissionRate, template })
      if (!res.ok) return void toast.error(t("Could not create campaign", "活动创建失败"), { description: res.error })
      setOpen(false)
      router.push(`/campaigns/${res.data.id}`)
    })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="bg-brand-gradient shadow-md shadow-brand/25 hover:opacity-90" />}>
        <PlusIcon /> {t("New campaign","新建活动")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("New campaign","新建活动")}</DialogTitle>
          <DialogDescription>{t("Choose a product and write a reusable invitation.", "选择商品并编写可复用的邀约模板。")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-2"><p className="text-xs font-medium">{t("Product","商品")}</p>
            <div className="flex flex-wrap gap-1.5">
              {products.map((p) => (
                <Chip key={p.id} active={p.id === productId} onClick={() => setProductId(p.id)}>
                  <ProductArt id={p.id} className="size-5 rounded-md" />
                  {p.title}
                </Chip>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label={t("Name","活动名称")} className="col-span-2">
              <input maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={`${product?.title ?? ""} creators`} className="h-10 w-full rounded-2xl bg-muted/60 px-3 text-sm outline-none focus:bg-background focus:ring-2 focus:ring-brand/30" />
            </Field>
            <Field label={t("Commission %","佣金比例 %")}>
              <input
                type="number"
                min={1}
                max={80}
                value={commission ?? product?.commissionRate ?? ""}
                onChange={(e) => setCommission(Number(e.target.value))}
                className="h-10 w-full rounded-2xl bg-muted/60 px-3 text-sm tabular outline-none focus:bg-background focus:ring-2 focus:ring-brand/30"
              />
            </Field>
          </div>
          <Field label={t("Invitation template","邀约模板")} hint="{{first_name}} {{category}} {{product}} {{commission}} {{gmv}} {{followers}}">
            <textarea maxLength={2000} value={template} onChange={(e) => setTemplate(e.target.value)} rows={4} className="w-full resize-none rounded-2xl bg-muted/60 px-3 py-2 text-sm leading-relaxed outline-none focus:bg-background focus:ring-2 focus:ring-brand/30" />
          </Field>
          <div className="flex justify-end">
            <Button onClick={submit} disabled={pending || !productId || !template.trim() || name.trim().length === 1 || (commission != null && (commission < 1 || commission > 80))}>
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              {t("Create and plan","创建并规划")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block space-y-1.5 ${className ?? ""}`}>
      <span className="text-xs font-medium">{label}</span>
      {children}
      {hint ? <span className="block wrap-anywhere font-mono text-[10.5px] text-muted-foreground">{hint}</span> : null}
    </label>
  )
}
