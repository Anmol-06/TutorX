import React, { useState } from 'react';
import { buildContextBlock } from '../utils/studentProfile';
import { ClipboardPaste, FileText, Loader2, Sparkles } from 'lucide-react';

/**
 * SyllabusInput — Shown after onboarding, before the study interface.
 * Lets the student either use their single topic from onboarding or
 * paste a full multi-unit syllabus for decomposition.
 *
 * Props:
 *  - profile: the student profile object
 *  - onDecomposed(tree): callback when the LLM returns a valid tree
 */
export default function SyllabusInput({ profile, onDecomposed }) {
    const [mode, setMode] = useState('single'); // 'single' | 'full'
    const [syllabusText, setSyllabusText] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const handleDecompose = async () => {
        setLoading(true);
        setError(null);

        const rawText =
            mode === 'single'
                ? `${profile.subject}: ${profile.topic}`
                : syllabusText.trim();

        if (!rawText) {
            setError('Please enter or paste syllabus content.');
            setLoading(false);
            return;
        }

        try {
            const contextBlock = buildContextBlock(profile);
            const response = await fetch('/api/decompose-syllabus', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    raw_text: rawText,
                    context_block: contextBlock,
                }),
            });

            if (!response.ok) {
                const detail = await response.json().catch(() => ({}));
                throw new Error(detail.detail || `Server error ${response.status}`);
            }

            const tree = await response.json();
            onDecomposed(tree);
        } catch (err) {
            console.error(err);
            setError(err.message || 'Decomposition failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-2xl mx-auto mt-12 space-y-6">
            <div className="glass-panel p-6 sm:p-8 rounded-2xl shadow-xl border border-slate-700/50">
                <h2 className="text-2xl font-bold text-white flex items-center gap-3 mb-2">
                    <Sparkles className="text-brand-400" />
                    Syllabus Planner
                </h2>
                <p className="text-slate-400 text-sm mb-6">
                    Before we generate any content, let's map out exactly what you need to learn.
                    The AI will break your input into a structured topic tree.
                </p>

                {/* Mode Toggle */}
                <div className="flex gap-3 mb-6">
                    <button
                        onClick={() => setMode('single')}
                        className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border text-sm font-medium transition-all ${
                            mode === 'single'
                                ? 'bg-brand-500/20 border-brand-500 text-white'
                                : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-500'
                        }`}
                    >
                        <FileText className="w-4 h-4" />
                        Single Topic
                    </button>
                    <button
                        onClick={() => setMode('full')}
                        className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border text-sm font-medium transition-all ${
                            mode === 'full'
                                ? 'bg-brand-500/20 border-brand-500 text-white'
                                : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-500'
                        }`}
                    >
                        <ClipboardPaste className="w-4 h-4" />
                        Full Syllabus
                    </button>
                </div>

                {/* Content Area */}
                {mode === 'single' ? (
                    <div className="p-4 bg-slate-800/50 border border-slate-700 rounded-xl text-slate-200">
                        <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Topic from your profile</p>
                        <p className="font-medium">{profile.subject} — {profile.topic}</p>
                    </div>
                ) : (
                    <textarea
                        value={syllabusText}
                        onChange={(e) => setSyllabusText(e.target.value)}
                        placeholder={
                            'Paste your syllabus here — it can be messy!\n\n' +
                            'Example:\n' +
                            'Unit 1: Mechanics\n' +
                            '  - Newton\'s Laws\n' +
                            '  - Work, Energy, Power\n' +
                            'Unit 2: Thermodynamics\n' +
                            '  - Laws of Thermodynamics\n' +
                            '  - Heat Transfer'
                        }
                        rows={10}
                        className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-600 focus:ring-2 focus:ring-brand-500 focus:outline-none font-mono text-sm leading-relaxed"
                    />
                )}

                {error && (
                    <div className="mt-4 p-3 bg-red-500/20 border border-red-500/50 text-red-200 rounded-lg text-sm">
                        {error}
                    </div>
                )}

                <button
                    onClick={handleDecompose}
                    disabled={loading}
                    className="w-full mt-6 py-4 rounded-xl bg-gradient-to-r from-brand-600 to-blue-600 hover:from-brand-500 hover:to-blue-500 text-white font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
                >
                    {loading ? (
                        <>
                            <Loader2 className="animate-spin" />
                            Decomposing syllabus…
                        </>
                    ) : (
                        'Decompose into Topic Tree'
                    )}
                </button>
            </div>
        </div>
    );
}
