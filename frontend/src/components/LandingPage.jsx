import React, { useState, useEffect } from 'react';
import AuroraBackground from './ui/AuroraBackground';
import GlassCard from './ui/GlassCard';
import Badge from './ui/Badge';
import Button from './ui/Button';
import ScrollReveal from './ui/ScrollReveal';
import { 
  Sparkles, ArrowRight, ListTree, BookOpen, Image as ImageIcon, 
  Lightbulb, CheckSquare, MessageSquare, Network, Sigma, BrainCircuit, 
  HelpCircle, Mic, GraduationCap
} from 'lucide-react';



const PipelineShowcase = () => {
  const steps = [
    { icon: ListTree, title: 'Syllabus', desc: 'Paste or select any syllabus — we break it into a real topic tree.' },
    { icon: BookOpen, title: 'Deep Content', desc: 'Textbook-depth explanations generated per subtopic, not one generic blob.' },
    { icon: ImageIcon, title: 'Diagrams + Real Images', desc: 'Verified diagrams and real photos — Gemini Vision rejects anything under a 7/10 relevance score.' },
    { icon: Lightbulb, title: 'Mnemonics + Tables', desc: 'Memory aids and comparison tables, generated alongside the content, not bolted on.' },
    { icon: CheckSquare, title: 'Quizzes', desc: 'Knowledge checks per topic so you know what\'s actually sticking.' },
    { icon: MessageSquare, title: 'Your Voice', desc: 'Re-voice into Gen Z, ELI5, Standard, or Exam-focused — same facts, different delivery.' }
  ];

  return (
    <section id="how-it-works" className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 mt-12">
      <ScrollReveal>
        <div className="text-center mb-16">
          <Badge className="mb-4 border-brand-500/30 text-brand-400 bg-brand-500/10">The Pipeline</Badge>
          <h2 className="text-3xl sm:text-4xl font-display font-bold text-white mb-4">How It Works</h2>
          <p className="text-slate-400 max-w-2xl mx-auto">A purpose-built engine that transforms raw syllabus lists into highly engaging, personalized learning experiences.</p>
        </div>
      </ScrollReveal>
      
      {/* Desktop Horizontal / Mobile Vertical */}
      <div className="flex flex-col lg:flex-row items-stretch justify-between relative gap-6 lg:gap-0">
        {/* Connecting Line (Desktop) */}
        <div className="hidden lg:block absolute top-12 left-[8%] right-[8%] h-0.5 bg-gradient-to-r from-transparent via-white/10 to-transparent z-0"></div>
        
        {steps.map((step, idx) => (
          <ScrollReveal 
            key={idx} 
            delay={`${idx * 150}ms`} 
            direction="up"
            className="flex-1 relative z-10"
          >
            <div className="flex flex-row lg:flex-col items-start lg:items-center text-left lg:text-center group">
              {/* Step Number & Icon */}
              <div className="flex-shrink-0 relative flex items-center justify-center w-12 h-12 lg:w-16 lg:h-16 rounded-2xl bg-slate-900 border border-white/10 shadow-xl mb-0 lg:mb-6 mr-4 lg:mr-0 group-hover:border-brand-500/50 transition-colors">
                <step.icon className="w-5 h-5 lg:w-6 lg:h-6 text-brand-400 stroke-[1.5px]" />
                <div className="absolute -top-2 -right-2 w-5 h-5 lg:w-6 lg:h-6 rounded-full bg-brand-500 text-white text-[10px] lg:text-xs font-bold flex items-center justify-center shadow-lg border border-slate-900">
                  {idx + 1}
                </div>
              </div>
              
              {/* Content */}
              <div>
                <h3 className="text-white font-medium mb-1 lg:mb-2 text-base lg:text-lg">{step.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed px-0 lg:px-2">{step.desc}</p>
              </div>
            </div>
            
            {/* Mobile Connecting Line (except last) */}
            {idx < steps.length - 1 && (
              <div className="lg:hidden ml-6 w-0.5 h-8 bg-white/5 my-2"></div>
            )}
          </ScrollReveal>
        ))}
      </div>
    </section>
  );
};

const FeatureGrid = () => {
  const features = [
    { icon: ImageIcon, title: 'Verified Imagery', desc: 'Real verified images sourced via Wikimedia and scored by Gemini Vision for relevance.' },
    { icon: Network, title: 'Dynamic Diagrams', desc: 'Mermaid diagrams generated contextually to explain complex relationships.' },
    { icon: Sigma, title: 'LaTeX Equations', desc: 'KaTeX-rendered mathematical equations seamlessly integrated into the content.' },
    { icon: BrainCircuit, title: 'Smart Mnemonics', desc: 'Memory aids and comparison tables generated alongside the content.' },
    { icon: HelpCircle, title: 'Per-Topic Quizzes', desc: 'Knowledge checks per topic to ensure you actually understand the material.' },
    { icon: Mic, title: 'Adaptive Re-voicing', desc: 'Switch instantly between Gen Z, ELI5, Standard, or Exam-focused delivery styles.' }
  ];

  return (
    <section id="features" className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 border-t border-white/5">
      <ScrollReveal>
        <div className="text-center mb-16">
          <Badge className="mb-4 border-accent-warm/30 text-accent-warm bg-accent-warm/10">Features</Badge>
          <h2 className="text-3xl sm:text-4xl font-display font-bold text-white mb-4">Built for Depth</h2>
          <p className="text-slate-400 max-w-2xl mx-auto">No missing pieces, no hallucinations. Just verified, correctly formatted learning material.</p>
        </div>
      </ScrollReveal>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {features.map((feature, idx) => (
          <ScrollReveal key={idx} delay={`${(idx % 3) * 100}ms`}>
            <GlassCard className="p-6 h-full border-white/5 hover:border-white/10 transition-colors flex flex-col items-start text-left">
              <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center mb-4">
                <feature.icon className="w-5 h-5 text-slate-300 stroke-[1.5px]" />
              </div>
              <h3 className="text-lg font-medium text-white mb-2">{feature.title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{feature.desc}</p>
            </GlassCard>
          </ScrollReveal>
        ))}
      </div>
    </section>
  );
};

const SocialProof = () => {
  return (
    <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 border-t border-white/5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-4 text-center">
        <ScrollReveal delay="0ms">
          <div className="px-4">
            <h4 className="text-white font-semibold text-lg mb-2">Relevance Scored</h4>
            <p className="text-slate-400 text-sm">Every image is scored for relevance by Gemini Vision before it's shown to you.</p>
          </div>
        </ScrollReveal>
        <ScrollReveal delay="150ms">
          <div className="px-4 md:border-x md:border-white/5">
            <h4 className="text-white font-semibold text-lg mb-2">Fresh Generation</h4>
            <p className="text-slate-400 text-sm">No generic chatbot answers — every explanation is generated fresh from your exact syllabus.</p>
          </div>
        </ScrollReveal>
        <ScrollReveal delay="300ms">
          <div className="px-4">
            <h4 className="text-white font-semibold text-lg mb-2">Always Accessible</h4>
            <p className="text-slate-400 text-sm">Free to start, always — no credit card required.</p>
          </div>
        </ScrollReveal>
      </div>
      {/* TODO: replace with real testimonials once available */}
    </section>
  );
};

const FinalCTA = ({ onStart }) => {
  return (
    <section className="w-full relative overflow-hidden py-32 border-t border-white/10 mt-12 bg-slate-900/50">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-brand-900/20 pointer-events-none"></div>
      <div className="max-w-4xl mx-auto px-4 relative z-10 text-center">
        <ScrollReveal direction="up" distance="3rem">
          <h2 className="text-4xl sm:text-5xl font-display font-bold text-white mb-6">Ready to crush your exams?</h2>
          <p className="text-xl text-slate-400 mb-10">Stop skimming generic articles. Start learning the exact topics you need.</p>
          
          <Button size="lg" variant="primary" onClick={onStart} className="group mb-4">
            Start Learning Free
            <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
          </Button>
          <p className="text-sm text-slate-500">No credit card. No sign-up required to start.</p>
        </ScrollReveal>
      </div>
    </section>
  );
};

const Footer = () => (
  <footer className="w-full py-8 border-t border-white/5 bg-base text-center relative z-10">
    <div className="max-w-6xl mx-auto px-4 flex flex-col items-center">
      <div className="flex items-center gap-2 mb-4 opacity-50">
        <GraduationCap className="w-5 h-5 text-white" />
        <span className="font-display font-bold text-lg text-white tracking-tight">TutorX</span>
      </div>
      <p className="text-slate-500 text-sm mb-6">The AI Tutor That Changes Its Voice, Never Its Facts.</p>
      
      <div className="flex gap-6 text-sm text-slate-600">
        <a href="#about" className="hover:text-slate-400 transition-colors">{/* TODO: About */}About</a>
        <a href="#privacy" className="hover:text-slate-400 transition-colors">{/* TODO: Privacy */}Privacy Policy</a>
        <a href="#terms" className="hover:text-slate-400 transition-colors">{/* TODO: Terms */}Terms of Service</a>
      </div>
      
      <div className="mt-8 text-xs text-slate-700">
        &copy; {new Date().getFullYear()} TutorX. All rights reserved.
      </div>
    </div>
  </footer>
);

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
      <div className="relative flex flex-col items-center pt-32 pb-0 overflow-x-hidden w-full">
        <main className="w-full flex flex-col items-center text-center">
          
          {/* HERO SECTION */}
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 w-full flex flex-col items-center">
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
              <a href="#how-it-works">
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
              className={`w-full max-w-3xl mt-16 sm:mt-24 mb-12 transition-all duration-700 ease-out transform ${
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
          </div>
          
          {/* BELOW THE FOLD */}
          <PipelineShowcase />
          <FeatureGrid />
          <SocialProof />
          <FinalCTA onStart={onStart} />
          <Footer />

        </main>
      </div>
    </AuroraBackground>
  );
};

export default LandingPage;
