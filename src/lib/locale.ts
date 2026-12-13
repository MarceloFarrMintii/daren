import { cookies } from "next/headers"
import { copy, localeCookie } from "./copy"

export async function getCopy() {
  return copy((await cookies()).get(localeCookie)?.value === "zh" ? "zh" : "en")
}
