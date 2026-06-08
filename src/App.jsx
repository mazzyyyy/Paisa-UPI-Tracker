import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Upload from './pages/Upload'
import Transactions from './pages/Transactions'

function AppRoutes() {
  const { user, loading } = useAuth()

  // ── Loading spinner ──
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-indigo-500" />
            <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-indigo-500" />
            <span className="loading-dot inline-block w-2.5 h-2.5 rounded-full bg-indigo-500" />
          </div>
          <p className="text-sm text-gray-500">Loading Paisa…</p>
        </div>
      </div>
    )
  }

  return (
    <Routes>
      {/* Public */}
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <Login />}
      />

      {/* Protected */}
      <Route
        path="/"
        element={user ? <Dashboard /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/upload"
        element={user ? <Upload /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/transactions"
        element={user ? <Transactions /> : <Navigate to="/login" replace />}
      />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
