import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { getAllSyllabusTrees, saveSyllabusTree } from '../utils/syllabusStore';
import Button from './ui/Button';
import GlassCard from './ui/GlassCard';
import { BookOpen, Plus, LogOut, Settings, User, ArrowRight, BookMarked, X, Loader2, Eye, EyeOff, Edit2, Check } from 'lucide-react';

const Dashboard = ({ onNavigate, onContinueSyllabus }) => {
  const { user, logout, loginWithUser } = useAuth();
  const [syllabi, setSyllabi] = useState([]);
  const [isFetching, setIsFetching] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  
  // Name change state
  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState('');
  const [nameLoading, setNameLoading] = useState(false);

  // Password change state
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdError, setPwdError] = useState(null);
  const [pwdSuccess, setPwdSuccess] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const fetchSyllabi = async () => {
      if (!user) {
        setIsFetching(false);
        return;
      }
      setIsFetching(true);
      setFetchError(null);
      try {
        const res = await fetch('/api/auth/me/syllabus');
        if (res.ok) {
          const data = await res.json();
          // Data is Array of { subject, tree_json, saved_at }
          // Parse tree_json and format like the old syllabus store
          const parsed = data
            .filter(s => s.tree_json && s.tree_json !== '{}')
            .map(s => ({
              subject: s.subject,
              tree: JSON.parse(s.tree_json),
              savedAt: s.saved_at
            }));
          // Sort by savedAt descending
          parsed.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
          if (isMounted) setSyllabi(parsed);
        } else {
          const errText = await res.text();
          console.error('Failed to load syllabi:', res.status, errText);
          if (isMounted) setFetchError(`Error ${res.status}: Could not load your syllabi.`);
        }
      } catch (err) {
        console.error("Failed to load syllabi", err);
        if (isMounted) setFetchError("Network error. Could not load your syllabi.");
      } finally {
        if (isMounted) setIsFetching(false);
      }
    };
    fetchSyllabi();
    return () => { isMounted = false; };
  }, [user]);

  const handleLogout = () => {
    logout();
    onNavigate('landing');
  };

  // Helper to count total topics in a tree
  const countTopics = (tree) => {
    if (!tree || !tree.units) return 0;
    return tree.units.reduce((acc, unit) => acc + (unit.topics ? unit.topics.length : 0), 0);
  };

  const handleNameSubmit = async () => {
    if (!newName.trim() || newName.trim() === user?.name) {
      setIsEditingName(false);
      return;
    }
    setNameLoading(true);
    try {
      const response = await fetch('/api/auth/me/name', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName }),
      });
      if (response.ok) {
        const updatedUser = await response.json();
        await loginWithUser(updatedUser);
        setIsEditingName(false);
      }
    } catch (err) {
      console.error(err);
    }
    setNameLoading(false);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(null);
    
    if (newPassword.length < 8) {
      setPwdError("New password must be at least 8 characters.");
      return;
    }

    setPwdLoading(true);
    try {
      const response = await fetch('/api/auth/me/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      });
      
      const data = await response.json();
      if (response.ok) {
        setPwdSuccess(data.message);
        setOldPassword('');
        setNewPassword('');
      } else {
        setPwdError(data.detail || "Failed to change password.");
      }
    } catch (err) {
      setPwdError("Failed to connect to the server.");
    }
    setPwdLoading(false);
  };

  return (
    <div className="w-full max-w-5xl mx-auto py-12 px-4 sm:px-6">
      
      {/* Welcome Header */}
      <div className="mb-12">
        <h1 className="text-3xl sm:text-4xl font-display font-bold text-white mb-2">
          Welcome back, {user?.name || user?.email?.split('@')[0]}
        </h1>
        <p className="text-slate-400">
          {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Main Content Area: Syllabi */}
        <div className="lg:col-span-2 space-y-8">
          
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-display font-semibold text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-brand-400" />
              Your Learning
            </h2>
            <Button variant="outline" size="sm" onClick={() => onNavigate('onboarding')}>
              <Plus className="w-4 h-4 mr-2" />
              New Subject
            </Button>
          </div>

          {isFetching ? (
            <div className="flex justify-center items-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
            </div>
          ) : fetchError ? (
            <GlassCard className="p-6 border-danger/20 bg-danger/5">
              <p className="text-danger text-sm">{fetchError}</p>
              <p className="text-slate-400 text-xs mt-1">Please refresh the page or try again.</p>
            </GlassCard>
          ) : syllabi.length === 0 ? (
            <GlassCard className="p-8 text-center border-dashed border-slate-700/50 bg-slate-800/20">
              <BookMarked className="w-12 h-12 text-slate-500 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-white mb-2">No active syllabi</h3>
              <p className="text-slate-400 mb-6 max-w-sm mx-auto">
                You haven't started any subjects yet. Create your first syllabus to begin learning.
              </p>
              <Button variant="primary" onClick={() => onNavigate('onboarding')}>
                Start Learning
              </Button>
            </GlassCard>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {syllabi.map((syl, idx) => (
                <GlassCard key={idx} className="p-6 border-white/5 hover:border-brand-500/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-6 group relative overflow-hidden">
                  
                  {/* Subtle highlight for the most recent one */}
                  {idx === 0 && (
                    <div className="absolute top-0 left-0 w-1 h-full bg-brand-500"></div>
                  )}

                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold text-white truncate max-w-full" title={syl.subject}>
                        {syl.subject}
                      </h3>
                      {idx === 0 && (
                        <span className="px-2 py-0.5 text-xs font-medium bg-brand-500/10 text-brand-400 border border-brand-500/20 rounded-full">
                          Recent
                        </span>
                      )}
                    </div>
                    
                    <div className="flex items-center gap-4 text-sm text-slate-400">
                      <span>{countTopics(syl.tree)} Topics</span>
                      <span className="w-1 h-1 rounded-full bg-slate-600"></span>
                      <span>Last opened {new Date(syl.savedAt).toLocaleDateString()}</span>
                      {/* TODO: backend progress tracking (topics with generated content / total topics) */}
                    </div>
                  </div>

                  <Button 
                    variant={idx === 0 ? "primary" : "outline"} 
                    onClick={() => onContinueSyllabus(syl)}
                    className="shrink-0"
                  >
                    Continue
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </GlassCard>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar Area: Settings */}
        <div className="space-y-6">
          <h2 className="text-xl font-display font-semibold text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-slate-400" />
            Account
          </h2>
          
          <GlassCard className="p-6 border-white/5">
            <div className="space-y-4">
              <div className="flex items-center gap-4 pb-4 border-b border-white/5">
                <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
                  <User className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  {isEditingName ? (
                    <div className="flex items-center gap-2">
                      <input 
                        type="text" 
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="flex-1 h-8 bg-white/5 border border-glass-border rounded px-2 text-white text-sm focus:outline-none focus:border-brand-500"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleNameSubmit();
                          if (e.key === 'Escape') setIsEditingName(false);
                        }}
                      />
                      <button onClick={handleNameSubmit} disabled={nameLoading} className="text-success hover:text-success/80">
                        {nameLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      </button>
                      <button onClick={() => setIsEditingName(false)} className="text-slate-400 hover:text-white">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="font-medium text-white">{user?.name || 'Student'}</div>
                      <button 
                        onClick={() => {
                          setNewName(user?.name || '');
                          setIsEditingName(true);
                        }}
                        className="text-slate-400 hover:text-brand-400 transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="text-sm text-slate-400 truncate max-w-[180px]">{user?.email}</div>
                </div>
              </div>

              <div className="pt-2">
                <p className="text-xs text-slate-500 mb-4 uppercase tracking-wider font-semibold">Settings</p>
                <div className="space-y-3">
                  <button 
                    onClick={() => setIsChangingPassword(true)}
                    className="w-full text-left text-sm text-slate-300 hover:text-white transition-colors flex items-center justify-between"
                  >
                    <span>Change Password</span>
                  </button>
                </div>
              </div>
            </div>
          </GlassCard>

          <Button variant="ghost" className="w-full text-slate-400 hover:text-danger hover:bg-danger/10" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-2" />
            Log Out
          </Button>
        </div>
      </div>

      {isChangingPassword && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <GlassCard className="w-full max-w-sm relative p-6">
            <button 
              onClick={() => {
                setIsChangingPassword(false);
                setPwdError(null);
                setPwdSuccess(null);
                setOldPassword('');
                setNewPassword('');
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-display font-semibold text-white mb-4">Change Password</h3>
            
            {pwdError && (
              <div className="mb-4 p-3 rounded-md bg-danger/10 border border-danger/20 text-danger text-sm">
                {pwdError}
              </div>
            )}
            {pwdSuccess && (
              <div className="mb-4 p-3 rounded-md bg-success/10 border border-success/20 text-success text-sm">
                {pwdSuccess}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">Current Password</label>
                <div className="relative">
                  <input 
                    type={showOldPassword ? "text" : "password"} 
                    value={oldPassword}
                    onChange={e => setOldPassword(e.target.value)}
                    className="w-full h-10 bg-white/5 border border-glass-border rounded-md pl-3 pr-10 text-white placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPassword(!showOldPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showOldPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">New Password</label>
                <div className="relative">
                  <input 
                    type={showNewPassword ? "text" : "password"} 
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full h-10 bg-white/5 border border-glass-border rounded-md pl-3 pr-10 text-white placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" variant="primary" fullWidth disabled={pwdLoading} className="mt-2">
                {pwdLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Update Password"}
              </Button>
            </form>
          </GlassCard>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
