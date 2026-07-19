import React from 'react';

export default function SkeletonLoader({ preset = 'text-line', className = '' }) {
  const presets = {
    'text-line': 'h-4 bg-slate-800 rounded-sm w-full',
    'card': 'h-32 bg-slate-800 rounded-md w-full',
    'avatar': 'h-10 w-10 bg-slate-800 rounded-full'
  };

  if (preset === 'card') {
    return (
      <div className={`space-y-3 animate-pulse py-2 ${className}`}>
         <div className={presets['card']}></div>
      </div>
    );
  }

  if (preset === 'text-line') {
     return (
        <div className={`space-y-3 animate-pulse py-2 ${className}`}>
            <div className="h-4 bg-slate-800 rounded w-full"></div>
            <div className="h-4 bg-slate-800 rounded w-11/12"></div>
            <div className="h-4 bg-slate-800 rounded w-4/5"></div>
            <div className="h-4 bg-slate-800 rounded w-full"></div>
            <div className="h-4 bg-slate-800 rounded w-5/6"></div>
        </div>
     );
  }

  return (
    <div className={`animate-pulse py-2 ${className}`}>
       <div className={presets[preset]}></div>
    </div>
  );
}
