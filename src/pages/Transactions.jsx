import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { format, parseISO, isAfter, isBefore, startOfDay, endOfDay } from 'date-fns'

// ── Constants ──────────────────────────────────────────────
const PAGE_SIZE = 20

const ALL_CATEGORIES = [
  'All',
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

const DIRECTION_OPTIONS = ['All', 'Debit', 'Credit']

const UPI_APP_OPTIONS = ['All', 'GPay', 'PhonePe', 'Paytm', 'Other']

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

const UPI_APP_BADGE = {
  GPay: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  PhonePe: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  Paytm: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  BHIM: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  Other: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
}

// ══════════════════════════════════════════════════════════
// ── TRANSACTIONS PAGE ────────────────────────────────────
// ══════════════════════════════════════════════════════════
export default function Transactions() {
  const { user, signOut } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)

  // ── Filter state ──
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [direction, setDirection] = useState('All')
  const [category, setCategory] = useState('All')
  const [upiApp, setUpiApp] = useState('All')

  // ── Pagination ──
  const [page, setPage] = useState(1)

  // ── Fetch all transactions ──
  useEffect(() => {
    if (!user) return

    async function fetchAll() {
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

    fetchAll()
  }, [user])

  // ── Filtered transactions ──
  const filtered = useMemo(() => {
    let result = transactions

    // Search
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter(
        (tx) =>
          (tx.merchant_name || '').toLowerCase().includes(q) ||
          (tx.merchant_vpa || '').toLowerCase().includes(q)
      )
    }

    // Date range
    if (dateFrom) {
      const from = startOfDay(new Date(dateFrom))
      result = result.filter((tx) => !isBefore(parseISO(tx.transacted_at), from))
    }
    if (dateTo) {
      const to = endOfDay(new Date(dateTo))
      result = result.filter((tx) => !isAfter(parseISO(tx.transacted_at), to))
    }

    // Direction
    if (direction !== 'All') {
      result = result.filter((tx) => tx.direction === direction.toLowerCase())
    }

    // Category
    if (category !== 'All') {
      result = result.filter((tx) => (tx.ai_category || 'Others') === category)
    }

    // UPI App
    if (upiApp !== 'All') {
      result = result.filter((tx) => {
        const app = tx.upi_app || 'Other'
        return app === upiApp
      })
    }

    return result
  }, [transactions, search, dateFrom, dateTo, direction, category, upiApp])

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1)
  }, [search, dateFrom, dateTo, direction, category, upiApp])

  // ── Pagination slicing ──
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  // ── Summary ──
  const filteredTotal = useMemo(
    () => filtered.reduce((s, tx) => s + (tx.direction === 'debit' ? -tx.amount : tx.amount), 0),
    [filtered]
  )
  const filteredDebitTotal = useMemo(
    () => filtered.filter((tx) => tx.direction === 'debit').reduce((s, tx) => s + tx.amount, 0),
    [filtered]
  )
  const filteredCreditTotal = useMemo(
    () => filtered.filter((tx) => tx.direction === 'credit').reduce((s, tx) => s + tx.amount, 0),
    [filtered]
  )

  // ── Export CSV ──
  const handleExportCSV = () => {
    if (filtered.length === 0) return

    const headers = ['Date', 'Merchant', 'VPA', 'Category', 'UPI App', 'Direction', 'Amount']
    const rows = filtered.map((tx) => [
      format(parseISO(tx.transacted_at), 'yyyy-MM-dd'),
      `"${(tx.merchant_name || 'Unknown').replace(/"/g, '""')}"`,
      tx.merchant_vpa || '',
      tx.ai_category || 'Others',
      tx.upi_app || 'Other',
      tx.direction,
      tx.amount,
    ])

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `paisa_transactions_${format(new Date(), 'yyyy-MM-dd')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ── Clear all filters ──
  const handleClearFilters = () => {
    setSearch('')
    setDateFrom('')
    setDateTo('')
    setDirection('All')
    setCategory('All')
    setUpiApp('All')
    setPage(1)
  }

  const hasActiveFilters = search || dateFrom || dateTo || direction !== 'All' || category !== 'All' || upiApp !== 'All'

  // ══════════════════════════════════════════════════════════
  // ── RENDER ─────────────────────────────────────────────
  // ══════════════════════════════════════════════════════════

  // ── Loading skeleton ──
  if (loading) {
    return (
      <div className="min-h-screen">
        <NavBar user={user} signOut={signOut} />
        <main className="max-w-6xl mx-auto px-6 py-10">
          <div className="shimmer h-7 w-52 rounded-lg mb-2" />
          <div className="shimmer h-4 w-72 rounded-lg mb-8" />
          <div className="shimmer h-12 w-full rounded-xl mb-4" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="shimmer h-10 rounded-xl" />
            ))}
          </div>
          <div className="rounded-2xl bg-gray-900 border border-gray-800 overflow-hidden">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="flex gap-4 px-5 py-4 border-b border-gray-800/30">
                <div className="shimmer h-9 w-9 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="shimmer h-4 w-36 rounded" />
                  <div className="shimmer h-3 w-48 rounded" />
                </div>
                <div className="shimmer h-5 w-20 rounded ml-auto" />
              </div>
            ))}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Background ambient */}
      <div className="absolute top-[-15%] right-[-5%] w-[600px] h-[600px] rounded-full bg-indigo-600/5 blur-[150px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-5%] w-[400px] h-[400px] rounded-full bg-violet-600/5 blur-[120px] pointer-events-none" />

      <NavBar user={user} signOut={signOut} />

      <main className="relative z-10 max-w-6xl mx-auto px-6 py-10">
        <div className="animate-fade-in-up">
          {/* Header */}
          <div className="flex items-end justify-between mb-8 flex-wrap gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white mb-1">Transactions</h1>
              <p className="text-sm text-gray-400">
                {transactions.length} total transaction{transactions.length !== 1 ? 's' : ''} in your account
              </p>
            </div>
            <button
              id="export-csv-btn"
              onClick={handleExportCSV}
              disabled={filtered.length === 0}
              className="rounded-xl bg-gray-800/60 border border-gray-700/50 px-4 py-2.5 text-sm font-medium text-gray-300 hover:text-white hover:border-gray-600 transition-smooth cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <span>📥</span> Export CSV
            </button>
          </div>

          {/* ── Search Bar ── */}
          <div className="relative mb-4">
            <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
              <span className="text-gray-500 text-sm">🔍</span>
            </div>
            <input
              id="search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by merchant name or VPA…"
              className="w-full rounded-xl bg-gray-900/80 border border-gray-800 pl-11 pr-4 py-3 text-sm text-white placeholder-gray-500 transition-smooth hover:border-gray-700 focus:border-indigo-500"
            />
          </div>

          {/* ── Filters Row ── */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
            {/* Date From */}
            <div>
              <label className="block text-[10px] font-medium text-gray-500 uppercase tracking-wider mb-1.5">From</label>
              <input
                id="filter-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl bg-gray-900/80 border border-gray-800 px-3 py-2.5 text-xs text-white transition-smooth hover:border-gray-700 focus:border-indigo-500"
              />
            </div>

            {/* Date To */}
            <div>
              <label className="block text-[10px] font-medium text-gray-500 uppercase tracking-wider mb-1.5">To</label>
              <input
                id="filter-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-xl bg-gray-900/80 border border-gray-800 px-3 py-2.5 text-xs text-white transition-smooth hover:border-gray-700 focus:border-indigo-500"
              />
            </div>

            {/* Direction */}
            <div>
              <label className="block text-[10px] font-medium text-gray-500 uppercase tracking-wider mb-1.5">Direction</label>
              <select
                id="filter-direction"
                value={direction}
                onChange={(e) => setDirection(e.target.value)}
                className="w-full rounded-xl bg-gray-900/80 border border-gray-800 px-3 py-2.5 text-xs text-white transition-smooth hover:border-gray-700 focus:border-indigo-500 cursor-pointer appearance-none"
              >
                {DIRECTION_OPTIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            {/* Category */}
            <div>
              <label className="block text-[10px] font-medium text-gray-500 uppercase tracking-wider mb-1.5">Category</label>
              <select
                id="filter-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-gray-900/80 border border-gray-800 px-3 py-2.5 text-xs text-white transition-smooth hover:border-gray-700 focus:border-indigo-500 cursor-pointer appearance-none"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {/* UPI App */}
            <div>
              <label className="block text-[10px] font-medium text-gray-500 uppercase tracking-wider mb-1.5">UPI App</label>
              <select
                id="filter-upi-app"
                value={upiApp}
                onChange={(e) => setUpiApp(e.target.value)}
                className="w-full rounded-xl bg-gray-900/80 border border-gray-800 px-3 py-2.5 text-xs text-white transition-smooth hover:border-gray-700 focus:border-indigo-500 cursor-pointer appearance-none"
              >
                {UPI_APP_OPTIONS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>

            {/* Clear Filters */}
            <div className="flex items-end">
              <button
                id="clear-filters-btn"
                onClick={handleClearFilters}
                disabled={!hasActiveFilters}
                className="w-full rounded-xl bg-gray-800/40 border border-gray-700/40 px-3 py-2.5 text-xs font-medium text-gray-400 hover:text-white hover:border-gray-600 transition-smooth cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                ✕ Clear
              </button>
            </div>
          </div>

          {/* ── Summary Bar ── */}
          <div className="rounded-xl bg-gray-900/60 border border-gray-800/60 px-5 py-3 mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs">
              <span className="text-gray-400">
                <span className="font-semibold text-white">{filtered.length}</span> result{filtered.length !== 1 ? 's' : ''}
              </span>
              <span className="text-gray-700">|</span>
              <span className="text-red-400">
                ↑ ₹{filteredDebitTotal.toLocaleString('en-IN')} spent
              </span>
              <span className="text-gray-700">|</span>
              <span className="text-emerald-400">
                ↓ ₹{filteredCreditTotal.toLocaleString('en-IN')} received
              </span>
            </div>
            <span className={`text-sm font-bold ${filteredTotal >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              Net: {filteredTotal >= 0 ? '+' : '−'}₹{Math.abs(filteredTotal).toLocaleString('en-IN')}
            </span>
          </div>

          {/* ── Transaction Table ── */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-gray-900 border border-gray-800 p-16 text-center">
              <span className="text-4xl mb-4 block">🔎</span>
              <p className="text-gray-400 text-sm">
                {transactions.length === 0
                  ? 'No transactions yet. Upload your SMS to get started.'
                  : 'No transactions match your filters.'}
              </p>
              {transactions.length === 0 && (
                <Link
                  to="/upload"
                  className="inline-block mt-5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:from-indigo-500 hover:to-indigo-400 transition-smooth"
                >
                  + Upload SMS
                </Link>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-gray-900 border border-gray-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm table-stripe">
                  <thead>
                    <tr className="border-b border-gray-800/50">
                      <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Merchant</th>
                      <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                      <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider hidden sm:table-cell">UPI App</th>
                      <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                      <th className="text-right px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800/30">
                    {paginated.map((tx, i) => (
                      <tr key={tx.id || i} className="hover:bg-indigo-500/5 transition-smooth">
                        {/* Merchant */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex items-center justify-center w-9 h-9 rounded-xl text-sm shrink-0 ${
                                tx.direction === 'debit'
                                  ? 'bg-red-500/10 text-red-400'
                                  : 'bg-emerald-500/10 text-emerald-400'
                              }`}
                            >
                              {tx.direction === 'debit' ? '↑' : '↓'}
                            </div>
                            <div className="min-w-0">
                              <p className="text-gray-200 font-medium text-sm truncate max-w-[180px]" title={tx.merchant_name}>
                                {tx.merchant_name || 'Unknown'}
                              </p>
                              <p className="text-gray-500 font-mono text-xs truncate max-w-[180px]" title={tx.merchant_vpa}>
                                {tx.merchant_vpa || '—'}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="px-5 py-3.5">
                          <CategoryBadge category={tx.ai_category} />
                        </td>

                        {/* UPI App */}
                        <td className="px-5 py-3.5 hidden sm:table-cell">
                          <UpiAppBadge app={tx.upi_app} />
                        </td>

                        {/* Amount */}
                        <td
                          className={`px-5 py-3.5 text-right font-semibold whitespace-nowrap ${
                            tx.direction === 'debit' ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {tx.direction === 'debit' ? '−' : '+'}₹{tx.amount.toLocaleString('en-IN')}
                        </td>

                        {/* Date */}
                        <td className="px-5 py-3.5 text-right text-gray-400 text-xs whitespace-nowrap">
                          {format(parseISO(tx.transacted_at), 'dd MMM yyyy')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ── Pagination ── */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-5 py-4 border-t border-gray-800/50">
                  <p className="text-xs text-gray-500">
                    Page {page} of {totalPages} · Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      id="page-prev-btn"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                      className="rounded-lg bg-gray-800/60 border border-gray-700/50 px-3.5 py-1.5 text-xs font-medium text-gray-300 hover:text-white hover:border-gray-600 transition-smooth cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      ← Previous
                    </button>
                    <button
                      id="page-next-btn"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                      className="rounded-lg bg-gray-800/60 border border-gray-700/50 px-3.5 py-1.5 text-xs font-medium text-gray-300 hover:text-white hover:border-gray-600 transition-smooth cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

// ══════════════════════════════════════════════════════════
// ── SUB-COMPONENTS ───────────────────────────────────────
// ══════════════════════════════════════════════════════════

function NavBar({ user, signOut }) {
  return (
    <nav className="relative z-10 border-b border-gray-800/50">
      <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
        {/* Left — Logo */}
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-3 hover:opacity-80 transition-smooth">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 shadow-md shadow-indigo-500/20">
              <span className="text-lg font-extrabold text-white">₹</span>
            </div>
            <span className="text-lg font-bold text-white tracking-tight">Paisa</span>
          </Link>
        </div>

        {/* Center — Nav links */}
        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800/40 transition-smooth"
          >
            Dashboard
          </Link>
          <Link
            to="/transactions"
            className="rounded-xl bg-indigo-600/10 border border-indigo-500/20 px-3.5 py-2 text-sm font-medium text-indigo-400"
          >
            Transactions
          </Link>
          <Link
            to="/upload"
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800/40 transition-smooth"
          >
            <span className="mr-1">+</span>Upload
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

function UpiAppBadge({ app }) {
  const classes = UPI_APP_BADGE[app] || UPI_APP_BADGE.Other
  return (
    <span
      className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-medium border ${classes}`}
    >
      {app || 'Other'}
    </span>
  )
}
