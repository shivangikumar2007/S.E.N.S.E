import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { useTutorial } from '../../context/TutorialContext';

/* ═══════════════════════════════════════════════════════════════
   TOUR SPOTLIGHT OVERLAY
   Dims the page and highlights the target element
   ═══════════════════════════════════════════════════════════════ */

interface TourSpotlightProps {
  targetRef: React.RefObject<HTMLElement | null>;
  isVisible: boolean;
}

export const TourSpotlight: React.FC<TourSpotlightProps> = ({ targetRef, isVisible }) => {
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const animationRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateTargetRect = useCallback(() => {
    if (targetRef.current) {
      const rect = targetRef.current.getBoundingClientRect();
      setTargetRect(rect);
    } else {
      setTargetRect(null);
    }
  }, [targetRef]);

  useEffect(() => {
    if (isVisible) {
      updateTargetRect();
      // Update on scroll/resize
      const handleScroll = () => updateTargetRect();
      window.addEventListener('scroll', handleScroll, { passive: true });
      window.addEventListener('resize', handleScroll);
      return () => {
        window.removeEventListener('scroll', handleScroll);
        window.removeEventListener('resize', handleScroll);
      };
    }
  }, [isVisible, updateTargetRect]);

  useEffect(() => {
    if (isVisible && targetRef.current) {
      targetRef.current.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      // Update rect after scroll animation
      animationRef.current = window.setTimeout(updateTargetRect, 300);
    }
    return () => {
      if (animationRef.current) clearTimeout(animationRef.current);
    };
  }, [isVisible, targetRef, updateTargetRect]);

  if (!isVisible || !targetRect) {
    return null;
  }

  const { top, left, width, height, bottom, right } = targetRect;
  const viewportWidth = window.innerWidth;

  // Safe padding around the target
  const padding = 8;
  const radius = 8;

  return (
    <div
      className="tour-spotlight-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        pointerEvents: 'none',
        background: 'rgba(44, 30, 15, 0.85)',
        backdropFilter: 'blur(4px)',
        transition: 'opacity 0.2s ease',
      }}
      aria-hidden="true"
    >
      {/* Top mask */}
      <div style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: top - padding,
        pointerEvents: 'none',
      }} />

      {/* Left mask */}
      <div style={{
        position: 'absolute',
        top: top - padding,
        left: 0,
        width: left - padding,
        height: height + padding * 2,
        pointerEvents: 'none',
      }} />

      {/* Right mask */}
      <div style={{
        position: 'absolute',
        top: top - padding,
        right: 0,
        width: viewportWidth - right - padding,
        height: height + padding * 2,
        pointerEvents: 'none',
      }} />

      {/* Bottom mask */}
      <div style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        top: bottom + padding,
        pointerEvents: 'none',
      }} />

      {/* Highlighted element ring */}
      <div
        style={{
          position: 'absolute',
          top: top - padding,
          left: left - padding,
          width: width + padding * 2,
          height: height + padding * 2,
          borderRadius: radius,
          border: '3px solid var(--accent-cyan)',
          boxShadow: `
            0 0 0 9999px rgba(44, 30, 15, 0.85),
            0 0 20px 4px var(--accent-cyan),
            inset 0 0 20px 2px rgba(181, 104, 42, 0.3)
          `,
          pointerEvents: 'auto',
          cursor: 'default',
          transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        role="region"
        aria-label="Tutorial focus area"
      >
        {/* Pulsing animation */}
        <div style={{
          position: 'absolute',
          inset: -4,
          borderRadius: radius + 4,
          border: '2px solid var(--accent-cyan)',
          opacity: 0,
          animation: 'tour-pulse 2s ease-out infinite',
        }} />
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   TOUR TOOLTIP
   Instructional card positioned near the target
   ═══════════════════════════════════════════════════════════════ */

interface TourTooltipProps {
  step: {
    id: string;
    title: string;
    content: string;
    position?: 'top' | 'bottom' | 'left' | 'right' | 'center';
    interactive?: boolean;
    skipable?: boolean;
  };
  currentStep: number;
  totalSteps: number;
  targetRef: React.RefObject<HTMLElement | null>;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onEnd: () => void;
  canGoNext: boolean;
  canGoPrev: boolean;
  isInteractive: boolean;
}

export const TourTooltip: React.FC<TourTooltipProps> = ({
  step,
  currentStep,
  totalSteps,
  targetRef,
  onNext,
  onPrev,
  onSkip,
  onEnd,
  canGoNext,
  canGoPrev,
  isInteractive,
}) => {
  const [position, setPosition] = useState<{ top: number; left: number; transform: string }>({
    top: 0,
    left: 0,
    transform: 'none',
  });
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!targetRef.current) return;

    const updatePosition = () => {
      const target = targetRef.current!;
      const tooltip = tooltipRef.current;
      if (!tooltip) return;

      const targetRect = target.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const gap = 16;
      const safeMargin = 16;

      // Preferred position from step or auto-calculate
      let prefPosition = step.position || 'bottom';
      let top = 0;
      let left = 0;
      let transform = 'none';

      // Try preferred position first, then fallback
      const positions: Array<'bottom' | 'top' | 'right' | 'left' | 'center'> = [
        prefPosition,
        'bottom', 'top', 'right', 'left', 'center'
      ];

      for (const pos of positions) {
        let t = 0, l = 0, tf = 'none';

        switch (pos) {
          case 'bottom':
            t = targetRect.bottom + gap;
            l = targetRect.left + (targetRect.width - tooltipRect.width) / 2;
            tf = 'translateX(-50%)';
            break;
          case 'top':
            t = targetRect.top - tooltipRect.height - gap;
            l = targetRect.left + (targetRect.width - tooltipRect.width) / 2;
            tf = 'translateX(-50%)';
            break;
          case 'right':
            t = targetRect.top + (targetRect.height - tooltipRect.height) / 2;
            l = targetRect.right + gap;
            tf = 'translateY(-50%)';
            break;
          case 'left':
            t = targetRect.top + (targetRect.height - tooltipRect.height) / 2;
            l = targetRect.left - tooltipRect.width - gap;
            tf = 'translateY(-50%)';
            break;
          case 'center':
            t = viewportHeight / 2 - tooltipRect.height / 2;
            l = viewportWidth / 2;
            tf = 'translate(-50%, -50%)';
            break;
        }

        // Check if position fits in viewport
        const fits =
          t >= safeMargin &&
          t + tooltipRect.height <= viewportHeight - safeMargin &&
          l >= safeMargin &&
          l + tooltipRect.width <= viewportWidth - safeMargin;

        if (fits || pos === 'center') {
          top = t;
          left = l;
          transform = tf;
          break;
        }
      }

      // Clamp to viewport as last resort
      top = Math.max(safeMargin, Math.min(top, viewportHeight - tooltipRect.height - safeMargin));
      left = Math.max(safeMargin, Math.min(left, viewportWidth - tooltipRect.width - safeMargin));

      setPosition({ top, left, transform });
    };

    // Use requestAnimationFrame to wait for layout
    requestAnimationFrame(updatePosition);
    const resizeObserver = new ResizeObserver(updatePosition);
    resizeObserver.observe(targetRef.current);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, { passive: true });

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
    };
  }, [step, targetRef, currentStep]);

  const isLastStep = currentStep === totalSteps - 1;

  return (
    <div
      ref={tooltipRef}
      className="tour-tooltip"
      style={{
        position: 'fixed',
        top: position.top,
        left: position.left,
        transform: position.transform,
        zIndex: 2020,
        maxWidth: Math.min(380, window.innerWidth - 32),
        background: 'var(--bg-surface-elevated)',
        border: '1px solid var(--border-focus)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-elevated), 0 0 40px rgba(181, 104, 42, 0.15)',
        padding: 'var(--space-5)',
        pointerEvents: 'auto',
        animation: 'tour-tooltip-in 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      role="dialog"
      aria-labelledby="tour-title"
      aria-describedby="tour-content"
    >
      {/* Progress indicator */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 'var(--space-3)',
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
        }}>
          <span style={{
            fontSize: 'var(--text-xs)',
            fontFamily: 'var(--font-mono)',
            color: 'var(--accent-cyan)',
            fontWeight: 700,
          }}>
            Step {currentStep + 1} of {totalSteps}
          </span>
          <div style={{
            display: 'flex',
            gap: 4,
            height: 4,
          }}>
            {Array.from({ length: totalSteps }, (_, i) => (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: 4,
                  borderRadius: 2,
                  background: i <= currentStep ? 'var(--accent-cyan)' : 'var(--border-subtle)',
                  transition: 'background 0.2s ease',
                }}
              />
            ))}
          </div>
        </div>

        {/* Skip/Close button */}
        <button
          onClick={onEnd}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: 'var(--space-1)',
            borderRadius: 'var(--radius-sm)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'color 0.15s ease',
          }}
          onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent-rose)'}
          onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
          aria-label="Exit tutorial"
        >
          <X size={18} />
        </button>
      </div>

      {/* Title */}
      <h3
        id="tour-title"
        style={{
          fontSize: 'var(--text-lg)',
          fontWeight: 700,
          color: 'var(--text-primary)',
          marginBottom: 'var(--space-2)',
          lineHeight: 1.3,
        }}
      >
        {step.title}
      </h3>

      {/* Content */}
      <div
        id="tour-content"
        style={{
          fontSize: 'var(--text-base)',
          color: 'var(--text-secondary)',
          lineHeight: 1.5,
          marginBottom: 'var(--space-4)',
        }}
      >
        {step.content}
      </div>

      {/* Interactive hint */}
      {isInteractive && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
          padding: 'var(--space-2) var(--space-3)',
          background: 'rgba(181, 104, 42, 0.1)',
          border: '1px solid rgba(181, 104, 42, 0.3)',
          borderRadius: 'var(--radius-md)',
          marginBottom: 'var(--space-4)',
          fontSize: 'var(--text-sm)',
          color: 'var(--accent-cyan)',
        }}>
          <span style={{ fontWeight: 600 }}>Interactive step:</span>
          <span>Click the highlighted element to continue</span>
        </div>
      )}

      {/* Navigation buttons */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 'var(--space-3)',
        flexWrap: 'wrap',
      }}>
        {/* Previous button */}
        <button
          onClick={onPrev}
          disabled={!canGoPrev}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            padding: 'var(--space-2) var(--space-4)',
            background: canGoPrev ? 'rgba(160, 120, 70, 0.1)' : 'rgba(160, 120, 70, 0.05)',
            border: canGoPrev ? '1px solid var(--border-subtle)' : '1px solid transparent',
            borderRadius: 'var(--radius-md)',
            color: canGoPrev ? 'var(--text-secondary)' : 'var(--text-muted)',
            fontSize: 'var(--text-sm)',
            fontWeight: 600,
            cursor: canGoPrev ? 'pointer' : 'not-allowed',
            transition: 'all 0.2s ease',
            opacity: canGoPrev ? 1 : 0.5,
          }}
          aria-label="Previous step"
        >
          <ChevronLeft size={16} />
          <span>Back</span>
        </button>

        {/* Skip button (for non-last steps) */}
        {step.skipable !== false && !isLastStep && (
          <button
            onClick={onSkip}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              padding: 'var(--space-2) var(--space-4)',
              background: 'transparent',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--text-muted)',
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; e.currentTarget.style.borderColor = 'var(--border-focus)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--border-subtle)'; }}
            aria-label="Skip this step"
          >
            <ArrowRight size={16} />
            <span>Skip</span>
          </button>
        )}

        {/* Next/Finish button */}
        <button
          onClick={isLastStep ? onEnd : onNext}
          disabled={isInteractive && !canGoNext}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            padding: 'var(--space-2) var(--space-4)',
            background: isLastStep ? 'linear-gradient(135deg, #9a5e2a, #c48a40)' : 'var(--accent-cyan)',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            color: isLastStep ? '#fff' : '#000',
            fontSize: 'var(--text-sm)',
            fontWeight: 700,
            cursor: (isInteractive && !canGoNext) ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
            opacity: (isInteractive && !canGoNext) ? 0.6 : 1,
            marginLeft: 'auto',
          }}
          aria-label={isLastStep ? 'Finish tutorial' : 'Next step'}
        >
          <span>{isLastStep ? 'Finish' : 'Next'}</span>
          {!isLastStep && <ChevronRight size={16} />}
        </button>
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   TOUR CONTAINER
   Orchestrates spotlight and tooltip
   ═══════════════════════════════════════════════════════════════ */

interface TourContainerProps {
  step: ReturnType<typeof useTutorial>['getCurrentStep'] extends () => infer T ? T : never;
  currentStep: number;
  totalSteps: number;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onEnd: () => void;
  canGoNext: boolean;
  canGoPrev: boolean;
  isInteractive: boolean;
}

export const TourContainer: React.FC<TourContainerProps> = ({
  step,
  currentStep,
  totalSteps,
  onNext,
  onPrev,
  onSkip,
  onEnd,
  canGoNext,
  canGoPrev,
  isInteractive,
}) => {
  const targetRef = useRef<HTMLElement | null>(null);

  // Find target element
  useEffect(() => {
    if (step?.target) {
      const selector = `[data-tour="${step.target}"]`;
      const element = document.querySelector<HTMLElement>(selector);
      targetRef.current = element ?? null;

      if (!element) {
        console.warn(`Tour target not found: ${selector}`);
      }
    }
  }, [step?.target]);

  if (!step || !targetRef.current) {
    // Render fallback for missing target
    return (
      <TourTooltip
        step={step!}
        currentStep={currentStep}
        totalSteps={totalSteps}
        targetRef={targetRef}
        onNext={onNext}
        onPrev={onPrev}
        onSkip={onSkip}
        onEnd={onEnd}
        canGoNext={canGoNext}
        canGoPrev={canGoPrev}
        isInteractive={isInteractive}
      />
    );
  }

  return (
    <>
      <TourSpotlight targetRef={targetRef} isVisible={true} />
      <TourTooltip
        step={step}
        currentStep={currentStep}
        totalSteps={totalSteps}
        targetRef={targetRef}
        onNext={onNext}
        onPrev={onPrev}
        onSkip={onSkip}
        onEnd={onEnd}
        canGoNext={canGoNext}
        canGoPrev={canGoPrev}
        isInteractive={isInteractive}
      />
    </>
  );
};

/* Add keyframe animations */
const style = document.createElement('style');
style.textContent = `
  @keyframes tour-pulse {
    0% { opacity: 0.6; transform: scale(1); }
    50% { opacity: 0.2; transform: scale(1.05); }
    100% { opacity: 0.6; transform: scale(1); }
  }

  @keyframes tour-tooltip-in {
    from {
      opacity: 0;
      transform: translate(-50%, -50%) scale(0.95);
    }
    to {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .tour-spotlight-overlay,
    .tour-tooltip {
      animation: none !important;
      transition: none !important;
    }
  }
`;
document.head.appendChild(style);