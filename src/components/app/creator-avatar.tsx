import { cn } from "@/lib/utils"

// Each portrait belongs to one simulated profile. No remote images or user tracking.
const portraits = [
  "Harper Rivera:294", "Nina Park:255", "Lily Cruz:122", "Tiana Bell:138", "Kayla Foster:57", "Kim Stone:266",
  "Jasmine Shah:144", "Hannah Hill:18", "Nina Cruz:173", "Erin Stone:242", "Brianna Ortiz:131", "Lily Ross:31",
  "Maya Park:20", "Nina Bell:307", "Harper Diaz:165", "Ava Hill:8", "Chloe Chen:227", "Madison Wright:265",
  "Jordan Bennett:52", "Ashley Bell:33", "Hannah Rivera:120", "Sofia Nguyen:190", "Lily Park:52", "Madison Shah:310",
  "Ethan Stone:135", "Leo Kim:36", "Tyler Ward:121", "Marcus Bennett:17", "Ethan Price:59", "Kevin Ross:197",
  "Tyler Gomez:239", "Diego Diaz:248", "Ethan Rivera:153", "Noah Patel:211", "Diego Wright:45", "Alex Price:1",
]

export function CreatorAvatar({ name, hue, size = 36, className }: { name: string; hue: number; size?: number; className?: string }) {
  const i = portraits.indexOf(name + ":" + hue)
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("")
  return (
    <span aria-hidden="true"
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-2 ring-card", className)}
      style={{
        width: size, height: size, fontSize: size * 0.33,
        color: `oklch(0.34 0.07 ${hue})`, backgroundColor: `oklch(0.91 0.06 ${hue})`,
        ...(i < 0 ? {} : { backgroundImage: "url(/demo/portraits.webp)", backgroundSize: "600% 600%",
          backgroundPosition: (i % 6) * 20 + "% " + Math.floor(i / 6) * 20 + "%" }),
      }}>{i < 0 ? initials : null}</span>
  )
}
