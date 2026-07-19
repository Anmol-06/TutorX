import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import katex from 'katex';
import mermaid from 'mermaid';
import 'katex/dist/katex.min.css';
import { BookOpen, Key, Sigma, Volume2, VolumeX, Image as ImageIcon, GitFork, Lightbulb, HelpCircle, ChevronDown, ChevronUp, CheckCircle, XCircle, RefreshCw, Target } from 'lucide-react';
import GlassCard from './ui/GlassCard';
import Button from './ui/Button';

/**
 * Fixes literal two-character "\n" sequences that sometimes survive JSON
 * serialization into real newline characters so that ReactMarkdown/remark
 * sees them as actual paragraph breaks.
 *
 * SCOPE: applied ONLY to the explanation string — never to formula_latex.
 * Uses split/join instead of a regex so no other backslash sequences are
 * accidentally interpreted.
 */
function normalizeExplanationText(text) {
    if (!text) return '';
    return text.split('\\n').join('\n');
}

function SubtopicQuiz({ quiz, subtopicTitle }) {
    const [isOpen, setIsOpen] = React.useState(false);
    const [selectedAnswers, setSelectedAnswers] = React.useState({}); // index -> option_index

    if (!quiz || !quiz.quiz_applicable || !quiz.questions || quiz.questions.length === 0) {
        return null;
    }

    const questions = quiz.questions;
    const answeredCount = Object.keys(selectedAnswers).length;
    const totalQuestions = questions.length;
    
    // Calculate score
    let score = 0;
    questions.forEach((q, idx) => {
        if (selectedAnswers[idx] === q.correct_index) {
            score++;
        }
    });

    const isAllAttempted = answeredCount === totalQuestions;

    const handleSelectOption = (qIdx, optIdx) => {
        if (selectedAnswers[qIdx] !== undefined) return;
        setSelectedAnswers(prev => ({
            ...prev,
            [qIdx]: optIdx
        }));
    };

    const handleReset = () => {
        setSelectedAnswers({});
    };

    return (
        <div className="mt-8 bg-slate-900/40 border border-slate-700/50 rounded-xl overflow-hidden shadow-lg backdrop-blur-md">
            {/* Header Accordion */}
            <button 
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex items-center justify-between px-5 py-4 bg-slate-800/40 hover:bg-slate-800/70 transition-colors text-left"
            >
                <div className="flex items-center gap-3">
                    <HelpCircle className="w-5 h-5 text-indigo-400" />
                    <div>
                        <span className="font-semibold text-slate-200">Knowledge Check</span>
                        <p className="text-xs text-slate-400 mt-0.5 font-sans">Test your understanding of {subtopicTitle}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {answeredCount > 0 && (
                        <span className={`text-xs px-2.5 py-1 rounded-full font-semibold border ${
                            isAllAttempted 
                                ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300' 
                                : 'bg-slate-850 border-slate-750 text-slate-400'
                        }`}>
                            Score: {score}/{totalQuestions}
                        </span>
                    )}
                    {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </div>
            </button>

            {/* Collapsible Content */}
            {isOpen && (
                <div className="p-6 border-t border-slate-850 space-y-8 bg-slate-950/20">
                    {questions.map((q, qIdx) => {
                        const selectedOpt = selectedAnswers[qIdx];
                        const isAnswered = selectedOpt !== undefined;

                        return (
                            <div key={qIdx} className="space-y-4 pb-6 border-b border-slate-850 last:border-b-0 last:pb-0">
                                <div className="flex gap-2">
                                    <span className="text-indigo-400 font-mono text-sm mt-0.5">{qIdx + 1}.</span>
                                    <h4 className="text-sm font-semibold text-slate-200 leading-relaxed font-sans">{q.question}</h4>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-5">
                                    {q.options.map((option, optIdx) => {
                                        const isSelected = selectedOpt === optIdx;
                                        const isCorrect = q.correct_index === optIdx;
                                        
                                        let btnStyle = "border-slate-800 bg-slate-900/30 text-slate-350 hover:bg-slate-800/40 hover:border-slate-700";
                                        let badgeIcon = null;

                                        if (isAnswered) {
                                            if (isSelected) {
                                                if (isCorrect) {
                                                    btnStyle = "border-emerald-500/50 bg-emerald-500/10 text-emerald-250 font-semibold";
                                                    badgeIcon = <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />;
                                                } else {
                                                    btnStyle = "border-rose-500/50 bg-rose-500/10 text-rose-250 font-semibold";
                                                    badgeIcon = <XCircle className="w-4 h-4 text-rose-400 shrink-0" />;
                                                }
                                            } else if (isCorrect) {
                                                btnStyle = "border-emerald-500/30 bg-emerald-500/5 text-emerald-350/80 font-semibold";
                                                badgeIcon = <CheckCircle className="w-4 h-4 text-emerald-400/60 shrink-0" />;
                                            } else {
                                                btnStyle = "border-slate-850 bg-slate-950/20 text-slate-600 pointer-events-none";
                                            }
                                        }

                                        return (
                                            <button
                                                key={optIdx}
                                                disabled={isAnswered}
                                                onClick={() => handleSelectOption(qIdx, optIdx)}
                                                className={`flex items-center justify-between p-3 text-xs border rounded-xl transition-all duration-200 font-sans ${btnStyle}`}
                                            >
                                                <span className="flex items-start gap-1.5">
                                                    <span className="font-mono font-semibold text-indigo-400 shrink-0">{String.fromCharCode(65 + optIdx)}.</span>
                                                    <span>{option}</span>
                                                </span>
                                                {badgeIcon}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Explanation Panel */}
                                {isAnswered && (
                                    <div className={`mt-3 p-4 rounded-xl border pl-5 ${
                                        selectedOpt === q.correct_index
                                            ? 'bg-emerald-500/5 border-emerald-500/20 text-slate-300'
                                            : 'bg-rose-500/5 border-rose-500/20 text-slate-300'
                                    }`}>
                                        <div className="flex items-center gap-2 mb-1.5">
                                            <span className={`text-xs font-bold uppercase tracking-wider font-sans ${
                                                selectedOpt === q.correct_index ? 'text-emerald-400' : 'text-rose-400'
                                            }`}>
                                                {selectedOpt === q.correct_index ? 'Correct!' : 'Incorrect'}
                                            </span>
                                        </div>
                                        <p className="text-xs leading-relaxed text-slate-350 font-sans">{q.explanation}</p>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Reset button */}
                    {answeredCount > 0 && (
                        <div className="flex justify-end pt-2">
                            <button
                                onClick={handleReset}
                                className="flex items-center gap-2 text-xs font-semibold px-4 py-2 border border-slate-700 bg-slate-800/50 hover:bg-slate-700/60 text-slate-300 rounded-xl transition-all font-sans"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Reset / Retry Quiz</span>
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * MermaidDiagram — renders a Mermaid string into an SVG inline.
 */
function MermaidDiagram({ code }) {
    const containerRef = React.useRef(null);
    const [svg, setSvg] = React.useState('');
    const [error, setError] = React.useState(false);

    React.useEffect(() => {
        if (!code) return;
        mermaid.initialize({
            startOnLoad: false,
            theme: 'dark',
            securityLevel: 'loose',
        });
        
        const renderDiagram = async () => {
            try {
                // Ensure unique ID for mermaid parser
                const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;
                const { svg } = await mermaid.render(id, code);
                setSvg(svg);
                setError(false);
            } catch (e) {
                console.error("Mermaid parsing failed", e);
                setError(true);
            }
        };
        renderDiagram();
    }, [code]);

    if (error) {
        return <div className="text-sm text-slate-500 py-4 italic">Unable to render process diagram.</div>;
    }

    return (
        <div 
            ref={containerRef}
            className="w-full flex justify-center py-4 overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: svg }}
        />
    );
}

/**
 * SafeEquation — renders a standalone display-mode LaTeX formula.
 * Receives formula_latex RAW: zero character-level preprocessing.
 * All backslashes (\text, \rightarrow, \xrightarrow, etc.) arrive intact.
 * Only strips outer math-mode delimiters the LLM may have wrapped by mistake.
 */
function SafeEquation({ formula }) {
    let raw = (formula || '').trim();

    // Strip outer delimiters with startsWith/endsWith — NOT regex — so we
    // never touch anything inside the formula string.
    if (raw.startsWith('$$') && raw.endsWith('$$')) {
        raw = raw.slice(2, -2).trim();
    } else if (raw.startsWith('$') && raw.endsWith('$')) {
        raw = raw.slice(1, -1).trim();
    } else if (raw.startsWith('\\(') && raw.endsWith('\\)')) {
        raw = raw.slice(2, -2).trim();
    } else if (raw.startsWith('\\[') && raw.endsWith('\\]')) {
        raw = raw.slice(2, -2).trim();
    }

    try {
        const html = katex.renderToString(raw, {
            throwOnError: false,
            displayMode: true,
            strict: false,
        });
        return <div dangerouslySetInnerHTML={{ __html: html }} />;
    } catch (e) {
        // Graceful fallback: show raw formula as plain text, never garbled output
        return (
            <div className="text-slate-400 font-mono text-sm py-2 break-all">
                {raw}
            </div>
        );
    }
}

const ShimmerLoader = () => (
    <div className="space-y-3 animate-pulse py-2">
        <div className="h-4 bg-slate-800 rounded w-full"></div>
        <div className="h-4 bg-slate-800 rounded w-11/12"></div>
        <div className="h-4 bg-slate-800 rounded w-4/5"></div>
        <div className="h-4 bg-slate-800 rounded w-full"></div>
        <div className="h-4 bg-slate-800 rounded w-5/6"></div>
    </div>
);

export default function TopicContentView({ 
    sections, 
    topicTitle, 
    onSpeak, 
    speakingSection, 
    comparisonTable,
    activeStyle = 'Standard textbook',
    onStyleChange,
    revoicedCache = {},
    revoicingStatus = {}
}) {
    if (!sections || sections.length === 0) return null;

    return (
        <div className="space-y-12">
            <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-6 mb-8">
                <div>
                    <h1 className="text-3xl font-bold text-white mb-2">{topicTitle}</h1>
                    <div className="h-1 w-20 bg-brand-500 rounded-full"></div>
                </div>
                
                {onStyleChange && (
                    <div className="flex items-center gap-1.5 bg-elevated p-1.5 rounded-xl border border-subtle shrink-0">
                        {[
                            { id: 'Standard textbook', label: 'Standard' },
                            { id: 'Gen Z Slang', label: 'Gen Z' },
                            { id: "Explain Like I'm 5", label: 'ELI5' },
                            { id: 'Exam-focused', label: 'Exam' }
                        ].map(style => (
                            <button
                                key={style.id}
                                onClick={() => onStyleChange(style.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 border ${
                                    activeStyle === style.id
                                        ? 'bg-subtle text-text-primary shadow-sm border-subtle'
                                        : 'text-text-muted hover:text-text-primary hover:bg-subtle/50 border-transparent'
                                }`}
                            >
                                {style.label}
                            </button>
                        ))}
                    </div>
                )}
            </header>

            {sections.map((section, idx) => {
                const isActiveRevoicing = revoicingStatus[section.subtopicTitle] === 'loading';
                const cachedOrOriginalVal = activeStyle === 'Standard textbook'
                    ? section.explanation
                    : (revoicedCache[section.subtopicTitle]?.[activeStyle] ||
                       section.revoiced?.[activeStyle] ||
                       section.explanation);

                let activeExplanation = '';
                let activeExamCallout = null;

                if (typeof cachedOrOriginalVal === 'object' && cachedOrOriginalVal !== null) {
                    activeExplanation = cachedOrOriginalVal.revoiced_explanation || '';
                    activeExamCallout = cachedOrOriginalVal.exam_callout || null;
                } else {
                    activeExplanation = cachedOrOriginalVal;
                    activeExamCallout = null;
                }

                return (
                    <GlassCard key={idx} className="p-6 sm:p-8 space-y-6">
                        <div className="flex justify-between items-start">
                            <h2 className="text-2xl font-display font-semibold text-text-primary flex items-center gap-2">
                                <BookOpen className="text-primary-400 w-6 h-6" strokeWidth={1.5} />
                                {section.subtopicTitle}
                            </h2>
                            {onSpeak && (
                                <button
                                    onClick={() => onSpeak(activeExplanation, section.subtopicTitle)}
                                    className={`p-2 rounded-lg transition-colors ${
                                        speakingSection === section.subtopicTitle
                                            ? 'text-primary-400 bg-primary-400/10'
                                            : 'text-text-muted hover:text-primary-400 hover:bg-elevated-hover'
                                    }`}
                                    title={speakingSection === section.subtopicTitle ? 'Stop reading' : 'Read aloud'}
                                >
                                    {speakingSection === section.subtopicTitle
                                        ? <VolumeX className="w-5 h-5" />
                                        : <Volume2 className="w-5 h-5" />
                                    }
                                </button>
                            )}
                        </div>

                        {/*
                         * EXPLANATION — unified markdown + inline math pipeline.
                         * remark-math  : parses $...$ (inline) and $$...$$ (block) delimiters
                         * rehype-katex : renders parsed math nodes via KaTeX
                         * ReactMarkdown: handles bold, italic, headings, lists, etc.
                         *
                         * normalizeExplanationText converts literal "\n" sequences to real
                         * newlines so paragraph breaks work. This function NEVER touches
                         * the equations array or any formula_latex value.
                         */}
                        <div className="prose prose-invert prose-brand max-w-none text-text-primary leading-relaxed">
                            {isActiveRevoicing ? (
                                <ShimmerLoader />
                            ) : (
                                <>
                                    <ReactMarkdown
                                        remarkPlugins={[remarkMath]}
                                        rehypePlugins={[rehypeKatex]}
                                    >
                                        {normalizeExplanationText(activeExplanation)}
                                    </ReactMarkdown>

                                    {activeStyle === 'Exam-focused' && activeExamCallout && (
                                        <div className="not-prose mt-6 bg-blue-500/5 border border-blue-500/30 rounded-xl overflow-hidden shadow-lg shadow-blue-900/10">
                                            <div className="bg-blue-500/10 px-4 py-2.5 border-b border-blue-500/30 flex items-center gap-2 text-sm font-semibold text-blue-300">
                                                <Target className="w-5.5 h-5.5 text-blue-400" strokeWidth={1.5} />
                                                <span>Remember for Exams</span>
                                            </div>
                                            <div className="p-5 text-sm text-text-primary leading-relaxed font-sans">
                                                {activeExamCallout}
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>



                    {/* TRACK A: Process Diagram (Mermaid) */}
                    {section.mermaid_code && (
                        <div className="mt-8 bg-slate-900/50 border border-brand-500/30 rounded-xl overflow-hidden shadow-lg shadow-brand-900/20">
                            <div className="bg-slate-800/80 px-4 py-3 border-b border-brand-500/30 flex items-center gap-2 text-sm font-semibold text-brand-300">
                                <GitFork className="w-4 h-4" />
                                Process Diagram
                            </div>
                            <div className="p-6">
                                <MermaidDiagram code={section.mermaid_code} />
                            </div>
                        </div>
                    )}

                    {/* TRACK B: Reference Image */}
                    {section.reference_image && (
                        <div className="mt-8 bg-slate-900/50 border border-blue-500/30 rounded-xl overflow-hidden shadow-lg shadow-blue-900/20">
                            <div className="bg-slate-800/80 px-4 py-3 border-b border-blue-500/30 flex items-center gap-2 text-sm font-semibold text-blue-300">
                                <ImageIcon className="w-4 h-4" />
                                Reference Image
                            </div>
                            <div className="p-1 flex flex-col items-center">
                                <img 
                                    src={section.reference_image.imageUrl} 
                                    alt={section.reference_image.title} 
                                    className="max-h-96 object-contain rounded-lg my-4"
                                />
                                <div className="w-full bg-slate-950/50 p-3 text-xs text-slate-400 text-center border-t border-slate-800 flex flex-col sm:flex-row justify-center gap-2">
                                    <span className="font-medium text-slate-300">{section.reference_image.title.replace(/_/g, ' ')}</span>
                                    <span className="hidden sm:inline">•</span>
                                    <a href={section.reference_image.sourceUrl} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">
                                        Wikimedia Commons
                                    </a>
                                    <span className="hidden sm:inline">•</span>
                                    <span>License: {section.reference_image.license}</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Key Terms */}
                    {section.keyTerms && section.keyTerms.length > 0 && (
                        <div className="mt-8 bg-slate-900/50 border border-slate-700/80 rounded-xl overflow-hidden">
                            <div className="bg-slate-800/80 px-4 py-2 border-b border-slate-700/80 flex items-center gap-2 text-sm font-medium text-slate-300">
                                <Key className="w-4 h-4 text-yellow-500" />
                                Key Terms
                            </div>
                            <div className="divide-y divide-slate-800/50">
                                {section.keyTerms.map((term, tIdx) => (
                                    <div key={tIdx} className="p-4">
                                        <div className="font-semibold text-brand-300 mb-1">{term.term}</div>
                                        <div className="text-sm text-slate-300 mb-2">{term.definition}</div>
                                        <div className="text-sm text-slate-500 italic bg-slate-950/30 p-2 rounded-lg border border-slate-800">
                                            <span className="not-italic font-medium text-slate-400">Example:</span> {term.example}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Memory Aid */}
                    {section.mnemonic && section.mnemonic.mnemonic_applicable && (
                        <div className="mt-8 bg-amber-500/5 border border-amber-500/30 rounded-xl overflow-hidden shadow-lg shadow-amber-900/10">
                            <div className="bg-amber-500/10 px-4 py-2.5 border-b border-amber-500/30 flex items-center justify-between text-sm font-semibold text-amber-300">
                                <div className="flex items-center gap-2">
                                    <Lightbulb className="w-5 h-5 text-amber-400 fill-amber-400/20" />
                                    <span>Memory Aid</span>
                                </div>
                                <span className="text-xs px-2 py-0.5 bg-amber-500/20 border border-amber-500/40 rounded-full capitalize text-amber-200">
                                    {section.mnemonic.mnemonic_type}
                                </span>
                            </div>
                            <div className="p-5 space-y-3">
                                <div className="text-lg font-bold text-amber-100 font-serif leading-relaxed">
                                    {section.mnemonic.mnemonic}
                                </div>
                                {section.mnemonic.explanation && (
                                    <div className="text-sm text-slate-350 bg-slate-950/40 p-3 rounded-lg border border-slate-800/80 leading-relaxed">
                                        {section.mnemonic.explanation}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Knowledge Check Quiz */}
                    <SubtopicQuiz quiz={section.quiz} subtopicTitle={section.subtopicTitle} />

                    {/*
                     * EQUATIONS — completely separate pipeline via SafeEquation.
                     * formula_latex strings are passed raw to KaTeX. This block is
                     * entirely independent of the explanation markdown pipeline above.
                     */}
                    {section.equations && section.equations.length > 0 && (
                        <div className="mt-8 bg-elevated border border-subtle rounded-xl overflow-hidden">
                            <div className="bg-subtle px-4 py-2 border-b border-subtle flex items-center gap-2 text-sm font-medium text-text-primary">
                                <Sigma className="w-4 h-4 text-primary-400" strokeWidth={1.5} />
                                Equations
                            </div>
                            <div className="divide-y divide-subtle">
                                {section.equations.map((eq, eIdx) => (
                                    <div key={eIdx} className="p-5 flex flex-col items-center">
                                        <div className="text-xl bg-base p-4 rounded-xl border border-subtle w-full overflow-x-auto text-center mb-4">
                                            <SafeEquation formula={eq.formula_latex} />
                                        </div>
                                        <div className="text-sm text-text-muted text-center w-full max-w-2xl">
                                            {eq.explanation}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </GlassCard>
            );
        })}

            {/* Comparison/Difference Table */}
            {comparisonTable && comparisonTable.comparison_applicable && comparisonTable.compared_items && comparisonTable.compared_items.length >= 2 && (
                <GlassCard className="p-6 sm:p-8 space-y-6 mt-12">
                    <header className="border-b border-subtle pb-4">
                        <h2 className="text-2xl font-display font-semibold text-text-primary flex items-center gap-2">
                            <GitFork className="text-primary-400 w-6 h-6 rotate-90" strokeWidth={1.5} />
                            Comparison Table: {comparisonTable.compared_items[0]} vs {comparisonTable.compared_items[1]}
                        </h2>
                        <p className="text-sm text-text-muted mt-1">Structured comparison based on the syllabus contents.</p>
                    </header>

                    <div className="overflow-x-auto rounded-xl border border-subtle bg-elevated">
                        <table className="min-w-full divide-y divide-subtle text-left">
                            <thead className="bg-subtle text-text-muted text-xs font-semibold uppercase tracking-wider">
                                <tr>
                                    <th scope="col" className="px-6 py-4 font-semibold text-text-primary">Comparison Dimension</th>
                                    <th scope="col" className="px-6 py-4 font-semibold text-primary-300">{comparisonTable.compared_items[0]}</th>
                                    <th scope="col" className="px-6 py-4 font-semibold text-accent-warm">{comparisonTable.compared_items[1]}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-subtle bg-transparent text-sm">
                                {comparisonTable.dimensions && comparisonTable.dimensions.map((dim, dIdx) => (
                                    <tr key={dIdx} className="hover:bg-elevated-hover transition-colors">
                                        <td className="px-6 py-4 font-medium text-text-primary bg-subtle/30">{dim.aspect}</td>
                                        <td className="px-6 py-4 text-text-primary leading-relaxed">{dim.item_1}</td>
                                        <td className="px-6 py-4 text-text-primary leading-relaxed">{dim.item_2}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </GlassCard>
            )}
        </div>
    );
}
