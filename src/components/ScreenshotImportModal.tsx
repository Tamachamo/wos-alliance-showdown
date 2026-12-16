import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { AuthCredentials, LANE_IDS, LANE_LABELS, LaneId, Unit } from '../types';
import { analyzeScreenshot, OcrSideEntry } from '../utils/api';
import { createUnit, formatPower, normalizeHalfWidth } from '../utils/format';

const SAMPLE_IMAGE_PATH = '/sample-screenshot.jpg';

interface ScreenshotImportModalProps {
  isOpen: boolean;
  auth: AuthCredentials;
  initialLane: LaneId;
  opponentName: string;
  allyName: string;
  onClose: () => void;
  onApply: (payload: {
    laneId: LaneId;
    target: 'both' | 'ally' | 'enemy';
    mode: 'replace' | 'append';
    allyUnits: Unit[];
    enemyUnits: Unit[];
  }) => void;
}

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
}

interface EditableUnitRow {
  id: string;
  order: number;
  name: string;
  /** 画面表記の K 単位数値文字列（例: "3004" -> 実数 3,004,000） */
  powerKStr: string;
}

async function compressImageToBase64(
  file: File
): Promise<{ base64: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      el.src = objectUrl;
    });

    const MAX_DIM = 1600;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (width > MAX_DIM || height > MAX_DIM) {
      if (width >= height) {
        height = Math.round((height * MAX_DIM) / width);
        width = MAX_DIM;
      } else {
        width = Math.round((width * MAX_DIM) / height);
        height = MAX_DIM;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas初期化に失敗しました');
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = dataUrl.split(',')[1] ?? '';
    return { base64, mimeType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function sanitizeDecimalK(raw: string): string {
  const norm = normalizeHalfWidth(raw).replace(/,/g, '');
  const cleaned = norm.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
}

function findMissingOrders(rows: EditableUnitRow[]): number[] {
  if (rows.length === 0) return [];
  const orders = rows
    .map((r) => r.order)
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 20);
  if (orders.length === 0) return [];
  const maxOrder = Math.max(...orders);
  const set = new Set(orders);
  const missing: number[] = [];
  for (let i = 1; i <= maxOrder; i++) {
    if (!set.has(i)) missing.push(i);
  }
  return missing;
}

export const ScreenshotImportModal: React.FC<ScreenshotImportModalProps> = ({
  isOpen,
  auth,
  initialLane,
  opponentName,
  allyName,
  onClose,
  onApply,
}) => {
  const [step, setStep] = useState<'upload' | 'preview'>('upload');
  const [selectedLane, setSelectedLane] = useState<LaneId>(initialLane);
  const [autoDetectedLane, setAutoDetectedLane] = useState<LaneId | null>(null);
  const [files, setFiles] = useState<QueuedFile[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usedModel, setUsedModel] = useState<string | null>(null);
  const [excludedDuplicates, setExcludedDuplicates] = useState(0);

  // サンプル画像プレビュー用
  const [sampleZoomOpen, setSampleZoomOpen] = useState(false);
  const [sampleLoadError, setSampleLoadError] = useState(false);

  // プレビュー編集用
  const [allyRows, setAllyRows] = useState<EditableUnitRow[]>([]);
  const [enemyRows, setEnemyRows] = useState<EditableUnitRow[]>([]);
  const [applyTarget, setApplyTarget] = useState<'both' | 'ally' | 'enemy'>('both');
  const [applyMode, setApplyMode] = useState<'replace' | 'append'>('replace');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearQueuedFiles = useCallback(() => {
    setFiles((prev) => {
      prev.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      return [];
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSelectedLane(initialLane);
      setErrorMsg(null);
      setSampleLoadError(false);
    }
  }, [isOpen, initialLane]);

  // Escキーでサンプル拡大表示を閉じる
  useEffect(() => {
    if (!sampleZoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSampleZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sampleZoomOpen]);

  const addFiles = useCallback((incoming: FileList | File[]) => {
    const list = Array.from(incoming).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) return;

    setFiles((prev) => [
      ...prev,
      ...list.map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ]);
    setErrorMsg(null);
  }, []);

  // モーダル表示中は Ctrl+V でスクショ貼り付け可能
  useEffect(() => {
    if (!isOpen || step !== 'upload') return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedImages: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) pastedImages.push(f);
        }
      }
      if (pastedImages.length > 0) {
        e.preventDefault();
        addFiles(pastedImages);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isOpen, step, addFiles]);

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const handleClose = () => {
    if (analyzing) return;
    clearQueuedFiles();
    setStep('upload');
    setAllyRows([]);
    setEnemyRows([]);
    setAutoDetectedLane(null);
    setSampleZoomOpen(false);
    setErrorMsg(null);
    onClose();
  };

  const handleAnalyze = async () => {
    if (files.length === 0 || analyzing) return;
    setAnalyzing(true);
    setErrorMsg(null);

    const allyMap = new Map<number, { name: string; powerK: number }>();
    const enemyMap = new Map<number, { name: string; powerK: number }>();
    let detected: LaneId | null = null;
    let duplicateCount = 0;
    let modelName: string | null = null;

    const mergeSide = (
      map: Map<number, { name: string; powerK: number }>,
      entry: OcrSideEntry | null
    ) => {
      if (!entry || entry.isCutOff || entry.order === null || entry.powerK === null) {
        return;
      }
      const existing = map.get(entry.order);
      if (!existing) {
        map.set(entry.order, { name: entry.name, powerK: entry.powerK });
      } else {
        duplicateCount += 1;
        if (entry.powerK > existing.powerK) {
          map.set(entry.order, {
            name: entry.name || existing.name,
            powerK: entry.powerK,
          });
        } else if (!existing.name && entry.name) {
          map.set(entry.order, { ...existing, name: entry.name });
        }
      }
    };

    try {
      for (let i = 0; i < files.length; i++) {
        setProgressText(`画像を解析中... (${i + 1} / ${files.length} 枚目)`);
        const { base64, mimeType } = await compressImageToBase64(files[i].file);
        const res = await analyzeScreenshot(auth, base64, mimeType);

        if (res.model) modelName = res.model;
        if (!detected && res.detectedLane) {
          detected = res.detectedLane;
        }
        for (const row of res.rows) {
          mergeSide(allyMap, row.ally);
          mergeSide(enemyMap, row.enemy);
        }
      }

      const nextAlly: EditableUnitRow[] = Array.from(allyMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([order, v]) => ({
          id: crypto.randomUUID(),
          order,
          name: v.name,
          powerKStr: String(v.powerK),
        }));

      const nextEnemy: EditableUnitRow[] = Array.from(enemyMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([order, v]) => ({
          id: crypto.randomUUID(),
          order,
          name: v.name,
          powerKStr: String(v.powerK),
        }));

      if (nextAlly.length === 0 && nextEnemy.length === 0) {
        setErrorMsg(
          '部隊データを読み取れませんでした。同盟争覇戦の「戦況」画面のスクリーンショットか確認してください。'
        );
        return;
      }

      if (detected) {
        setSelectedLane(detected);
        setAutoDetectedLane(detected);
      } else {
        setAutoDetectedLane(null);
      }

      setAllyRows(nextAlly);
      setEnemyRows(nextEnemy);
      setExcludedDuplicates(duplicateCount);
      setUsedModel(modelName);
      setStep('preview');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '画像解析に失敗しました');
    } finally {
      setAnalyzing(false);
      setProgressText('');
    }
  };

  const allyMissing = useMemo(() => findMissingOrders(allyRows), [allyRows]);
  const enemyMissing = useMemo(() => findMissingOrders(enemyRows), [enemyRows]);

  const validAllyUnits = useMemo(
    () =>
      allyRows
        .map((r) => {
          const valK = parseFloat(r.powerKStr);
          if (!Number.isFinite(valK) || valK <= 0) return null;
          return createUnit(r.name, Math.round(valK * 1_000));
        })
        .filter((u): u is Unit => u !== null),
    [allyRows]
  );

  const validEnemyUnits = useMemo(
    () =>
      enemyRows
        .map((r) => {
          const valK = parseFloat(r.powerKStr);
          if (!Number.isFinite(valK) || valK <= 0) return null;
          return createUnit(r.name, Math.round(valK * 1_000));
        })
        .filter((u): u is Unit => u !== null),
    [enemyRows]
  );

  const canConfirm =
    (applyTarget === 'both' && (validAllyUnits.length > 0 || validEnemyUnits.length > 0)) ||
    (applyTarget === 'ally' && validAllyUnits.length > 0) ||
    (applyTarget === 'enemy' && validEnemyUnits.length > 0);

  const handleConfirm = () => {
    if (!canConfirm) return;
    onApply({
      laneId: selectedLane,
      target: applyTarget,
      mode: applyMode,
      allyUnits: validAllyUnits,
      enemyUnits: validEnemyUnits,
    });
    handleClose();
  };

  if (!isOpen) return null;

  const updateRow = (
    setter: React.Dispatch<React.SetStateAction<EditableUnitRow[]>>,
    id: string,
    patch: Partial<EditableUnitRow>
  ) => {
    setter((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addEmptyRow = (
    rows: EditableUnitRow[],
    setter: React.Dispatch<React.SetStateAction<EditableUnitRow[]>>
  ) => {
    const nextOrder =
      rows.length > 0 ? Math.min(20, Math.max(...rows.map((r) => r.order)) + 1) : 1;
    setter((prev) => [
      ...prev,
      { id: crypto.randomUUID(), order: nextOrder, name: '', powerKStr: '' },
    ]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2.5 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* ヘッダー */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-100 truncate">
                戦況スクショ自動読込（Gemini AI）
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                画像はサーバーに保存されず、解析直後に即時破棄されます
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={analyzing}
            onClick={handleClose}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 本体 */}
        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="break-all">{errorMsg}</span>
            </div>
          )}

          {step === 'upload' ? (
            <>
              {/* 取り込み先ルート選択 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    取り込み先ルート（タブが写っていれば自動切替）
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    1ルート分のスクショを複数枚まとめて選択できます
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                  {LANE_IDS.map((laneId) => (
                    <button
                      key={laneId}
                      type="button"
                      disabled={analyzing}
                      onClick={() => setSelectedLane(laneId)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                        selectedLane === laneId
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {LANE_LABELS[laneId]}
                    </button>
                  ))}
                </div>
              </div>

              {/* ドロップゾーン */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!analyzing && e.dataTransfer.files) {
                    addFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => !analyzing && fileInputRef.current?.click()}
                className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-700 hover:border-sky-500/70 bg-slate-950/50 hover:bg-sky-950/15 p-5 sm:p-6 text-center transition"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 mx-auto mb-2.5">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-slate-100">
                  ここをタップして戦況スクショを選択（複数枚OK）
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  PCはドラッグ＆ドロップ、または <span className="font-mono text-sky-300">Ctrl+V</span> で貼り付け可能
                </div>
              </div>

              {/* 取り込み画像の例 */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-start gap-3">
                  {!sampleLoadError ? (
                    <button
                      type="button"
                      onClick={() => setSampleZoomOpen(true)}
                      className="relative group shrink-0 w-20 sm:w-24 rounded-lg border border-slate-700 hover:border-sky-400 overflow-hidden bg-slate-900 transition"
                      title="タップして拡大表示"
                    >
                      <img
                        src={SAMPLE_IMAGE_PATH}
                        alt="取り込み画像の例（戦況画面）"
                        onError={() => setSampleLoadError(true)}
                        className="w-full h-32 sm:h-36 object-cover object-top"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-slate-950/80 py-1 text-[10px] font-bold text-sky-300 flex items-center justify-center gap-0.5 group-hover:bg-sky-600/90 group-hover:text-white transition">
                        <ZoomIn className="w-3 h-3" />
                        拡大
                      </span>
                    </button>
                  ) : (
                    <div className="shrink-0 w-20 sm:w-24 h-32 sm:h-36 rounded-lg border border-dashed border-slate-700 bg-slate-900/70 flex items-center justify-center p-2 text-center text-[10px] text-slate-500">
                      public/sample-screenshot.jpg 未配置
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-100">
                        取り込み画像の例（同盟争覇戦「戦況」画面）
                      </span>
                      {!sampleLoadError && (
                        <button
                          type="button"
                          onClick={() => setSampleZoomOpen(true)}
                          className="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/90 hover:bg-slate-700 px-2 py-1 text-[11px] font-semibold text-sky-300 transition shrink-0"
                        >
                          <ZoomIn className="w-3 h-3" />
                          画像を拡大して見る
                        </button>
                      )}
                    </div>
                    <ul className="text-[11px] text-slate-400 space-y-1 list-disc list-inside leading-relaxed">
                      <li>
                        <span className="text-sky-300 font-semibold">左側（青）＝味方</span>、
                        <span className="text-rose-300 font-semibold">右側（赤）＝相手</span>
                        として自動振り分けされます。
                      </li>
                      <li>
                        1〜20番まで画面をスクロールしながら複数枚スクショしてまとめて選択してください。
                      </li>
                      <li>
                        同じ番号が連続する連戦（2戦目）や上下で見切れた行は自動で除外されます。
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* 選択済み画像サムネイル */}
              {files.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      選択中の画像（{files.length}枚）
                    </span>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={clearQueuedFiles}
                      className="text-rose-400 hover:text-rose-300 text-[11px]"
                    >
                      すべてクリア
                    </button>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {files.map((item, idx) => (
                      <div
                        key={item.id}
                        className="relative group rounded-xl border border-slate-700 bg-slate-950 overflow-hidden aspect-[9/16]"
                      >
                        <img
                          src={item.previewUrl}
                          alt={`スクショ ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/80 text-[10px] font-mono font-bold text-slate-200">
                          #{idx + 1}
                        </span>
                        {!analyzing && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeFile(item.id);
                            }}
                            className="absolute top-1 right-1 p-1 rounded-full bg-slate-950/85 text-slate-300 hover:text-rose-400"
                            title="選択解除"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {analyzing && (
                <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-4 flex items-center justify-center gap-3 text-xs text-sky-200">
                  <Loader2 className="w-5 h-5 animate-spin text-sky-400 shrink-0" />
                  <div>
                    <div className="font-bold">{progressText || '解析中...'}</div>
                    <div className="text-[11px] text-sky-300/80 mt-0.5">
                      1枚あたり数秒かかります。そのままお待ちください
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* プレビュー上部バー */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      読取完了：味方 {validAllyUnits.length}部隊 ／ 相手 {validEnemyUnits.length}部隊
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    {excludedDuplicates > 0 && (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300">
                        2戦目/重複 {excludedDuplicates}件を自動除外
                      </span>
                    )}
                    {autoDetectedLane && (
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">
                        画像から「{LANE_LABELS[autoDetectedLane]}」を検出
                      </span>
                    )}
                    {usedModel && (
                      <span className="font-mono text-slate-500">{usedModel}</span>
                    )}
                  </div>
                </div>

                {/* 反映設定 */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800/80 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">ルート:</span>
                    <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                      {LANE_IDS.map((laneId) => (
                        <button
                          key={laneId}
                          type="button"
                          onClick={() => setSelectedLane(laneId)}
                          className={`px-2 py-1 rounded text-[11px] font-bold ${
                            selectedLane === laneId
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {LANE_LABELS[laneId]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">対象:</span>
                    <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                      {[
                        { id: 'both' as const, label: '両方' },
                        { id: 'ally' as const, label: '味方のみ' },
                        { id: 'enemy' as const, label: '相手のみ' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setApplyTarget(opt.id)}
                          className={`px-2 py-1 rounded text-[11px] font-bold ${
                            applyTarget === opt.id
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">方法:</span>
                    <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                      <button
                        type="button"
                        onClick={() => setApplyMode('replace')}
                        className={`px-2 py-1 rounded text-[11px] font-bold ${
                          applyMode === 'replace'
                            ? 'bg-amber-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        上書き
                      </button>
                      <button
                        type="button"
                        onClick={() => setApplyMode('append')}
                        className={`px-2 py-1 rounded text-[11px] font-bold ${
                          applyMode === 'append'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        末尾追加
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 味方・相手 編集プレビュー（2カラム） */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* 味方（左・青） */}
                <div
                  className={`rounded-xl border border-sky-800/70 bg-slate-950/60 p-3 space-y-2 ${
                    applyTarget === 'enemy' ? 'opacity-40 pointer-events-none' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                      <Shield className="w-3.5 h-3.5" />
                      <span>味方（青・左）：{allyName}</span>
                    </div>
                    <span className="text-xs font-mono font-bold text-sky-300">
                      {validAllyUnits.length}部隊 /{' '}
                      {formatPower(validAllyUnits.reduce((s, u) => s + u.powerM, 0))}
                    </span>
                  </div>

                  {allyMissing.length > 0 && (
                    <div className="rounded-lg bg-amber-500/10 border border-amber-500/35 px-2.5 py-1.5 text-[11px] text-amber-300">
                      抜け番あり: #{allyMissing.join(', #')}（スクショ漏れがないか確認）
                    </div>
                  )}

                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {allyRows.map((row) => (
                      <div key={row.id} className="flex items-center gap-1.5">
                        <span className="w-6 text-center text-[11px] font-mono font-bold text-sky-400 bg-sky-500/15 rounded py-1 shrink-0">
                          {row.order}
                        </span>
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) =>
                            updateRow(setAllyRows, row.id, { name: e.target.value })
                          }
                          placeholder="名前(任意)"
                          className="flex-1 min-w-0 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                        />
                        <div className="w-24 flex items-center rounded border border-slate-700 bg-slate-900 overflow-hidden shrink-0">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.powerKStr}
                            onChange={(e) =>
                              updateRow(setAllyRows, row.id, {
                                powerKStr: sanitizeDecimalK(e.target.value),
                              })
                            }
                            placeholder="3004"
                            className="w-full min-w-0 bg-transparent px-1.5 py-1 text-xs font-mono text-right text-sky-200 focus:outline-none"
                          />
                          <span className="pr-1.5 text-[10px] font-mono text-slate-400">K</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setAllyRows((prev) => prev.filter((r) => r.id !== row.id))
                          }
                          className="p-1 text-slate-500 hover:text-rose-400"
                          title="行を削除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => addEmptyRow(allyRows, setAllyRows)}
                    className="w-full py-1.5 rounded-lg border border-dashed border-slate-700 hover:border-sky-500/60 text-[11px] text-slate-400 hover:text-sky-300 inline-flex items-center justify-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> 味方を1行追加
                  </button>
                </div>

                {/* 相手（右・赤） */}
                <div
                  className={`rounded-xl border border-rose-800/70 bg-slate-950/60 p-3 space-y-2 ${
                    applyTarget === 'ally' ? 'opacity-40 pointer-events-none' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
                      <Swords className="w-3.5 h-3.5" />
                      <span>相手（赤・右）：{opponentName}</span>
                    </div>
                    <span className="text-xs font-mono font-bold text-rose-300">
                      {validEnemyUnits.length}部隊 /{' '}
                      {formatPower(validEnemyUnits.reduce((s, u) => s + u.powerM, 0))}
                    </span>
                  </div>

                  {enemyMissing.length > 0 && (
                    <div className="rounded-lg bg-amber-500/10 border border-amber-500/35 px-2.5 py-1.5 text-[11px] text-amber-300">
                      抜け番あり: #{enemyMissing.join(', #')}（スクショ漏れがないか確認）
                    </div>
                  )}

                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {enemyRows.map((row) => (
                      <div key={row.id} className="flex items-center gap-1.5">
                        <span className="w-6 text-center text-[11px] font-mono font-bold text-rose-400 bg-rose-500/15 rounded py-1 shrink-0">
                          {row.order}
                        </span>
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) =>
                            updateRow(setEnemyRows, row.id, { name: e.target.value })
                          }
                          placeholder="名前(任意)"
                          className="flex-1 min-w-0 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
                        />
                        <div className="w-24 flex items-center rounded border border-slate-700 bg-slate-900 overflow-hidden shrink-0">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.powerKStr}
                            onChange={(e) =>
                              updateRow(setEnemyRows, row.id, {
                                powerKStr: sanitizeDecimalK(e.target.value),
                              })
                            }
                            placeholder="2849"
                            className="w-full min-w-0 bg-transparent px-1.5 py-1 text-xs font-mono text-right text-rose-200 focus:outline-none"
                          />
                          <span className="pr-1.5 text-[10px] font-mono text-slate-400">K</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setEnemyRows((prev) => prev.filter((r) => r.id !== row.id))
                          }
                          className="p-1 text-slate-500 hover:text-rose-400"
                          title="行を削除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => addEmptyRow(enemyRows, setEnemyRows)}
                    className="w-full py-1.5 rounded-lg border border-dashed border-slate-700 hover:border-rose-500/60 text-[11px] text-slate-400 hover:text-rose-300 inline-flex items-center justify-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> 相手を1行追加
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* フッター */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-800 px-4 py-3 bg-slate-950/60">
          {step === 'preview' ? (
            <button
              type="button"
              onClick={() => setStep('upload')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              画像を選び直す
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              ※ 解析後、登録前に一覧で内容を確認・修正できます
            </span>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={analyzing}
              onClick={handleClose}
              className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              キャンセル
            </button>

            {step === 'upload' ? (
              <button
                type="button"
                disabled={files.length === 0 || analyzing}
                onClick={handleAnalyze}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-xs font-bold text-white disabled:opacity-40 transition"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    解析中...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {files.length}枚の画像を解析する
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canConfirm}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white disabled:opacity-40 transition"
              >
                <Upload className="w-4 h-4" />
                {LANE_LABELS[selectedLane]}に自動登録する
              </button>
            )}
          </div>
        </div>
      </div>

      {/* サンプル画像の拡大モーダル */}
      {sampleZoomOpen && (
        <div
          onClick={() => setSampleZoomOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-md w-full flex flex-col items-center gap-2"
          >
            <div className="w-full flex items-center justify-between text-xs text-slate-200 px-1">
              <span className="font-bold">取り込み画像の例（戦況画面）</span>
              <button
                type="button"
                onClick={() => setSampleZoomOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs text-slate-200"
              >
                <X className="w-4 h-4" />
                閉じる
              </button>
            </div>
            <img
              src={SAMPLE_IMAGE_PATH}
              alt="取り込み画像の例（拡大）"
              className="max-h-[82vh] w-auto max-w-full rounded-xl border border-slate-700 shadow-2xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
