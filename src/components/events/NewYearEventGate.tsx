import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useApp } from '../../contexts/AppContext';
import {
  NY2026_OPEN_EVENT,
  cleanupExpiredNewYearEvent,
  dismissForToday,
  isDismissedToday,
  isNewYear2026EventActive,
} from '../../utils/wrapped2026';

const NewYear2026Modal = React.lazy(() => import('./NewYear2026Modal'));

export const NewYearEventGate: React.FC = () => {
  const { loading, movies } = useApp();
  const [isActive] = useState(() => isNewYear2026EventActive());
  const [isOpen, setIsOpen] = useState(false);
  const hasAutoOpenedRef = useRef(false);

  useEffect(() => {
    cleanupExpiredNewYearEvent();
  }, []);

  useEffect(() => {
    if (!isActive) return;

    const handleManualOpen = () => {
      if (isNewYear2026EventActive()) {
        setIsOpen(true);
      }
    };

    window.addEventListener(NY2026_OPEN_EVENT, handleManualOpen);
    return () => {
      window.removeEventListener(NY2026_OPEN_EVENT, handleManualOpen);
    };
  }, [isActive]);

  useEffect(() => {
    if (!isActive || hasAutoOpenedRef.current || loading || movies.length === 0) {
      return;
    }
    if (isDismissedToday()) {
      hasAutoOpenedRef.current = true;
      return;
    }

    hasAutoOpenedRef.current = true;
    const timer = window.setTimeout(() => {
      setIsOpen(true);
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isActive, loading, movies.length]);

  if (!isActive || !isOpen) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <NewYear2026Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onDismissToday={() => {
          dismissForToday();
          setIsOpen(false);
        }}
      />
    </Suspense>
  );
};
