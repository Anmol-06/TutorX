import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import GlassCard from './ui/GlassCard';
import Button from './ui/Button';
import { X, Loader2, Eye, EyeOff } from 'lucide-react';

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" className="mr-2">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.7 17.74 9.5 24 9.5z"></path>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
    <path fill="none" d="M0 0h48v48H0z"></path>
  </svg>
);

const AuthModal = () => {
  const { isAuthModalOpen, closeAuthModal, login, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [showPassword, setShowPassword] = useState(false);
  
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  if (!isAuthModalOpen) return null;

  const validate = () => {
    if (mode === 'register' && !name.trim()) return "Name is required.";
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Please enter a valid email address.";
    if (password.length < 8) return "Password must be at least 8 characters.";
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (mode === 'forgot') {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError("Please enter a valid email address.");
        return;
      }
      setLoading(true);
      try {
        const response = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await response.json();
        setSuccessMsg(data.message || "Password reset link sent to your email.");
      } catch (err) {
        setError("Failed to send reset link. Please try again.");
      }
      setLoading(false);
      return;
    }
    
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    const result = mode === 'login' 
      ? await login(email, password)
      : await register(name, email, password);
      
    if (!result.success) {
      setError(result.error);
    } else if (mode === 'register') {
      setSuccessMsg(result.message);
    }
    setLoading(false);
  };

  const handleGoogleAuth = async () => {
    try {
      // First we must get the authorization URL from backend
      const res = await fetch('/api/auth/google/authorize');
      if (res.ok) {
        const data = await res.json();
        // Do a full page redirect
        window.location.href = data.authorization_url;
      } else {
        const err = await res.json();
        setError(err.detail || "Google OAuth is not configured properly.");
      }
    } catch (e) {
      setError("Failed to initiate Google OAuth.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <GlassCard className="w-full max-w-md relative p-8">
        <button 
          onClick={closeAuthModal}
          className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-8">
          <h2 className="font-display font-bold text-2xl text-white mb-2">
            {mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : 'Reset password'}
          </h2>
          <p className="text-slate-400 text-sm">
            {mode === 'forgot' ? 'Enter your email to receive a password reset link.' : 'Save your progress and access TutorX anywhere.'}
          </p>
        </div>

        {mode !== 'forgot' && (
          <>
            <Button 
              variant="outline" 
              fullWidth 
              className="mb-6 h-12 relative flex items-center justify-center bg-white/5 border-glass-border hover:bg-white/10 text-white"
              onClick={handleGoogleAuth}
              type="button"
            >
              <GoogleIcon />
              Continue with Google
            </Button>

            <div className="relative flex items-center mb-6">
              <div className="flex-grow border-t border-glass-border"></div>
              <span className="flex-shrink-0 mx-4 text-slate-500 text-sm">or</span>
              <div className="flex-grow border-t border-glass-border"></div>
            </div>
          </>
        )}

        {error && (
          <div className="mb-6 p-3 rounded-md bg-danger/10 border border-danger/20 text-danger text-sm flex items-center">
            {error}
          </div>
        )}
        
        {successMsg && (
          <div className="mb-6 p-4 rounded-md bg-success/10 border border-success/20 text-success text-sm flex flex-col items-center text-center">
            <div className="font-semibold text-lg mb-2">Check your email</div>
            <div>{successMsg}</div>
          </div>
        )}

        {!successMsg && (
          <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Name</label>
              <input 
                type="text" 
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full h-11 bg-white/5 border border-glass-border rounded-md px-4 text-white placeholder-slate-500 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-all"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Email</label>
            <input 
              type="email" 
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="jane@example.com"
              className="w-full h-11 bg-white/5 border border-glass-border rounded-md px-4 text-white placeholder-slate-500 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-all"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-medium text-slate-300">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className="text-xs text-brand-400 hover:text-brand-300"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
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
              {mode === 'register' && (
                <p className="mt-1 text-xs text-slate-500">Minimum 8 characters</p>
              )}
            </div>
          )}

          <Button 
            type="submit" 
            variant="primary" 
            fullWidth 
            className="h-11 mt-2"
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin mx-auto" />
            ) : (
              mode === 'login' ? 'Log In' : mode === 'register' ? 'Create Account' : 'Send Reset Link'
            )}
          </Button>
        </form>

        )}

        <div className="mt-6 text-center">
          <button 
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError(null);
              setSuccessMsg(null);
            }}
            className="text-sm text-slate-400 hover:text-brand-400 transition-colors"
          >
            {mode === 'login' 
              ? "New here? Sign up" 
              : mode === 'register' 
                ? "Already have an account? Log in"
                : "Back to login"}
          </button>
        </div>
      </GlassCard>
    </div>
  );
};

export default AuthModal;
