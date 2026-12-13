import type { Metadata } from "next"
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import { Toaster } from "@/components/ui/toast"
import { LanguageProvider } from "@/components/app/language"
import { getCopy } from "@/lib/locale"
import "./globals.css"

export const metadata: Metadata = {
  title: "PostSprig · Creator partnerships",
  description: "A self-hosted workspace for TikTok Shop affiliate outreach. Explore creator matching, invitations and sample tracking with a simulated shop.",
  robots: { index: false, follow: false },
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { locale, zh } = await getCopy()
  return (
    <html lang={zh ? "zh-Hans" : "en"} className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-background font-sans text-foreground">
        <LanguageProvider locale={locale}>
          <Toaster>{children}</Toaster>
        </LanguageProvider>
      </body>
    </html>
  )
}
