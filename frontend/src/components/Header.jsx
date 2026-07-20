import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import Button from './ui/Button';
import { LogOut, User, Menu, X } from 'lucide-react';

const Header = ({ onNavigate = () => {} }) => {
  const { user, openAuthModal, logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleLogoClick = () => {
    onNavigate('landing');
  };

  return (
    <header className="absolute top-0 left-0 right-0 z-40 p-4 bg-transparent">
      <div className="flex justify-between items-center relative">
        <div className="flex items-center gap-2">
          <button onClick={handleLogoClick} className="font-display font-bold text-xl text-white tracking-tight hover:opacity-80 transition-opacity">
            TutorX
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-8 absolute left-1/2 -translate-x-1/2">
          <a href="#features" onClick={() => onNavigate('landing')} className="text-sm font-medium text-slate-300 hover:text-white transition-colors">Features</a>
          <a href="#how-it-works" onClick={() => onNavigate('landing')} className="text-sm font-medium text-slate-300 hover:text-white transition-colors">How it Works</a>
        </nav>

        <div className="flex items-center gap-4">
          {user ? (
            <div className="hidden md:flex items-center gap-4">
              <button 
                onClick={() => onNavigate('dashboard')}
                className="flex items-center gap-2 text-slate-300 bg-white/5 px-3 py-1.5 rounded-full border border-glass-border hover:bg-white/10 transition-colors"
                title="Go to Dashboard"
              >
                <User className="w-4 h-4" />
                <span className="text-sm font-medium">{user.name || user.email.split('@')[0]}</span>
              </button>
              <button 
                onClick={() => {
                  logout();
                  onNavigate('landing');
                }}
                className="text-slate-400 hover:text-white transition-colors p-2"
                title="Log out"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="hidden md:block">
              <Button variant="outline" size="sm" onClick={openAuthModal}>
                Sign In
              </Button>
            </div>
          )}

          {/* Mobile menu toggle */}
          <button 
            className="md:hidden p-2 text-slate-300 hover:text-white"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile dropdown */}
      {isMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 mt-2 p-4 mx-4 rounded-xl bg-darkbg/95 backdrop-blur-xl border border-glass-border shadow-2xl flex flex-col gap-4 animate-in slide-in-from-top-2">
          <a href="#features" onClick={() => { onNavigate('landing'); setIsMenuOpen(false); }} className="text-sm font-medium text-slate-300 hover:text-white py-2">Features</a>
          <a href="#how-it-works" onClick={() => { onNavigate('landing'); setIsMenuOpen(false); }} className="text-sm font-medium text-slate-300 hover:text-white py-2">How it Works</a>
          
          <div className="h-px bg-glass-border w-full my-1"></div>
          
          {user ? (
            <div className="flex items-center justify-between">
              <button 
                onClick={() => { onNavigate('dashboard'); setIsMenuOpen(false); }}
                className="flex items-center gap-2 text-slate-300 hover:text-white transition-colors"
              >
                <User className="w-4 h-4" />
                <span className="text-sm font-medium">{user.name || user.email.split('@')[0]}</span>
              </button>
              <button 
                onClick={() => { logout(); onNavigate('landing'); setIsMenuOpen(false); }}
                className="text-slate-400 hover:text-white flex items-center gap-2 text-sm"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          ) : (
            <Button variant="outline" className="w-full" onClick={() => { openAuthModal(); setIsMenuOpen(false); }}>
              Sign In
            </Button>
          )}
        </div>
      )}
    </header>
  );
};

export default Header;
