import React from 'react';
import { useIntersectionObserver } from '../../hooks/useIntersectionObserver';

export default function ScrollReveal({ 
  children, 
  className = '', 
  delay = '0ms',
  direction = 'up', // 'up', 'down', 'left', 'right', 'none'
  distance = '8' // Tailwind spacing unit, e.g., '8' for 2rem
}) {
  const [ref, isVisible] = useIntersectionObserver({ threshold: 0.15 }, true);

  // Map direction to Tailwind translation classes
  let baseTranslateClass = '';
  switch(direction) {
    case 'up': baseTranslateClass = `translate-y-${distance}`; break;
    case 'down': baseTranslateClass = `-translate-y-${distance}`; break;
    case 'left': baseTranslateClass = `translate-x-${distance}`; break;
    case 'right': baseTranslateClass = `-translate-x-${distance}`; break;
    case 'none': baseTranslateClass = ''; break;
    default: baseTranslateClass = `translate-y-${distance}`;
  }

  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ease-out transform ${
        isVisible ? 'opacity-100 translate-y-0 translate-x-0' : `opacity-0 ${baseTranslateClass}`
      } ${className}`}
      style={{ transitionDelay: delay }}
    >
      {children}
    </div>
  );
}
