import React from 'react';
import { Copy, Download, FileSpreadsheet } from 'lucide-react';
import { copyJSONToClipboard, downloadCSV, downloadJSON } from '../../utils/exportUtils';

interface ExportPanelProps<T extends Record<string, unknown>> {
  title: string;
  description: string;
  dataset: T[];
  columns: { key: keyof T; label: string; mono?: boolean }[];
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export function ExportPanel<T extends Record<string, unknown>>({
  title,
  description,
  dataset,
  columns,
  onNotify,
}: ExportPanelProps<T>) {
  const handleCsv = () => {
    const ok = downloadCSV(title, dataset);
    if (ok) {
      onNotify(`File ${title}_SIPRAMUKA.csv berhasil diunduh.`, 'success');
    } else {
      onNotify('Tidak ada data untuk diekspor.', 'error');
    }
  };

  const handleCopyJson = async () => {
    try {
      await copyJSONToClipboard(dataset);
      onNotify(`Data JSON ${title} disalin ke clipboard.`, 'success');
    } catch {
      onNotify('Gagal menyalin JSON ke clipboard.', 'error');
    }
  };

  const handleDownloadJson = () => {
    downloadJSON(`${title.toLowerCase()}_sipramuka`, dataset);
    onNotify(`File JSON ${title} berhasil diunduh.`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#B894A1]">
            <FileSpreadsheet className="w-4 h-4 text-rose-300" />
            <span>Ekspor Dataset</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-medium text-[#F8EEF1]">{dataset.length} baris siap unduh</span>
          </div>
          <h2 className="text-lg font-bold text-white">Ekspor Data {title}</h2>
          <p className="text-sm text-[#B894A1]">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-[#800020] to-[#4C0519] hover:from-[#9B1234] hover:to-[#630922] text-white text-xs sm:text-sm font-semibold transition-all whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Unduh CSV (Excel)</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#F8EEF1] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Unduh JSON</span>
          </button>
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#4E2231] bg-[#16070C] hover:bg-[#2C101A] text-[#F8EEF1] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Copy className="w-4 h-4" />
            <span>Salin JSON</span>
          </button>
        </div>
      </div>

      <div className="bg-[#1F0B12] rounded-xl border border-[#3D1A26] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#3D1A26] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Pratinjau Data ({dataset.length})</h3>
          <span className="text-xs text-[#B894A1]">Format UTF-8 siap impor Excel / Google Sheets</span>
        </div>

        {dataset.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#B894A1]">
            Belum ada data {title.toLowerCase()} yang tersedia untuk diekspor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#16070C] border-b border-[#3D1A26] text-xs font-semibold text-[#B894A1]">
                  {columns.map((col) => (
                    <th key={String(col.key)} className="py-2.5 px-4 whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#331520]">
                {dataset.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#2A1019] transition-colors">
                    {columns.map((col) => (
                      <td
                        key={String(col.key)}
                        className={`py-2.5 px-4 text-[#F8EEF1] whitespace-nowrap ${
                          col.mono ? 'font-mono text-xs tabular-nums' : 'tabular-nums'
                        }`}
                      >
                        {String(row[col.key] ?? '-')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
