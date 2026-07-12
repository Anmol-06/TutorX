import React, { useState } from 'react';
import { saveProfile } from '../utils/studentProfile';
import { BookOpen, GraduationCap, Brain, Activity } from 'lucide-react';

export default function OnboardingForm({ onComplete }) {
    const [step, setStep] = useState(1);
    const [formData, setFormData] = useState({
        studentId: crypto.randomUUID ? crypto.randomUUID() : 'user_' + Math.floor(Math.random() * 10000000),
        gradeLevel: '',
        subject: '',
        topic: '',
        priorKnowledgeLevel: '',
        strengthWeaknessNotes: '',
        learningStyle: 'Standard textbook',
        language: 'English'
    });

    const [error, setError] = useState('');

    const handleNext = () => {
        if (step === 1 && !formData.gradeLevel) {
            setError('Please select a grade level to continue.');
            return;
        }
        if (step === 2 && (!formData.subject || !formData.topic)) {
            setError('Please enter both subject and topic.');
            return;
        }
        if (step === 3 && !formData.priorKnowledgeLevel) {
            setError('Please select your prior knowledge level.');
            return;
        }
        setError('');
        setStep(s => s + 1);
    };

    const handleBack = () => {
        setError('');
        setStep(s => s - 1);
    };

    const handleSubmit = () => {
        saveProfile(formData);
        onComplete(formData);
    };

    const updateField = (field, value) => {
        setFormData(prev => ({ ...prev, [field]: value }));
        setError('');
    };

    return (
        <div className="max-w-2xl mx-auto glass-panel p-6 sm:p-8 rounded-2xl shadow-xl border border-slate-700/50 mt-12">
            <div className="mb-8">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                        <GraduationCap className="text-brand-400" />
                        Student Intake Profile
                    </h2>
                    <span className="text-slate-400 text-sm font-medium">Step {step} of 4</span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2">
                    <div className="bg-brand-500 h-2 rounded-full transition-all duration-300" style={{ width: `${(step / 4) * 100}%` }}></div>
                </div>
            </div>

            {error && <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 text-red-200 rounded-lg text-sm">{error}</div>}

            {step === 1 && (
                <div className="space-y-6">
                    <h3 className="text-xl font-semibold text-white">What is your current academic level?</h3>
                    <div className="space-y-3">
                        {['Middle School (6th-8th)', 'High School (9th-12th)', 'Undergrad Year 1-2', 'Undergrad Year 3-4', 'Competitive Exam Prep', 'Lifelong Learner'].map(level => (
                            <button
                                key={level}
                                onClick={() => updateField('gradeLevel', level)}
                                className={`w-full text-left p-4 rounded-xl border transition-all ${formData.gradeLevel === level ? 'bg-brand-500/20 border-brand-500 text-white' : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:border-slate-500 hover:bg-slate-700/50'}`}
                            >
                                {level}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {step === 2 && (
                <div className="space-y-6">
                    <h3 className="text-xl font-semibold text-white flex items-center gap-2"><BookOpen className="text-blue-400 w-5 h-5"/> What do you want to learn?</h3>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">Subject</label>
                            <input 
                                type="text" 
                                value={formData.subject}
                                onChange={(e) => updateField('subject', e.target.value)}
                                placeholder="e.g. Physics, History, Computer Science" 
                                className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-300 mb-2">Specific Topic / Syllabus</label>
                            <textarea 
                                value={formData.topic}
                                onChange={(e) => updateField('topic', e.target.value)}
                                placeholder="e.g. Newton's Laws of Motion, or paste syllabus here..." 
                                rows={4}
                                className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                            />
                        </div>
                    </div>
                </div>
            )}

            {step === 3 && (
                <div className="space-y-6">
                    <h3 className="text-xl font-semibold text-white flex items-center gap-2"><Brain className="text-purple-400 w-5 h-5"/> Prior Knowledge</h3>
                    <p className="text-slate-400 text-sm">How familiar are you with this topic already?</p>
                    <div className="grid grid-cols-1 gap-3">
                        {[
                            { val: 'New to this', desc: "I've never studied this before." },
                            { val: 'Know the basics', desc: "I know some vocabulary but need help connecting dots." },
                            { val: 'Comfortable, need depth', desc: "I know it well, looking for advanced nuances." }
                        ].map(chip => (
                            <button
                                key={chip.val}
                                onClick={() => updateField('priorKnowledgeLevel', chip.val)}
                                className={`w-full text-left p-4 rounded-xl border transition-all ${formData.priorKnowledgeLevel === chip.val ? 'bg-purple-500/20 border-purple-500 text-white' : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:border-slate-500 hover:bg-slate-700/50'}`}
                            >
                                <div className="font-semibold">{chip.val}</div>
                                <div className="text-sm opacity-70">{chip.desc}</div>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {step === 4 && (
                <div className="space-y-6">
                    <h3 className="text-xl font-semibold text-white flex items-center gap-2"><Activity className="text-brand-400 w-5 h-5"/> Strengths & Preferences</h3>
                    
                    <div className="space-y-3">
                        <label className="block text-sm font-medium text-slate-300">Self-rated strengths (Optional)</label>
                        <select 
                            value={formData.strengthWeaknessNotes} 
                            onChange={(e) => updateField('strengthWeaknessNotes', e.target.value)}
                            className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        >
                            <option value="">Select a preset...</option>
                            <option value="Weak in calculations, okay with concepts">Weak in calculations, okay with concepts</option>
                            <option value="Struggle with memorization, good at logic">Struggle with memorization, good at logic</option>
                            <option value="Need visual examples to understand text">Need visual examples to understand text</option>
                            <option value="I want rapid-fire facts">I want rapid-fire facts</option>
                        </select>
                        <input 
                            type="text"
                            placeholder="Or type custom elaboration..."
                            value={formData.strengthWeaknessNotes}
                            onChange={(e) => updateField('strengthWeaknessNotes', e.target.value)}
                            className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-white mt-2 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        />
                    </div>

                    <div className="space-y-3">
                        <label className="block text-sm font-medium text-slate-300">Default Learning Style</label>
                        <div className="grid grid-cols-2 gap-3">
                            {['Gen Z Slang', 'Explain Like I\'m 5', 'Standard textbook', 'Exam-focused'].map(style => (
                                <button
                                    key={style}
                                    onClick={() => updateField('learningStyle', style)}
                                    className={`p-3 text-sm rounded-xl border transition-all ${formData.learningStyle === style ? 'bg-brand-500/20 border-brand-500 text-white' : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:border-slate-500'}`}
                                >
                                    {style}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-3">
                        <label className="block text-sm font-medium text-slate-300">Language Preference</label>
                        <select 
                            value={formData.language} 
                            onChange={(e) => updateField('language', e.target.value)}
                            className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                        >
                            <option value="English">English</option>
                            <option value="Spanish">Spanish</option>
                            <option value="French">French</option>
                            <option value="German">German</option>
                            <option value="Hindi">Hindi</option>
                        </select>
                    </div>
                </div>
            )}

            <div className="mt-8 flex justify-between pt-4 border-t border-slate-700/50">
                <button 
                    onClick={handleBack} 
                    disabled={step === 1}
                    className="px-6 py-2 rounded-lg text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
                >
                    Back
                </button>
                
                {step < 4 ? (
                    <button 
                        onClick={handleNext}
                        className="px-6 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-medium transition-colors shadow-lg shadow-brand-500/20"
                    >
                        Next Step
                    </button>
                ) : (
                    <button 
                        onClick={handleSubmit}
                        className="px-6 py-2 rounded-lg bg-green-600 hover:bg-green-500 text-white font-medium transition-colors shadow-lg shadow-green-500/20"
                    >
                        Complete Setup
                    </button>
                )}
            </div>
        </div>
    );
}
