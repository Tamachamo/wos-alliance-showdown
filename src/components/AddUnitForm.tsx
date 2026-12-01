import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { PowerUnit, Side } from '../types';
import { normalizeHalfWidth, unitValueToPowerM } from '../utils/format';

interface AddUnitFormProps {
  side: Side;
  disabled: boolean;
  defaultUnit: PowerUnit;
  onUnitChange: (unit: PowerUnit) => void;
  onAdd: (name: string, powerM: number, unit: PowerUnit) => void;
}

export const AddUnitForm: React.FC<AddUnitFormProps> = ({
  side,
  disabled,
  defaultUnit,
  onUnitChange,
  onAdd,
}) => {
  const [name, setName] = useState('');
  const [powerInput, setPowerInput] = useState('');
  const powerRef = useRef<HTMLInputElement>(null);

  const handlePowerChange = (raw: string) => {
    const norm = normalizeHalfWidth(raw);
    // 末尾に m / b を入力したら自動で単位切替して数値だけ残す
    const suffixMatch = norm.match(/^(\d*\.?\d*)\s*([mMbB])$/);
    if (suffixMatch) {
      const unitChar = suffixMatch[2].toUpperCase() as PowerUnit;
      onUnitChange(unitChar);
      setPowerInput(suffixMatch[1]);
      return;
    }
    // 数値とドットのみ許可
    const cleaned = norm.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const safe = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
    setPowerInput(safe);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    const val = parseFloat(powerInput);
    if (!Number.isFinite(val) || val <= 0) return;

    const powerM = unitValueToPowerM(val, defaultUnit);
    onAdd(name.trim(), powerM, defaultUnit);
    setName('');
    setPowerInput('');
    powerRef.current?.focus();
  };

  const accentBtn =
    side === 'enemy'
      ? 'bg-rose-600 hover:bg-rose-500'
      : 'bg-sky-600 hover:bg-sky-500';

  const unitActive =
    side === 'enemy'
      ? 'bg-rose-500 text-white'
      : 'bg-sky-500 text-white';

  return (
    <form onSubmit={handleSubmit} className="pt-2 border-t border-slate-800/80 space-y-1.5">
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={disabled}
          placeholder="名前(任意)"
          className="w-[36%] min-w-0 rounded-lg border border-slate-700/80 bg-slate-950/80 px-2 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-slate-500 focus:outline-none disabled:opacity-40"
        />

        <div className="flex-1 flex items-center rounded-lg border border-slate-700/80 bg-slate-950/80 overflow-hidden focus-within:border-slate-500">
          <input
            ref={powerRef}
            type="text"
            inputMode="decimal"
            value={powerInput}
            onChange={(e) => handlePowerChange(e.target.value)}
            disabled={disabled}
            placeholder={defaultUnit === 'B' ? '1.25' : '120'}
            className="w-full min-w-0 bg-transparent px-2 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none disabled:opacity-40"
          />
          <div className="flex shrink-0 border-l border-slate-800 p-0.5 gap-0.5 bg-slate-900">
            {(['M', 'B'] as const).map((u) => (
              <button
                key={u}
                type="button"
                disabled={disabled}
                onClick={() => onUnitChange(u)}
                className={`px-2 py-1 rounded text-[11px] font-bold transition ${
                  defaultUnit === u
                    ? unitActive
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={disabled || !powerInput || parseFloat(powerInput) <= 0}
          className={`shrink-0 p-1.5 rounded-lg text-white transition disabled:opacity-40 ${accentBtn}`}
          title="部隊を追加"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
};
