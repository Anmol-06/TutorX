import React, { createContext, useContext, useState, useEffect } from 'react';
import { getStoredProfile, saveProfile } from '../utils/studentProfile';
import { saveSyllabusTree } from '../utils/syllabusStore';

// Helper function to extract all syllabus trees from localStorage
const getAllGuestSyllabusTrees = () => {
  const trees = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('tutorx_syllabus_')) {
      // Key format: tutorx_syllabus_{studentId}_{subject}
      try {
        const parts = key.split('_');
        if (parts.length >= 4) {
            const data = JSON.parse(localStorage.getItem(key));
            if (data && data.tree) {
                // Prefer the true subject name from the payload if it exists, fallback to the key parsing
                const subject = data.subject || parts.slice(3).join('_');
                trees.push({ subject, tree: data.tree, key });
            }
        }
      } catch (e) {
        console.error("Error parsing syllabus from local storage", e);
      }
    }
  }
  return trees;
};

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Sync DB profile and syllabus to localStorage on login
  const syncDbToLocal = async (user, profile) => {
    if (profile) {
      const camelProfile = {
        studentId: user.id,
        gradeLevel: profile.grade_level,
        subject: profile.subject,
        topic: profile.topic,
        priorKnowledgeLevel: profile.prior_knowledge_level,
        strengthWeaknessNotes: profile.strength_weakness_notes,
        learningStyle: profile.learning_style,
        language: profile.language,
      };
      // Only overwrite if it actually has data
      if (camelProfile.gradeLevel || camelProfile.subject) {
        saveProfile(camelProfile);
      }
    }

    try {
      const res = await fetch('/api/auth/me/syllabus');
      if (res.ok) {
        const trees = await res.json();
        for (const t of trees) {
          if (t.tree_json) {
            saveSyllabusTree(user.id, t.subject, JSON.parse(t.tree_json));
          }
        }
      }
    } catch (e) {
      console.error("Failed to sync syllabus", e);
    }
  };

  // Helper to hit /api/auth/migrate-guest-data
  const migrateGuestData = async () => {
    try {
      const profile = getStoredProfile();
      const syllabus_trees = getAllGuestSyllabusTrees();
      
      // If there is no data to migrate, just return
      if (!profile && syllabus_trees.length === 0) return;

      const response = await fetch('/api/auth/migrate-guest-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: profile || null,
          syllabus_trees: syllabus_trees,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const parts = (data.message || '').replace('Migration complete: ', '').split(', ');
        const migratedSomething = parts.some(p => !p.includes('skipped') && p.trim() !== 'nothing to migrate');
        
        if (migratedSomething) {
          // Safeguard: ONLY clear guest profile if something was ACTUALLY migrated.
          // If backend returned "skipped (account already has data)", do NOT touch localStorage.
          localStorage.removeItem('tutorx_student_profile');
          // Also clear any migrated guest syllabus trees to prevent repeated migration attempts
          syllabus_trees.forEach(t => {
            if (t.key) localStorage.removeItem(t.key);
          });
          setToastMessage("Your progress has been saved to your account");
          setTimeout(() => setToastMessage(null), 5000);
        }
      }
    } catch (err) {
      console.error("Migration failed:", err);
    }
  };

  // Fetch /api/auth/me on mount
  useEffect(() => {
    const fetchMe = async () => {
      try {
        const response = await fetch('/api/auth/me');
        if (response.ok) {
          const data = await response.json();
          setUser(data.user);
          
          // First migrate any guest data (critical for users who just verified email and bypassed login())
          await migrateGuestData();
          
          // Then sync DB data to localStorage BEFORE completing load
          // We refetch the API here or rely on the fact that syncDbToLocal makes its own /syllabus fetch
          await syncDbToLocal(data.user, data.profile);
        } else {
          setUser(null); // Guest state
        }
      } catch (err) {
        console.error("Error fetching /me", err);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };
    fetchMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email, password) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (response.ok) {
      const data = await response.json();
      setUser(data.user);
      await syncDbToLocal(data.user, data.profile);
      await migrateGuestData();
      setIsAuthModalOpen(false);
      return { success: true };
    } else {
      const err = await response.json();
      return { success: false, error: err.detail || 'Login failed' };
    }
  };

  const register = async (name, email, password) => {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });

    if (response.ok) {
      const data = await response.json();
      return { success: true, message: data.message };
    } else {
      const err = await response.json();
      return { success: false, error: err.detail || 'Registration failed' };
    }
  };

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    localStorage.removeItem('tutorx_student_profile');
  };

  const openAuthModal = () => setIsAuthModalOpen(true);
  const closeAuthModal = () => setIsAuthModalOpen(false);

  return (
    <AuthContext.Provider value={{
      user,
      isLoading,
      isAuthModalOpen,
      toastMessage,
      login,
      register,
      logout,
      openAuthModal,
      closeAuthModal
    }}>
      {children}
    </AuthContext.Provider>
  );
};
