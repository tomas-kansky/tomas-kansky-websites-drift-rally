import { ModalShell } from './ModalShell';

interface HowToPlayModalProps {
  readonly onClose: () => void;
}

const KEY_ROWS: readonly { readonly keys: string; readonly action: string }[] = [
  { keys: 'W / ↑', action: 'Plyn (AWD zátah všech 4 kol)' },
  { keys: 'S / ↓', action: 'Brzda · z klidu zpátečka' },
  { keys: 'A / D · ← / →', action: 'Zatáčení' },
  { keys: 'Space', action: 'Ruční brzda — uvolní zadní nápravu do driftu' },
  { keys: 'C', action: 'Přepnutí kamery (Chase / Kapota)' },
  { keys: 'R', action: 'Okamžitý restart jízdy' },
];

export function HowToPlayModal({ onClose }: HowToPlayModalProps) {
  return (
    <ModalShell title="Jak řídit & cíl etapy" eyebrow="Ovládání" onClose={onClose}>
      <div className="space-y-4 text-sm text-[#525866]">
        <p className="leading-relaxed">
          Projeď všech <strong className="text-[#111215]">8 zlatých bran</strong> v pořadí po
          zasněžené horské trati. Fyzika běží v reálném čase přes engine{' '}
          <span className="font-mono text-xs text-[#111215]">cannon-es</span> s nezávislým
          odpružením všech čtyř kol.
        </p>

        <div className="rounded-xl border border-[#E4E4DE] bg-[#F7F7F5] p-3">
          <ul className="space-y-2">
            {KEY_ROWS.map((row) => (
              <li key={row.keys} className="flex items-center justify-between gap-3 text-xs">
                <kbd className="rounded-md border border-[#D4D4CE] bg-[#FFFFFF] px-2 py-1 font-mono text-[11px] font-medium text-[#111215]">
                  {row.keys}
                </kbd>
                <span className="text-right text-[#525866]">{row.action}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-[#2563EB]/20 bg-[#2563EB]/5 p-3 text-xs leading-relaxed text-[#111215]">
          <strong>Tip pro rychlý čas:</strong> Sleduj horní kompas a zlatý maják nad aktivní
          branou. Před ostrou zatáčkou si krátce klepni <kbd className="font-mono">Space</kbd> a
          vyjeď s plným plynem v kontrolovaném smyku.
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full cursor-pointer rounded-full bg-[#111215] px-4 py-2.5 text-sm font-medium text-[#F7F7F5] transition-colors hover:bg-[#2563EB]"
        >
          Zpět za volant
        </button>
      </div>
    </ModalShell>
  );
}
