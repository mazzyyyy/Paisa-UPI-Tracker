import { useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { parseAllSMS } from '../lib/smsParser'
import { categorizeTransactions } from '../lib/categorize'
import { useAuth } from '../hooks/useAuth'

export default function Upload() {
  const { user } = useAuth()
  const fileInputRef = useRef(null)

  const [rawText, setRawText] = useState('')
  const [parsed, setParsed] = useState([])
  // 'input' | 'parsing' | 'categorizing' | 'preview' | 'saving' | 'done'
  const [step, setStep] = useState('input')
  const [saveError, setSaveError] = useState(null)
  const [savedCount, setSavedCount] = useState(0)
  const [categorizingProgress, setCategorizingProgress] = useState({ done: 0, total: 0 })

  // ── Handle file upload ──
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      setRawText(ev.target.result)
    }
    reader.readAsText(file)
  }

  // ── Parse SMS text + categorize with Gemini AI ──
  const handleParse = async () => {
    setStep('parsing')
    setSaveError(null)

    const lines = rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    const results = parseAllSMS(lines)

    if (results.length === 0) {
      setParsed([])
      setStep('preview')
      return
    }

    // Categorize with Gemini AI
    setStep('categorizing')
    setCategorizingProgress({ done: 0, total: results.length })

    const categorized = await categorizeTransactions(results, (done, total) => {
      setCategorizingProgress({ done, total })
    })

    setParsed(categorized)
    setStep('preview')
  }

  // ── Save to Supabase ──
  const handleSave = async () => {
    if (!user) return
    setStep('saving')
    setSaveError(null)

    const rows = parsed.map((tx) => ({
      user_id: user.id,
      amount: tx.amount,
      direction: tx.direction,
      merchant_name: tx.merchant_name,
      merchant_vpa: tx.merchant_vpa,
      upi_app: tx.upi_app,
      bank_name: tx.bank_name,
      account_last4: tx.account_last4,
      upi_ref: tx.upi_ref,
      raw_sms: tx.raw_sms,
      transacted_at: tx.transacted_at,
      ai_category: tx.ai_category || null,
    }))

    const { error, data } = await supabase.from('transactions').insert(rows).select()

    if (error) {
      setSaveError(error.message)
      setStep('preview')
    } else {
      setSavedCount(data.length)
      setStep('done')
    }
  }

  // ── Reset ──
  const handleReset = () => {
    setRawText('')
    setParsed([])
    setStep('input')
    setSaveError(null)
    setSavedCount(0)
    setCategorizingProgress({ done: 0, total: 0 })
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Background ambient */}
      <div className="absolute top-[-15%] left-[20%] w-[500px] h-[500px] rounded-full bg-indigo-600/5 blur-[150px] pointer-events-none" />

      {/* Top Navigation */}
      <nav className="relative z-10 border-b border-gray-800/50">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-3 hover:opacity-80 transition-smooth">
              <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 shadow-md shadow-indigo-500/20">
                <span className="text-lg font-extrabold text-white">₹</span>
              </div>
              <span className="text-lg font-bold text-white tracking-tight">Paisa</span>
            </Link>
          </div>
          <Link
            to="/"
            className="rounded-xl bg-gray-800/50 border border-gray-700/50 px-4 py-2 text-sm font-medium text-gray-400 hover:text-white hover:border-gray-600 transition-smooth"
          >
            ← Dashboard
          </Link>
        </div>
      </nav>

      {/* Main Content */}
      <main className="relative z-10 max-w-5xl mx-auto px-6 py-10">
        <div className="animate-fade-in-up">
          <h1 className="text-2xl font-bold text-white mb-1">Upload SMS</h1>
          <p className="text-sm text-gray-400 mb-8">
            Paste your bank UPI SMS messages or upload a .txt file to parse and import transactions.
          </p>

          {/* ── STEP: Input ── */}
          {step === 'input' && (
            <div className="space-y-5">
              {/* Textarea */}
              <div className="glass-card rounded-2xl p-6">
                <label htmlFor="sms-textarea" className="block text-sm font-medium text-gray-300 mb-2">
                  Paste SMS messages <span className="text-gray-500">(one per line)</span>
                </label>
                <textarea
                  id="sms-textarea"
                  rows={10}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`Dear UPI user A/C X1234 debited by 250 on date 07Jun25 trf to ZOMATO Ref No 123456789\nRs.500.00 debited from A/c XX5678 on 07-06-25 to VPA swiggy@okicici. UPI Ref 987654321\nINR 1,200.00 credited to your A/C XX9012 on 07/06/2025 by VPA salary@ybl UPI Ref:112233445`}
                  className="w-full rounded-xl bg-gray-900/60 border border-gray-800 px-4 py-3 text-sm text-white placeholder-gray-600 font-mono leading-relaxed resize-y transition-smooth hover:border-gray-700 focus:border-indigo-500"
                />
              </div>

              {/* File upload */}
              <div className="glass-card rounded-2xl p-6">
                <p className="text-sm font-medium text-gray-300 mb-3">
                  Or upload a <code className="text-indigo-400">.txt</code> file
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.text"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="file-upload"
                />
                <button
                  id="file-upload-btn"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-gray-800/60 border border-gray-700/50 border-dashed px-6 py-3 text-sm text-gray-400 hover:border-indigo-500/40 hover:text-indigo-400 transition-smooth cursor-pointer"
                >
                  📂 Choose File
                </button>
              </div>

              {/* Parse button */}
              <button
                id="parse-btn"
                type="button"
                onClick={handleParse}
                disabled={!rawText.trim()}
                className="rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-smooth hover:from-indigo-500 hover:to-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Parse & Categorize
              </button>
            </div>
          )}

          {/* ── STEP: Parsing (quick spinner) ── */}
          {step === 'parsing' && (
            <div className="glass-card rounded-2xl p-16 text-center">
              <div className="flex items-center justify-center gap-2 mb-4">
                <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-indigo-500" />
                <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-indigo-500" />
                <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-indigo-500" />
              </div>
              <p className="text-sm text-gray-400">Parsing SMS messages…</p>
            </div>
          )}

          {/* ── STEP: Categorizing (Gemini AI loading) ── */}
          {step === 'categorizing' && (
            <div className="glass-card rounded-2xl p-16 text-center glow-indigo">
              {/* AI brain animation */}
              <div className="relative inline-flex items-center justify-center w-20 h-20 mb-6">
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/20 animate-pulse" />
                <div className="absolute inset-2 rounded-full bg-gradient-to-br from-indigo-500/10 to-violet-500/10 animate-pulse" style={{ animationDelay: '0.3s' }} />
                <span className="relative text-4xl">🧠</span>
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">AI is categorizing…</h3>
              <p className="text-sm text-gray-400 mb-5">
                Gemini AI is analyzing merchant data to assign spending categories.
              </p>

              {/* Progress bar */}
              <div className="max-w-xs mx-auto">
                <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                  <span>Progress</span>
                  <span>
                    {categorizingProgress.done} / {categorizingProgress.total}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-gray-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500 ease-out"
                    style={{
                      width: categorizingProgress.total > 0
                        ? `${(categorizingProgress.done / categorizingProgress.total) * 100}%`
                        : '0%',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── STEP: Preview ── */}
          {step === 'preview' && (
            <div className="space-y-5">
              {/* Summary bar */}
              <div className="flex items-center justify-between flex-wrap gap-3">
                <p className="text-sm text-gray-400">
                  Found{' '}
                  <span className="font-semibold text-indigo-400">{parsed.length}</span>{' '}
                  transaction{parsed.length !== 1 ? 's' : ''}
                </p>
                <div className="flex gap-3">
                  <button
                    id="back-btn"
                    type="button"
                    onClick={() => setStep('input')}
                    className="rounded-xl bg-gray-800/50 border border-gray-700/50 px-4 py-2 text-sm font-medium text-gray-400 hover:text-white transition-smooth cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    id="save-btn"
                    type="button"
                    onClick={handleSave}
                    disabled={parsed.length === 0}
                    className="rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition-smooth hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    ✓ Save to Supabase ({parsed.length})
                  </button>
                </div>
              </div>

              {/* Error */}
              {saveError && (
                <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-3 text-sm text-red-400">
                  {saveError}
                </div>
              )}

              {/* No results */}
              {parsed.length === 0 && (
                <div className="glass-card rounded-2xl p-10 text-center">
                  <p className="text-gray-400 text-sm">
                    No valid UPI transactions found. Make sure the SMS messages follow standard Indian bank formats.
                  </p>
                </div>
              )}

              {/* Table */}
              {parsed.length > 0 && (
                <div className="glass-card rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm table-stripe">
                      <thead>
                        <tr className="border-b border-gray-800/60">
                          <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">#</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Merchant</th>
                          <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Direction</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">UPI App</th>
                          <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800/30">
                        {parsed.map((tx, i) => (
                          <tr
                            key={i}
                            className="hover:bg-indigo-500/5 transition-smooth"
                          >
                            <td className="px-4 py-3 text-gray-500">{i + 1}</td>
                            <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                              {new Date(tx.transacted_at).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </td>
                            <td className="px-4 py-3">
                              <div className="text-gray-300 font-medium max-w-[160px] truncate" title={tx.merchant_name}>
                                {tx.merchant_name}
                              </div>
                              <div className="text-gray-500 font-mono text-xs max-w-[160px] truncate" title={tx.merchant_vpa}>
                                {tx.merchant_vpa || '—'}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-white whitespace-nowrap">
                              ₹{tx.amount.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-medium ${
                                  tx.direction === 'debit'
                                    ? 'bg-red-500/10 text-red-400 border border-red-500/20'
                                    : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                }`}
                              >
                                {tx.direction === 'debit' ? '↑ Debit' : '↓ Credit'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <UpiAppBadge app={tx.upi_app} />
                            </td>
                            <td className="px-4 py-3">
                              <CategoryBadge category={tx.ai_category} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── STEP: Saving (spinner) ── */}
          {step === 'saving' && (
            <div className="glass-card rounded-2xl p-16 text-center">
              <div className="flex items-center justify-center gap-2 mb-4">
                <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-emerald-500" />
              </div>
              <p className="text-sm text-gray-400">
                Saving {parsed.length} transaction{parsed.length !== 1 ? 's' : ''} to Supabase…
              </p>
            </div>
          )}

          {/* ── STEP: Done ── */}
          {step === 'done' && (
            <div className="glass-card rounded-2xl p-16 text-center animate-fade-in-up">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-5">
                <span className="text-3xl">✓</span>
              </div>
              <h2 className="text-xl font-bold text-white mb-2">Transactions Saved!</h2>
              <p className="text-sm text-gray-400 mb-8">
                Successfully imported{' '}
                <span className="font-semibold text-emerald-400">{savedCount}</span>{' '}
                transaction{savedCount !== 1 ? 's' : ''} into your account.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  id="upload-more-btn"
                  type="button"
                  onClick={handleReset}
                  className="rounded-xl bg-gray-800/50 border border-gray-700/50 px-5 py-2.5 text-sm font-medium text-gray-400 hover:text-white transition-smooth cursor-pointer"
                >
                  Upload More
                </button>
                <Link
                  to="/"
                  className="rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:from-indigo-500 hover:to-indigo-400 transition-smooth"
                >
                  Go to Dashboard
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

// ── UPI App Badge ──
function UpiAppBadge({ app }) {
  const colorMap = {
    GPay: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    PhonePe: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    Paytm: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
    BHIM: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
    Other: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
  }

  return (
    <span
      className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-medium border ${
        colorMap[app] || colorMap.Other
      }`}
    >
      {app}
    </span>
  )
}

// ── Category Badge ──
const CATEGORY_STYLES = {
  'Food & Dining': { color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20', icon: '🍔' },
  Travel: { color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20', icon: '✈️' },
  Shopping: { color: 'text-pink-400', bg: 'bg-pink-500/10', border: 'border-pink-500/20', icon: '🛍️' },
  'Bills & Recharge': { color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', icon: '📱' },
  Entertainment: { color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20', icon: '🎬' },
  Health: { color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20', icon: '💊' },
  Education: { color: 'text-teal-400', bg: 'bg-teal-500/10', border: 'border-teal-500/20', icon: '📚' },
  Investments: { color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', icon: '📈' },
  Others: { color: 'text-gray-400', bg: 'bg-gray-500/10', border: 'border-gray-500/20', icon: '📦' },
}

function CategoryBadge({ category }) {
  const style = CATEGORY_STYLES[category] || CATEGORY_STYLES.Others
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 text-xs font-medium border ${style.bg} ${style.color} ${style.border}`}
    >
      <span>{style.icon}</span>
      {category || 'Others'}
    </span>
  )
}
