import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);
const TONE = { success: 'border-l-mint', error: 'border-l-coral', warning: 'border-l-amber', info: 'border-l-lilac' };

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const remove = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const add = useCallback((message, type = 'info', duration = 4000) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((all) => [...all, { id, message, type }]);
    if (duration > 0) setTimeout(() => remove(id), duration);
  }, [remove]);
  const toast = useMemo(() => ({
    success: (m, d) => add(m, 'success', d),
    error: (m, d) => add(m, 'error', d ?? 6000),
    warning: (m, d) => add(m, 'warning', d),
    info: (m, d) => add(m, 'info', d),
  }), [add]);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[70] flex w-full max-w-sm flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex animate-rise items-start gap-3 rounded-xl border border-l-4 border-ink bg-white p-3.5 text-ink shadow-print ${TONE[t.type]}`}>
            <p className="flex-1 text-[13px] font-semibold leading-snug">{t.message}</p>
            <button onClick={() => remove(t.id)} className="font-mono text-xs" aria-label="Close">✕</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
};
