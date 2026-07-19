import React from 'react';
import { Settings, Zap, ArrowRight, Check, X, Shield, AlertCircle } from 'lucide-react';
import AuroraBackground from './ui/AuroraBackground';
import Button from './ui/Button';
import Badge from './ui/Badge';
import GlassCard from './ui/GlassCard';
import SkeletonLoader from './ui/SkeletonLoader';

export default function StyleGuide() {
  return (
    <AuroraBackground>
      <div className="max-w-5xl mx-auto p-12 text-primary space-y-24 relative z-10 min-h-screen">
        
        <header className="space-y-4">
          <Badge>TutorX Design System</Badge>
          <h1 className="text-h1">Style Guide</h1>
          <p className="text-body text-muted max-w-2xl">
            A cohesive, professional design system focused on restraint, typography, and precision.
          </p>
        </header>

        {/* Tokens & Colors */}
        <section className="space-y-6">
          <h2 className="text-h3 border-b border-subtle pb-2">1. Colors & Tokens</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="space-y-2">
              <div className="h-16 w-full rounded-md bg-base border border-subtle"></div>
              <p className="text-small font-mono">--bg-base</p>
            </div>
            <div className="space-y-2">
              <div className="h-16 w-full rounded-md bg-elevated border border-subtle"></div>
              <p className="text-small font-mono">--bg-elevated</p>
            </div>
            <div className="space-y-2">
              <div className="h-16 w-full rounded-md bg-primary-500"></div>
              <p className="text-small font-mono">--primary-500</p>
            </div>
            <div className="space-y-2">
              <div className="h-16 w-full rounded-md bg-accent-warm"></div>
              <p className="text-small font-mono">--accent-warm</p>
            </div>
            <div className="space-y-2">
              <div className="h-16 w-full rounded-md bg-success"></div>
              <p className="text-small font-mono">--success</p>
            </div>
            <div className="space-y-2">
              <div className="h-16 w-full rounded-md bg-danger"></div>
              <p className="text-small font-mono">--danger</p>
            </div>
          </div>
        </section>

        {/* Typography */}
        <section className="space-y-6">
          <h2 className="text-h3 border-b border-subtle pb-2">2. Typography</h2>
          <div className="space-y-8 p-6 rounded-md bg-glass border border-glass-border">
            <div>
              <p className="text-small font-mono text-muted mb-2">Display (Space Grotesk) - 56px/1.1</p>
              <h1 className="text-h1">Building the future of learning</h1>
            </div>
            <div>
              <p className="text-small font-mono text-muted mb-2">Heading 2 - 40px/1.15</p>
              <h2 className="text-h2">Your study dashboard</h2>
            </div>
            <div>
              <p className="text-small font-mono text-muted mb-2">Heading 3 - 28px/1.2</p>
              <h3 className="text-h3">Topic generation complete</h3>
            </div>
            <div>
              <p className="text-small font-mono text-muted mb-2">Heading 4 - 20px/1.3</p>
              <h4 className="text-h4">Subtopic details</h4>
            </div>
            <div>
              <p className="text-small font-mono text-muted mb-2">Body (Inter) - 16px/1.6</p>
              <p className="text-body max-w-2xl">
                The content generated here uses the standard textbook style to explain the fundamentals of thermodynamics. Notice how the reading rhythm feels natural and consistent.
              </p>
            </div>
            <div>
              <p className="text-small font-mono text-muted mb-2">Small - 14px/1.5</p>
              <p className="text-small max-w-2xl">Press spacebar to interact with this element.</p>
            </div>
            <div>
              <p className="text-small font-mono text-muted mb-2">Caption (Inter) - 12px/1.4</p>
              <p className="text-caption text-muted">Last updated: Just now</p>
            </div>
          </div>
        </section>

        {/* Core Components */}
        <section className="space-y-6">
          <h2 className="text-h3 border-b border-subtle pb-2">3. Components</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Buttons */}
            <GlassCard className="p-6 space-y-6 shadow-soft">
              <h4 className="text-h4">Buttons</h4>
              <div className="flex flex-wrap gap-4">
                <Button variant="primary">
                  <Zap className="w-4 h-4 mr-2" /> Primary Action
                </Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost link <ArrowRight className="w-4 h-4 ml-1" /></Button>
              </div>
            </GlassCard>

            {/* Badges */}
            <GlassCard className="p-6 space-y-6 shadow-soft">
              <h4 className="text-h4">Badges & Tags</h4>
              <div className="flex flex-wrap gap-3">
                <Badge>Foundation</Badge>
                <Badge className="text-success border-success/30 bg-success/10">Completed</Badge>
                <Badge className="text-danger border-danger/30 bg-danger/10">Action required</Badge>
                <Badge className="text-accent-warm border-accent-warm/30 bg-accent-warm/10">In progress</Badge>
              </div>
            </GlassCard>

            {/* Cards & Panels */}
            <GlassCard className="p-6 space-y-4 shadow-soft">
              <div className="flex items-center justify-between">
                <h4 className="text-h4">Glass Panel</h4>
                <Settings className="w-5 h-5 text-muted" />
              </div>
              <p className="text-body text-muted">
                Used for sidebars, context menus, and elevated sections. It provides separation via a 1px border and a subtle blur, rather than heavy drop shadows.
              </p>
            </GlassCard>

            {/* Skeleton Loaders */}
            <GlassCard className="p-6 space-y-6 shadow-soft">
              <h4 className="text-h4">Loading States</h4>
              <div className="space-y-4">
                <SkeletonLoader preset="text-line" />
                <div className="flex gap-4 items-center pt-4">
                  <SkeletonLoader preset="avatar" className="shrink-0" />
                  <SkeletonLoader preset="text-line" className="flex-1" />
                </div>
              </div>
            </GlassCard>
          </div>
        </section>

        {/* Icons */}
        <section className="space-y-6">
          <h2 className="text-h3 border-b border-subtle pb-2">4. Icons (Lucide)</h2>
          <div className="flex gap-6 text-muted">
             <Settings className="w-6 h-6" />
             <Zap className="w-6 h-6" />
             <Check className="w-6 h-6" />
             <X className="w-6 h-6" />
             <Shield className="w-6 h-6" />
             <AlertCircle className="w-6 h-6" />
          </div>
        </section>
      </div>
    </AuroraBackground>
  );
}
