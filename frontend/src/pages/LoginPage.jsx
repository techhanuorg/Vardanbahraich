import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Building2, Lock, ArrowRight, Activity } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@techhanuhospital.com');
  const [password, setPassword] = useState('HospitalAdmin@2026');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    await login(email, password);
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#f0f0f1] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-[#c3c4c7] rounded-sm p-6 shadow-md space-y-6">
        {/* WordPress Style Header */}
        <div className="text-center space-y-2 border-b border-[#c3c4c7] pb-4">
          <div className="w-12 h-12 bg-[#2271b1] text-white flex items-center justify-center font-bold text-xl rounded mx-auto shadow-xs">
            T
          </div>
          <h2 className="text-xl font-bold text-[#2c3338] tracking-tight">TECHHANU HOSPITAL</h2>
          <p className="text-xs text-gray-500">WhatsApp Automation & Management Platform</p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#2c3338] mb-1">Username or Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="wp-input"
              placeholder="admin@techhanuhospital.com"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2c3338] mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="wp-input"
              placeholder="••••••••••••"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="wp-button-primary w-full py-2 flex items-center justify-center gap-2 text-sm"
            >
              {loading ? 'Authenticating...' : 'Log In to Hospital Admin'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Quick Credentials Info Box */}
        <div className="p-3 bg-blue-50/70 border border-blue-200 rounded text-xs text-[#2c3338] space-y-1">
          <p className="font-bold text-[#2271b1] flex items-center gap-1">
            <Lock className="w-3.5 h-3.5" /> Demo Login Credentials:
          </p>
          <p>• <b>Hospital Admin</b>: <code>admin@techhanuhospital.com</code></p>
          <p>• <b>Super Admin</b>: <code>superadmin@techhanu.com</code></p>
          <p>• <b>Password</b>: <code>HospitalAdmin@2026</code></p>
        </div>
      </div>
    </div>
  );
}
