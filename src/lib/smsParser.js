// ─── VPA → UPI App Mapping ──────────────────────────────
const VPA_APP_MAP = [
  { domains: ['@okicici', '@oksbi', '@okaxis', '@okhdfcbank'], app: 'GPay' },
  { domains: ['@ybl', '@ibl', '@axl'], app: 'PhonePe' },
  { domains: ['@paytm'], app: 'Paytm' },
  { domains: ['@upi', '@bhim'], app: 'BHIM' },
]

/**
 * Detect UPI app from a VPA string.
 * @param {string} vpa — e.g. "merchant@oksbi"
 * @returns {string} — "GPay", "PhonePe", etc.
 */
function detectUpiApp(vpa) {
  if (!vpa) return 'Other'
  const lower = vpa.toLowerCase()
  for (const entry of VPA_APP_MAP) {
    for (const domain of entry.domains) {
      if (lower.endsWith(domain)) return entry.app
    }
  }
  return 'Other'
}

// ─── Bank name detection ────────────────────────────────
const BANK_PATTERNS = [
  { pattern: /\bSBI\b|State Bank/i, name: 'SBI' },
  { pattern: /\bHDFC\b/i, name: 'HDFC' },
  { pattern: /\bICICI\b/i, name: 'ICICI' },
  { pattern: /\bAxis\b/i, name: 'Axis' },
  { pattern: /\bKotak\b/i, name: 'Kotak' },
  { pattern: /\bBOB\b|Bank of Baroda/i, name: 'BOB' },
  { pattern: /\bPNB\b|Punjab National/i, name: 'PNB' },
  { pattern: /\bCanara\b/i, name: 'Canara' },
  { pattern: /\bUnion\b/i, name: 'Union Bank' },
  { pattern: /\bIndian\b/i, name: 'Indian Bank' },
]

function detectBank(text) {
  for (const { pattern, name } of BANK_PATTERNS) {
    if (pattern.test(text)) return name
  }
  return 'Unknown'
}

// ─── Core SMS Patterns ──────────────────────────────────
// Each pattern returns { amount, direction, accountLast4, merchant, vpa, upiRef, date }
const SMS_PATTERNS = [
  // ── Pattern 1: Debited / Credited generic format ──
  // "Rs.500.00 debited from A/c XX1234 on 05-Jun-25 ... UPI Ref No 412345678901 ..."
  {
    regex: /Rs\.?\s?([\d,]+\.?\d*)\s+(debited|credited)\s+(?:from|to)\s+(?:A\/c|a\/c|Ac|ac)\s*(?:no\.?\s*)?(?:XX|xx|X|x|\*+)(\d{3,4})\s+on\s+(\d{1,2}[-\/]\w{3}[-\/]\d{2,4}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}).*?(?:(?:to|from)\s+(?:VPA\s+)?(\S+@\S+))?.*?(?:UPI\s*(?:Ref|ref)\.?\s*(?:No|no)?\.?\s*[:.]\s*(\d{6,14}))?/i,
    extract: (m) => ({
      amount: parseFloat(m[1].replace(/,/g, '')),
      direction: m[2].toLowerCase() === 'debited' ? 'debit' : 'credit',
      accountLast4: m[3],
      date: m[4],
      vpa: m[5] || null,
      upiRef: m[6] || null,
    }),
  },
  // ── Pattern 2: "Sent Rs.X" / "Received Rs.X" ──
  // "You have sent Rs.200.00 from HDFC Bank XX5678 to merchant@oksbi UPI Ref 412345678901"
  {
    regex: /(?:You\s+have\s+)?(sent|received)\s+Rs\.?\s?([\d,]+\.?\d*).*?(?:from|to)\s+.*?(?:XX|xx|\*+)(\d{3,4}).*?(?:to|from)\s+(\S+@\S+).*?(?:UPI\s*Ref\.?\s*(?:No)?\.?\s*[:.]\s*(\d{6,14}))?/i,
    extract: (m) => ({
      amount: parseFloat(m[2].replace(/,/g, '')),
      direction: m[1].toLowerCase() === 'sent' ? 'debit' : 'credit',
      accountLast4: m[3],
      vpa: m[4],
      upiRef: m[5] || null,
    }),
  },
  // ── Pattern 3: ICICI style ──
  // "Dear Customer, Your Acct XX1234 is debited with Rs 2000.00 on 05-Jun-25 & Acct ... credited. UPI:412345678901"
  {
    regex: /(?:Acct?|Account)\s*(?:XX|xx|\*+)(\d{3,4})\s+is\s+(debited|credited)\s+(?:with|by)\s+Rs\.?\s?([\d,]+\.?\d*).*?on\s+(\d{1,2}[-\/]\w{3}[-\/]\d{2,4}).*?(?:UPI\s*[:.]\s*(\d{6,14}))?/i,
    extract: (m) => ({
      amount: parseFloat(m[3].replace(/,/g, '')),
      direction: m[2].toLowerCase() === 'debited' ? 'debit' : 'credit',
      accountLast4: m[1],
      date: m[4],
      upiRef: m[5] || null,
    }),
  },
  // ── Pattern 4: "Paid Rs.X to ..." ──
  // "Paid Rs.500 to MerchantName@ybl from XX1234 via UPI. Ref 412345678901"
  {
    regex: /Paid\s+Rs\.?\s?([\d,]+\.?\d*)\s+to\s+(\S+@\S+).*?(?:from\s+.*?(?:XX|xx|\*+)(\d{3,4}))?.*?(?:Ref\.?\s*(?:No)?\.?\s*[:.]\s*(\d{6,14}))?/i,
    extract: (m) => ({
      amount: parseFloat(m[1].replace(/,/g, '')),
      direction: 'debit',
      vpa: m[2],
      accountLast4: m[3] || null,
      upiRef: m[4] || null,
    }),
  },
  // ── Pattern 5: "INR X debited/credited" (Kotak, Axis style) ──
  // "INR 1500.00 debited from a/c XX4321 on 05-Jun via UPI. UPI Ref: 412345678901"
  // Also: "INR 1,200.00 credited to your A/C XX9012 on 07/06/2025 by VPA salary@ybl UPI Ref:112233445"
  {
    regex: /INR\s+([\d,]+\.?\d*)\s+(debited|credited).*?(?:XX|xx|\*+)(\d{3,4}).*?on\s+(\d{1,2}[-\/]\w{3}[-\/]?\d{0,4}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}).*?(?:(?:by|to|from)\s+(?:VPA\s+)?(\S+@\S+))?.*?(?:UPI\s*Ref\.?\s*[:.]\s*(\d{6,14}))?/i,
    extract: (m) => ({
      amount: parseFloat(m[1].replace(/,/g, '')),
      direction: m[2].toLowerCase() === 'debited' ? 'debit' : 'credit',
      accountLast4: m[3],
      date: m[4],
      vpa: m[5] || null,
      upiRef: m[6] || null,
    }),
  },
  // ── Pattern 6: "Dear UPI user A/C X1234 debited by 250 on date 07Jun25 trf to ZOMATO Ref No 123456789" ──
  // Note: trf-to-MERCHANT is placed directly after date (no lazy .*? before optional groups)
  // UPI ref is captured by the enrichment fallback, not here
  {
    regex: /A\/C\s*(?:XX?|xx?|\*+)(\d{3,4})\s+(debited|credited)\s+(?:by|with)\s+(\d[\d,]*\.?\d*)\s+on\s+(?:date\s+)?(\d{1,2}\w{3}\d{2,4}|\d{1,2}[-\/]\w{3}[-\/]\d{2,4}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})(?:\s+trf\s+to\s+(\w+))?/i,
    extract: (m) => ({
      amount: parseFloat(m[3].replace(/,/g, '')),
      direction: m[2].toLowerCase() === 'debited' ? 'debit' : 'credit',
      accountLast4: m[1],
      date: m[4],
      merchantName: m[5] || null,
    }),
  },
  // ── Pattern 7: "Your a/c XXXX1234 is debited for Rs.350 on 07-Jun-2025. UPI ref no. 445566778" ──
  {
    regex: /(?:your\s+)?a\/c\s*(?:XX|xx|XXXX|\*+)(\d{3,4})\s+is\s+(debited|credited)\s+(?:for|with)\s+Rs\.?\s?([\d,]+\.?\d*)\s+on\s+(\d{1,2}[-\/]\w{3}[-\/]\d{2,4}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}).*?(?:UPI\s*(?:ref|Ref)\s*(?:no|No)?\.?\s*[:.#]?\s*(\d{6,14}))?/i,
    extract: (m) => ({
      amount: parseFloat(m[3].replace(/,/g, '')),
      direction: m[2].toLowerCase() === 'debited' ? 'debit' : 'credit',
      accountLast4: m[1],
      date: m[4],
      upiRef: m[5] || null,
    }),
  },
  // ── Pattern 8: Bank-prefix style ──
  // "HDFC Bank: Rs.1500 debited from a/c XX4321 on 07-06-25. UPI:zomato@okicici. Ref 556677889"
  {
    regex: /Rs\.?\s?([\d,]+\.?\d*)\s+(debited|credited)\s+from\s+a\/c\s*(?:XX|xx|\*+)(\d{3,4})\s+on\s+(\d{1,2}[-\/]\w{3}[-\/]\d{2,4}|\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}).*?(?:UPI\s*[:.]\s*(\S+@\S+))?.*?(?:Ref\s*(?:No)?\.?\s*[:.#]?\s*(\d{6,14}))?/i,
    extract: (m) => ({
      amount: parseFloat(m[1].replace(/,/g, '')),
      direction: m[2].toLowerCase() === 'debited' ? 'debit' : 'credit',
      accountLast4: m[3],
      date: m[4],
      vpa: m[5] || null,
      upiRef: m[6] || null,
    }),
  },
  // ── Pattern 9: Generic amount extraction fallback ──
  // Catches "Rs.X debited" or "Rs.X credited" anywhere in the SMS
  {
    regex: /Rs\.?\s?([\d,]+\.?\d*)\s+(?:has been\s+)?(debited|credited)/i,
    extract: (m) => ({
      amount: parseFloat(m[1].replace(/,/g, '')),
      direction: m[2].toLowerCase() === 'debited' ? 'debit' : 'credit',
    }),
  },
]

// ── Extract VPA from any SMS text ──
const VPA_REGEX = /([a-zA-Z0-9._-]+@[a-zA-Z]{2,})/

// ── Extract merchant name from "to <Name>" or "from <Name>" ──
// Stops before keywords: Ref, UPI, via, on, Rs, INR, or standalone digits
const MERCHANT_NAME_REGEX = /(?:to|from)\s+([A-Z][A-Za-z0-9 ._-]+?)\s*(?=\s+(?:Ref|UPI|via|on|Rs|INR|\d)|[.\s]*$)/i

// ── Extract UPI Ref if not captured by pattern ──
const UPI_REF_FALLBACK = /(?:(?:UPI\s*)?(?:Ref|ref|Txn|txn)\.?\s*(?:No|no|Id|id)?\.?\s*[:.#]?\s*)(\d{6,14})/i

// ── Extract account last 4 if not captured ──
const ACCOUNT_FALLBACK = /(?:XX|xx|\*{2,})(\d{3,4})/

// ── Parse date strings ──
function parseDate(dateStr) {
  if (!dateStr) return new Date().toISOString()
  
  // Normalise separators
  const cleaned = dateStr.replace(/\//g, '-')
  
  const monthNames = {
    jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
    jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  }
  
  // DDMonYY or DDMonYYYY (no separators, e.g. "07Jun25")
  const m0 = cleaned.match(/^(\d{1,2})([A-Za-z]{3})(\d{2,4})$/)
  if (m0) {
    const day = parseInt(m0[1], 10)
    const month = monthNames[m0[2].toLowerCase()]
    let year = parseInt(m0[3], 10)
    if (year < 100) year += 2000
    if (month !== undefined) {
      return new Date(year, month, day).toISOString()
    }
  }
  
  // dd-Mon-yy or dd-Mon-yyyy
  const m1 = cleaned.match(/^(\d{1,2})-(\w{3})-(\d{2,4})$/)
  if (m1) {
    const day = parseInt(m1[1], 10)
    const month = monthNames[m1[2].toLowerCase()]
    let year = parseInt(m1[3], 10)
    if (year < 100) year += 2000
    if (month !== undefined) {
      return new Date(year, month, day).toISOString()
    }
  }
  
  // dd-mm-yy or dd-mm-yyyy
  const m2 = cleaned.match(/^(\d{1,2})-(\d{1,2})-(\d{2,4})$/)
  if (m2) {
    const day = parseInt(m2[1], 10)
    const month = parseInt(m2[2], 10) - 1
    let year = parseInt(m2[3], 10)
    if (year < 100) year += 2000
    return new Date(year, month, day).toISOString()
  }
  
  // Fallback: try native Date
  const d = new Date(dateStr)
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
}

/**
 * Parse a single SMS string into a transaction object.
 * @param {string} sms — the raw SMS text
 * @returns {object|null} — parsed transaction or null if not a UPI SMS
 */
export function parseSMS(sms) {
  if (!sms || typeof sms !== 'string') return null
  
  const trimmed = sms.trim()
  if (!trimmed) return null
  
  // Try each pattern
  let parsed = null
  for (const { regex, extract } of SMS_PATTERNS) {
    const match = trimmed.match(regex)
    if (match) {
      parsed = extract(match)
      break
    }
  }
  
  if (!parsed) return null
  
  // ── Enrich with fallback extractors ──
  
  // VPA
  if (!parsed.vpa) {
    const vpaMatch = trimmed.match(VPA_REGEX)
    if (vpaMatch) parsed.vpa = vpaMatch[1]
  }
  
  // Merchant name — prefer merchantName from pattern (e.g. "trf to ZOMATO")
  let merchantName = parsed.merchantName || null
  
  // Then try VPA (part before @)
  if (!merchantName && parsed.vpa) {
    merchantName = parsed.vpa.split('@')[0]
    // Clean up: remove dots/dashes, capitalize
    merchantName = merchantName
      .replace(/[._-]/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim()
  }
  
  // Also try to extract merchant name from text
  if (!merchantName) {
    const nameMatch = trimmed.match(MERCHANT_NAME_REGEX)
    if (nameMatch) merchantName = nameMatch[1].trim()
  }
  
  // UPI Ref fallback
  if (!parsed.upiRef) {
    const refMatch = trimmed.match(UPI_REF_FALLBACK)
    if (refMatch) parsed.upiRef = refMatch[1]
  }
  
  // Account fallback
  if (!parsed.accountLast4) {
    const accMatch = trimmed.match(ACCOUNT_FALLBACK)
    if (accMatch) parsed.accountLast4 = accMatch[1]
  }
  
  // Detect UPI app from VPA
  const upiApp = detectUpiApp(parsed.vpa)
  
  // Detect bank
  const bankName = detectBank(trimmed)
  
  // Parse date
  const transactedAt = parseDate(parsed.date)
  
  return {
    amount: parsed.amount,
    direction: parsed.direction,
    merchant_name: merchantName || 'Unknown',
    merchant_vpa: parsed.vpa || null,
    upi_app: upiApp,
    bank_name: bankName,
    account_last4: parsed.accountLast4 || null,
    upi_ref: parsed.upiRef || null,
    transacted_at: transactedAt,
    raw_sms: trimmed,
  }
}

/**
 * Parse an array of SMS strings into transaction objects.
 * Filters out nulls (non-UPI SMS).
 * @param {string[]} smsArray — array of raw SMS strings
 * @returns {object[]} — array of parsed transaction objects
 */
export function parseAllSMS(smsArray) {
  if (!Array.isArray(smsArray)) return []
  return smsArray.map(parseSMS).filter(Boolean)
}
