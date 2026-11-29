import React, { useEffect, useCallback } from 'react';
import { useTutorial } from '../../context/TutorialContext';
import { TourContainer } from './TourSpotlight';
import { OnboardingWelcome } from './OnboardingWelcome';
import { tours } from './tourDefinitions';

/* ═══════════════════════════════════════════════════════════════
   TUTORIAL ORCHESTRATOR
   Main component that renders tutorial UI and handles onboarding
   ══════════════════════════════════════════════════════════════ */

export const TutorialOrchestrator: React.FC = () => {
  const {
    isActive,
    currentTour,
    currentStepIndex,
    getCurrentStep,
    nextStep,
    prevStep,
    skipStep,
    endTour,
    completeTour,
    canGoNext,
    canGoPrev,
    isStepInteractive,
    showWelcomeModal,
    completeOnboarding,
  } = useTutorial();

  const step = getCurrentStep();

  // Handle keyboard navigation
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!isActive) return;

    // Don't interfere with input fields
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
      return;
    }

    switch (e.key) {
      case 'ArrowRight':
      case ' ':
        if (canGoNext()) nextStep();
        break;
      case 'ArrowLeft':
        if (canGoPrev()) prevStep();
        break;
      case 'Escape':
        endTour();
        break;
      case 's':
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          skipStep();
        }
        break;
    }
  }, [isActive, canGoNext, canGoPrev, nextStep, prevStep, skipStep, endTour]);

  useEffect(() => {
    if (!isActive) return;
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, handleKeyDown]);

  // Handle interactive step completion from TourTarget
  useEffect(() => {
    const handleTourComplete = () => {
      if (isActive && isStepInteractive()) {
        nextStep();
      }
    };

    window.addEventListener('tour-step-complete', handleTourComplete as EventListener);
    return () => window.removeEventListener('tour-step-complete', handleTourComplete as EventListener);
  }, [isActive, isStepInteractive, nextStep]);

  if (!isActive && !showWelcomeModal) {
    return null;
  }

  return (
    <>
      {showWelcomeModal && (
        <OnboardingWelcome
          onClose={() => {}}
          onStartTour={() => {
            completeOnboarding();
          }}
        />
      )}

      {isActive && currentTour && step && (
        <TourContainer
          step={step}
          currentStep={currentStepIndex}
          totalSteps={currentTour.steps.length}
          onNext={nextStep}
          onPrev={prevStep}
          onSkip={skipStep}
          onEnd={() => {
            endTour();
            if (currentTour) {
              completeTour(currentTour.id);
            }
          }}
          canGoNext={canGoNext()}
          canGoPrev={canGoPrev()}
          isInteractive={isStepInteractive()}
        />
      )}

      {/* Tour launcher - floating help button */}
      {!isActive && !showWelcomeModal && (
        <TourLauncher />
      )}
    </>
  );
};

/* ═══════════════════════════════════════════════════════════════
   TOUR LAUNCHER
   Floating help button for accessing tutorials
   ══════════════════════════════════════════════════════════════ */

const TourLauncher: React.FC = () => {
  const { startTour, isTourCompleted, isTourDismissed } = useTutorial();
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  const launcherRef = React.useRef<HTMLDivElement>(null);

  // Close menu on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (launcherRef.current && !launcherRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const availableTours = tours.filter(tour => {
    return !isTourCompleted(tour.id) || isTourDismissed(tour.id);
  });

  const handleStartTour = (tour: typeof tours[0]) => {
    setIsMenuOpen(false);
    startTour(tour);
  };

  return (
    <div
      ref={launcherRef}
      style={{
        position: 'fixed',
        bottom: 'var(--space-6)',
        right: 'var(--space-6)',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: 'var(--space-3)',
      }}
    >
      {/* Menu dropdown */}
      {isMenuOpen && availableTours.length > 0 && (
        <div
          style={{
            width: '280px',
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-focus)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-elevated)',
            overflow: 'hidden',
            animation: 'tour-menu-in 0.2s ease',
          }}
          role="menu"
        >
          <div style={{
            padding: 'var(--space-3) var(--space-4)',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
              Interactive Tutorials
            </span>
            <button
              onClick={() => setIsMenuOpen(false)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 'var(--space-1)' }}
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          </div>
          <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
            {availableTours.map(tour => (
              <button
                key={tour.id}
                onClick={() => handleStartTour(tour)}
                style={{
                  width: '100%',
                  padding: 'var(--space-3) var(--space-4)',
                  textAlign: 'left',
                  background: 'none',
                  border: 'none',
                  borderBottom: '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  transition: 'background 0.15s ease',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(181, 104, 42, 0.08)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                role="menuitem"
              >
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', marginBottom: 2 }}>
                  {tour.name}
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                  {tour.description}
                </div>
                <div style={{ marginTop: 4, fontSize: 'var(--text-xs)', color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>
                  {tour.steps.length} steps
                </div>
              </button>
            ))}
            {availableTours.length === 0 && (
              <div style={{ padding: 'var(--space-4)', textAlign: 'center', color: 'var(--text-muted)' }}>
                All tutorials completed! 🎉
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main launcher button */}
      <button
        onClick={() => setIsMenuOpen(!isMenuOpen)}
        className="btn-primary"
        style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          padding: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(181, 104, 42, 0.4)',
          transition: 'transform 0.2s ease, box-shadow 0.2s ease',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.1)'; e.currentTarget.style.boxShadow = '0 12px 32px rgba(181, 104, 42, 0.5)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 8px 24px rgba(181, 104, 42, 0.4)'; }}
        aria-label={isMenuOpen ? 'Close help menu' : 'Open help menu'}
        aria-expanded={isMenuOpen}
      >
        <HelpCircle size={24} color="#fff" />
      </button>

      {/* Pulse indicator for new users */}
      {!isTourCompleted('onboarding') && (
        <div style={{
          position: 'absolute',
          inset: -4,
          borderRadius: '50%',
          border: '2px solid var(--accent-cyan)',
          animation: 'tour-pulse 2s ease-out infinite',
          pointerEvents: 'none',
        }} />
      )}
    </div>
  );
};

/* Import icons */
import { HelpCircle, X } from 'lucide-react';

/* Add menu animation */
const style = document.createElement('style');
style.textContent = `
  @keyframes tour-menu-in {
    from { opacity: 0; transform: translateY(-8px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
`;
document.head.appendChild(style);