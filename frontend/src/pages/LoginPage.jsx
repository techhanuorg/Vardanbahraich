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
    document.title = 'Login — Vardan Hospital Bahraich';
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
    <main className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-gray-300 rounded-lg p-6 shadow-md space-y-6">
        {/* Hospital Header */}
        <div className="text-center space-y-2 border-b border-gray-200 pb-4">
          <div className="w-12 h-12 bg-blue-700 text-white flex items-center justify-center font-bold rounded-xl mx-auto shadow-sm">
            <Cross className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-blue-800 tracking-tight leading-unitless">
            VARDAN HOSPITAL
          </h1>
          <p className="text-xs text-gray-700 font-medium leading-unitless">
            Bahraich, <abbr title="Uttar Pradesh" className="no-underline">UP</abbr> — Hospital &amp; WhatsApp Management System
          </p>
        </div>

        {/* Error Message */}
        {errorMsg && (
          <div
            role="alert"
            className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-md text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-800 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-xs font-semibold text-gray-900 mb-1">
              Username
            </label>
            <input
              id="login-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="admin-input text-sm"
              placeholder="Enter username"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-gray-900 mb-1">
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

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 justify-center text-sm"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              {loading ? 'Signing in...' : 'Log In to Hospital Admin'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
