import React from 'react';

export default function GlassCard({ children, className = '', ...props }) {
  return (
    <div 
      className={`bg-glass border border-glass-border rounded-md backdrop-blur-[16px] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
