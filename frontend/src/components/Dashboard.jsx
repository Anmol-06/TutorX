import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { getAllSyllabusTrees, saveSyllabusTree } from '../utils/syllabusStore';
import Button from './ui/Button';
import GlassCard from './ui/GlassCard';
import { BookOpen, Plus, LogOut, Settings, User, ArrowRight, BookMarked } from 'lucide-react';

const Dashboard = ({ onNavigate, onContinueSyllabus }) => {
  const { user, logout } = useAuth();
  const [syllabi, setSyllabi] = useState([]);

  useEffect(() => {
    if (user) {
      const stored = getAllSyllabusTrees(user.id);
      setSyllabi(stored);
    }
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

          {syllabi.length === 0 ? (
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
                <div>
                  <div className="font-medium text-white">{user?.name || 'Student'}</div>
                  <div className="text-sm text-slate-400 truncate max-w-[180px]">{user?.email}</div>
                </div>
              </div>

              {/* TODO: Implement password/email change endpoints in backend */}
              <div className="pt-2">
                <p className="text-xs text-slate-500 mb-4 uppercase tracking-wider font-semibold">Settings</p>
                <div className="space-y-3">
                  <button className="w-full text-left text-sm text-slate-300 hover:text-white transition-colors flex items-center justify-between" disabled>
                    <span className="opacity-50 cursor-not-allowed" title="Not implemented yet">Change Password</span>
                  </button>
                  <button className="w-full text-left text-sm text-slate-300 hover:text-white transition-colors flex items-center justify-between" disabled>
                    <span className="opacity-50 cursor-not-allowed" title="Not implemented yet">Update Email</span>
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
    </div>
  );
};

export default Dashboard;
