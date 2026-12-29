import React, { useEffect, useRef } from 'react';
import { Download, Monitor, Smartphone, Share, MoreVertical } from 'lucide-react';

export default function InstallAppModal({ isOpen, onClose, platform = 'desktop', returnFocusRef }) {
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      prevOpenRef.current = true;
      const focusTimer = setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 0);

      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
          return;
        }
        if (e.key === 'Tab' && dialogRef.current) {
          const focusables = dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          );
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        clearTimeout(focusTimer);
        document.removeEventListener('keydown', handleKeyDown);
      };
    } else if (prevOpenRef.current) {
      prevOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [isOpen, onClose, returnFocusRef]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-pwa-title"
        className="bg-white border border-slate-300 rounded-lg p-6 w-full max-w-md shadow-2xl space-y-4 relative z-10 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex justify-between items-start gap-3 border-b border-slate-200 pb-3 bg-white">
          <div>
            <h2 id="install-pwa-title" className="font-bold text-slate-900 text-base flex items-center gap-2 leading-unitless">
              <Download className="w-5 h-5 text-blue-800" aria-hidden="true" />
              Install Vardan Hospital App
            </h2>
            <p className="text-xs text-slate-700 mt-1 leading-unitless">
              Laptop, Desktop aur Mobile Phone par app ki tarah install karke directly access karein.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close install instructions modal"
            className="text-slate-700 hover:text-slate-900 font-bold text-lg leading-none p-1.5 rounded hover:bg-slate-100"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-700 leading-unitless">
          {platform === 'ios' ? (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-blue-800" aria-hidden="true" />
                iPhone / iPad (Safari):
              </p>
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>
                  Safari ke bottom/top bar mein <strong className="inline-flex items-center gap-0.5"><Share className="w-3.5 h-3.5" aria-hidden="true" /> Share</strong> button tap karein.
                </li>
                <li>Neeche scroll karke <strong>Add to Home Screen</strong> select karein.</li>
                <li>Top right par <strong>Add</strong> tap karein — app Home Screen par save ho jayega.</li>
              </ol>
            </div>
          ) : platform === 'android' ? (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-blue-800" aria-hidden="true" />
                Android Phone (Chrome / Edge):
              </p>
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>
                  Browser ke top-right mein <strong className="inline-flex items-center gap-0.5"><MoreVertical className="w-3.5 h-3.5" aria-hidden="true" /> Menu (⋮)</strong> tap karein.
                </li>
                <li><strong>Install app</strong> ya <strong>Add to Home screen</strong> choose karein.</li>
                <li><strong>Install</strong> par tap karein — standalone app icon phone par aa jayega.</li>
              </ol>
            </div>
          ) : (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-blue-800" aria-hidden="true" />
                Windows / Mac Laptop (Chrome / Edge):
              </p>
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>Address bar ke right side mein <strong>Install (⊕ / Monitor)</strong> icon par click karein.</li>
                <li>Ya browser menu (<strong>⋮</strong> / <strong>⋯</strong>) → <strong>Cast, save, and share</strong> / <strong>Apps</strong> → <strong>Install Vardan Hospital</strong> select karein.</li>
                <li>Mac Safari mein: <strong>File → Add to Dock</strong> click karein.</li>
              </ol>
            </div>
          )}

          <p className="text-xs text-slate-700 bg-blue-50 border border-blue-200 rounded-md p-3">
            <strong className="text-blue-800">Tip:</strong> Live site (<span className="font-mono">https://vardanbahraich.onrender.com</span>) par ek baar install karne ke baad aap desktop Start Menu / Dock aur phone Home Screen se seedha hospital dashboard khol sakte hain.
          </p>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-primary text-xs">
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
