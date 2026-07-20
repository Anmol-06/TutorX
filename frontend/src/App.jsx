import React, { useState, useEffect } from 'react';
import OnboardingForm from './components/OnboardingForm';
import SyllabusInput from './components/SyllabusInput';
import SyllabusTree from './components/SyllabusTree';
import StudyDashboard from './components/StudyDashboard';
import StyleGuide from './components/StyleGuide';
import { getStoredProfile, saveProfile } from './utils/studentProfile';
import Header from './components/Header';
import AuthModal from './components/AuthModal';
import LandingPage from './components/LandingPage';
import VerifyEmail from './components/VerifyEmail';
import ResetPassword from './components/ResetPassword';
import { useAuth } from './contexts/AuthContext';
import Dashboard from './components/Dashboard';

/**
 * App — Four-phase flow plus StyleGuide:
 *  0. "/style-guide" -> StyleGuide
 *  1. "landing"     → LandingPage (or Dashboard if logged in)
 *  2. "onboarding"  → OnboardingForm
 *  3. "syllabus"    → SyllabusInput + SyllabusTree
 *  4. "study"       → ChatInterface
 *  5. "dashboard"   → Profile/Syllabus selector
 */
function App() {
  // Capture the pathname once on mount — never re-read window.location during renders
  // so that when VerifyEmail/ResetPassword call onNavigate(), the URL-based
  // early-return doesn't fire again and trap the user on that page.
  const [initialPathname] = useState(() => window.location.pathname);

  const [profile, setProfile] = useState(null);
  const [appPhase, setAppPhase] = useState('landing'); // 'landing' | 'onboarding' | 'syllabus' | 'study' | 'dashboard'
  const [syllabusTree, setSyllabusTree] = useState(null);     // raw tree from API
  const [confirmedTree, setConfirmedTree] = useState(null);   // filtered tree (user-confirmed)
  const [loading, setLoading] = useState(true);

  const { user, isLoading: authLoading, toastMessage } = useAuth();

  useEffect(() => {
    if (authLoading) return;

    // Always get stored profile first so it's in scope for all branches below
    const stored = getStoredProfile();

    if (!user) {
      // Force scrub localStorage if they are not logged in (guest)
      localStorage.removeItem('tutorx_student_profile');
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('tutorx_syllabus_')) {
              keysToRemove.push(key);
          }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
    } else {
      if (stored && stored.gradeLevel && stored.subject) {
        setProfile(stored);
      }
    }
    
    // Only run this initial routing logic if we are still deciding where to land
    if (appPhase === 'landing') {
      if (window.location.pathname === '/dashboard') {
        if (user) {
          setAppPhase('dashboard');
        } else {
          setAppPhase('landing');
        }
      } else if (user && stored && stored.gradeLevel && stored.subject) {
        setAppPhase('dashboard');
      } else if (user) {
        // User is logged in but has no profile yet — go to dashboard anyway
        setAppPhase('dashboard');
      }
    }
    
    setLoading(false);
  }, [user, authLoading]);

  // --- Phase handlers ---

  const handleOnboardingComplete = async (p) => {
    setProfile(p);
    setSyllabusTree(null);
    setConfirmedTree(null);
    
    if (user) {
      // ONLY save to persistent storage if logged in
      saveProfile(p);
      try {
        await fetch('/api/auth/me/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(p),
        });
      } catch (err) {
        console.error("Failed to sync profile to backend", err);
      }
    }
    
    setAppPhase('syllabus');
  };

  const handleDecomposed = async (tree) => {
    setSyllabusTree(tree);
    // Persist to backend database only if logged in
    if (profile && user) {
      try {
        const res = await fetch('/api/auth/me/syllabus', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: profile.subject,
            tree: tree
          }),
        });
        if (!res.ok) {
          const err = await res.text();
          console.error(`Failed to save syllabus to backend (HTTP ${res.status}):`, err);
        } else {
          console.log('[TutorX] Syllabus saved to backend for subject:', profile.subject);
        }
      } catch (err) {
        console.error("Network error saving syllabus to backend:", err);
      }
    }
  };

  const handleTreeConfirm = (filteredTree) => {
    setConfirmedTree(filteredTree);
    setAppPhase('study');
  };

  const handleRedecompose = () => {
    setSyllabusTree(null);
  };

  const handleEditProfile = () => {
    setAppPhase('onboarding');
  };

  const handleBackToSyllabus = () => {
    setAppPhase('syllabus');
  };

  const handleContinueSyllabus = (syl) => {
    // Ensure profile exists. If null (due to state race conditions), create a fallback.
    let currentProfile = profile;
    if (!currentProfile) {
      currentProfile = {
        studentId: user?.id,
        gradeLevel: 'Not specified',
        subject: syl.subject,
        topic: 'Not specified',
        learningStyle: 'Standard textbook',
        language: 'English'
      };
    } else if (syl.subject !== currentProfile.subject) {
      currentProfile = { ...currentProfile, subject: syl.subject };
    }
    
    setProfile(currentProfile);
    setSyllabusTree(syl.tree);
    setConfirmedTree(syl.tree); // Skip tree review if they are continuing
    setAppPhase('study');
  };

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-darkbg flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-brand-500"></div>
      </div>
    );
  }

  if (initialPathname === '/style-guide') {
    return <StyleGuide />;
  }

  if (initialPathname === '/verify-email') {
    return <VerifyEmail onNavigate={setAppPhase} />;
  }

  if (initialPathname === '/reset-password') {
    return <ResetPassword onNavigate={setAppPhase} />;
  }

  return (
    <div className="min-h-screen bg-darkbg text-slate-200 p-4 font-sans selection:bg-brand-500 selection:text-white pb-20 relative pt-20">
        <Header onNavigate={setAppPhase} />
        <AuthModal />
        
        {/* Toast for migration message */}
        {toastMessage && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-brand-500/90 backdrop-blur-md text-white px-6 py-3 rounded-full shadow-lg border border-brand-400/50 flex items-center gap-2 animate-in slide-in-from-bottom-5">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            <span className="font-medium text-sm">{toastMessage}</span>
          </div>
        )}

        <div className="fixed inset-0 z-[-1] overflow-hidden pointer-events-none">
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-brand-600/20 blur-[120px]"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-blue-600/20 blur-[120px]"></div>
        </div>

        {appPhase === 'landing' && (
            <LandingPage onStart={() => setAppPhase('onboarding')} />
        )}

        {appPhase === 'dashboard' && (
            <Dashboard 
              onNavigate={setAppPhase} 
              onContinueSyllabus={handleContinueSyllabus} 
            />
        )}

        {appPhase === 'onboarding' && (
            <OnboardingForm onComplete={handleOnboardingComplete} user={user} />
        )}

        {appPhase === 'syllabus' && profile && (
            <>
                {!syllabusTree ? (
                    <SyllabusInput
                        profile={profile}
                        onDecomposed={handleDecomposed}
                    />
                ) : (
                    <SyllabusTree
                        tree={syllabusTree}
                        onConfirm={handleTreeConfirm}
                        onRedecompose={handleRedecompose}
                    />
                )}
            </>
        )}

        {appPhase === 'study' && profile && (
            <StudyDashboard
                profile={profile}
                syllabusTree={confirmedTree}
                onEditProfile={handleEditProfile}
                onBackToSyllabus={handleBackToSyllabus}
            />
        )}
    </div>
  );
}

export default App;
