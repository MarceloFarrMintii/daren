import type { SampleStatus } from "./types"

/** Templates mention only known terms and recorded events. Operators review the wording. */
export function commissionReply(first: string, rate?: number) {
  if (rate === undefined || rate <= 0) return "Thanks, "+first+"! Let me check the commission terms before I quote a rate."
  return "Great question, "+first+"! The offer is "+rate+"% commission on eligible sales through your link. I can check the LIVE terms separately."
}

export function sampleReply(first: string, item: string, sample?: {status:SampleStatus;deliveredAt?:number}) {
  switch (sample?.status) {
    case "PENDING": return "Thanks, "+first+"! I can see your sample request for "+item+". It's still pending review."
    case "APPROVED": return "Hi "+first+"! Your sample request for "+item+" was approved. I don’t have a confirmed shipping date yet."
    case "SHIPPED": return sample.deliveredAt
      ? "Hi "+first+"! The sample of "+item+" shows as delivered. Did it arrive safely?"
      : "Hi "+first+"! The sample of "+item+" has shipped. Let me know if you need help with the delivery."
    case "CONTENT_POSTED": return "Thank you for sharing your post about "+item+", "+first+"!"
    case "REJECTED": return "Hi "+first+", thank you for your interest in "+item+". We couldn't approve the sample request this time."
    default: return "Thanks for your interest in "+item+", "+first+"! I can check whether a sample is available."
  }
}
