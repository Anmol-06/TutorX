import React, { useState, useEffect, useRef } from 'react';
import { buildContextBlock, saveProfile } from '../utils/studentProfile';
import TopicContentView from './TopicContentView';
import { Loader2, CheckCircle2, Circle, AlertCircle, LayoutTemplate } from 'lucide-react';
import GlassCard from './ui/GlassCard';
import Button from './ui/Button';

export default function StudyDashboard({ profile, syllabusTree, onEditProfile, onBackToSyllabus }) {
    // Flatten tree into a list of topics for the sidebar
    const allTopics = syllabusTree?.units?.flatMap(u => 
        u.topics?.map(t => ({ ...t, unitTitle: u.unitTitle })) || []
    ) || [];

    const [selectedTopicId, setSelectedTopicId] = useState(allTopics[0]?.topicId || null);
    
    // contentCache: { [topicId]: { sections: [], status: 'generating'|'complete'|'error', progress: {current, total, subtopic} } }
    const [contentCache, setContentCache] = useState({});

    // Persona Re-voicing States
    const [activeStyle, setActiveStyle] = useState(profile?.learningStyle || 'Standard textbook');
    const [revoicedCache, setRevoicedCache] = useState({}); // { [subtopicTitle]: { [style]: revoicedText } }
    const [revoicingStatus, setRevoicingStatus] = useState({}); // { [subtopicTitle]: 'idle' | 'loading' | 'error' }

    // TTS state: track which section title is currently being spoken
    const [speakingSection, setSpeakingSection] = useState(null); // subtopicTitle string or null

    // AbortController ref kept only for the manual Retry button path
    const abortControllerRef = useRef(null);

    // Tracks which generation invocation is "authoritative". Each useEffect mount
    // stamps a unique Symbol here. Every setContentCache call in the stream loop
    // checks this ref — stale/duplicate streams are silently dropped.
    const activeGenerationIdRef = useRef(null);

    // Auto-generate content when a topic is selected, if not already cached
    useEffect(() => {
        if (!selectedTopicId) return;

        const topicStatus = contentCache[selectedTopicId]?.status;
        if (topicStatus === 'complete') {
            return; // Already done — nothing to fetch
        }

        // Each effect invocation (including StrictMode's double-mount) gets its
        // own unique ID and AbortController.
        const generationId = Symbol();
        const controller = new AbortController();

        console.log('[TutorX] useEffect: new generation starting', String(generationId));
        activeGenerationIdRef.current = generationId;
        generateContent(selectedTopicId, controller.signal, generationId);

        return () => {
            // This fires on StrictMode unmount (Mount 1) and on topic switch.
            console.log('[TutorX] useEffect cleanup: aborting', String(generationId));
            controller.abort();
        };
    }, [selectedTopicId]);

    const generateContent = async (topicId, signal, generationId) => {
        const topic = allTopics.find(t => t.topicId === topicId);
        if (!topic) return;

        // Guard 1: If StrictMode's cleanup already aborted this invocation
        // synchronously before JS got here, bail out before touching any state.
        if (signal.aborted) {
            console.log('[TutorX] generateContent: already aborted before fetch — skipping', String(generationId));
            return;
        }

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
                signal: signal
            });

            // Guard 2: Abort may have fired while the HTTP handshake was in-flight,
            // or a newer generation may have already been stamped into the ref.
            // Either way, stop here — no state writes from this point forward.
            if (signal.aborted || activeGenerationIdRef.current !== generationId) {
                console.log('[TutorX] generateContent: aborted/superseded after fetch — stopping', String(generationId));
                return;
            }

            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');

            let buffer = '';

            while (true) {
                // Exit immediately if aborted — don't process any buffered chunks
                // from a stream that has been superseded by a newer mount.
                if (signal.aborted || activeGenerationIdRef.current !== generationId) {
                    console.log('[TutorX] stream loop: aborting mid-read', String(generationId));
                    reader.cancel();
                    break;
                }

                const { done, value } = await reader.read();
                if (done) {
                    if (buffer.trim()) {
                        console.warn('Stream ended with unparsed data in buffer:', buffer);
                    }
                    break;
                }

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n\n');

                // Keep the last incomplete segment in the buffer
                buffer = lines.pop();

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const dataStr = line.replace('data: ', '').trim();
                        if (dataStr === '[DONE]') break;
                        if (dataStr) {
                            try {
                                const data = JSON.parse(dataStr);

                                // Guard 3: Drop every state write from a stale or
                                // aborted generation, regardless of timing.
                                if (activeGenerationIdRef.current !== generationId) break;

                                if (data.type === 'progress') {
                                    setContentCache(prev => ({
                                        ...prev,
                                        [topicId]: { ...prev[topicId], progress: data }
                                    }));
                                } else if (data.type === 'visual_progress') {
                                    setContentCache(prev => ({
                                        ...prev,
                                        [topicId]: { ...prev[topicId], progress: data }
                                    }));
                                } else if (data.type === 'section') {
                                    // Only update the progress label so the UI can show
                                    // "Generating: <subtopicTitle>…" during live streaming.
                                    // Do NOT append to sections[] here — that would duplicate
                                    // content when 'complete' also writes the full array.
                                    setContentCache(prev => ({
                                        ...prev,
                                        [topicId]: {
                                            ...prev[topicId],
                                            progress: { ...prev[topicId]?.progress, subtopic: data.data?.subtopicTitle }
                                        }
                                    }));
                                } else if (data.type === 'complete') {
                                    setContentCache(prev => {
                                        // Idempotency guard: if already complete (e.g. a second
                                        // StrictMode stream also finished), keep existing data.
                                        if (prev[topicId]?.status === 'complete') {
                                            console.log('[TutorX] Ignoring duplicate complete event for', topicId);
                                            return prev;
                                        }
                                        return {
                                            ...prev,
                                            [topicId]: {
                                                status: 'complete',
                                                sections: data.sections || [],
                                                comparison_table: data.comparison_table || null,
                                                progress: null
                                            }
                                        };
                                    });
                                } else if (data.type === 'error') {
                                    setContentCache(prev => ({
                                        ...prev,
                                        [topicId]: { ...prev[topicId], status: 'error', error: data.message }
                                    }));
                                    break;
                                }
                            } catch (e) {
                                console.error('Error parsing JSON chunk:', e);
                            }
                        }
                    }
                }
            }
        } catch (err) {
            if (err.name === 'AbortError') {
                console.log('[TutorX] Fetch aborted (expected in StrictMode)');
            } else {
                console.error(err);
                // Only write the error if this generation is still authoritative
                if (activeGenerationIdRef.current === generationId) {
                    setContentCache(prev => ({
                        ...prev,
                        [topicId]: { ...prev[topicId], status: 'error', error: err.message }
                    }));
                }
            }
        }
    };

    /** Strip Markdown/LaTeX syntax so TTS reads clean prose, not symbols. */
    const stripMarkdownForTTS = (text) => {
        if (!text) return '';
        return text
            // Block math $$...$$
            .replace(/\$\$[\s\S]*?\$\$/g, ' math expression ')
            // Inline math $...$
            .replace(/\$[^$\n]+?\$/g, ' math expression ')
            // Fenced code blocks
            .replace(/```[\s\S]*?```/g, ' code block ')
            // Inline code
            .replace(/`[^`]+`/g, (m) => m.replace(/`/g, ''))
            // Headings (##, ###, etc.)
            .replace(/^#{1,6}\s+/gm, '')
            // Bold **text** or __text__
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/__([^_]+)__/g, '$1')
            // Italic *text* or _text_
            .replace(/\*([^*]+)\*/g, '$1')
            .replace(/_([^_]+)_/g, '$1')
            // Markdown links [label](url)
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            // Blockquotes
            .replace(/^>\s*/gm, '')
            // Horizontal rules
            .replace(/^[-*_]{3,}$/gm, '')
            // Bullet list markers
            .replace(/^[\s]*[-*+]\s+/gm, '')
            // Numbered list markers
            .replace(/^[\s]*\d+\.\s+/gm, '')
            // Collapse excessive whitespace
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    };

    /**
     * handleSpeak(text, sectionTitle)
     * - If already speaking this section: cancel (toggle off).
     * - Otherwise: cancel any current speech, wait for voices if needed, then speak.
     */
    const handleSpeak = (text, sectionTitle) => {
        console.log("[TTS] handleSpeak invoked for section:", sectionTitle);

        // Toggle off if already speaking this section
        if (speakingSection === sectionTitle && window.speechSynthesis.speaking) {
            console.log("[TTS] Section already speaking. Cancelling speech.");
            window.speechSynthesis.cancel();
            setSpeakingSection(null);
            return;
        }

        // Set visual state immediately on click so icon swaps and highlights right away
        setSpeakingSection(sectionTitle);

        console.log("[TTS] Cancelling any ongoing speech.");
        window.speechSynthesis.cancel();
        
        const cleanText = stripMarkdownForTTS(text);
        if (!cleanText) {
            console.log("[TTS] No clean text extracted. Aborting.");
            setSpeakingSection(null);
            return;
        }

        console.log("[TTS] Creating SpeechSynthesisUtterance with text length:", cleanText.length);
        const utterance = new SpeechSynthesisUtterance(cleanText);

        // Apply learning-style voice tuning
        if (activeStyle === 'Strict Academic') {
            utterance.pitch = 0.8; utterance.rate = 0.9;
        } else if (activeStyle === "Gen Z Slang") {
            utterance.rate = 1.1; utterance.pitch = 1.1;
        } else if (activeStyle === "Explain Like I'm 5") {
            utterance.pitch = 1.3; utterance.rate = 0.95;
        }

        utterance.onstart = () => {
            console.log("[TTS] SpeechUtterance event: onstart fired for:", sectionTitle);
            setSpeakingSection(sectionTitle);
        };
        utterance.onend = () => {
            console.log("[TTS] SpeechUtterance event: onend fired for:", sectionTitle);
            setSpeakingSection(null);
        };
        utterance.onerror = (e) => {
            console.error("[TTS] SpeechUtterance event: onerror fired with error:", e.error, e);
            setSpeakingSection(null);
            // Ignore cancelled/interrupted errors which occur naturally when toggling off
            if (e.error && e.error !== 'interrupted' && e.error !== 'cancelled') {
                alert("Text-to-speech voices are not available on this system.");
            }
        };

        const doSpeak = () => {
            const voices = window.speechSynthesis.getVoices();
            console.log("[TTS] Available voices count inside doSpeak:", voices.length);
            if (voices.length > 0) {
                const preferred = voices.find(v => v.lang.startsWith('en') && v.localService)
                    || voices.find(v => v.lang.startsWith('en'))
                    || voices[0];
                utterance.voice = preferred;
                console.log("[TTS] Selected voice:", preferred.name, preferred.lang);
            } else {
                console.warn("[TTS] No voices found. Attempting to speak with browser default voice.");
            }

            console.log("[TTS] Calling window.speechSynthesis.speak()...");
            window.speechSynthesis.speak(utterance);
            console.log("[TTS] window.speechSynthesis.speak() call finished executing.");
        };

        // If voices are already loaded, speak immediately; otherwise wait for the
        // voiceschanged event (Chromium loads voices asynchronously on first call),
        // with a 2-second timeout fallback.
        const voices = window.speechSynthesis.getVoices();
        console.log("[TTS] Initial voices check: count is", voices.length);
        if (voices.length > 0) {
            doSpeak();
        } else {
            console.log("[TTS] Voices list is empty. Registering voiceschanged listener with a 2-second fallback timeout.");
            let resolved = false;

            const timeoutId = setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
                    console.log("[TTS] Timeout (2s) reached without voiceschanged firing. Proceeding to doSpeak anyway.");
                    doSpeak();
                }
            }, 2000);

            const onVoicesChanged = () => {
                if (!resolved) {
                    resolved = true;
                    clearTimeout(timeoutId);
                    window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
                    console.log("[TTS] voiceschanged event received. Proceeding to doSpeak.");
                    doSpeak();
                }
            };

            window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
            // Trigger voice loading (some browsers require calling getVoices() to prompt initialization)
            window.speechSynthesis.getVoices();
        }
    };

    /** Sync activeStyle when profile prop's style changes (e.g. from onboarding edit) */
    useEffect(() => {
        if (profile?.learningStyle) {
            setActiveStyle(profile.learningStyle);
        }
    }, [profile?.learningStyle]);

    /** Fetch re-voiced explanations for any missing sections when active style is non-standard */
    const triggerRevoicing = async (sectionsList, style) => {
        if (style === 'Standard textbook' || !sectionsList) return;

        sectionsList.forEach(async (section) => {
            const title = section.subtopicTitle;
            // Check if already cached in session state or pre-cached in section object from backend
            const isCached = revoicedCache[title]?.[style] || section.revoiced?.[style];
            if (isCached) return;

            // Check if already loading
            if (revoicingStatus[title] === 'loading') return;

            setRevoicingStatus(prev => ({ ...prev, [title]: 'loading' }));

            try {
                const response = await fetch('/api/revoice-section', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        topicId: selectedTopicId,
                        topicTitle: currentTopicObj?.topicTitle || '',
                        subtopicTitle: title,
                        explanation: section.explanation,
                        learningStyle: style,
                        complexityLevel: currentTopicObj?.complexityLevel || 'Foundational'
                    })
                });

                if (!response.ok) throw new Error('Failed to re-voice section');
                const data = await response.json();

                setRevoicedCache(prev => ({
                    ...prev,
                    [title]: {
                        ...(prev[title] || {}),
                        [style]: style === 'Exam-focused'
                            ? { revoiced_explanation: data.revoiced_explanation, exam_callout: data.exam_callout }
                            : data.revoiced_explanation
                    }
                }));
                setRevoicingStatus(prev => ({ ...prev, [title]: 'idle' }));
            } catch (err) {
                console.error(`[REVOICE ERROR] Failed for ${title}:`, err);
                setRevoicingStatus(prev => ({ ...prev, [title]: 'error' }));
            }
        });
    };

    /** Trigger re-voicing whenever the topic sections change/finish generating, or style is switched */
    const currentTopicData = contentCache[selectedTopicId] || { status: 'pending', sections: [] };

    useEffect(() => {
        if (currentTopicData.status === 'complete' && currentTopicData.sections) {
            triggerRevoicing(currentTopicData.sections, activeStyle);
        }
    }, [selectedTopicId, currentTopicData.status, activeStyle, currentTopicData.sections]);

    const handleStyleChange = (newStyle) => {
        console.log("[REVOICE] Switching learning style to:", newStyle);
        setActiveStyle(newStyle);
        // Persist to local storage profile key so it's remembered on next visit
        const stored = localStorage.getItem('tutorx_student_profile');
        if (stored) {
            try {
                const parsed = JSON.parse(stored);
                parsed.learningStyle = newStyle;
                saveProfile(parsed);
            } catch (e) {
                console.error("Failed to persist updated style in profile", e);
            }
        }
    };

    const currentTopicObj = allTopics.find(t => t.topicId === selectedTopicId);

    return (
        <div className="flex flex-col md:flex-row h-[calc(100vh-2rem)] max-w-7xl mx-auto mt-4 gap-6 px-4">
            {/* Sidebar */}
            <GlassCard className="w-full md:w-80 shrink-0 flex flex-col overflow-hidden h-[40vh] md:h-auto">
                <div className="p-4 border-b border-subtle bg-elevated flex justify-between items-center">
                    <h2 className="font-display font-bold text-text-primary flex items-center gap-2">
                        <LayoutTemplate className="w-5 h-5 text-primary-400" strokeWidth={1.5} />
                        Syllabus
                    </h2>
                    <Button 
                        variant="secondary" 
                        onClick={onBackToSyllabus} 
                        className="text-xs px-2 py-1"
                        title="Back to syllabus planner"
                    >
                        Planner
                    </Button>
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-4">
                    {syllabusTree?.units?.map((unit) => (
                        <div key={unit.unitId} className="space-y-1">
                            <div className="text-xs font-mono font-semibold text-text-muted uppercase tracking-wider px-2 mb-2">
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
                                                ? 'bg-primary-500/20 text-text-primary border border-primary-500/30' 
                                                : 'text-text-muted hover:bg-elevated-hover hover:text-text-primary border border-transparent'
                                        }`}
                                    >
                                        <div className="mt-0.5 shrink-0">
                                            {status === 'complete' && <CheckCircle2 className="w-4 h-4 text-success" strokeWidth={1.5} />}
                                            {status === 'generating' && <Loader2 className="w-4 h-4 text-primary-400 animate-spin" strokeWidth={1.5} />}
                                            {status === 'pending' && <Circle className="w-4 h-4 text-text-muted" strokeWidth={1.5} />}
                                            {status === 'error' && <AlertCircle className="w-4 h-4 text-danger" strokeWidth={1.5} />}
                                        </div>
                                        <span className="flex-1 leading-snug">{topic.topicTitle}</span>
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </GlassCard>

            {/* Main Content Area */}
            <GlassCard className="flex-1 flex flex-col overflow-y-auto p-6 sm:p-10 h-[60vh] md:h-auto">
                {currentTopicData.status === 'error' && (
                    <div className="bg-danger/10 border border-danger/30 text-danger-200 p-4 rounded-xl flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 shrink-0 text-danger" strokeWidth={1.5} />
                        <div>
                            <p className="font-semibold text-danger">Generation failed</p>
                            <p className="text-sm text-danger/80">{currentTopicData.error}</p>
                        </div>
                        <Button 
                            onClick={() => {
                                if (abortControllerRef.current) {
                                    abortControllerRef.current.abort();
                                }
                                abortControllerRef.current = new AbortController();
                                generateContent(selectedTopicId, abortControllerRef.current.signal);
                            }}
                            className="ml-auto !bg-danger/20 hover:!bg-danger/40 !text-danger"
                        >
                            Retry
                        </Button>
                    </div>
                )}

                {/* Progressive rendering of completed sections */}
                <TopicContentView 
                    sections={currentTopicData.sections} 
                    topicTitle={currentTopicObj?.topicTitle}
                    onSpeak={handleSpeak}
                    speakingSection={speakingSection}
                    comparisonTable={currentTopicData.comparison_table}
                    activeStyle={activeStyle}
                    onStyleChange={handleStyleChange}
                    revoicedCache={revoicedCache}
                    revoicingStatus={revoicingStatus}
                />

                {/* Loading State for active generation */}
                {currentTopicData.status === 'generating' && (
                    <div className="mt-8 p-6 sm:p-8 rounded-2xl border border-primary-500/30 bg-primary-500/5 flex flex-col items-center justify-center text-center space-y-4">
                        <Loader2 className="w-8 h-8 text-primary-400 animate-spin" strokeWidth={1.5} />
                        <div>
                            <h3 className="text-lg font-display font-medium text-text-primary mb-1">
                                {currentTopicData.progress?.type === 'progress' 
                                    ? `Generating section ${currentTopicData.progress.current} of ${currentTopicData.progress.total}`
                                    : currentTopicData.progress?.type === 'visual_progress'
                                        ? currentTopicData.progress.visualType === 'diagram'
                                            ? 'Generating process diagram...'
                                            : 'Finding reference image...'
                                        : 'Preparing topic generation...'}
                            </h3>
                            {currentTopicData.progress && (
                                <p className="text-primary-300/80 text-sm font-sans">
                                    Focusing on: <strong className="text-primary-300">{currentTopicData.progress.subtopic}</strong>
                                </p>
                            )}
                        </div>
                        {currentTopicData.progress?.type === 'progress' && (
                            <div className="w-64 h-2 bg-elevated border border-subtle rounded-full overflow-hidden">
                                <div 
                                    className="h-full bg-primary-500 transition-all duration-500 ease-out"
                                    style={{ width: `${(currentTopicData.progress.current / currentTopicData.progress.total) * 100}%` }}
                                ></div>
                            </div>
                        )}
                        <p className="text-xs text-text-muted max-w-sm mt-4 font-sans">
                            We are generating a comprehensive, textbook-depth explanation for each subtopic sequentially. This takes a little time to ensure high quality.
                        </p>
                    </div>
                )}
                
                {currentTopicData.status === 'pending' && (
                    <div className="h-full flex items-center justify-center text-text-muted font-sans">
                        Select a topic from the syllabus to begin.
                    </div>
                )}
            </GlassCard>
        </div>
    );
}
