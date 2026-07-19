import React from 'react';

export default function Badge({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-caption font-mono bg-elevated border border-subtle text-primary ${className}`}>
      {children}
    </span>
  );
}
