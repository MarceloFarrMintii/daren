import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, relative, resolve } from "node:path"
import { expect, it } from "vitest"

const root = process.cwd()
const read = (f: string) => readFileSync(f, "utf8")
const pages = [
  "README.md",
  "README.zh-CN.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "skills/afilia/SKILL.md",
  ...readdirSync("docs", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".md"))
    .map((file) => "docs/" + file),
]

function anchors(file: string) {
  const md = read(file)
  const slugs = [...md.matchAll(/^#{1,6}\s+(.+)/gm)].map(([, name]) =>
    name
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_ -]/gu, "")
      .replaceAll(" ", "-")
  )
  return new Set([...slugs, ...Array.from(md.matchAll(/ id="([^"]+)"/g), (m) => m[1])])
}

it("keeps local docs, anchors and image references inside the source package", () => {
  const issues: string[] = []
  for (const page of pages) {
    const contents = read(page).replace(/^\x60\x60\x60[^]*?^\x60\x60\x60/gm, "")
    const urls = [
      ...Array.from(contents.matchAll(/\]\(([^)\s]+)/g), (m) => m[1]),
      ...Array.from(contents.matchAll(/ (?:src|srcset|href)="([^"]+)"/g), (m) => m[1]),
    ]
    for (const link of urls) {
      if (/^(?:https?:|mailto:)/.test(link)) continue
      const [file, anchor] = link.split("#")
      const target = file ? resolve(dirname(page), decodeURIComponent(file)) : resolve(page)
      if (
        relative(root, target).startsWith("..") ||
        !existsSync(target) ||
        (anchor && !anchors(target).has(decodeURIComponent(anchor)))
      )
        issues.push(page + " → " + link)
    }
  }
  expect(issues).toEqual([])
})

it.each(["en", "zh-CN"])("ships a working %s quick start and a compact animated walkthrough", (lang) => {
  const contents = read(lang === "en" ? "README.md" : "README.zh-CN.md")
  const { homepage, repository } = JSON.parse(read("package.json"))
  expect(homepage).toBe("https://github.com/MarceloFarrMintii/postsprig")
  expect(repository.url).toBe("git+" + homepage + ".git")
  expect(contents).toContain(`git clone ${homepage}.git\ncd postsprig\nnpm ci\nnpm run dev`)
  expect(contents).toContain("★ Star")
  expect(contents).not.toMatch(/\.zip\b/i)
  expect(contents).toContain("http://127.0.0.1:3000")
  expect(contents).toContain("npm run demo:agent")
  expect(contents).toContain("AGPL-3.0-only")
  expect(contents).toContain(lang === "en" ? "Not affiliated with or endorsed by TikTok" : "与 TikTok 无隶属关系")
  expect(contents).not.toContain("{{REPO_URL}}")
  const asset = "docs/media/demo-" + lang + ".gif"
  expect(contents).toContain(asset)
  expect(readFileSync(asset).subarray(0, 6).toString()).toMatch(/^GIF8[79]a$/)
  expect(statSync(asset).size).toBeLessThan(4000000)
})
