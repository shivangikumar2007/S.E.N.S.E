import React, { createContext, useContext, useCallback, useEffect, ReactNode, useRef } from 'react';

/* ═══════════════════════════════════════════════════════════════
   TUTORIAL TYPES
   ═══════════════════════════════════════════════════════════════ */

export type TourStepType = 'info' | 'click' | 'select' | 'navigate' | 'wait';

export interface TourStep {
  id: string;
  target: string;
  title: string;
  content: string;
  position?: 'top' | 'bottom' | 'left' | 'right' | 'center';
  type?: TourStepType;
  action?: () => void | Promise<void>;
  interactive?: boolean;
  skipable?: boolean;
  scrollIntoView?: boolean;
  waitForSelector?: string;
}

export interface Tour {
  id: string;
  name: string;
  description: string;
  steps: TourStep[];
  page?: string;
  roles?: string[];
}

export interface TutorialState {
  isActive: boolean;
  currentTour: Tour | null;
  currentStepIndex: number;
  completedTours: Record<string, boolean>;
  dismissedTours: Record<string, boolean>;
  onboardingCompleted: boolean;
  onboardingStep: number;
  showWelcomeModal: boolean;
}

type TutorialAction =
  | { type: 'START_TOUR'; payload: Tour }
  | { type: 'NEXT_STEP' }
  | { type: 'PREV_STEP' }
  | { type: 'SKIP_STEP' }
  | { type: 'END_TOUR' }
  | { type: 'COMPLETE_TOUR'; payload: string }
  | { type: 'DISMISS_TOUR'; payload: string }
  | { type: 'SET_ONBOARDING_STEP'; payload: number }
  | { type: 'COMPLETE_ONBOARDING' }
  | { type: 'SHOW_WELCOME'; payload: boolean }
  | { type: 'RESTORE_STATE'; payload: Partial<TutorialState> };

const initialState: TutorialState = {
  isActive: false,
  currentTour: null,
  currentStepIndex: 0,
  completedTours: {},
  dismissedTours: {},
  onboardingCompleted: false,
  onboardingStep: 0,
  showWelcomeModal: false,
};

function tutorialReducer(state: TutorialState, action: TutorialAction): TutorialState {
  switch (action.type) {
    case 'START_TOUR':
      return {
        ...state,
        isActive: true,
        currentTour: action.payload,
        currentStepIndex: 0,
      };
    case 'NEXT_STEP':
      if (!state.currentTour) return state;
      const nextIndex = Math.min(state.currentStepIndex + 1, state.currentTour.steps.length - 1);
      return { ...state, currentStepIndex: nextIndex };
    case 'PREV_STEP':
      return { ...state, currentStepIndex: Math.max(state.currentStepIndex - 1, 0) };
    case 'SKIP_STEP':
      if (!state.currentTour) return state;
      const skipIndex = Math.min(state.currentStepIndex + 1, state.currentTour.steps.length - 1);
      if (skipIndex === state.currentTour.steps.length - 1) {
        return { ...state, isActive: false, currentTour: null, currentStepIndex: 0 };
      }
      return { ...state, currentStepIndex: skipIndex };
    case 'END_TOUR':
      return { ...state, isActive: false, currentTour: null, currentStepIndex: 0 };
    case 'COMPLETE_TOUR':
      return {
        ...state,
        completedTours: { ...state.completedTours, [action.payload]: true },
        isActive: false,
        currentTour: null,
        currentStepIndex: 0,
      };
    case 'DISMISS_TOUR':
      return {
        ...state,
        dismissedTours: { ...state.dismissedTours, [action.payload]: true },
      };
    case 'SET_ONBOARDING_STEP':
      return { ...state, onboardingStep: action.payload };
    case 'COMPLETE_ONBOARDING':
      return { ...state, onboardingCompleted: true, showWelcomeModal: false };
    case 'SHOW_WELCOME':
      return { ...state, showWelcomeModal: action.payload };
    case 'RESTORE_STATE':
      return { ...state, ...action.payload };
    default:
      return state;
  }
}

interface TutorialContextValue {
  isActive: boolean;
  currentTour: Tour | null;
  currentStepIndex: number;
  completedTours: Record<string, boolean>;
  dismissedTours: Record<string, boolean>;
  onboardingCompleted: boolean;
  onboardingStep: number;
  showWelcomeModal: boolean;
  startTour: (tour: Tour) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipStep: () => void;
  endTour: () => void;
  completeTour: (tourId: string) => void;
  dismissTour: (tourId: string) => void;
  setOnboardingStep: (step: number) => void;
  completeOnboarding: () => void;
  setShowWelcomeModal: (show: boolean) => void;
  getCurrentStep: () => TourStep | null;
  isStepInteractive: () => boolean;
  canGoNext: () => boolean;
  canGoPrev: () => boolean;
  isTourCompleted: (tourId: string) => boolean;
  isTourDismissed: (tourId: string) => boolean;
  shouldShowOnboarding: () => boolean;
}

const TutorialContext = createContext<TutorialContextValue | null>(null);

const STORAGE_KEY = 'sense-tutorial-state';

function useTutorialPersistence(state: TutorialState) {
  const isInitialLoad = useRef(true);

  useEffect(() => {
    if (isInitialLoad.current) {
      isInitialLoad.current = false;
    }
  }, []);

  useEffect(() => {
    if (!isInitialLoad.current) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          completedTours: state.completedTours,
          dismissedTours: state.dismissedTours,
          onboardingCompleted: state.onboardingCompleted,
          onboardingStep: state.onboardingStep,
        }));
      } catch {
        // Ignore storage errors
      }
    }
  }, [state.completedTours, state.dismissedTours, state.onboardingCompleted, state.onboardingStep]);
}

export const TutorialProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = React.useReducer(tutorialReducer, initialState);

  useTutorialPersistence(state);

  const startTour = useCallback((tour: Tour) => dispatch({ type: 'START_TOUR', payload: tour }), []);
  const nextStep = useCallback(() => dispatch({ type: 'NEXT_STEP' }), []);
  const prevStep = useCallback(() => dispatch({ type: 'PREV_STEP' }), []);
  const skipStep = useCallback(() => dispatch({ type: 'SKIP_STEP' }), []);
  const endTour = useCallback(() => dispatch({ type: 'END_TOUR' }), []);
  const completeTour = useCallback((tourId: string) => dispatch({ type: 'COMPLETE_TOUR', payload: tourId }), []);
  const dismissTour = useCallback((tourId: string) => dispatch({ type: 'DISMISS_TOUR', payload: tourId }), []);
  const setOnboardingStep = useCallback((step: number) => dispatch({ type: 'SET_ONBOARDING_STEP', payload: step }), []);
  const completeOnboarding = useCallback(() => dispatch({ type: 'COMPLETE_ONBOARDING' }), []);
  const showWelcomeModalFn = useCallback((show: boolean) => dispatch({ type: 'SHOW_WELCOME', payload: show }), []);

  const getCurrentStep = useCallback((): TourStep | null => {
    if (!state.isActive || !state.currentTour) return null;
    return state.currentTour.steps[state.currentStepIndex] ?? null;
  }, [state.isActive, state.currentTour, state.currentStepIndex]);

  const isStepInteractive = useCallback((): boolean => {
    const step = getCurrentStep();
    return step?.interactive ?? false;
  }, [getCurrentStep]);

  const canGoNext = useCallback((): boolean => {
    if (!state.currentTour) return false;
    return state.currentStepIndex < state.currentTour.steps.length - 1;
  }, [state.currentTour, state.currentStepIndex]);

  const canGoPrev = useCallback((): boolean => {
    return state.currentStepIndex > 0;
  }, [state.currentStepIndex]);

  const isTourCompleted = useCallback((tourId: string): boolean => {
    return state.completedTours[tourId] === true;
  }, [state.completedTours]);

  const isTourDismissed = useCallback((tourId: string): boolean => {
    return state.dismissedTours[tourId] === true;
  }, [state.dismissedTours]);

  const shouldShowOnboarding = useCallback((): boolean => {
    return !state.onboardingCompleted && !state.showWelcomeModal;
  }, [state.onboardingCompleted, state.showWelcomeModal]);

  const value: TutorialContextValue = {
    ...state,
    startTour,
    nextStep,
    prevStep,
    skipStep,
    endTour,
    completeTour,
    dismissTour,
    setOnboardingStep,
    completeOnboarding,
    setShowWelcomeModal: showWelcomeModalFn,
    getCurrentStep,
    isStepInteractive,
    canGoNext,
    canGoPrev,
    isTourCompleted,
    isTourDismissed,
    shouldShowOnboarding,
  };

  return <TutorialContext.Provider value={value}>{children}</TutorialContext.Provider>;
};

export const useTutorial = (): TutorialContextValue => {
  const context = useContext(TutorialContext);
  if (!context) {
    throw new Error('useTutorial must be used within a TutorialProvider');
  }
  return context;
};