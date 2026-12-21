import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ModalProps {
  children: ReactNode;
  onClose?: () => void;
  className?: string;
  backdropClassName?: string;
  labelledBy?: string;
  dismissOnBackdrop?: boolean;
  hideClose?: boolean;
  closeLabel?: string;
}

export function Modal({
  children,
  onClose,
  className = "",
  backdropClassName = "",
  labelledBy,
  dismissOnBackdrop = true,
  hideClose = false,
  closeLabel = "Close"
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (panel) {
      panel.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (!onClose) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return createPortal(
    <div
      className={`modal-backdrop ${backdropClassName}`}
      onMouseDown={(event) => {
        if (dismissOnBackdrop && onClose && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`modal-panel ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {!hideClose && onClose ? (
          <button type="button" className="modal-close icon-btn" onClick={onClose} aria-label={closeLabel}>
            <X size={18} />
          </button>
        ) : null}
        {children}
      </div>
    </div>,
    document.body
  );
}
