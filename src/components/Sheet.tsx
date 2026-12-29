"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function Sheet({
  label,
  close,
  children,
  variant = "",
}: {
  label: string;
  close: () => void;
  children: ReactNode;
  variant?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    const viewport = window.visualViewport;
    function resize() {
      if (viewport) {
        dialog.style.maxHeight = viewport.height + "px";
        dialog.style.top = viewport.offsetTop + "px";
      }
    }
    resize();
    viewport?.addEventListener("resize", resize);
    return () => {
      viewport?.removeEventListener("resize", resize);
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className={"sheet " + variant}
      ref={ref}
      aria-label={label}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
