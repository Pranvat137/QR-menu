import React, { useState } from 'react';
import { Check, Copy, QrCode, X } from 'lucide-react';
import { RestaurantTable } from '../types/restaurant';

interface TableQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  tables: RestaurantTable[];
  selectedTableNumber: number;
  onSelectTable: (tableNumber: number) => void;
}

export const TableQrModal: React.FC<TableQrModalProps> = ({
  isOpen,
  onClose,
  tables,
  selectedTableNumber,
  onSelectTable,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const activeTable = tables.find((t) => t.tableNumber === selectedTableNumber) ?? tables[0];
  const tableUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?table=${selectedTableNumber}`
      : `/?table=${selectedTableNumber}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(tableUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  };

  // Deterministic 11x11 QR matrix visual seeded by table number
  const cells: boolean[] = [];
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 11; c++) {
      const inTopLeft = r < 3 && c < 3;
      const inTopRight = r < 3 && c > 7;
      const inBottomLeft = r > 7 && c < 3;
      if (inTopLeft || inTopRight || inBottomLeft) {
        const isBorder = r === 0 || r === 2 || r === 8 || r === 10 || c === 0 || c === 2 || c === 8 || c === 10;
        const isCenter = (r === 1 && c === 1) || (r === 1 && c === 9) || (r === 9 && c === 1);
        cells.push(isBorder || isCenter);
      } else {
        const hash = ((r * 17 + c * 31 + selectedTableNumber * 13) % 7) > 2;
        cells.push(hash);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="qr-modal-title" className="font-display text-xl font-bold text-slate-900">
              Table QR Simulator
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Simulate scanning a table tent QR code to place orders directly for that table.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close QR simulator"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <svg viewBox="0 0 110 110" className="h-36 w-36 text-slate-900" aria-label={`QR Code for Table ${selectedTableNumber}`}>
              {cells.map((filled, idx) => {
                if (!filled) return null;
                const r = Math.floor(idx / 11);
                const c = idx % 11;
                return <rect key={idx} x={c * 10} y={r * 10} width={9} height={9} rx={1.5} fill="currentColor" />;
              })}
            </svg>
          </div>
          <div className="mt-3 w-full text-center">
            <p className="font-display text-base font-bold text-slate-900">
              {activeTable.label} · {activeTable.zone}
            </p>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <span className="font-mono-nums max-w-[230px] truncate text-xs text-slate-500">
                {tableUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-slate-600">Switch Simulated Table QR</p>
          <div className="grid grid-cols-5 gap-2">
            {tables.map((table) => {
              const isSelected = table.tableNumber === selectedTableNumber;
              return (
                <button
                  key={table.tableNumber}
                  type="button"
                  onClick={() => {
                    onSelectTable(table.tableNumber);
                    onClose();
                  }}
                  className={`flex h-11 flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-mono-nums">T{table.tableNumber}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            <QrCode className="h-4 w-4" />
            <span>Continue Ordering on {activeTable.label}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
