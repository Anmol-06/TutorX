import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { BookOpen, Key, Sigma, Volume2 } from 'lucide-react';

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

export default function TopicContentView({ sections, topicTitle, onSpeak }) {
    if (!sections || sections.length === 0) return null;

    return (
        <div className="space-y-12">
            <header>
                <h1 className="text-3xl font-bold text-white mb-2">{topicTitle}</h1>
                <div className="h-1 w-20 bg-brand-500 rounded-full"></div>
            </header>

            {sections.map((section, idx) => (
                <section key={idx} className="glass-panel p-6 sm:p-8 rounded-2xl border border-slate-700/50 space-y-6">
                    <div className="flex justify-between items-start">
                        <h2 className="text-2xl font-semibold text-white flex items-center gap-2">
                            <BookOpen className="text-brand-400 w-6 h-6" />
                            {section.subtopicTitle}
                        </h2>
                        {onSpeak && (
                            <button
                                onClick={() => onSpeak(section.explanation)}
                                className="p-2 text-slate-400 hover:text-brand-400 hover:bg-slate-800 rounded-lg transition-colors"
                                title="Read aloud"
                            >
                                <Volume2 className="w-5 h-5" />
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
                    <div className="prose prose-invert prose-brand max-w-none text-slate-300 leading-relaxed">
                        <ReactMarkdown
                            remarkPlugins={[remarkMath]}
                            rehypePlugins={[rehypeKatex]}
                        >
                            {normalizeExplanationText(section.explanation)}
                        </ReactMarkdown>
                    </div>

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

                    {/*
                     * EQUATIONS — completely separate pipeline via SafeEquation.
                     * formula_latex strings are passed raw to KaTeX. This block is
                     * entirely independent of the explanation markdown pipeline above.
                     */}
                    {section.equations && section.equations.length > 0 && (
                        <div className="mt-8 bg-slate-900/50 border border-slate-700/80 rounded-xl overflow-hidden">
                            <div className="bg-slate-800/80 px-4 py-2 border-b border-slate-700/80 flex items-center gap-2 text-sm font-medium text-slate-300">
                                <Sigma className="w-4 h-4 text-blue-500" />
                                Equations
                            </div>
                            <div className="divide-y divide-slate-800/50">
                                {section.equations.map((eq, eIdx) => (
                                    <div key={eIdx} className="p-5 flex flex-col items-center">
                                        <div className="text-xl bg-slate-950 p-4 rounded-xl border border-slate-800 w-full overflow-x-auto text-center mb-4">
                                            <SafeEquation formula={eq.formula_latex} />
                                        </div>
                                        <div className="text-sm text-slate-400 text-center w-full max-w-2xl">
                                            {eq.explanation}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            ))}
        </div>
    );
}
