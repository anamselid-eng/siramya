import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Move,
  RotateCcw,
} from 'lucide-react';
import { KtaFotoAdjust } from '../types/sipramuka';

interface KtaPhotoEditorPanelProps {
  value: KtaFotoAdjust;
  onChange: (next: KtaFotoAdjust) => void;
  onDone: () => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const KtaPhotoEditorPanel: React.FC<KtaPhotoEditorPanelProps> = ({
  value,
  onChange,
  onDone,
}) => {
  const nudge = (dx: number, dy: number) => {
    onChange({
      ...value,
      x: Math.round(clamp(value.x + dx, -120, 120)),
      y: Math.round(clamp(value.y + dy, -120, 120)),
    });
  };

  return (
    <div className="glass-modal-subcard mt-3 rounded-xl border border-[#4E2231] bg-[#18070D] p-3.5 space-y-3 no-print max-w-[330px] mx-auto">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
          <Move className="w-3.5 h-3.5 text-rose-400" />
          <span>Atur Posisi Foto KTA</span>
        </div>
        <button
          type="button"
          onClick={() => onChange({ x: 0, y: 0, scale: 1 })}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[11px] font-medium text-[#DFC7CF] hover:text-white transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Tombol arah geser cepat */}
      <div className="flex items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => nudge(-5, 0)}
          title="Geser kiri"
          aria-label="Geser foto ke kiri"
          className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => nudge(0, -5)}
          title="Geser atas"
          aria-label="Geser foto ke atas"
          className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-white transition-colors"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => nudge(0, 5)}
          title="Geser bawah"
          aria-label="Geser foto ke bawah"
          className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-white transition-colors"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => nudge(5, 0)}
          title="Geser kanan"
          aria-label="Geser foto ke kanan"
          className="p-1.5 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-white transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Slider presisi */}
      <div className="space-y-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="w-16 text-[#B894A1] shrink-0">Kiri / Kanan</span>
          <input
            type="range"
            min={-120}
            max={120}
            step={1}
            value={value.x}
            onChange={(e) => onChange({ ...value, x: Number(e.target.value) })}
            className="flex-1 accent-[#C81E4B] cursor-pointer"
          />
          <span className="w-10 text-right font-mono text-[#FAF2F5] tabular-nums">
            {value.x > 0 ? `+${value.x}` : value.x}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-16 text-[#B894A1] shrink-0">Atas / Bawah</span>
          <input
            type="range"
            min={-120}
            max={120}
            step={1}
            value={value.y}
            onChange={(e) => onChange({ ...value, y: Number(e.target.value) })}
            className="flex-1 accent-[#C81E4B] cursor-pointer"
          />
          <span className="w-10 text-right font-mono text-[#FAF2F5] tabular-nums">
            {value.y > 0 ? `+${value.y}` : value.y}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-16 text-[#B894A1] shrink-0">Zoom Foto</span>
          <input
            type="range"
            min={0.7}
            max={1.8}
            step={0.02}
            value={value.scale}
            onChange={(e) => onChange({ ...value, scale: Number(e.target.value) })}
            className="flex-1 accent-[#C81E4B] cursor-pointer"
          />
          <span className="w-10 text-right font-mono text-[#FAF2F5] tabular-nums">
            {Math.round(value.scale * 100)}%
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onDone}
        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs font-semibold transition-all"
      >
        <Check className="w-3.5 h-3.5" />
        <span>Selesai Atur Foto</span>
      </button>
    </div>
  );
};
