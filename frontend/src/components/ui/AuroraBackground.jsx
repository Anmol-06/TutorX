import React from 'react';

export default function AuroraBackground({ children }) {
  return (
    <div className="relative w-full overflow-hidden bg-base min-h-screen">
      {/* Container for blobs with opacity-20 to ensure soft glow without stacking invisible opacity layers */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-20">
        {/* Blob 1: Primary color, 500px diameter, 100px blur, asymmetrical top-left placement */}
        <div className="absolute top-[10%] left-[5%] w-[500px] h-[500px] rounded-full bg-primary-500 blur-[100px] animate-aurora-1"></div>
        {/* Blob 2: Accent warm color, 600px diameter, 100px blur, asymmetrical bottom-right placement */}
        <div className="absolute bottom-[15%] right-[10%] w-[600px] h-[600px] rounded-full bg-accent-warm blur-[100px] animate-aurora-2"></div>
      </div>
      <div className="relative z-10 w-full h-full">
        {children}
      </div>
    </div>
  );
}
