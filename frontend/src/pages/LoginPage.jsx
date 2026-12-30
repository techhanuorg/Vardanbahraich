import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Lock, ArrowRight, AlertCircle, Cross } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = 'Sign In — Vardan Hospital Bahraich';
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    const res = await login(username, password);
    if (!res?.success) {
      setErrorMsg(res?.message || 'Invalid username or password');
    }
    setLoading(false);
  };

  return (
    <main className="min-h-[100dvh] bg-slate-50 flex flex-col justify-center items-center px-4 py-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 shadow-sm space-y-6">
        {/* Left-aligned clinical brand block */}
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4 text-left">
          <div className="w-11 h-11 bg-[#0f4c81] text-white flex items-center justify-center rounded-lg shrink-0">
            <Cross className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight leading-unitless">
              Vardan Hospital
            </h1>
            <p className="text-xs text-slate-600 font-medium leading-unitless">
              Bahraich, <abbr title="Uttar Pradesh" className="no-underline">UP</abbr> • Staff &amp; Clinical Portal
            </p>
          </div>
        </div>

        {/* Error Message */}
        {errorMsg && (
          <div
            role="alert"
            className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-md text-xs flex items-center gap-2 text-left"
          >
            <AlertCircle className="w-4 h-4 text-rose-800 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          <div>
            <label htmlFor="login-username" className="block text-xs font-semibold text-slate-800 mb-1.5">
              Staff Username
            </label>
            <input
              id="login-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="admin-input text-sm"
              placeholder="Enter staff username"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-800 mb-1.5">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="admin-input text-sm"
              placeholder="Enter password"
            />
          </div>

          {/* Sticky action inside 100dvh so mobile soft keyboard never hides submit */}
          <div className="pt-2 sticky bottom-2 bg-white dark:bg-slate-800">
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 justify-center text-sm"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{loading ? 'Signing in...' : 'Sign In'}</span>
              {!loading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
