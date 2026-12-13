import { PackageIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const tiles = ["pr_vitc", "pr_barrier", "pr_spf", "pr_lip", "pr_retinal", "pr_guasha"]

export function ProductArt({ id, className }: { id?: string; className?: string }) {
  const i = tiles.indexOf(id ?? "")
  const tile = i < 0 ? undefined : {
    backgroundImage: "url(/demo/products.webp)", backgroundSize: "300% 200%",
    backgroundPosition: (i % 3) * 50 + "% " + Math.floor(i / 3) * 100 + "%",
  }
  return <span aria-hidden className={cn("grid size-12 shrink-0 place-items-center rounded-xl bg-muted", className)}
    style={tile}>{i < 0 && <PackageIcon className="size-5 text-muted-foreground" />}</span>
}
