import React, { useEffect, useState } from 'react';
import { Loader2, CheckCircle, XCircle, Eye, EyeOff } from 'lucide-react';
import GlassCard from './ui/GlassCard';
import Button from './ui/Button';
import { useAuth } from '../contexts/AuthContext';

export default function ResetPassword({ onNavigate }) {
  const [token, setToken] = useState(null);
  const [status, setStatus] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { loginWithUser } = useAuth();

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const urlToken = searchParams.get('token');
    if (!urlToken) {
      setStatus('error');
      setErrorMsg('No reset token found in the URL.');
    } else {
      setToken(urlToken);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }

    setStatus('submitting');
    setErrorMsg('');

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, new_password: password }),
      });

      if (response.ok) {
        const userData = await response.json();
        setStatus('success');
        await loginWithUser(userData);
        window.history.replaceState({}, '', '/');
        setTimeout(() => {
          onNavigate('dashboard');
        }, 1500);
      } else {
        const err = await response.json();
        setStatus('error');
        setErrorMsg(err.detail || 'Failed to reset password. The link may have expired.');
      }
    } catch (err) {
      setStatus('error');
      setErrorMsg('Failed to connect to the server. Please try again later.');
    }
  };

  return (
    <div className="min-h-screen bg-darkbg text-slate-200 p-4 font-sans flex items-center justify-center relative z-50">
      <GlassCard className="w-full max-w-md p-8 text-center flex flex-col items-center">
        {status === 'error' && (
          <>
            <XCircle className="w-12 h-12 text-danger mb-4" />
            <h2 className="font-display font-bold text-2xl text-white mb-2">Reset Failed</h2>
            <p className="text-slate-400 mb-6">{errorMsg}</p>
            <Button onClick={() => onNavigate('landing')}>Return to Home</Button>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle className="w-12 h-12 text-success mb-4" />
            <h2 className="font-display font-bold text-2xl text-white mb-2">Password Reset!</h2>
            <p className="text-slate-400">Your password has been changed. Redirecting you to the app...</p>
          </>
        )}

        {(status === 'idle' || status === 'submitting') && token && (
          <>
            <h2 className="font-display font-bold text-2xl text-white mb-2">Reset Password</h2>
            <p className="text-slate-400 mb-6">Enter your new password below.</p>
            
            <form onSubmit={handleSubmit} className="w-full space-y-4 text-left">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">New Password</label>
                <div className="relative">
                  <input 
                    type={showPassword ? "text" : "password"} 
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 bg-white/5 border border-glass-border rounded-md pl-4 pr-10 text-white placeholder-slate-500 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500">Minimum 8 characters</p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-md bg-danger/10 border border-danger/20 text-danger text-sm">
                  {errorMsg}
                </div>
              )}

              <Button 
                type="submit" 
                variant="primary" 
                fullWidth 
                className="h-11 mt-2"
                disabled={status === 'submitting'}
              >
                {status === 'submitting' ? (
                  <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                ) : (
                  'Reset Password'
                )}
              </Button>
            </form>
          </>
        )}
      </GlassCard>
    </div>
  );
}
