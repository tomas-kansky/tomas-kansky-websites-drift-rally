import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface ModalShellProps {
  readonly title: string;
  readonly eyebrow?: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function ModalShell({ title, eyebrow, onClose, children }: ModalShellProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1014]/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#E4E4DE] bg-[#FFFFFF] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E4DE] pb-4">
          <div>
            {eyebrow && (
              <p className="font-mono text-[10px] font-medium tracking-widest text-[#2563EB] uppercase">
                {eyebrow}
              </p>
            )}
            <h2 className="mt-1 font-display text-xl font-bold tracking-tight text-[#111215]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít dialog"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E4E4DE] bg-[#F7F7F5] text-[#111215] transition-colors hover:border-[#111215] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
