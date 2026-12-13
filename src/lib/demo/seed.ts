import { CATEGORIES, type Category, type Creator, type Product } from "../core/types"

/** Deterministic PRNG so every install shows the same demo shop. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST = ["Maya", "Jordan", "Ava", "Chloe", "Destiny", "Brianna", "Kayla", "Sofia", "Mia", "Jasmine", "Tiana", "Emily", "Olivia", "Harper", "Zoe", "Aaliyah", "Grace", "Lily", "Nina", "Priya", "Camila", "Valeria", "Hannah", "Riley", "Sam", "Alex", "Marcus", "Tyler", "Ethan", "Noah", "Diego", "Kevin", "Andre", "Leo", "Brooke", "Madison", "Ashley", "Natalie", "Erin", "Kim"]
const LAST = ["Reyes", "Carter", "Nguyen", "Brooks", "Patel", "Kim", "Lopez", "Johnson", "Bennett", "Hayes", "Morgan", "Rivera", "Chen", "Foster", "Price", "Ward", "Cruz", "Diaz", "Ellis", "Park", "Shah", "Wright", "Young", "Bell", "Gomez", "Long", "Ross", "Hill", "Ortiz", "Stone"]
const SUFFIX: Record<Category, string[]> = {
  "Beauty & Personal Care": ["glows", "skin", "beauty", "glam", "skincare", "makeup"],
  Fashion: ["style", "fits", "closet", "ootd", "wears"],
  "Home & Kitchen": ["home", "kitchen", "nest", "finds", "cooks"],
  Health: ["wellness", "fit", "health", "daily"],
  "Sports & Outdoors": ["moves", "outdoors", "lifts", "runs"],
  "Food & Beverage": ["eats", "snacks", "bites", "foodie"],
  "Pet Supplies": ["pups", "petlife", "dogmom", "catdad"],
  Electronics: ["tech", "gadgets", "setup", "unboxed"],
  "Baby & Maternity": ["momlife", "baby", "littles", "mama"],
}
const WEIGHTS: Record<Category, number> = {
  "Beauty & Personal Care": 34,
  Fashion: 14,
  "Home & Kitchen": 12,
  Health: 10,
  "Sports & Outdoors": 6,
  "Food & Beverage": 7,
  "Pet Supplies": 6,
  Electronics: 5,
  "Baby & Maternity": 6,
}
const BIOS = [
  "Honest reviews, no gatekeeping ✨",
  "Daily routines + finds under $30",
  "Licensed esthetician sharing what actually works",
  "GRWM every morning at 7am EST",
  "Mom of 2 · real life, real products",
  "LIVE every Tues & Thu · TikTok Shop top affiliate",
  "Dermatology nurse · skincare myths debunked",
  "Small creator, big results 📈",
  "Testing viral products so you don't have to",
]

function pickCategory(r: () => number): Category {
  const total = Object.values(WEIGHTS).reduce((a, b) => a + b, 0)
  let x = r() * total
  for (const c of CATEGORIES) {
    x -= WEIGHTS[c]
    if (x <= 0) return c
  }
  return CATEGORIES[0]
}

export function generateCreators(count = 180): Creator[] {
  const r = rng(20261212)
  const used = new Set<string>()
  const creators: Creator[] = []
  for (let i = 0; i < count; i++) {
    const first = FIRST[Math.floor(r() * FIRST.length)]
    const last = LAST[Math.floor(r() * LAST.length)]
    const primary = pickCategory(r)
    const secondary = r() < 0.45 ? pickCategory(r) : primary
    const categories = Array.from(new Set([primary, secondary]))
    const suffix = SUFFIX[primary][Math.floor(r() * SUFFIX[primary].length)]
    let handle = `${first.toLowerCase()}${r() < 0.5 ? "." : ""}${suffix}`
    while (used.has(handle)) handle += Math.floor(r() * 10)
    used.add(handle)

    // Log-uniform followers between 2k and 2.4M.
    const followers = Math.round(Math.exp(Math.log(2_000) + r() * (Math.log(2_400_000) - Math.log(2_000))))
    const engagementRate = +(0.018 + r() * r() * 0.13).toFixed(4)
    const avgViews = Math.round(followers * (0.04 + r() * 0.5))
    const conversion = 0.0004 + r() * r() * 0.006
    const aov = 18 + r() * 30
    const unitsSold30d = Math.round(avgViews * 12 * conversion * (0.5 + engagementRate * 8))
    const gmv30d = Math.round(unitsSold30d * aov)
    const video = +(0.35 + r() * 0.6).toFixed(2)

    creators.push({
      id: `cr_${(7_200_000_000 + Math.floor(r() * 99_999_999)).toString(36)}${i}`,
      handle,
      name: `${first} ${last}`,
      hue: Math.floor(r() * 360),
      followers,
      gmv30d,
      unitsSold30d,
      avgViews,
      engagementRate,
      categories,
      region: "US",
      contentMix: { video, live: +(1 - video).toFixed(2) },
      bio: BIOS[Math.floor(r() * BIOS.length)],
      eligible: r() > 0.1,
    })
  }
  return creators
}

export const DEMO_SHOP_NAME = "Lumen Skin Co. (demo)"

export const PRODUCTS: Product[] = [
  { id: "pr_vitc", title: "Vitamin C Glow Serum", price: 28, commissionRate: 20, category: "Beauty & Personal Care", hue: 32, stock: 4200 },
  { id: "pr_barrier", title: "Barrier Repair Moisturizer", price: 32, commissionRate: 18, category: "Beauty & Personal Care", hue: 200, stock: 2900 },
  { id: "pr_spf", title: "SPF 50 Daily Fluid", price: 24, commissionRate: 22, category: "Beauty & Personal Care", hue: 50, stock: 6100 },
  { id: "pr_lip", title: "Overnight Lip Mask", price: 16, commissionRate: 25, category: "Beauty & Personal Care", hue: 340, stock: 8800 },
  { id: "pr_retinal", title: "Retinal Night Oil", price: 38, commissionRate: 15, category: "Beauty & Personal Care", hue: 280, stock: 1500 },
  { id: "pr_guasha", title: "Gua Sha + Roller Set", price: 22, commissionRate: 30, category: "Home & Kitchen", hue: 150, stock: 3300 },
]

let cache: Creator[] | null = null
export function demoCreators() {
  return (cache ??= generateCreators())
}

export const CREATOR_REPLIES = {
  interested: [
    "Hey!! I've actually been eyeing {product} 😍 can you send a sample? I'd do a GRWM with it",
    "Omg yes, my followers have been asking for a good {product}. What's the commission?",
    "Love the brand! Happy to try {product}. I post daily so it'd go up within a week of getting it",
    "Interested 🙌 I'm planning a 'morning routine under $50' series, {product} would fit perfectly",
  ],
  question: [
    "What's the commission rate and is there a bonus for live sessions?",
    "Do you ship samples fast? I'm traveling end of month",
  ],
  decline: [
    "Thanks so much for thinking of me! I'm fully booked this month 🙏 maybe next quarter",
    "Appreciate it but I only work with fragrance-free brands rn",
  ],
}
