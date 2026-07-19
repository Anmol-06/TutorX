import { useState, useEffect, useRef } from 'react';

/**
 * Hook to track whether an element is intersecting with the viewport.
 * 
 * @param {Object} options - IntersectionObserver options (e.g. threshold, rootMargin)
 * @param {boolean} triggerOnce - If true, stops observing after the first time it becomes visible
 * @returns {Array} [ref, isVisible]
 */
export function useIntersectionObserver(options = { threshold: 0.1 }, triggerOnce = true) {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        if (triggerOnce) {
          observer.unobserve(el);
        }
      } else if (!triggerOnce) {
        setIsVisible(false);
      }
    }, options);

    // Delay observation slightly to allow the DOM to layout and prevent 
    // false-positive intersections on initial mount before fonts/images load.
    const timer = setTimeout(() => {
      if (el) observer.observe(el);
    }, 100);

    return () => {
      clearTimeout(timer);
      if (el) observer.unobserve(el);
    };
  }, [options.threshold, options.rootMargin, triggerOnce]);

  return [ref, isVisible];
}
