"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";

type GoogleCredentialResponse = { credential?: string };
type GoogleButtonOptions = {
  theme: "outline";
  size: "large";
  text: "signin_with" | "signup_with";
  shape: "rectangular";
  logo_alignment: "left";
  width: number;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            cancel_on_tap_outside: boolean;
          }) => void;
          renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
        };
      };
    };
  }
}

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export function GoogleSignInButton({
  mode,
  busy,
  onCredential,
}: {
  mode: "login" | "register";
  busy: boolean;
  onCredential: (credential: string) => void | Promise<void>;
}) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptError, setScriptError] = useState(false);
  const [credentialError, setCredentialError] = useState(false);

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId || !scriptReady || !buttonRef.current || !window.google) return;

    const button = buttonRef.current;
    const googleId = window.google.accounts.id;
    googleId.initialize({
      client_id: clientId,
      cancel_on_tap_outside: true,
      callback: (response) => {
        if (!response.credential) {
          setCredentialError(true);
          return;
        }
        setCredentialError(false);
        void callbackRef.current(response.credential);
      },
    });

    const renderButton = () => {
      const width = Math.min(400, Math.floor(button.clientWidth));
      if (width < 200) return;
      button.replaceChildren();
      googleId.renderButton(button, {
        theme: "outline",
        size: "large",
        text: mode === "login" ? "signin_with" : "signup_with",
        shape: "rectangular",
        logo_alignment: "left",
        width,
      });
    };

    renderButton();
    const observer = new ResizeObserver(renderButton);
    observer.observe(button);
    return () => {
      observer.disconnect();
      button.replaceChildren();
    };
  }, [mode, scriptReady]);

  const handleScriptLoad = useCallback(() => setScriptReady(true), []);

  if (!clientId) {
    return <p className="text-center text-xs text-ink-soft" role="status">Google sign-in is not configured for this environment. You can continue with email.</p>;
  }

  return (
    <div className="space-y-4">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={handleScriptLoad}
        onError={() => setScriptError(true)}
      />
      {scriptReady ? (
        <div className="google-sign-in-shell" aria-busy={busy}>
          <div ref={buttonRef} className={busy ? "pointer-events-none opacity-60" : ""} />
          {busy && <div className="google-sign-in-overlay" role="status">Signing in with Google…</div>}
        </div>
      ) : (
        <p className="text-center text-xs text-ink-soft" role={scriptError ? "alert" : "status"}>
          {scriptError ? "Google sign-in could not load. Check your connection or continue with email." : "Loading Google sign-in…"}
        </p>
      )}
      {credentialError && <p className="text-sm text-red-700" role="alert">Google did not return a sign-in credential. Please try again or continue with email.</p>}
      <div className="flex items-center gap-3 text-xs text-ink-soft" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span>or continue with email</span>
        <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
