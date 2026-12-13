/** Excel-friendly UTF-8, RFC 4180 quotes and formula-safe free text. */
export function csv(rows: (string | number | null | undefined)[][]) {
  return "\uFEFF" + rows.map(row => row.map(cell => {
    const value = String(cell ?? "")
    const prefix = typeof cell === "string" && /^\s*[=+@-]/.test(value) ? "'" : ""
    return '"' + prefix + value.replaceAll('"', '""') + '"'
  }).join(",")).join("\r\n") + "\r\n"
}
