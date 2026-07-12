import React, { useState } from 'react';
import { ChevronDown, ChevronRight, BookOpen, BarChart3, CheckSquare, Square } from 'lucide-react';

/**
 * SyllabusTree — Renders the decomposed topic tree in a collapsible view.
 * Lets the student deselect topics they already know before proceeding.
 *
 * Props:
 *  - tree: { units: [...] } from the decompose API
 *  - onConfirm(filteredTree): called with only the checked topics
 *  - onRedecompose(): go back to the input step
 */
export default function SyllabusTree({ tree, onConfirm, onRedecompose }) {
    // Track which units are expanded (all expanded by default)
    const [expandedUnits, setExpandedUnits] = useState(
        () => new Set(tree.units.map(u => u.unitId))
    );
    // Track which topics are expanded
    const [expandedTopics, setExpandedTopics] = useState(() => new Set());
    // Track which topics are checked (all checked by default)
    const [checkedTopics, setCheckedTopics] = useState(() => {
        const all = new Set();
        tree.units.forEach(u => u.topics.forEach(t => all.add(t.topicId)));
        return all;
    });

    const toggleUnit = (unitId) => {
        setExpandedUnits(prev => {
            const next = new Set(prev);
            next.has(unitId) ? next.delete(unitId) : next.add(unitId);
            return next;
        });
    };

    const toggleTopic = (topicId) => {
        setExpandedTopics(prev => {
            const next = new Set(prev);
            next.has(topicId) ? next.delete(topicId) : next.add(topicId);
            return next;
        });
    };

    const toggleCheck = (topicId) => {
        setCheckedTopics(prev => {
            const next = new Set(prev);
            next.has(topicId) ? next.delete(topicId) : next.add(topicId);
            return next;
        });
    };

    const totalTopics = tree.units.reduce((sum, u) => sum + u.topics.length, 0);
    const selectedCount = checkedTopics.size;

    const handleConfirm = () => {
        // Build filtered tree with only checked topics
        const filtered = {
            units: tree.units
                .map(unit => ({
                    ...unit,
                    topics: unit.topics.filter(t => checkedTopics.has(t.topicId)),
                }))
                .filter(unit => unit.topics.length > 0),
        };
        onConfirm(filtered);
    };

    const complexityColor = {
        Foundational: 'bg-green-500/20 text-green-300 border-green-500/30',
        Intermediate: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
        Advanced: 'bg-red-500/20 text-red-300 border-red-500/30',
    };

    return (
        <div className="max-w-3xl mx-auto mt-8 space-y-6">
            <div className="glass-panel p-6 sm:p-8 rounded-2xl shadow-xl border border-slate-700/50">
                <div className="flex justify-between items-start mb-6">
                    <div>
                        <h2 className="text-2xl font-bold text-white flex items-center gap-3">
                            <BookOpen className="text-brand-400" />
                            Your Learning Map
                        </h2>
                        <p className="text-slate-400 text-sm mt-1">
                            {selectedCount} of {totalTopics} topics selected — uncheck what you already know.
                        </p>
                    </div>
                    <button
                        onClick={onRedecompose}
                        className="text-xs px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-lg border border-slate-700 transition-colors"
                    >
                        Re-decompose
                    </button>
                </div>

                <div className="space-y-3">
                    {tree.units.map(unit => {
                        const isUnitOpen = expandedUnits.has(unit.unitId);
                        const unitCheckedCount = unit.topics.filter(t => checkedTopics.has(t.topicId)).length;

                        return (
                            <div key={unit.unitId} className="border border-slate-700/50 rounded-xl overflow-hidden">
                                {/* Unit Header */}
                                <button
                                    onClick={() => toggleUnit(unit.unitId)}
                                    className="w-full flex items-center gap-3 p-4 bg-slate-800/60 hover:bg-slate-800 text-left transition-colors"
                                >
                                    {isUnitOpen ? (
                                        <ChevronDown className="w-4 h-4 text-brand-400 shrink-0" />
                                    ) : (
                                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                                    )}
                                    <span className="font-semibold text-white flex-1">{unit.unitTitle}</span>
                                    <span className="text-xs text-slate-500">
                                        {unitCheckedCount}/{unit.topics.length} topics
                                    </span>
                                </button>

                                {/* Topics */}
                                {isUnitOpen && (
                                    <div className="divide-y divide-slate-700/30">
                                        {unit.topics.map(topic => {
                                            const isTopicOpen = expandedTopics.has(topic.topicId);
                                            const isChecked = checkedTopics.has(topic.topicId);
                                            const cColor = complexityColor[topic.complexityLevel] || complexityColor.Foundational;

                                            return (
                                                <div key={topic.topicId} className="bg-slate-900/30">
                                                    {/* Topic Row */}
                                                    <div className="flex items-center gap-2 px-4 py-3">
                                                        {/* Checkbox */}
                                                        <button
                                                            onClick={() => toggleCheck(topic.topicId)}
                                                            className="shrink-0 text-brand-400 hover:text-brand-300 transition-colors"
                                                        >
                                                            {isChecked ? (
                                                                <CheckSquare className="w-5 h-5" />
                                                            ) : (
                                                                <Square className="w-5 h-5 text-slate-600" />
                                                            )}
                                                        </button>

                                                        {/* Expand subtopics */}
                                                        <button
                                                            onClick={() => toggleTopic(topic.topicId)}
                                                            className="flex-1 text-left flex items-center gap-2 min-w-0"
                                                        >
                                                            {isTopicOpen ? (
                                                                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                            ) : (
                                                                <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                                            )}
                                                            <span className={`text-sm truncate ${isChecked ? 'text-slate-200' : 'text-slate-500 line-through'}`}>
                                                                {topic.topicTitle}
                                                            </span>
                                                        </button>

                                                        {/* Badges */}
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <span className={`text-[10px] px-2 py-0.5 rounded-full border ${cColor}`}>
                                                                {topic.complexityLevel}
                                                            </span>
                                                            {topic.needsDiagram && (
                                                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30" title="Needs diagram">
                                                                    📊
                                                                </span>
                                                            )}
                                                            {topic.needsEquations && (
                                                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30" title="Needs equations">
                                                                    ∑
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Subtopics */}
                                                    {isTopicOpen && (
                                                        <div className="pl-14 pr-4 pb-3">
                                                            <ul className="space-y-1">
                                                                {topic.subtopics.map((sub, idx) => (
                                                                    <li key={idx} className="text-xs text-slate-500 flex items-center gap-2">
                                                                        <span className="w-1 h-1 rounded-full bg-slate-600 shrink-0"></span>
                                                                        {sub}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                <button
                    onClick={handleConfirm}
                    disabled={selectedCount === 0}
                    className="w-full mt-6 py-4 rounded-xl bg-gradient-to-r from-green-600 to-brand-600 hover:from-green-500 hover:to-brand-500 text-white font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-30 transition-all"
                >
                    Confirm & Start Learning ({selectedCount} topics)
                </button>
            </div>
        </div>
    );
}
