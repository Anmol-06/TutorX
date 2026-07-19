import React, { useState, useEffect } from 'react';
import AuroraBackground from './ui/AuroraBackground';
import GlassCard from './ui/GlassCard';
import Badge from './ui/Badge';
import Button from './ui/Button';
import { Sparkles, ArrowRight } from 'lucide-react';

const LandingPage = ({ onStart }) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState('Standard');
  const [isFading, setIsFading] = useState(false);
  const [content, setContent] = useState('Photosynthesis is the process by which green plants and some other organisms use sunlight to synthesize foods from carbon dioxide and water.');

  useEffect(() => {
    // Trigger initial hero animation
    const timer = setTimeout(() => setIsLoaded(true), 100);
    return () => clearTimeout(timer);
  }, []);

  const handleTabClick = (tab) => {
    if (tab === activeTab) return;
    setIsFading(true);
    setTimeout(() => {
      setActiveTab(tab);
      if (tab === 'Standard') {
        setContent('Photosynthesis is the process by which green plants and some other organisms use sunlight to synthesize foods from carbon dioxide and water. It generally involves the green pigment chlorophyll and generates oxygen as a byproduct.');
      } else if (tab === 'Gen Z') {
        setContent('Plants are literally out here securing the bag by turning sunlight and vibes (CO2) into actual food. They flex with chlorophyll to make it happen and drop oxygen as a casual side hustle. Nature is wild.');
      } else if (tab === 'ELI5') {
        setContent('Imagine a plant is like a tiny kitchen. It takes sunlight, air, and water, mixes them all together, and bakes a sweet glucose cookie to eat! Plus, it puffs out fresh air for us to breathe.');
      } else if (tab === 'Exam') {
        setContent('Key Process: Photosynthesis. \nEquation: 6CO2 + 6H2O + Light Energy → C6H12O6 + 6O2. \nSite: Chloroplasts (specifically thylakoids and stroma). \nPrimary function: Conversion of light energy into chemical energy stored in glucose.');
      }
      setIsFading(false);
    }, 250);
  };

  return (
    <AuroraBackground>
      <div className="relative min-h-screen flex flex-col items-center pt-24 pb-12 overflow-x-hidden">
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-center text-center mt-8">
          
          {/* Eyebrow Badge */}
        <div 
          className={`transition-all duration-400 ease-out transform ${
            isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
          style={{ transitionDelay: '0ms' }}
        >
          <Badge className="mb-6 border-brand-500/30 text-brand-400 bg-brand-500/10">
            <Sparkles className="w-3 h-3 mr-1.5" />
            AI-Powered Personalized Learning
          </Badge>
        </div>

        {/* Headline */}
        <h1 
          className={`font-display font-bold text-4xl sm:text-5xl lg:text-6xl text-white tracking-tight max-w-4xl mb-6 transition-all duration-400 ease-out transform ${
            isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
          style={{ transitionDelay: '80ms', lineHeight: '1.1' }}
        >
          The AI Tutor That Changes Its Voice, Never Its Facts.
        </h1>

        {/* Subheadline */}
        <p 
          className={`text-lg sm:text-xl text-slate-400 max-w-2xl mb-10 transition-all duration-400 ease-out transform ${
            isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
          style={{ transitionDelay: '160ms' }}
        >
          From raw syllabus to textbook-depth content, verified diagrams, and quizzes — dynamically delivered in a style that clicks for you.
        </p>

        {/* CTAs */}
        <div 
          className={`flex flex-col sm:flex-row items-center gap-4 mb-4 transition-all duration-400 ease-out transform ${
            isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
          style={{ transitionDelay: '240ms' }}
        >
          <Button size="lg" variant="primary" onClick={onStart} className="group">
            Start Learning Free
            <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
          </Button>
          <a href="#features">
            <Button size="lg" variant="ghost">
              See How It Works
            </Button>
          </a>
        </div>
        
        {/* Trust Caption */}
        <p 
          className={`text-sm text-slate-500 transition-all duration-400 ease-out transform ${
            isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
          }`}
          style={{ transitionDelay: '320ms' }}
        >
          No credit card. No sign-up required to start.
        </p>

        {/* Interactive Preview */}
        <div 
          className={`w-full max-w-3xl mt-16 sm:mt-24 transition-all duration-700 ease-out transform ${
            isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
          }`}
          style={{ transitionDelay: '400ms' }}
        >
          <GlassCard className="p-4 sm:p-6 text-left border-white/10 shadow-2xl overflow-hidden relative">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-brand-500 to-blue-500"></div>
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-danger"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-warning"></div>
                <div className="w-2.5 h-2.5 rounded-full bg-success"></div>
                <span className="ml-2 text-xs font-mono text-slate-500 hidden sm:inline-block">tutorx-content-engine.js</span>
              </div>

              {/* Segmented Control */}
              <div className="flex bg-black/40 p-1 rounded-md border border-white/5">
                {['Standard', 'Gen Z', 'ELI5', 'Exam'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => handleTabClick(tab)}
                    className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded transition-all duration-200 ${
                      activeTab === tab 
                        ? 'bg-white/10 text-white shadow-sm' 
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {/* Content Area */}
            <div className="min-h-[120px] sm:min-h-[100px] flex items-center">
              <p 
                className={`text-base sm:text-lg text-slate-300 leading-relaxed transition-opacity duration-250 ease-in-out ${
                  isFading ? 'opacity-0' : 'opacity-100'
                }`}
                style={{ whiteSpace: 'pre-line' }}
              >
                {content}
              </p>
            </div>
          </GlassCard>
        </div>
        </main>
      </div>
    </AuroraBackground>
  );
};

export default LandingPage;
