import React, { useState, useEffect } from 'react';
import { Sparkles, X, CheckCircle2, Zap, Layers, Bell, Sliders, Shield, ChevronLeft, ChevronRight, Activity } from 'lucide-react';
import { useTutorial } from '../../context/TutorialContext';

interface OnboardingWelcomeProps {
  onClose: () => void;
  onStartTour: () => void;
}

const features = [
  { icon: Activity, title: 'Live Dashboard', desc: 'Real-time energy, water, and air quality metrics across your buildings.' },
  { icon: Bell, title: 'Smart Alerts', desc: 'Automated anomaly detection with root cause analysis and recommended actions.' },
  { icon: Layers, title: 'Digital Twin', desc: 'Simulate what-if scenarios before applying changes to physical actuators.' },
  { icon: Sliders, title: 'Hardware Controls', desc: 'Direct control of fans, pumps, and valves with cloud connectivity.' },
  { icon: Zap, title: 'AI Optimization', desc: 'DRL-powered recommendations for cost, comfort, and carbon balance.' },
  { icon: Shield, title: 'Role-Based Access', desc: 'Administrator, Owner, and Resident views with appropriate permissions.' },
];

export const OnboardingWelcome: React.FC<OnboardingWelcomeProps> = ({ onClose, onStartTour }) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const { completeOnboarding, setShowWelcomeModal } = useTutorial();

  useEffect(() => {
    setShowWelcomeModal(true);
  }, [setShowWelcomeModal]);

  const handleStart = () => {
    completeOnboarding();
    onStartTour();
    onClose();
  };

  const handleSkip = () => {
    completeOnboarding();
    onClose();
  };

  const handleNext = () => {
    setCurrentSlide((prev) => Math.min(prev + 1, features.length));
  };

  const handlePrev = () => {
    setCurrentSlide((prev) => Math.max(prev - 1, 0));
  };

  const isLastSlide = currentSlide === features.length;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="modal-card" style={{ maxWidth: '520px', width: '92vw' }}>
        {/* Progress indicator */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          marginBottom: 'var(--space-5)',
        }}>
          {Array.from({ length: features.length + 1 }, (_, i) => (
            <div
              key={i}
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: i <= currentSlide ? 'var(--accent-cyan)' : 'var(--border-subtle)',
                transition: 'all 0.3s ease',
                transform: i === currentSlide && !isLastSlide ? 'scale(1.3)' : 'scale(1)',
              }}
            />
          ))}
        </div>

        {!isLastSlide ? (
          /* Feature slides */
          <div style={{ minHeight: 280 }}>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              padding: 'var(--space-4)',
            }}>
              <div style={{
                width: 72,
                height: 72,
                borderRadius: 'var(--radius-xl)',
                background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-amber))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 'var(--space-4)',
                boxShadow: '0 8px 24px rgba(181, 104, 42, 0.3)',
              }}>
                {React.createElement(features[currentSlide].icon, { size: 32, color: "#fff" })}
              </div>
              <h2 id="onboarding-title" style={{
                fontSize: 'var(--text-2xl)',
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginBottom: 'var(--space-2)',
              }}>
                {features[currentSlide].title}
              </h2>
              <p style={{
                fontSize: 'var(--text-base)',
                color: 'var(--text-secondary)',
                lineHeight: 1.6,
                maxWidth: 360,
              }}>
                {features[currentSlide].desc}
              </p>
            </div>
          </div>
        ) : (
          /* Final slide - Ready to start */
          <div style={{ textAlign: 'center', padding: 'var(--space-4)' }}>
            <div style={{
              width: 80,
              height: 80,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--accent-emerald), var(--accent-teal))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto var(--space-5)',
              boxShadow: '0 12px 32px rgba(94, 122, 58, 0.35)',
            }}>
              <CheckCircle2 size={40} color="#fff" />
            </div>
            <h2 style={{
              fontSize: 'var(--text-2xl)',
              fontWeight: 700,
              color: 'var(--text-primary)',
              marginBottom: 'var(--space-2)',
            }}>
              You're ready to explore!
            </h2>
            <p style={{
              fontSize: 'var(--text-base)',
              color: 'var(--text-secondary)',
              marginBottom: 'var(--space-6)',
              lineHeight: 1.6,
            }}>
              Start a guided tour to learn the interface, or dive right in. You can always access help from the menu.
            </p>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
              width: '100%',
            }}>
              <button
                onClick={handleStart}
                className="btn-primary"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  padding: 'var(--space-3) var(--space-6)',
                  fontSize: 'var(--text-base)',
                }}
              >
                <Sparkles size={18} style={{ marginRight: 8 }} />
                Start Guided Tour
              </button>
              <button
                onClick={handleSkip}
                className="btn-secondary"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  padding: 'var(--space-3) var(--space-6)',
                }}
              >
                Skip for now
              </button>
            </div>
          </div>
        )}

        {/* Navigation for feature slides */}
        {!isLastSlide && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 'var(--space-6)',
            paddingTop: 'var(--space-4)',
            borderTop: '1px solid var(--border-subtle)',
          }}>
            <button
              onClick={handlePrev}
              disabled={currentSlide === 0}
              className="btn-secondary"
              style={{
                opacity: currentSlide === 0 ? 0.4 : 1,
                pointerEvents: currentSlide === 0 ? 'none' : 'auto',
              }}
            >
              <ChevronLeft size={16} style={{ marginRight: 6 }} />
              Back
            </button>
            <span style={{
              fontSize: 'var(--text-xs)',
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)',
            }}>
              {currentSlide + 1} / {features.length}
            </span>
            <button
              onClick={handleNext}
              className="btn-primary"
            >
              Next
              <ChevronRight size={16} style={{ marginLeft: 6 }} />
            </button>
          </div>
        )}

        {/* Close button */}
        <button
          onClick={handleSkip}
          style={{
            position: 'absolute',
            top: 'var(--space-3)',
            right: 'var(--space-3)',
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
          aria-label="Close onboarding"
        >
          <X size={20} />
        </button>
      </div>
    </div>
  );
};

