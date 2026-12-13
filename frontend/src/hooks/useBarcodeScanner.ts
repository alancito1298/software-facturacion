"use client";

import { useEffect, useRef } from "react";

/**
 * Captura ráfagas de teclado emitidas por lectores de código de barras USB/HID
 * terminadas en Enter, incluso si el usuario no hizo foco manual en el buscador.
 */
export function useBarcodeScanner(
  onScan: (code: string) => void,
  enabled = true,
) {
  const bufferRef = useRef("");
  const lastKeyTimeRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isEditable) return;

      const now = Date.now();
      if (now - lastKeyTimeRef.current > 120) {
        bufferRef.current = "";
      }
      lastKeyTimeRef.current = now;

      if (event.key === "Enter") {
        const scanned = bufferRef.current.trim();
        bufferRef.current = "";
        if (scanned.length >= 4) {
          event.preventDefault();
          onScan(scanned);
        }
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
        bufferRef.current += event.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, onScan]);
}
