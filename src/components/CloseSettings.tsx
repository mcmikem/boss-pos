import { CLOSE_OPTIONS, type CloseChoices, type CloseOption } from '../utils/closeOptions';

/** One switch per close-day option, in the words a shopkeeper would use. */
export default function CloseSettings({ on, onChange }: { on: Record<CloseOption, boolean>; onChange: (choice: CloseChoices) => void }) {
  return (
    <div className="space-y-4">
      {(['money', 'jobs'] as const).map((group) => (
        <div key={group} className="space-y-1.5">
          <p className="text-xs font-bold text-zinc-400">{group === 'money' ? 'Where can the money go?' : 'What else do you do at night?'}</p>
          {CLOSE_OPTIONS.filter((o) => o.group === group).map((o) => (
            <button key={o.key} type="button" role="switch" aria-checked={on[o.key]} onClick={() => onChange({ [o.key]: !on[o.key] })}
              className="w-full min-h-[52px] flex items-center gap-3 rounded-xl border border-white/10 bg-[#0A0A0A] px-3 py-2 text-left cursor-pointer">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-white">{o.label}</span>
                <span className="block text-xs text-zinc-500">{o.why}</span>
              </span>
              <span aria-hidden="true" className={`w-11 h-6 shrink-0 rounded-full p-0.5 transition-colors ${on[o.key] ? 'bg-gold-brand' : 'bg-zinc-700'}`}>
                <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${on[o.key] ? 'translate-x-5' : ''}`} />
              </span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
