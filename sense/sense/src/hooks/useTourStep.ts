import { useEffect, useRef, useCallback } from 'react';
import { useTutorial } from '../context/TutorialContext';

/* ═══════════════════════════════════════════════════════════════
   HOOK FOR INTERACTIVE TOUR STEPS
   Allows elements to signal completion of interactive steps
   ═══════════════════════════════════════════════════════════════ */

interface UseTourStepOptions {
  tourId: string;
  stepId: string;
  onComplete?: () => void;
  autoAdvance?: boolean;
  advanceDelay?: number;
}

export const useTourStep = ({
  tourId,
  stepId,
  onComplete,
  autoAdvance = true,
  advanceDelay = 300,
}: UseTourStepOptions) => {
  const { getCurrentStep, isStepInteractive, nextStep, isActive, currentTour } = useTutorial();
  const completedRef = useRef(false);

  const currentStep = getCurrentStep();
  const isCurrentStep = isActive && currentTour?.id === tourId && currentStep?.id === stepId;
  const isInteractive = isStepInteractive();

  const complete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete?.();
    if (autoAdvance) {
      setTimeout(() => nextStep(), advanceDelay);
    }
  }, [onComplete, autoAdvance, advanceDelay, nextStep]);

  // Reset when step changes
  useEffect(() => {
    completedRef.current = false;
  }, [currentStep?.id]);

  return {
    isCurrentStep,
    isInteractive,
    complete,
    isActive: isActive && currentTour?.id === tourId,
  };
};

/* ═══════════════════════════════════════════════════════════════
   HOOK FOR TOUR TRIGGERS
   Allows programmatic tour triggering
   ═══════════════════════════════════════════════════════════════ */

export const useTourTrigger = () => {
  const { startTour, isTourCompleted, isTourDismissed } = useTutorial();

  const triggerTour = useCallback((tour: {
    id: string;
    name: string;
    description: string;
    steps: Array<{
      id: string;
      target: string;
      title: string;
      content: string;
      position?: 'top' | 'bottom' | 'left' | 'right' | 'center';
      type?: 'info' | 'click' | 'select' | 'navigate' | 'wait';
      interactive?: boolean;
      skipable?: boolean;
    }>;
    page?: string;
    roles?: string[];
  }, force = false) => {
    if (!force && (isTourCompleted(tour.id) || isTourDismissed(tour.id))) {
      return false;
    }
    startTour(tour);
    return true;
  }, [startTour, isTourCompleted, isTourDismissed]);

  return { triggerTour };
};