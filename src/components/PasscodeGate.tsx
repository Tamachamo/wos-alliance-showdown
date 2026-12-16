import React, { useEffect, useState } from 'react';
import { Delete, Lock, ShieldAlert, Snowflake } from 'lucide-react';
import { verifyPasscode } from '../utils/api';

interface PasscodeGateProps {
  shareToken?: string;
  allianceName?: string;
  onAuthenticated: (passcode: string) => void;
}

export const PasscodeGate: React.FC<PasscodeGateProps> = ({
  shareToken,
  allianceName,
  onAuthenticated,
}) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const submit = async (code: string) => {
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyPasscode(code, shareToken);
      if (ok) {
        onAuthenticated(code);
      } else {
        setError('パスコードが正しくありません');
        setDigits('');
      }
    } catch {
      setError('サーバーに接続できませんでした');
      setDigits('');
    } finally {
      setChecking(false);
    }
  };

  const pushDigit = (d: string) => {
    if (checking || digits.length >= 4) return;
    const next = digits + d;
    setDigits(next);
    setError(null);
    if (next.length === 4) {
      void submit(next);
    }
  };

  const popDigit = () => {
    if (checking) return;
    setDigits((prev) => prev.slice(0, -1));
    setError(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        popDigit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-frost-950 via-frost-900 to-slate-950">
      <div className="w-full max-w-sm rounded-2xl border border-slate-700/70 bg-slate-900/90 p-6 shadow-2xl backdrop-blur">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center mb-3 text-sky-400">
            <Snowflake className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-100">
            {allianceName ? `${allianceName}` : 'ホワサバ 同盟争覇戦ツール'}
          </h1>
          <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
            <Lock className="w-3.5 h-3.5" />
            {allianceName
              ? '専用パスコード（4桁数字）を入力'
              : '管理者パスコード（4桁数字）を入力'}
          </p>
        </div>

        {/* 4桁インジケータ */}
        <div className="flex justify-center gap-3 mb-5">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`w-12 h-14 rounded-xl border-2 flex items-center justify-center text-2xl font-bold transition-all ${
                  filled
                    ? 'border-sky-400 bg-sky-500/15 text-sky-200 scale-105'
                    : 'border-slate-700 bg-slate-950/60 text-slate-600'
                }`}
              >
                {filled ? '●' : ''}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-300 flex items-center justify-center gap-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* テンキー */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              disabled={checking}
              onClick={() => pushDigit(n)}
              className="py-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-700/80 text-lg font-semibold text-slate-100 transition disabled:opacity-50"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            disabled={checking}
            onClick={() => {
              setDigits('');
              setError(null);
            }}
            className="py-3 rounded-xl bg-slate-800/50 hover:bg-slate-800 border border-slate-700/60 text-xs font-medium text-slate-400 transition"
          >
            クリア
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={() => pushDigit('0')}
            className="py-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-700/80 text-lg font-semibold text-slate-100 transition disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={checking}
            onClick={popDigit}
            className="py-3 rounded-xl bg-slate-800/50 hover:bg-slate-800 border border-slate-700/60 flex items-center justify-center text-slate-300 transition"
            aria-label="1文字削除"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          {checking ? '認証中...' : 'キーボードの数字キーでも入力できます'}
        </p>
      </div>
    </div>
  );
};
