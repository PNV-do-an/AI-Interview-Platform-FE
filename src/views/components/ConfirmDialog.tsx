import React, { useEffect, useId, useRef } from 'react';
import { buttonClass } from './ui';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Dialog xác nhận dùng chung.
 * Props API giữ nguyên (open / title / message / confirmLabel / cancelLabel / danger / onConfirm / onCancel).
 */
const ConfirmDialog: React.FC<Props> = ({
  open, title, message, confirmLabel = 'Xác nhận', cancelLabel = 'Hủy',
  danger = false, onConfirm, onCancel,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const trigger = document.activeElement;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);

  return (
      <dialog
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onCancel={(event) => {
          event.preventDefault();
          onCancel();
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-[480px] overflow-y-auto rounded-lg border border-outline-variant bg-card p-6 shadow-card backdrop:bg-black/40"
      >
        <h3 id={titleId} className="m-0 mb-3 text-headline-md text-ink">{title}</h3>
        <p id={descriptionId} className="m-0 mb-6 text-body-md text-ink-variant">{message}</p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} className={buttonClass('secondary', 'min-h-11')}>
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className={buttonClass(danger ? 'danger' : 'primary', 'min-h-11')}>
            {confirmLabel}
          </button>
        </div>
      </dialog>
  );
};

export default ConfirmDialog;
