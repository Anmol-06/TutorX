import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import Button from './ui/Button';
import { LogOut, User } from 'lucide-react';

const Header = () => {
  const { user, openAuthModal, logout } = useAuth();

  return (
    <header className="absolute top-0 left-0 right-0 z-40 p-4 flex justify-between items-center bg-transparent">
      <div className="flex items-center gap-2">
        {/* Simple text logo for now, or use an image if available */}
        <span className="font-display font-bold text-xl text-white tracking-tight">TutorX</span>
      </div>

      <div className="flex items-center gap-4">
        {user ? (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-slate-300 bg-white/5 px-3 py-1.5 rounded-full border border-glass-border">
              <User className="w-4 h-4" />
              <span className="text-sm font-medium">{user.name || user.email.split('@')[0]}</span>
            </div>
            <button 
              onClick={logout}
              className="text-slate-400 hover:text-white transition-colors p-2"
              title="Log out"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={openAuthModal}>
            Sign In
          </Button>
        )}
      </div>
    </header>
  );
};

export default Header;
