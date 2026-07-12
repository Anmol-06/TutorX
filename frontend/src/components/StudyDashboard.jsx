import React, { useState, useEffect, useRef } from 'react';
import { buildContextBlock } from '../utils/studentProfile';
import TopicContentView from './TopicContentView';
import { Loader2, CheckCircle2, Circle, AlertCircle, ArrowLeft, LayoutTemplate } from 'lucide-react';

export default function StudyDashboard({ profile, syllabusTree, onEditProfile, onBackToSyllabus }) {
    // Flatten tree into a list of topics for the sidebar
    const allTopics = syllabusTree.units.flatMap(u => 
        u.topics.map(t => ({ ...t, unitTitle: u.unitTitle }))
    );

    const [selectedTopicId, setSelectedTopicId] = useState(allTopics[0]?.topicId || null);
    
    // contentCache: { [topicId]: { sections: [], status: 'generating'|'complete'|'error', progress: {current, total, subtopic} } }
    const [contentCache, setContentCache] = useState({});
    
    // AbortController for cancelling in-flight generations when switching topics rapidly
    const abortControllerRef = useRef(null);

    // Auto-generate content when a topic is selected, if not already cached
    useEffect(() => {
        if (!selectedTopicId) return;

        const topicStatus = contentCache[selectedTopicId]?.status;
        if (topicStatus === 'complete' || topicStatus === 'generating') {
            return; // Already generating or done
        }

        generateContent(selectedTopicId);
    }, [selectedTopicId]);


    const generateContent = async (topicId) => {
        const topic = allTopics.find(t => t.topicId === topicId);
        if (!topic) return;

        // Cancel previous request if any
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        abortControllerRef.current = new AbortController();

        setContentCache(prev => ({
            ...prev,
            [topicId]: { status: 'generating', sections: [], progress: null }
        }));

        try {
            const contextBlock = buildContextBlock(profile);
            
            const response = await fetch('/api/generate-topic-content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    topicId: topic.topicId,
                    topicTitle: topic.topicTitle,
                    subtopics: topic.subtopics,
                    complexityLevel: topic.complexityLevel,
                    needsDiagram: topic.needsDiagram,
                    needsEquations: topic.needsEquations,
                    context_block: contextBlock,
                    unitTitle: topic.unitTitle
                }),
                signal: abortControllerRef.current.signal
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
                                
                                if (data.type === 'progress') {
                                    setContentCache(prev => ({
                                        ...prev,
                                        [topicId]: { ...prev[topicId], progress: data }
                                    }));
                                } else if (data.type === 'section') {
                                    setContentCache(prev => ({
                                        ...prev,
                                        [topicId]: { 
                                            ...prev[topicId], 
                                            sections: [...(prev[topicId].sections || []), data.data] 
                                        }
                                    }));
                                } else if (data.type === 'complete') {
                                    setContentCache(prev => ({
                                        ...prev,
                                        [topicId]: { 
                                            status: 'complete', 
                                            sections: data.sections,
                                            progress: null 
                                        }
                                    }));
                                } else if (data.type === 'error') {
                                    throw new Error(data.message);
                                }
                            } catch (e) {
                                console.error("Error parsing JSON chunk:", e);
                            }
                        }
                    }
                }
            }
        } catch (err) {
            if (err.name === 'AbortError') {
                console.log('Fetch aborted');
            } else {
                console.error(err);
                setContentCache(prev => ({
                    ...prev,
                    [topicId]: { ...prev[topicId], status: 'error', error: err.message }
                }));
            }
        }
    };

    const handleSpeak = (text) => {
        window.speechSynthesis.cancel();
        const cleanText = text.replace(/[*#]/g, '');
        const utterance = new SpeechSynthesisUtterance(cleanText);
        
        if (profile.learningStyle === "Strict Academic") {
            utterance.pitch = 0.8; utterance.rate = 0.9;
        } else if (profile.learningStyle === "Gen Z Slang") {
            utterance.rate = 1.1; utterance.pitch = 1.1;
        } else if (profile.learningStyle === "Explain Like I'm 5") {
            utterance.pitch = 1.3; utterance.rate = 0.95;
        }

        window.speechSynthesis.speak(utterance);
    };

    const currentTopicData = contentCache[selectedTopicId] || { status: 'pending', sections: [] };
    const currentTopicObj = allTopics.find(t => t.topicId === selectedTopicId);

    return (
        <div className="flex h-[calc(100vh-2rem)] max-w-7xl mx-auto mt-4 gap-6">
            {/* Sidebar */}
            <div className="w-80 shrink-0 flex flex-col glass-panel rounded-2xl border border-slate-700/50 overflow-hidden">
                <div className="p-4 border-b border-slate-700/50 bg-slate-800/30 flex justify-between items-center">
                    <h2 className="font-bold text-white flex items-center gap-2">
                        <LayoutTemplate className="w-5 h-5 text-brand-400" />
                        Syllabus
                    </h2>
                    <button onClick={onBackToSyllabus} className="text-xs px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded transition-colors" title="Back to syllabus planner">
                        Planner
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-4">
                    {syllabusTree.units.map((unit) => (
                        <div key={unit.unitId} className="space-y-1">
                            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-2 mb-2">
                                {unit.unitTitle}
                            </div>
                            {unit.topics.map(topic => {
                                const isSelected = selectedTopicId === topic.topicId;
                                const status = contentCache[topic.topicId]?.status || 'pending';
                                
                                return (
                                    <button
                                        key={topic.topicId}
                                        onClick={() => setSelectedTopicId(topic.topicId)}
                                        className={`w-full text-left px-3 py-2.5 rounded-xl text-sm flex items-start gap-3 transition-colors ${
                                            isSelected 
                                                ? 'bg-brand-500/20 text-white border border-brand-500/30' 
                                                : 'text-slate-400 hover:bg-slate-800/50 border border-transparent hover:text-slate-200'
                                        }`}
                                    >
                                        <div className="mt-0.5 shrink-0">
                                            {status === 'complete' && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                                            {status === 'generating' && <Loader2 className="w-4 h-4 text-brand-400 animate-spin" />}
                                            {status === 'pending' && <Circle className="w-4 h-4 text-slate-600" />}
                                            {status === 'error' && <AlertCircle className="w-4 h-4 text-red-500" />}
                                        </div>
                                        <span className="flex-1 leading-snug">{topic.topicTitle}</span>
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 overflow-y-auto glass-panel rounded-2xl border border-slate-700/50 p-6 sm:p-10">
                {currentTopicData.status === 'error' && (
                    <div className="bg-red-500/20 border border-red-500/50 text-red-200 p-4 rounded-xl flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <div>
                            <p className="font-semibold">Generation failed</p>
                            <p className="text-sm opacity-80">{currentTopicData.error}</p>
                        </div>
                        <button 
                            onClick={() => generateContent(selectedTopicId)}
                            className="ml-auto px-4 py-1.5 bg-red-500/20 hover:bg-red-500/40 rounded-lg text-sm transition-colors"
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* Progressive rendering of completed sections */}
                <TopicContentView 
                    sections={currentTopicData.sections} 
                    topicTitle={currentTopicObj?.topicTitle}
                    onSpeak={handleSpeak}
                />

                {/* Loading State for active generation */}
                {currentTopicData.status === 'generating' && (
                    <div className="mt-8 p-6 sm:p-8 rounded-2xl border border-brand-500/30 bg-brand-500/5 flex flex-col items-center justify-center text-center space-y-4">
                        <Loader2 className="w-8 h-8 text-brand-400 animate-spin" />
                        <div>
                            <h3 className="text-lg font-medium text-white mb-1">
                                {currentTopicData.progress 
                                    ? `Generating section ${currentTopicData.progress.current} of ${currentTopicData.progress.total}`
                                    : 'Preparing topic generation...'}
                            </h3>
                            {currentTopicData.progress && (
                                <p className="text-brand-300/80 text-sm">
                                    Focusing on: <strong className="text-brand-300">{currentTopicData.progress.subtopic}</strong>
                                </p>
                            )}
                        </div>
                        {currentTopicData.progress && (
                            <div className="w-64 h-2 bg-slate-800 rounded-full overflow-hidden">
                                <div 
                                    className="h-full bg-brand-500 transition-all duration-500 ease-out"
                                    style={{ width: `${(currentTopicData.progress.current / currentTopicData.progress.total) * 100}%` }}
                                ></div>
                            </div>
                        )}
                        <p className="text-xs text-slate-500 max-w-sm mt-4">
                            We are generating a comprehensive, textbook-depth explanation for each subtopic sequentially. This takes a little time to ensure high quality.
                        </p>
                    </div>
                )}
                
                {currentTopicData.status === 'pending' && (
                    <div className="h-full flex items-center justify-center text-slate-500">
                        Select a topic from the syllabus to begin.
                    </div>
                )}
            </div>
        </div>
    );
}
