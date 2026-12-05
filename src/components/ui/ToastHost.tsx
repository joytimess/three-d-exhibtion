'use client';

import React from 'react';
import { ToastContainer, cssTransition } from 'react-toastify';

/** Slides in from the right, leaves by being pulled upward (animate.css). */
const SlideRightUp = cssTransition({
  enter: 'animate__fadeInRight',
  exit: 'animate__fadeOutUp',
});

export const TOAST_AUTO_CLOSE_MS = 5000;

export function ToastHost(): React.JSX.Element {
  return (
    <ToastContainer
      position="top-right"
      autoClose={TOAST_AUTO_CLOSE_MS}
      transition={SlideRightUp}
      newestOnTop
      closeOnClick={false}
      pauseOnHover
      pauseOnFocusLoss={false}
      draggable={false}
      limit={5}
      icon={false}
      closeButton={({ closeToast }) => (
        <button
          type="button"
          onClick={closeToast}
          aria-label="Tutup pemberitahuan"
          className="app-toast__close"
        >
          Tutup
        </button>
      )}
      toastClassName="app-toast"
      progressClassName="app-toast__progress"
    />
  );
}
