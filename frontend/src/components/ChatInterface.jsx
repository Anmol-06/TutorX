import React, { useState, useRef, useEffect } from 'react';
import { buildContextBlock } from '../utils/studentProfile';
import { Volume2, VolumeX, Send, Loader2 } from 'lucide-react';

function escapeHtml(text) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function parseMarkdown(text) {
    // Sanitize first to prevent XSS from raw LLM output
    let html = escapeHtml(text);
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
    html = html.replace(/^### (.*$)/gim, '<h3 class="text-xl font-bold mt-4 mb-2">$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2 class="text-2xl font-bold mt-5 mb-3">$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1 class="text-3xl font-bold mt-6 mb-4">$1</h1>');
    return html;
}

export default function ChatInterface({ profile, syllabusTree, onEditProfile, onBackToSyllabus }) {
    const [explanation, setExplanation] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const [isSpeaking, setIsSpeaking] = useState(false);
    
    // Quiz State
    const [quiz, setQuiz] = useState(null);
    const [quizLoading, setQuizLoading] = useState(false);
    const [userAnswers, setUserAnswers] = useState([]);
    
    const explanationRef = useRef('');

    const generateExplanation = async () => {
        setIsLoading(true);
        setError(null);
        setExplanation('');
        explanationRef.current = '';
        setQuiz(null);
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        
        try {
            const contextBlock = buildContextBlock(profile);
            
            const response = await fetch('/api/explain', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    topic: profile.topic, 
                    vibe: profile.learningStyle,
                    context_block: contextBlock
                })
            });

            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n\n');
                
                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const dataStr = line.replace('data: ', '').trim();
                        if (dataStr === '[DONE]') break;
                        if (dataStr) {
                            try {
                                const data = JSON.parse(dataStr);
                                if (data.error) {
                                    setError(data.error);
                                } else if (data.text) {
                                    explanationRef.current += data.text;
                                    setExplanation(explanationRef.current);
                                }
                            } catch (e) {
                                console.error("Error parsing JSON chunk:", e);
                            }
                        }
                    }
                }
            }
            
            // Trigger Quiz
            generateQuiz(explanationRef.current, contextBlock);

        } catch (err) {
            console.error(err);
            setError("Failed to generate explanation. Check backend server.");
        } finally {
            setIsLoading(false);
        }
    };

    const generateQuiz = async (expText, contextBlock) => {
        setQuizLoading(true);
        try {
            const response = await fetch('/api/quiz', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ explanation: expText, context_block: contextBlock })
            });

            if (!response.ok) throw new Error("Failed to fetch quiz");
            const data = await response.json();
            setQuiz(data.questions);
            setUserAnswers(new Array(data.questions.length).fill(null));
        } catch (e) {
            console.error(e);
        } finally {
            setQuizLoading(false);
        }
    };

    const handleSpeak = () => {
        if (!explanationRef.current) return;
        if (window.speechSynthesis.speaking) {
            if (isSpeaking) {
                window.speechSynthesis.pause();
                setIsSpeaking(false);
            } else {
                window.speechSynthesis.resume();
                setIsSpeaking(true);
            }
        } else {
            const cleanText = explanationRef.current.replace(/[*#]/g, '');
            const utterance = new SpeechSynthesisUtterance(cleanText);
            
            if (profile.learningStyle === "Strict Academic") {
                utterance.pitch = 0.8; utterance.rate = 0.9;
            } else if (profile.learningStyle === "Gen Z Slang") {
                utterance.rate = 1.1; utterance.pitch = 1.1;
            } else if (profile.learningStyle === "Explain Like I'm 5") {
                utterance.pitch = 1.3; utterance.rate = 0.95;
            }

            utterance.onend = () => setIsSpeaking(false);
            window.speechSynthesis.speak(utterance);
            setIsSpeaking(true);
        }
    };

    const handleAnswer = (qIndex, oIndex) => {
        if (userAnswers[qIndex] !== null) return;
        const newAnswers = [...userAnswers];
        newAnswers[qIndex] = oIndex;
        setUserAnswers(newAnswers);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8 mt-8">
            <header className="flex justify-between items-end">
                <div>
                    <h1 className="text-4xl font-bold text-white bg-clip-text text-transparent bg-gradient-to-r from-brand-400 to-blue-500">TutorX Studio</h1>
                    <p className="text-slate-400 mt-2">Ready to master: <strong className="text-slate-200">{profile.topic}</strong> ({profile.subject})</p>
                </div>
                <div className="flex gap-2">
                    {onBackToSyllabus && (
                        <button onClick={onBackToSyllabus} className="text-sm px-4 py-2 bg-slate-800 hover:bg-slate-700 text-blue-400 rounded-lg border border-slate-700 transition-colors">
                            Syllabus Map
                        </button>
                    )}
                    <button onClick={onEditProfile} className="text-sm px-4 py-2 bg-slate-800 hover:bg-slate-700 text-brand-400 rounded-lg border border-slate-700 transition-colors">
                        Edit Profile & Style
                    </button>
                </div>
            </header>

            <button 
                onClick={generateExplanation}
                disabled={isLoading}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-brand-600 to-blue-600 hover:from-brand-500 hover:to-blue-500 text-white font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
                {isLoading ? <Loader2 className="animate-spin" /> : <Send />}
                <span>{explanation ? 'Regenerate' : 'Generate Lesson'}</span>
            </button>

            {error && <div className="p-4 bg-red-500/20 text-red-200 rounded-lg">{error}</div>}

            {explanation && (
                <section className="glass-panel p-6 sm:p-8 rounded-2xl border border-slate-700/50">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                            {isLoading && <div className="w-2 h-2 rounded-full bg-brand-500 animate-pulse"></div>}
                            Your Custom Explanation
                        </h2>
                        {!isLoading && (
                            <button onClick={handleSpeak} className={`p-2 rounded-lg transition-colors ${isSpeaking ? 'text-brand-400 bg-brand-400/10' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}>
                                {isSpeaking ? <Volume2 /> : <VolumeX />}
                            </button>
                        )}
                    </div>
                    <div className="prose prose-invert prose-brand max-w-none text-slate-300 leading-relaxed whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: parseMarkdown(explanation) }}></div>
                </section>
            )}

            {quizLoading && (
                <div className="text-center p-8 text-brand-400 animate-pulse font-medium glass-panel rounded-2xl border border-slate-700/50">
                    Generating personalized knowledge check...
                </div>
            )}

            {quiz && (
                <section className="glass-panel p-6 sm:p-8 rounded-2xl border border-slate-700/50">
                    <h2 className="text-xl font-semibold text-white mb-6">Knowledge Check</h2>
                    <div className="space-y-8">
                        {quiz.map((q, i) => (
                            <div key={i} className="space-y-3">
                                <h3 className="text-lg font-medium text-white">{i + 1}. {q.question}</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {q.options.map((opt, oIdx) => {
                                        const isAnswered = userAnswers[i] !== null;
                                        const isSelected = userAnswers[i] === oIdx;
                                        const isCorrect = q.correct_answer_index === oIdx;
                                        
                                        let btnClass = "text-left p-4 rounded-xl border transition-all ";
                                        if (!isAnswered) {
                                            btnClass += "bg-slate-800/50 border-slate-700 hover:bg-slate-700/80 hover:border-slate-500";
                                        } else {
                                            if (isCorrect) {
                                                btnClass += "bg-green-500/20 border-green-500 text-green-100";
                                            } else if (isSelected && !isCorrect) {
                                                btnClass += "bg-red-500/20 border-red-500 text-red-100";
                                            } else {
                                                btnClass += "bg-slate-800/50 border-slate-700 opacity-50";
                                            }
                                        }

                                        return (
                                            <button 
                                                key={oIdx} 
                                                disabled={isAnswered}
                                                onClick={() => handleAnswer(i, oIdx)}
                                                className={btnClass}
                                            >
                                                {opt}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
