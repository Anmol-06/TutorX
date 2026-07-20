import React, { useEffect, useState } from 'react';
import { Loader2, CheckCircle, XCircle } from 'lucide-react';
import GlassCard from './ui/GlassCard';
import Button from './ui/Button';
import { useAuth } from '../contexts/AuthContext';

export default function VerifyEmail({ onNavigate }) {
  const [status, setStatus] = useState('verifying'); // 'verifying' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  const { loginWithUser } = useAuth();

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const token = searchParams.get('token');

    if (!token) {
      setStatus('error');
      setErrorMsg('No verification token found in the URL.');
      return;
    }

    const verifyToken = async () => {
      try {
        const response = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });

        if (response.ok) {
          const userData = await response.json();
          setStatus('success');
          // Log the user in immediately in React state
          await loginWithUser(userData);
          // Update browser URL so the back button goes to / not /verify-email
          window.history.replaceState({}, '', '/');
          // Short delay so user sees the success message, then navigate
          setTimeout(() => {
            onNavigate('dashboard');
          }, 1500);
        } else {
          const err = await response.json();
          setStatus('error');
          setErrorMsg(err.detail || 'Verification failed. The link may have expired.');
        }
      } catch (err) {
        setStatus('error');
        setErrorMsg('Failed to connect to the server. Please try again later.');
      }
    };

    verifyToken();
  }, []);

  return (
    <div className="min-h-screen bg-darkbg text-slate-200 p-4 font-sans flex items-center justify-center relative z-50">
      <GlassCard className="w-full max-w-md p-8 text-center flex flex-col items-center">
        {status === 'verifying' && (
          <>
            <Loader2 className="w-12 h-12 animate-spin text-brand-500 mb-4" />
            <h2 className="font-display font-bold text-2xl text-white mb-2">Verifying Email...</h2>
            <p className="text-slate-400">Please wait while we verify your account.</p>
          </>
        )}
        
        {status === 'success' && (
          <>
            <CheckCircle className="w-12 h-12 text-success mb-4" />
            <h2 className="font-display font-bold text-2xl text-white mb-2">Email Verified!</h2>
            <p className="text-slate-400">Your account has been created successfully. Redirecting you to the app...</p>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle className="w-12 h-12 text-danger mb-4" />
            <h2 className="font-display font-bold text-2xl text-white mb-2">Verification Failed</h2>
            <p className="text-slate-400 mb-6">{errorMsg}</p>
            <Button onClick={() => onNavigate('landing')}>Return to Home</Button>
          </>
        )}
      </GlassCard>
    </div>
  );
}
