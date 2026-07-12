import React, { useState, useEffect } from 'react';
import OnboardingForm from './components/OnboardingForm';
import SyllabusInput from './components/SyllabusInput';
import SyllabusTree from './components/SyllabusTree';
import StudyDashboard from './components/StudyDashboard';
import { getStoredProfile } from './utils/studentProfile';
import { getSyllabusTree, saveSyllabusTree } from './utils/syllabusStore';

/**
 * App — Three-phase flow:
 *  1. "onboarding"  → OnboardingForm
 *  2. "syllabus"    → SyllabusInput + SyllabusTree
 *  3. "study"       → ChatInterface
 */
function App() {
  const [profile, setProfile] = useState(null);
  const [appPhase, setAppPhase] = useState('onboarding'); // 'onboarding' | 'syllabus' | 'study'
  const [syllabusTree, setSyllabusTree] = useState(null);     // raw tree from API
  const [confirmedTree, setConfirmedTree] = useState(null);   // filtered tree (user-confirmed)
  const [loading, setLoading] = useState(true);

  // On mount, check for stored profile and syllabus tree
  useEffect(() => {
    const stored = getStoredProfile();
    if (stored && stored.gradeLevel && stored.topic && stored.priorKnowledgeLevel) {
      setProfile(stored);

      // Check for existing syllabus tree for this student+subject
      const existingTree = getSyllabusTree(stored.studentId, stored.subject);
      if (existingTree && existingTree.tree) {
        setSyllabusTree(existingTree.tree);
        // Go directly to tree review, not past it — student should confirm selections
        setAppPhase('syllabus');
      } else {
        setAppPhase('syllabus');
      }
    }
    setLoading(false);
  }, []);

  // --- Phase handlers ---

  const handleOnboardingComplete = (p) => {
    setProfile(p);
    setSyllabusTree(null);
    setConfirmedTree(null);
    setAppPhase('syllabus');
  };

  const handleDecomposed = (tree) => {
    setSyllabusTree(tree);
    // Persist the master syllabus map
    if (profile) {
      saveSyllabusTree(profile.studentId, profile.subject, tree);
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

  if (loading) return null;

  return (
    <div className="min-h-screen bg-darkbg text-slate-200 p-4 font-sans selection:bg-brand-500 selection:text-white pb-20">
        <div className="fixed inset-0 z-[-1] overflow-hidden pointer-events-none">
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-brand-600/20 blur-[120px]"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-blue-600/20 blur-[120px]"></div>
        </div>

        {appPhase === 'onboarding' && (
            <OnboardingForm onComplete={handleOnboardingComplete} />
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
