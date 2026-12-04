import React from 'react';
import { Printer, X } from 'lucide-react';
import { formatInr } from '../ml/engines';
import { SettledReceipt } from '../types/restaurant';

interface ThermalReceiptModalProps {
  receipt: SettledReceipt | null;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({ receipt, onClose }) => {
  if (!receipt) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="thermal-receipt-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 id="thermal-receipt-title" className="font-display text-base font-bold text-slate-900">
            80mm Thermal Receipt Preview
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
            aria-label="Close receipt preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable 80mm Ticket */}
        <div
          id="thermal-receipt-printable"
          className="font-mono-nums mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-900"
        >
          <div className="text-center">
            <p className="text-sm font-bold tracking-tight uppercase">Saffron &amp; Stone Bistro</p>
            <p className="mt-0.5 text-[11px] text-slate-600">GSTIN: 27AABCS1429B1Z5</p>
            <p className="text-[11px] text-slate-600">Table #{receipt.tableNumber} · Dine-In</p>
          </div>

          <div className="my-3 border-t border-dashed border-slate-300 pt-2 text-[11px] text-slate-700">
            <div className="flex justify-between">
              <span>Bill No: {receipt.receiptNumber}</span>
              <span>{receipt.settledAt}</span>
            </div>
            <div className="flex justify-between">
              <span>Mode: {receipt.paymentMethod}</span>
              <span>Cashier Terminal</span>
            </div>
          </div>

          <div className="border-t border-b border-dashed border-slate-300 py-2">
            <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-600">
              <span>ITEM</span>
              <span>QTY × RATE = AMT</span>
            </div>
            <div className="space-y-1.5">
              {receipt.items.map((item) => (
                <div key={item.menuItemId} className="flex items-start justify-between gap-2">
                  <span className="flex-1 leading-tight">{item.name}</span>
                  <span className="shrink-0 text-right">
                    {item.quantity}×{item.unitPriceInr} ={' '}
                    {formatInr(item.unitPriceInr * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-2.5 space-y-1 text-[11px]">
            <div className="flex justify-between text-slate-700">
              <span>Subtotal</span>
              <span>{formatInr(receipt.subtotalInr, true)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>CGST (2.5%)</span>
              <span>{formatInr(receipt.cgstInr, true)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>SGST (2.5%)</span>
              <span>{formatInr(receipt.sgstInr, true)}</span>
            </div>
            <div className="flex justify-between border-t border-dashed border-slate-400 pt-1.5 text-sm font-bold text-slate-950">
              <span>NET TOTAL</span>
              <span>{formatInr(receipt.totalInr, true)}</span>
            </div>
          </div>

          <p className="mt-4 text-center text-[10px] text-slate-500">
            Thank you for dining with us. Powered by Forced QR Menus.
          </p>
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span>Print 80mm Receipt</span>
          </button>
        </div>
      </div>
    </div>
  );
};
