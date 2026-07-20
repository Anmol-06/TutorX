import React, { createContext, useContext, useState, useEffect } from 'react';
import { getStoredProfile, saveProfile } from '../utils/studentProfile';
import { saveSyllabusTree } from '../utils/syllabusStore';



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



  // Fetch /api/auth/me on mount
  useEffect(() => {
    const fetchMe = async () => {
      try {
        const response = await fetch('/api/auth/me');
        if (response.ok) {
          const data = await response.json();
          setUser(data.user);
          
          // Sync DB data to localStorage BEFORE completing load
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
      setIsAuthModalOpen(false);
      return { success: true };
    } else {
      const err = await response.json();
      return { success: false, error: err.detail || 'Login failed' };
    }
  };

  // Called after email verification so the user is immediately logged in
  // in React state without needing a page reload or a second login.
  const loginWithUser = async (userData) => {
    setUser(userData);
    await syncDbToLocal(userData, null);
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
    
    // Clear all syllabus trees from local storage to prevent cross-account contamination
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('tutorx_syllabus_')) {
            keysToRemove.push(key);
        }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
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
      loginWithUser,
      register,
      logout,
      openAuthModal,
      closeAuthModal
    }}>
      {children}
    </AuthContext.Provider>
  );
};
