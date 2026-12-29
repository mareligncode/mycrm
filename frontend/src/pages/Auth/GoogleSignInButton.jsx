import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

const GOOGLE_SCRIPT_ID = 'google-identity-services-script';

export const GoogleSignInButton = ({ text = 'signin_with', onError }) => {
  const { loginWithGoogle } = useAuth();
  const { t } = useLanguage();
  const btnContainerRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId || !btnContainerRef.current) return undefined;

    let cancelled = false;

    const initializeGoogle = () => {
      if (cancelled || !window.google?.accounts?.id || !btnContainerRef.current) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setBusy(true);
          try {
            await loginWithGoogle({ credential: response.credential });
          } catch (err) {
            onError?.(err.message || 'Google sign-in failed');
          } finally {
            setBusy(false);
          }
        },
      });

      btnContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(btnContainerRef.current, {
        theme: 'outline',
        size: 'large',
        width: btnContainerRef.current.offsetWidth || 360,
        text,
        shape: 'rectangular',
      });
    };

    if (window.google?.accounts?.id) {
      initializeGoogle();
    } else {
      let script = document.getElementById(GOOGLE_SCRIPT_ID);
      if (!script) {
        script = document.createElement('script');
        script.id = GOOGLE_SCRIPT_ID;
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', initializeGoogle);
      return () => {
        cancelled = true;
        script.removeEventListener('load', initializeGoogle);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [clientId, loginWithGoogle, onError, text]);

  if (clientId) {
    return (
      <div style={{ width: '100%', opacity: busy ? 0.65 : 1, pointerEvents: busy ? 'none' : 'auto' }}>
        <div ref={btnContainerRef} style={{ width: '100%', display: 'flex', justifyContent: 'center' }} />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        onError?.(
          'Google Sign-In requires VITE_GOOGLE_CLIENT_ID in frontend/.env and GOOGLE_CLIENT_ID in backend/.env.'
        )
      }
      className="crm-btn crm-btn-secondary"
      style={{ width: '100%', justifyContent: 'center', padding: '0.68rem 1rem', gap: '0.6rem' }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
        />
      </svg>
      <span>{t('continueWithGoogle')}</span>
    </button>
  );
};
