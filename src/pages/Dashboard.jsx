import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import {
  PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer,
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  BarChart, Bar, Legend,
} from 'recharts'
import {
  startOfMonth, endOfMonth, format, parseISO, eachDayOfInterval,
  subDays, isWithinInterval,
} from 'date-fns'

// ── Constants ──────────────────────────────────────────────
const CHART_COLORS = ['#6366f1', '#22c55e', '#f97316', '#eab308', '#ec4899', '#06b6d4', '#a855f7', '#10b981']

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

const UPI_APPS = [
  { key: 'GPay', label: 'GPay', icon: '🔵', accent: 'from-blue-500/15 to-blue-500/5 border-blue-500/20' },
  { key: 'PhonePe', label: 'PhonePe', icon: '🟣', accent: 'from-purple-500/15 to-purple-500/5 border-purple-500/20' },
  { key: 'Paytm', label: 'Paytm', icon: '🔷', accent: 'from-cyan-500/15 to-cyan-500/5 border-cyan-500/20' },
  { key: 'Other', label: 'Other', icon: '⚪', accent: 'from-gray-500/15 to-gray-500/5 border-gray-500/20' },
]

// ── Custom Tooltip ─────────────────────────────────────────
function CustomTooltip({ active, payload, label, formatter }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl bg-gray-900 border border-gray-700/60 px-4 py-3 shadow-2xl shadow-black/40">
      {label && <p className="text-xs text-gray-400 mb-1.5">{label}</p>}
      {payload.map((entry, i) => (
        <p key={i} className="text-sm font-semibold" style={{ color: entry.color || '#fff' }}>
          {formatter ? formatter(entry.value) : `₹${entry.value.toLocaleString('en-IN')}`}
        </p>
      ))}
    </div>
  )
}

// ── Pie Label ──────────────────────────────────────────────
function renderPieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent, name }) {
  if (percent < 0.05) return null
  const RADIAN = Math.PI / 180
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5 + 30
  const x = cx + radius * Math.cos(-midAngle * RADIAN)
  const y = cy + radius * Math.sin(-midAngle * RADIAN)
  return (
    <text x={x} y={y} fill="#9ca3af" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={11}>
      {name} ({(percent * 100).toFixed(0)}%)
    </text>
  )
}

// ══════════════════════════════════════════════════════════
// ── DASHBOARD COMPONENT ──────────────────────────────────
// ══════════════════════════════════════════════════════════
export default function Dashboard() {
  const { user, signOut } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)

  // ── AI Insights state ──
  const [insights, setInsights] = useState([])
  const [insightsLoading, setInsightsLoading] = useState(false)
  const [insightsError, setInsightsError] = useState(null)
  const [insightsGenerated, setInsightsGenerated] = useState(false)

  // ── Fetch transactions from Supabase ──
  useEffect(() => {
    if (!user) return

    async function fetchTransactions() {
      setLoading(true)
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user.id)
        .order('transacted_at', { ascending: false })

      if (error) {
        console.error('[Paisa] Error fetching transactions:', error.message)
        setTransactions([])
      } else {
        setTransactions(data || [])
      }
      setLoading(false)
    }

    fetchTransactions()
  }, [user])

  // ── Current month filter ──
  const now = new Date()
  const monthStart = startOfMonth(now)
  const monthEnd = endOfMonth(now)

  const monthlyTx = useMemo(
    () =>
      transactions.filter((tx) => {
        const d = parseISO(tx.transacted_at)
        return isWithinInterval(d, { start: monthStart, end: monthEnd })
      }),
    [transactions, monthStart, monthEnd]
  )

  // ── Summary stats ──
  const totalSpent = useMemo(
    () => monthlyTx.filter((tx) => tx.direction === 'debit').reduce((s, tx) => s + tx.amount, 0),
    [monthlyTx]
  )
  const totalReceived = useMemo(
    () => monthlyTx.filter((tx) => tx.direction === 'credit').reduce((s, tx) => s + tx.amount, 0),
    [monthlyTx]
  )
  const totalTxCount = monthlyTx.length

  const topCategory = useMemo(() => {
    const debits = monthlyTx.filter((tx) => tx.direction === 'debit')
    const map = {}
    debits.forEach((tx) => {
      const cat = tx.ai_category || 'Others'
      map[cat] = (map[cat] || 0) + tx.amount
    })
    let topCat = 'N/A'
    let topVal = 0
    Object.entries(map).forEach(([cat, val]) => {
      if (val > topVal) {
        topCat = cat
        topVal = val
      }
    })
    return topCat
  }, [monthlyTx])

  // ── Donut chart data — spend by category ──
  const categoryData = useMemo(() => {
    const debits = monthlyTx.filter((tx) => tx.direction === 'debit')
    const map = {}
    debits.forEach((tx) => {
      const cat = tx.ai_category || 'Others'
      map[cat] = (map[cat] || 0) + tx.amount
    })
    return Object.entries(map)
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
  }, [monthlyTx])

  // ── Area chart data — daily spend last 30 days ──
  const dailySpendData = useMemo(() => {
    const end = now
    const start = subDays(end, 29)
    const days = eachDayOfInterval({ start, end })
    const dayMap = {}
    days.forEach((d) => {
      dayMap[format(d, 'yyyy-MM-dd')] = 0
    })
    transactions.forEach((tx) => {
      if (tx.direction !== 'debit') return
      const key = format(parseISO(tx.transacted_at), 'yyyy-MM-dd')
      if (key in dayMap) dayMap[key] += tx.amount
    })
    return days.map((d) => {
      const key = format(d, 'yyyy-MM-dd')
      return { date: format(d, 'dd MMM'), amount: Math.round(dayMap[key]) }
    })
  }, [transactions, now])

  // ── Horizontal bar chart — top 5 merchants ──
  const topMerchantsData = useMemo(() => {
    const debits = monthlyTx.filter((tx) => tx.direction === 'debit')
    const map = {}
    debits.forEach((tx) => {
      const name = tx.merchant_name || 'Unknown'
      map[name] = (map[name] || 0) + tx.amount
    })
    return Object.entries(map)
      .map(([name, amount]) => ({ name: name.length > 16 ? name.slice(0, 14) + '…' : name, amount: Math.round(amount) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
  }, [monthlyTx])

  // ── UPI app breakdown ──
  const upiAppData = useMemo(() => {
    const debits = monthlyTx.filter((tx) => tx.direction === 'debit')
    const map = { GPay: 0, PhonePe: 0, Paytm: 0, Other: 0 }
    debits.forEach((tx) => {
      const app = tx.upi_app || 'Other'
      if (app in map) map[app] += tx.amount
      else map.Other += tx.amount
    })
    return map
  }, [monthlyTx])

  // ── Recent 10 transactions ──
  const recentTx = useMemo(() => transactions.slice(0, 10), [transactions])

  // ── Generate AI Insights via Groq ──
  const handleGenerateInsights = async () => {
    const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY
    if (!GROQ_API_KEY) {
      setInsightsError('Groq API key not configured. Set VITE_GROQ_API_KEY in your .env file.')
      return
    }
    if (monthlyTx.length === 0) {
      setInsightsError('No transactions this month to analyze.')
      return
    }

    setInsightsLoading(true)
    setInsightsError(null)

    // Only send top 20 most recent transactions to reduce token usage
    const txSlice = monthlyTx.slice(0, 20)

    const MAX_RETRIES = 3
    const RETRY_DELAY_MS = 5000

    try {
      let response = null
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              {
                role: 'user',
                content: `Analyze these UPI transactions and return ONLY a JSON array with exactly 4 objects. Each object must have these exact keys: "title" (string, max 5 words), "description" (string, 1-2 sentences mentioning specific amounts), "type" (must be one of: warning, success, tip, info). No markdown, no explanation, no backticks. Just the raw JSON array.\n\nTransactions: ${JSON.stringify(txSlice.map(t => ({
                  merchant: t.merchant_name,
                  amount: t.amount,
                  direction: t.direction,
                  category: t.ai_category,
                  date: t.transacted_at,
                })))}`,
              },
            ],
            temperature: 0.7,
            max_tokens: 1024,
          }),
        })

        if (response.status === 429 && attempt < MAX_RETRIES) {
          console.warn(`[Paisa] Groq 429 rate limit — retrying in ${RETRY_DELAY_MS / 1000}s (attempt ${attempt}/${MAX_RETRIES})`)
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
          continue
        }
        break
      }

      const data = await response.json()

      if (!response.ok) {
        console.error('[Paisa] Groq API full error response:', JSON.stringify(data, null, 2))
        if (response.status === 429) {
          throw new Error('RATE_LIMIT')
        }
        throw new Error(`Groq API error (${response.status}): ${JSON.stringify(data)}`)
      }

      const text = data.choices[0].message.content
      console.log('[Paisa] Groq raw response:', text)
      const clean = text.replace(/```json|```/g, '').trim()
      const parsed = JSON.parse(clean)

      if (!Array.isArray(parsed)) throw new Error('Response is not an array')

      setInsights(parsed.slice(0, 4))
      setInsightsGenerated(true)
    } catch (err) {
      console.error('[Paisa] AI Insights error:', err.message)
      if (err.message === 'RATE_LIMIT') {
        setInsightsError('Too many requests — please wait a moment and try again.')
      } else {
        setInsightsError(`Failed to generate insights: ${err.message}`)
      }
    } finally {
      setInsightsLoading(false)
    }
  }

  // ══════════════════════════════════════════════════════════
  // ── RENDER ─────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════

  // ── Loading skeleton ──
  if (loading) {
    return (
      <div className="min-h-screen">
        <NavBar user={user} signOut={signOut} />
        <main className="max-w-6xl mx-auto px-6 py-10">
          <div className="mb-10">
            <div className="shimmer h-7 w-64 rounded-lg mb-2" />
            <div className="shimmer h-4 w-80 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="rounded-2xl bg-gray-900 border border-gray-800 p-5">
                <div className="shimmer h-4 w-28 rounded mb-3" />
                <div className="shimmer h-8 w-36 rounded" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
            <div className="rounded-2xl bg-gray-900 border border-gray-800 p-6 h-80">
              <div className="shimmer h-5 w-48 rounded mb-4" />
              <div className="shimmer h-56 w-full rounded-xl" />
            </div>
            <div className="rounded-2xl bg-gray-900 border border-gray-800 p-6 h-80">
              <div className="shimmer h-5 w-48 rounded mb-4" />
              <div className="shimmer h-56 w-full rounded-xl" />
            </div>
          </div>
        </main>
      </div>
    )
  }

  // ── Empty state ──
  if (transactions.length === 0) {
    return (
      <div className="min-h-screen">
        <NavBar user={user} signOut={signOut} />
        <main className="max-w-6xl mx-auto px-6 py-10">
          <div className="animate-fade-in-up flex flex-col items-center justify-center py-32">
            <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-indigo-500/10 border border-indigo-500/20 mb-8">
              <span className="text-5xl">📱</span>
            </div>
            <h2 className="text-2xl font-bold text-white mb-3">No transactions yet</h2>
            <p className="text-gray-400 text-sm mb-8 text-center max-w-md">
              Upload your UPI SMS messages to get started. We&apos;ll parse, categorize, and visualize your spending automatically.
            </p>
            <Link
              to="/upload"
              id="empty-upload-btn"
              className="rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:from-indigo-500 hover:to-indigo-400 transition-smooth"
            >
              <span className="mr-2">+</span>Upload your SMS to get started
            </Link>
          </div>
        </main>
      </div>
    )
  }

  // ── Full dashboard ──
  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Background ambient */}
      <div className="absolute top-[-15%] right-[-5%] w-[600px] h-[600px] rounded-full bg-indigo-600/5 blur-[150px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-5%] w-[400px] h-[400px] rounded-full bg-violet-600/5 blur-[120px] pointer-events-none" />

      <NavBar user={user} signOut={signOut} />

      <main className="relative z-10 max-w-6xl mx-auto px-6 py-10">
        <div className="animate-fade-in-up">
          {/* Welcome */}
          <div className="mb-10">
            <h1 className="text-2xl font-bold text-white mb-1">
              Welcome back{user?.email ? `, ${user.email.split('@')[0]}` : ''} 👋
            </h1>
            <p className="text-sm text-gray-400">
              Here&apos;s your spending overview for {format(now, 'MMMM yyyy')}.
            </p>
          </div>

          {/* ── 1. Summary Cards ── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
            <SummaryCard
              label="Total Spent"
              value={`₹${totalSpent.toLocaleString('en-IN')}`}
              subtitle="This month"
              icon="📉"
              tint="red"
            />
            <SummaryCard
              label="Total Received"
              value={`₹${totalReceived.toLocaleString('en-IN')}`}
              subtitle="This month"
              icon="📈"
              tint="green"
            />
            <SummaryCard
              label="Transactions"
              value={totalTxCount}
              subtitle="This month"
              icon="🔄"
              tint="indigo"
            />
            <SummaryCard
              label="Top Category"
              value={topCategory}
              subtitle="Highest spend"
              icon={CATEGORY_STYLES[topCategory]?.icon || '📦'}
              tint="amber"
            />
          </div>

          {/* ── 2. Charts Row ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
            {/* Donut — Category Breakdown */}
            <div className="rounded-2xl bg-gray-900 border border-gray-800 p-6">
              <h2 className="text-sm font-semibold text-white mb-1">Spending by Category</h2>
              <p className="text-xs text-gray-500 mb-4">This month&apos;s debits</p>
              {categoryData.length > 0 ? (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={3}
                      dataKey="value"
                      labelLine={false}
                      label={renderPieLabel}
                      stroke="none"
                    >
                      {categoryData.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-64 text-gray-500 text-sm">
                  No debit transactions this month
                </div>
              )}
            </div>

            {/* Area — Daily Spend */}
            <div className="rounded-2xl bg-gray-900 border border-gray-800 p-6">
              <h2 className="text-sm font-semibold text-white mb-1">Daily Spending</h2>
              <p className="text-xs text-gray-500 mb-4">Last 30 days</p>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={dailySpendData} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                  <defs>
                    <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: '#6b7280', fontSize: 10 }}
                    axisLine={{ stroke: '#374151' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: '#6b7280', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}
                    width={40}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fill="url(#areaGradient)"
                    dot={false}
                    activeDot={{ r: 4, fill: '#6366f1', stroke: '#1e1b4b', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── Horizontal Bar — Top 5 Merchants ── */}
          <div className="rounded-2xl bg-gray-900 border border-gray-800 p-6 mb-10">
            <h2 className="text-sm font-semibold text-white mb-1">Top Merchants</h2>
            <p className="text-xs text-gray-500 mb-4">Top 5 by total spend this month</p>
            {topMerchantsData.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={topMerchantsData} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: '#6b7280', fontSize: 10 }}
                    axisLine={{ stroke: '#374151' }}
                    tickLine={false}
                    tickFormatter={(v) => v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    tick={{ fill: '#d1d5db', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={120}
                  />
                  <RechartsTooltip content={<CustomTooltip />} />
                  <Bar dataKey="amount" radius={[0, 6, 6, 0]} barSize={20}>
                    {topMerchantsData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-40 text-gray-500 text-sm">
                No merchant data this month
              </div>
            )}
          </div>

          {/* ── 3. UPI App Breakdown ── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">
            {UPI_APPS.map((app) => (
              <div
                key={app.key}
                className={`rounded-2xl bg-gradient-to-br ${app.accent} border p-5 transition-smooth hover:scale-[1.02]`}
              >
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-lg">{app.icon}</span>
                  <span className="text-xs font-medium text-gray-400 uppercase tracking-wider">
                    {app.label}
                  </span>
                </div>
                <p className="text-lg font-bold text-white">
                  ₹{Math.round(upiAppData[app.key] || 0).toLocaleString('en-IN')}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">spent this month</p>
              </div>
            ))}
          </div>

          {/* ── 4. Recent Transactions ── */}
          <div className="rounded-2xl bg-gray-900 border border-gray-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-800/60 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">Recent Transactions</h2>
                <p className="text-xs text-gray-500">Last 10 transactions</p>
              </div>
              <Link
                to="/upload"
                className="text-xs text-indigo-400 hover:text-indigo-300 transition-smooth"
              >
                + Upload more
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-stripe">
                <thead>
                  <tr className="border-b border-gray-800/40">
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Merchant</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                    <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                    <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/30">
                  {recentTx.map((tx, i) => (
                    <tr key={tx.id || i} className="hover:bg-indigo-500/5 transition-smooth">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={`flex items-center justify-center w-9 h-9 rounded-xl text-sm ${
                            tx.direction === 'debit'
                              ? 'bg-red-500/10 text-red-400'
                              : 'bg-emerald-500/10 text-emerald-400'
                          }`}>
                            {tx.direction === 'debit' ? '↑' : '↓'}
                          </div>
                          <div>
                            <p className="text-gray-200 font-medium text-sm truncate max-w-[180px]" title={tx.merchant_name}>
                              {tx.merchant_name || 'Unknown'}
                            </p>
                            <p className="text-gray-500 font-mono text-xs truncate max-w-[180px]" title={tx.merchant_vpa}>
                              {tx.merchant_vpa || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <CategoryBadge category={tx.ai_category} />
                      </td>
                      <td className={`px-5 py-3.5 text-right font-semibold whitespace-nowrap ${
                        tx.direction === 'debit' ? 'text-red-400' : 'text-emerald-400'
                      }`}>
                        {tx.direction === 'debit' ? '−' : '+'}₹{tx.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-5 py-3.5 text-right text-gray-400 text-xs whitespace-nowrap">
                        {format(parseISO(tx.transacted_at), 'dd MMM yyyy')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── 5. AI Insights ── */}
          <div className="mt-10 rounded-2xl bg-gray-900 border border-gray-800 p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-sm font-semibold text-white mb-1">AI Insights</h2>
                <p className="text-xs text-gray-500">Powered by Gemini — personalized spending analysis</p>
              </div>
              {!insightsLoading && (
                <button
                  id="generate-insights-btn"
                  onClick={handleGenerateInsights}
                  disabled={monthlyTx.length === 0}
                  className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 hover:from-indigo-500 hover:to-violet-500 transition-smooth cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <span>✨</span> {insightsGenerated ? 'Regenerate' : 'Generate Insights'}
                </button>
              )}
            </div>

            {/* Loading state */}
            {insightsLoading && (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="relative inline-flex items-center justify-center w-16 h-16 mb-5">
                  <div className="absolute inset-0 rounded-full bg-gradient-to-br from-indigo-500/20 to-violet-500/20 animate-pulse" />
                  <div className="absolute inset-2 rounded-full bg-gradient-to-br from-indigo-500/10 to-violet-500/10 animate-pulse" style={{ animationDelay: '0.3s' }} />
                  <span className="relative text-3xl">🧠</span>
                </div>
                <p className="text-sm text-gray-400">Analyzing your spending…</p>
                <div className="flex items-center gap-2 mt-3">
                  <span className="loading-dot inline-block w-2 h-2 rounded-full bg-indigo-500" />
                  <span className="loading-dot inline-block w-2 h-2 rounded-full bg-indigo-500" />
                  <span className="loading-dot inline-block w-2 h-2 rounded-full bg-indigo-500" />
                </div>
              </div>
            )}

            {/* Error state */}
            {insightsError && !insightsLoading && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3 text-sm text-red-400">
                {insightsError}
              </div>
            )}

            {/* Insight cards */}
            {!insightsLoading && insights.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {insights.map((insight, i) => (
                  <InsightCard key={i} insight={insight} />
                ))}
              </div>
            )}

            {/* Empty state before generation */}
            {!insightsLoading && !insightsError && insights.length === 0 && !insightsGenerated && (
              <div className="text-center py-8">
                <span className="text-3xl block mb-3">💡</span>
                <p className="text-sm text-gray-500">Click "Generate Insights" to get AI-powered analysis of your spending habits.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

// ══════════════════════════════════════════════════════════
// ── SUB-COMPONENTS ───────────────────────────────────────
// ══════════════════════════════════════════════════════════

// ── Insight Card ──
const INSIGHT_THEMES = {
  warning: { icon: '⚠️', bg: 'from-orange-500/12 to-red-500/5', border: 'border-orange-500/20', title: 'text-orange-400' },
  success: { icon: '✅', bg: 'from-emerald-500/12 to-emerald-500/5', border: 'border-emerald-500/20', title: 'text-emerald-400' },
  tip:     { icon: '💡', bg: 'from-indigo-500/12 to-indigo-500/5', border: 'border-indigo-500/20', title: 'text-indigo-400' },
  info:    { icon: 'ℹ️', bg: 'from-gray-500/12 to-gray-500/5', border: 'border-gray-500/20', title: 'text-gray-300' },
}

function InsightCard({ insight }) {
  const theme = INSIGHT_THEMES[insight.type] || INSIGHT_THEMES.info
  return (
    <div className={`rounded-2xl bg-gradient-to-br ${theme.bg} border ${theme.border} p-5 transition-smooth hover:scale-[1.01]`}>
      <div className="flex items-start gap-3">
        <span className="text-xl mt-0.5 shrink-0">{theme.icon}</span>
        <div>
          <h3 className={`text-sm font-semibold ${theme.title} mb-1`}>{insight.title}</h3>
          <p className="text-xs text-gray-400 leading-relaxed">{insight.description}</p>
        </div>
      </div>
    </div>
  )
}

// ── NavBar ──
function NavBar({ user, signOut }) {
  return (
    <nav className="relative z-10 border-b border-gray-800/50">
      <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
        {/* Left — Logo */}
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 shadow-md shadow-indigo-500/20">
            <span className="text-lg font-extrabold text-white">₹</span>
          </div>
          <span className="text-lg font-bold text-white tracking-tight">Paisa</span>
        </div>

        {/* Center — Nav links */}
        <div className="flex items-center gap-2">
          <Link
            to="/transactions"
            id="nav-transactions"
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800/40 transition-smooth"
          >
            Transactions
          </Link>
          <Link
            to="/upload"
            id="nav-upload"
            className="rounded-xl bg-indigo-600/10 border border-indigo-500/20 px-3.5 py-2 text-sm font-medium text-indigo-400 hover:bg-indigo-600/20 hover:text-indigo-300 transition-smooth"
          >
            <span className="mr-1.5">+</span>Upload SMS
          </Link>
        </div>

        {/* Right — User + Sign Out */}
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs text-gray-500 truncate max-w-[160px]" title={user?.email}>
            {user?.email}
          </span>
          <button
            id="sign-out-btn"
            onClick={signOut}
            className="rounded-xl bg-gray-800/50 border border-gray-700/50 px-4 py-2 text-sm font-medium text-gray-400 hover:text-white hover:border-gray-600 transition-smooth cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </nav>
  )
}

// ── Summary Card ──
function SummaryCard({ label, value, subtitle, icon, tint }) {
  const tintMap = {
    red: 'from-red-500/12 to-red-500/5 border-red-500/15 shadow-red-500/5',
    green: 'from-emerald-500/12 to-emerald-500/5 border-emerald-500/15 shadow-emerald-500/5',
    indigo: 'from-indigo-500/12 to-indigo-500/5 border-indigo-500/15 shadow-indigo-500/5',
    amber: 'from-amber-500/12 to-amber-500/5 border-amber-500/15 shadow-amber-500/5',
  }

  return (
    <div
      className={`rounded-2xl bg-gradient-to-br ${tintMap[tint]} border p-5 shadow-lg transition-smooth hover:scale-[1.02]`}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-gray-400 uppercase tracking-wider">{label}</span>
        <span className="text-lg">{icon}</span>
      </div>
      <p className="text-xl font-bold text-white truncate" title={String(value)}>
        {value}
      </p>
      <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
    </div>
  )
}

// ── Category Badge ──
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
