import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Side } from '../types';
import { formatPower, sanitizeNumericInput } from '../utils/format';

interface AddUnitFormProps {
  side: Side;
  disabled: boolean;
  onAdd: (name: string, power: number) => void;
}

export const AddUnitForm: React.FC<AddUnitFormProps> = ({
  side,
  disabled,
  onAdd,
}) => {
  const [name, setName] = useState('');
  const [powerInput, setPowerInput] = useState('');
  const powerRef = useRef<HTMLInputElement>(null);

  const numericVal = powerInput ? parseInt(powerInput, 10) : 0;
  const isValid = Number.isFinite(numericVal) && numericVal > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !isValid) return;

    onAdd(name.trim(), numericVal);
    setName('');
    setPowerInput('');
    powerRef.current?.focus();
  };

  const accentBtn =
    side === 'enemy'
      ? 'bg-rose-600 hover:bg-rose-500'
      : 'bg-sky-600 hover:bg-sky-500';

  const previewColor = side === 'enemy' ? 'text-rose-300' : 'text-sky-300';

  return (
    <form onSubmit={handleSubmit} className="pt-2 border-t border-slate-800/80 space-y-1">
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={disabled}
          placeholder="名前(任意)"
          className="w-[34%] min-w-0 rounded-lg border border-slate-700/80 bg-slate-950/80 px-2 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none disabled:opacity-40"
        />

        <div className="flex-1 flex items-center rounded-lg border border-slate-700/80 bg-slate-950/80 overflow-hidden focus-within:border-slate-500">
          <input
            ref={powerRef}
            type="text"
            inputMode="numeric"
            value={powerInput}
            onChange={(e) => setPowerInput(sanitizeNumericInput(e.target.value))}
            disabled={disabled}
            placeholder="総力 (例: 125400)"
            className="w-full min-w-0 bg-transparent px-2 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none disabled:opacity-40"
          />
          {isValid && (
            <span
              className={`shrink-0 pr-2 text-[11px] font-mono font-bold ${previewColor}`}
            >
              {formatPower(numericVal)}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={disabled || !isValid}
          className={`shrink-0 p-1.5 rounded-lg text-white transition disabled:opacity-40 ${accentBtn}`}
          title="部隊を追加"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
};
