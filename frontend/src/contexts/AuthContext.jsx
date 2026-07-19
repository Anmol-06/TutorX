import React, { createContext, useContext, useState, useEffect } from 'react';
import { getStoredProfile } from '../utils/studentProfile';

// Helper function to extract all syllabus trees from localStorage
const getAllGuestSyllabusTrees = () => {
  const trees = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('syllabus_')) {
      // Key format: syllabus_{studentId}_{subject}
      try {
        const parts = key.split('_');
        if (parts.length >= 3) {
            const subject = parts.slice(2).join('_');
            const data = JSON.parse(localStorage.getItem(key));
            if (data && data.tree) {
                trees.push({ subject, tree: data.tree });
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
        // If it actually migrated data (not skipped), show toast
        if (data.message && data.message.includes('Migration complete') && !data.message.includes('nothing to migrate') && !data.message.match(/skipped/g)?.length === (profile ? 1 : 0) + syllabus_trees.length) {
            // Very rudimentary check: if 'skipped' appears less times than items, something migrated.
            // Better check: just see if it doesn't say "skipped" for everything.
            // Since backend says e.g. "Migration complete: profile, syllabus[Physics]", 
            // if it was skipped it would be "Migration complete: profile skipped..., syllabus... skipped"
            // Let's just check if it contains the word "skipped" for all items.
            // A simpler approach: if the message does NOT contain the word "skipped" or contains items without "skipped".
            // Let's just use regex to count "skipped" vs total items migrated. 
            // Actually, if data.message contains anything *without* "skipped", it means something was migrated.
            const parts = data.message.replace('Migration complete: ', '').split(', ');
            const migratedSomething = parts.some(p => !p.includes('skipped') && p.trim() !== 'nothing to migrate');
            
            if (migratedSomething) {
              setToastMessage("Your progress has been saved to your account");
              setTimeout(() => setToastMessage(null), 5000);
            }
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
          // Auto-migrate when we discover user is logged in
          await migrateGuestData();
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
      const userData = await response.json();
      setUser(userData);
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
      const userData = await response.json();
      setUser(userData);
      await migrateGuestData();
      setIsAuthModalOpen(false);
      return { success: true };
    } else {
      const err = await response.json();
      return { success: false, error: err.detail || 'Registration failed' };
    }
  };

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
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
