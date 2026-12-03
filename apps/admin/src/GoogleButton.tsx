import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(opts: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }): void;
          renderButton(el: HTMLElement, opts: Record<string, unknown>): void;
        };
      };
    };
  }
}

let scriptPromise: Promise<void> | null = null;
function loadScript() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google betiği yüklenemedi."));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** Google Identity Services "Google ile giriş yap" düğmesi; kimlik belirtecini (ID token) döndürür. */
export function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (idToken: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadScript().then(() => {
      if (cancelled || !ref.current || !window.google) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: r => onCredential(r.credential) });
      window.google.accounts.id.renderButton(ref.current, { theme: "filled_blue", size: "large", text: "continue_with", locale: "tr", width: 280 });
    }).catch(e => setError(e.message));
    return () => { cancelled = true; };
  }, [clientId, onCredential]);
  return <div>{error ? <p className="error">{error}</p> : <div ref={ref} />}</div>;
}
