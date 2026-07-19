import React, { useState } from 'react';
import { ChevronDown, ChevronRight, BookOpen, PieChart, Calculator, CheckSquare, Square } from 'lucide-react';
import GlassCard from './ui/GlassCard';
import Badge from './ui/Badge';
import Button from './ui/Button';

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
        Foundational: '!text-success !bg-success/10 !border-success/20',
        Intermediate: '!text-accent-warm !bg-accent-warm/10 !border-accent-warm/20',
        Advanced: '!text-danger !bg-danger/10 !border-danger/20',
    };

    return (
        <div className="max-w-3xl mx-auto mt-8 space-y-6">
            <GlassCard className="p-6 sm:p-8">
                <div className="flex justify-between items-start mb-6">
                    <div>
                        <h2 className="text-2xl font-display font-bold text-text-primary flex items-center gap-3">
                            <BookOpen className="text-primary-400" strokeWidth={1.5} />
                            Your Learning Map
                        </h2>
                        <p className="text-text-muted text-sm mt-1">
                            {selectedCount} of {totalTopics} topics selected — uncheck what you already know.
                        </p>
                    </div>
                    <Button
                        variant="secondary"
                        onClick={onRedecompose}
                        className="text-xs py-1.5 px-3"
                    >
                        Re-decompose
                    </Button>
                </div>

                <div className="space-y-3">
                    {tree.units.map(unit => {
                        const isUnitOpen = expandedUnits.has(unit.unitId);
                        const unitCheckedCount = unit.topics.filter(t => checkedTopics.has(t.topicId)).length;

                        return (
                            <div key={unit.unitId} className="border border-subtle rounded-xl overflow-hidden bg-elevated">
                                {/* Unit Header */}
                                <button
                                    onClick={() => toggleUnit(unit.unitId)}
                                    className="w-full flex items-center gap-3 p-4 bg-transparent hover:bg-subtle text-left transition-colors"
                                >
                                    {isUnitOpen ? (
                                        <ChevronDown className="w-4 h-4 text-primary-400 shrink-0" strokeWidth={1.5} />
                                    ) : (
                                        <ChevronRight className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.5} />
                                    )}
                                    <span className="font-semibold text-text-primary flex-1">{unit.unitTitle}</span>
                                    <span className="text-xs text-text-muted">
                                        {unitCheckedCount}/{unit.topics.length} topics
                                    </span>
                                </button>

                                {/* Topics */}
                                {isUnitOpen && (
                                    <div className="divide-y divide-subtle bg-base/50">
                                        {unit.topics.map(topic => {
                                            const isTopicOpen = expandedTopics.has(topic.topicId);
                                            const isChecked = checkedTopics.has(topic.topicId);
                                            const cColor = complexityColor[topic.complexityLevel] || complexityColor.Foundational;

                                            return (
                                                <div key={topic.topicId}>
                                                    {/* Topic Row */}
                                                    <div className="flex items-center gap-2 px-4 py-3">
                                                        {/* Checkbox */}
                                                        <button
                                                            onClick={() => toggleCheck(topic.topicId)}
                                                            className="shrink-0 text-primary-400 hover:text-primary-300 transition-colors"
                                                        >
                                                            {isChecked ? (
                                                                <CheckSquare className="w-5 h-5" strokeWidth={1.5} />
                                                            ) : (
                                                                <Square className="w-5 h-5 text-text-muted" strokeWidth={1.5} />
                                                            )}
                                                        </button>

                                                        {/* Expand subtopics */}
                                                        <button
                                                            onClick={() => toggleTopic(topic.topicId)}
                                                            className="flex-1 text-left flex items-center gap-2 min-w-0"
                                                        >
                                                            {isTopicOpen ? (
                                                                <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.5} />
                                                            ) : (
                                                                <ChevronRight className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.5} />
                                                            )}
                                                            <span className={`text-sm truncate ${isChecked ? 'text-text-primary' : 'text-text-muted line-through'}`}>
                                                                {topic.topicTitle}
                                                            </span>
                                                        </button>

                                                        {/* Badges */}
                                                        <div className="flex items-center gap-1.5 shrink-0 hidden sm:flex">
                                                            <Badge className={`text-[10px] ${cColor}`}>
                                                                {topic.complexityLevel}
                                                            </Badge>
                                                            {topic.needsDiagram && (
                                                                <Badge className="text-[10px] !text-blue-400 !bg-blue-500/10 !border-blue-500/20" title="Needs diagram">
                                                                    <PieChart className="w-3 h-3 mr-1" strokeWidth={1.5} /> Visual
                                                                </Badge>
                                                            )}
                                                            {topic.needsEquations && (
                                                                <Badge className="text-[10px] !text-purple-400 !bg-purple-500/10 !border-purple-500/20" title="Needs equations">
                                                                    <Calculator className="w-3 h-3 mr-1" strokeWidth={1.5} /> Math
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Subtopics */}
                                                    {isTopicOpen && (
                                                        <div className="pl-14 pr-4 pb-3">
                                                            <ul className="space-y-1">
                                                                {topic.subtopics.map((sub, idx) => (
                                                                    <li key={idx} className="text-xs text-text-muted flex items-center gap-2">
                                                                        <span className="w-1 h-1 rounded-full bg-text-muted/50 shrink-0"></span>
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

                <Button
                    onClick={handleConfirm}
                    disabled={selectedCount === 0}
                    className="w-full mt-6 py-4 !bg-success hover:!bg-success/80 !text-white font-semibold text-lg flex items-center justify-center gap-2 transition-all shadow-lg shadow-success/20 !border-transparent"
                >
                    Confirm & Start Learning ({selectedCount} topics)
                </Button>
            </GlassCard>
        </div>
    );
}
