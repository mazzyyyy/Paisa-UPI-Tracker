// ─── Gemini AI Transaction Categorization ────────────────
// Sends parsed transactions to Gemini API in batches of 20
// Returns the same array with `ai_category` filled in.

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY

const VALID_CATEGORIES = [
  'Food & Dining',
  'Travel',
  'Shopping',
  'Bills & Recharge',
  'Entertainment',
  'Health',
  'Education',
  'Investments',
  'Others',
]

// ─── Rule-based fallback categorization ──────────────────
// Used when Gemini API fails or returns unparseable responses
const RULE_BASED_MAP = [
  { keywords: ['zomato', 'swiggy', 'dominos', 'mcdonalds', 'blinkit', 'bigbasket', 'zepto', 'dunzo', 'instamart', 'grofers', 'bbdaily', 'freshmenu', 'faasos', 'burger', 'pizza', 'food', 'restaurant', 'cafe', 'bakery', 'kitchen', 'biryani', 'chai', 'dine'], category: 'Food & Dining' },
  { keywords: ['uber', 'ola', 'rapido', 'irctc', 'makemytrip', 'goibibo', 'redbus', 'cleartrip', 'yatra', 'fuel', 'petrol', 'diesel', 'iocl', 'bpcl', 'hpcl', 'cab', 'travel', 'flight', 'train', 'hotel', 'oyo'], category: 'Travel' },
  { keywords: ['amazon', 'flipkart', 'myntra', 'meesho', 'ajio', 'nykaa', 'tatacliq', 'snapdeal', 'shopclues', 'paytmmall', 'reliance', 'croma', 'vijaysales', 'decathlon', 'ikea', 'shop'], category: 'Shopping' },
  { keywords: ['airtel', 'jio', 'bsnl', 'vodafone', 'vi.com', 'tatasky', 'dth', 'electricity', 'bescom', 'gas', 'water', 'broadband', 'wifi', 'recharge', 'postpaid', 'prepaid', 'rent', 'emi', 'loan', 'insurance', 'lic'], category: 'Bills & Recharge' },
  { keywords: ['netflix', 'spotify', 'hotstar', 'prime', 'zee5', 'sonyliv', 'jiocinema', 'bookmyshow', 'pvr', 'inox', 'game', 'gaming', 'steam', 'playstation'], category: 'Entertainment' },
  { keywords: ['apollo', 'pharmeasy', '1mg', 'netmeds', 'medplus', 'practo', 'hospital', 'clinic', 'doctor', 'pharmacy', 'health', 'medical', 'lab', 'diagnostic', 'gym', 'fitness', 'cultfit'], category: 'Health' },
  { keywords: ['coursera', 'udemy', 'unacademy', 'byju', 'school', 'college', 'university', 'tuition', 'education', 'book', 'exam', 'test'], category: 'Education' },
  { keywords: ['groww', 'zerodha', 'upstox', 'angel', 'motilal', 'paytmmoney', 'kuvera', 'mutual', 'fund', 'sip', 'stock', 'share', 'demat', 'invest'], category: 'Investments' },
]

/**
 * Rule-based categorization fallback.
 * Matches merchant_name and merchant_vpa against known keywords.
 */
function categorizeByRules(tx) {
  const searchText = [
    tx.merchant_name || '',
    tx.merchant_vpa || '',
  ].join(' ').toLowerCase()

  for (const { keywords, category } of RULE_BASED_MAP) {
    for (const kw of keywords) {
      if (searchText.includes(kw)) return category
    }
  }
  return 'Others'
}

/**
 * Split an array into chunks of a given size.
 */
function chunk(array, size) {
  const chunks = []
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size))
  }
  return chunks
}

/**
 * Send a batch of transactions to Gemini for categorization.
 * @param {object[]} batch — array of parsed transaction objects
 * @returns {string[]} — array of category strings
 */
async function categorizeBatch(batch) {
  const transactionsForPrompt = batch.map((tx, i) => ({
    index: i,
    merchant_name: tx.merchant_name || 'Unknown',
    merchant_vpa: tx.merchant_vpa || '',
    amount: tx.amount,
    direction: tx.direction,
  }))

  const promptText = `Categorize these ${batch.length} Indian UPI transactions into spending categories.

Return ONLY a raw JSON array of strings. No markdown, no backticks, no explanation, no code fences.
Just a plain JSON array like: ["Food & Dining", "Travel", "Others"]

The array MUST have exactly ${batch.length} items, one per transaction, in the same order.

Each item must be EXACTLY one of:
"Food & Dining", "Travel", "Shopping", "Bills & Recharge", "Entertainment", "Health", "Education", "Investments", "Others"

Here are the transactions:
${JSON.stringify(transactionsForPrompt, null, 2)}`

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: promptText }],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!response.ok) {
    const errBody = await response.text()
    throw new Error(`Gemini API error (${response.status}): ${errBody}`)
  }

  const data = await response.json()

  // Extract text from Gemini response
  const text = data.candidates?.[0]?.content?.parts
    ?.filter((part) => part.text)
    .map((part) => part.text)
    .join('')

  // Log raw response for debugging
  console.log('[Paisa] Raw Gemini response:', text)

  if (!text) {
    throw new Error('Empty response from Gemini API')
  }

  // Strip any markdown code fences, backticks, or wrapping
  const cleaned = text
    .replace(/^[\s\S]*?(\[)/m, '$1')         // find the first [
    .replace(/\]([\s\S]*)$/m, ']')            // cut everything after the last ]
    .replace(/```(?:json)?\s*/gi, '')         // remove ```json
    .replace(/```\s*/g, '')                    // remove ```
    .trim()

  console.log('[Paisa] Cleaned JSON:', cleaned)

  let categories
  try {
    categories = JSON.parse(cleaned)
  } catch (parseErr) {
    console.error('[Paisa] JSON parse failed:', parseErr.message, '| Raw:', cleaned.slice(0, 300))
    throw new Error(`Failed to parse Gemini response as JSON`)
  }

  if (!Array.isArray(categories)) {
    throw new Error(`Expected array, got ${typeof categories}`)
  }

  // If length mismatch, pad or trim
  if (categories.length < batch.length) {
    console.warn(`[Paisa] Gemini returned ${categories.length} items for ${batch.length} transactions — padding with Others`)
    while (categories.length < batch.length) categories.push('Others')
  } else if (categories.length > batch.length) {
    console.warn(`[Paisa] Gemini returned ${categories.length} items for ${batch.length} transactions — trimming`)
    categories = categories.slice(0, batch.length)
  }

  // Validate each category — fallback to 'Others' if not in the allowed list
  return categories.map((cat) =>
    VALID_CATEGORIES.includes(cat) ? cat : 'Others'
  )
}

/**
 * Categorize an array of parsed transactions using Gemini AI.
 * Falls back to rule-based categorization on failure.
 * Sends them in batches of 20.
 *
 * @param {object[]} transactions — array of parsed transaction objects
 * @param {function} [onProgress] — optional callback (completed, total) for progress updates
 * @returns {object[]} — the same array with `ai_category` filled in for each transaction
 */
export async function categorizeTransactions(transactions, onProgress) {
  if (!GEMINI_API_KEY) {
    console.warn('[Paisa] VITE_GEMINI_API_KEY not set — using rule-based categorization')
    return transactions.map((tx) => ({ ...tx, ai_category: categorizeByRules(tx) }))
  }

  if (!transactions || transactions.length === 0) {
    return transactions
  }

  const BATCH_SIZE = 20
  const batches = chunk(transactions, BATCH_SIZE)
  const results = []
  let completed = 0

  for (const batch of batches) {
    try {
      const categories = await categorizeBatch(batch)
      const categorized = batch.map((tx, i) => ({
        ...tx,
        ai_category: categories[i],
      }))
      results.push(...categorized)
    } catch (err) {
      console.error('[Paisa] Gemini batch failed, using rule-based fallback:', err.message)
      // Fall back to rule-based categorization for this batch
      const fallback = batch.map((tx) => ({
        ...tx,
        ai_category: categorizeByRules(tx),
      }))
      results.push(...fallback)
    }

    completed += batch.length
    if (onProgress) {
      onProgress(Math.min(completed, transactions.length), transactions.length)
    }
  }

  return results
}
