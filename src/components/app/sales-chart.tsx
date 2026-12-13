"use client"

import { useState } from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import type { SalesDay } from "@/lib/core/types"
import { money, pct } from "@/lib/format"
import { useCopy } from "./language"
import { Download } from "./download"

export function SalesChart({ data, change }: { data: SalesDay[], change: number }) {
  const {t, zh} = useCopy()
  const [metric, setMetric] = useState<"orders" | "gmv">("gmv")
  const revenue = metric === "gmv"
  const total = data.reduce((sum, day) => sum + day[metric], 0)
  const format = (value: number) => revenue ? money(value) : value.toLocaleString("en-US")
  const rows = data.map(d => ({ ...d, label: new Date(d.date + "T00:00:00Z").toLocaleDateString(zh ? "zh-CN" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" }) }))
  const gmv = t("Affiliate GMV", "达人成交额")
  const orders = t("Orders", "订单")
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{revenue ? gmv : t("Affiliate orders", "达人订单")}</h2>
        <div className="flex rounded-[10px] bg-muted p-1">
          {(["gmv","orders"] as const).map(key =>
            <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)} className="rounded-lg px-3 py-1.5 text-xs font-medium aria-pressed:bg-white aria-pressed:shadow-sm">{key === "gmv" ? "GMV" : orders}</button>)}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-end gap-x-3 gap-y-1">
        <p className="text-[clamp(32px,3.2vw,44px)] leading-tight font-semibold tracking-[-0.055em] tabular" aria-live="polite">{format(total)}</p>
        {revenue && change !== 0 && <span className={change > 0 ? "mb-1.5 rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800" : "mb-1.5 text-xs text-red-700"}>{change > 0 ? "↗ +" : "↘ "}{pct(change,1)} {t("vs prior 30 days", "较前 30 天")}</span>}
      </div>
      <p className="mt-1 mb-5 text-xs text-muted-foreground">{t("Last 30 days", "最近 30 天")} · {revenue ? "USD" : t("Order count", "订单数")}</p>
      <ChartContainer config={{ gmv: { label: gmv, color: "var(--brand)" }, orders: { label: orders, color: "#6052be" } }} className="aspect-auto h-[190px] w-full sm:h-[208px]">
        <AreaChart data={rows} margin={{left: 0,right: 10, top: 8}}>
          <defs>
            <linearGradient id="fillMetric" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={revenue ? "#36c68a" : "#8a77e4"} stopOpacity={0.4} />
              <stop offset="100%" stopColor={revenue ? "#b0f688" : "#c0baff"} stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 5" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={9} minTickGap={24} />
          <YAxis tickLine={false} axisLine={false} width={revenue ? 55 : 35} tickFormatter={format} />
          <ChartTooltip cursor={{stroke: "#92ae9f", strokeDasharray: "3 3"}} content={<ChartTooltipContent indicator="dot" formatter={v => <span className="font-medium tabular">{format(Number(v))}</span>} />} />
          <Area isAnimationActive={false} dataKey={metric} type="monotone" stroke={`var(--color-${metric})`} strokeWidth={2.5} fill="url(#fillMetric)" />
        </AreaChart>
      </ChartContainer>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
        <p className="text-xs text-muted-foreground">{rows[0]?.label} – {rows.at(-1)?.label} · UTC</p>
        <Download rows={[["date_utc","gmv_usd","orders"], ...data.map(d => [d.date,d.gmv,d.orders])]} name="affiliate-sales" />
      </div>
    </div>
  )
}
