import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Printer,
  Receipt,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { MENU_ITEMS } from '../data/menu';
import {
  buildDemandForecast,
  calculateTableBill,
  formatInr,
  getTfidfRecommendations,
} from '../ml/engines';
import {
  AprioriRule,
  DayProfile,
  PaymentMethod,
  RestaurantTable,
  SettledReceipt,
} from '../types/restaurant';
import { VegMark } from './DishVisual';
import { ThermalReceiptModal } from './ThermalReceiptModal';

export type DashboardTab = 'billing' | 'forecast' | 'ml';

interface OwnerDashboardProps {
  tables: RestaurantTable[];
  selectedTableNumber: number;
  onSelectTable: (tableNumber: number) => void;
  onMarkBatchServed: (tableNumber: number, batchId: string) => void;
  onSettleTable: (tableNumber: number, paymentMethod: PaymentMethod) => SettledReceipt | null;
  settledReceipts: SettledReceipt[];
  aprioriRules: AprioriRule[];
  activeTab: DashboardTab;
  onChangeTab: (tab: DashboardTab) => void;
}

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  tables,
  selectedTableNumber,
  onSelectTable,
  onMarkBatchServed,
  onSettleTable,
  settledReceipts,
  aprioriRules,
  activeTab,
  onChangeTab,
}) => {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [tableSearchInput, setTableSearchInput] = useState<string>('');
  const [previewReceipt, setPreviewReceipt] = useState<SettledReceipt | null>(null);
  const [dayProfile, setDayProfile] = useState<DayProfile>('Weekday');
  const [hoveredHour, setHoveredHour] = useState<number | null>(21);
  const [tfidfDishId, setTfidfDishId] = useState<string>('paneer-butter-masala');
  const [settlementNotice, setSettlementNotice] = useState<string | null>(null);

  const selectedTable = useMemo(
    () => tables.find((t) => t.tableNumber === selectedTableNumber) ?? tables[0],
    [tables, selectedTableNumber]
  );

  const selectedBill = useMemo(() => calculateTableBill(selectedTable), [selectedTable]);

  const metrics = useMemo(() => {
    const activeTables = tables.filter((t) => t.status !== 'Available');
    const billRequestedCount = tables.filter((t) => t.status === 'Bill Requested').length;
    const runningRevenue = tables.reduce((sum, t) => sum + calculateTableBill(t).totalInr, 0);
    const settledRevenue = settledReceipts.reduce((sum, r) => sum + r.totalInr, 0);
    return {
      activeCount: activeTables.length,
      totalTables: tables.length,
      billRequestedCount,
      runningRevenue,
      settledRevenue,
    };
  }, [tables, settledReceipts]);

  const forecast = useMemo(() => buildDemandForecast(dayProfile), [dayProfile]);
  const tfidfMatches = useMemo(() => getTfidfRecommendations(tfidfDishId, 4), [tfidfDishId]);
  const inspectedTfidfItem = useMemo(
    () => MENU_ITEMS.find((m) => m.id === tfidfDishId) ?? MENU_ITEMS[0],
    [tfidfDishId]
  );

  const handleTableLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(tableSearchInput.replace(/\D/g, ''), 10);
    if (!Number.isNaN(num) && num >= 1 && num <= tables.length) {
      onSelectTable(num);
      setTableSearchInput('');
    }
  };

  const handleSettleAndVacate = () => {
    const receipt = onSettleTable(selectedTable.tableNumber, paymentMethod);
    if (receipt) {
      setSettlementNotice(
        `Settled ${receipt.receiptNumber} for Table ${receipt.tableNumber} (${formatInr(receipt.totalInr, true)} via ${receipt.paymentMethod}).`
      );
      window.setTimeout(() => setSettlementNotice(null), 5000);
    }
  };

  const handlePreviewCurrentDraft = () => {
    if (selectedBill.items.length === 0) return;
    setPreviewReceipt({
      receiptNumber: `DRAFT-T${selectedTable.tableNumber}`,
      tableNumber: selectedTable.tableNumber,
      settledAt: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
      paymentMethod,
      items: selectedBill.items,
      subtotalInr: selectedBill.subtotalInr,
      cgstInr: selectedBill.cgstInr,
      sgstInr: selectedBill.sgstInr,
      totalInr: selectedBill.totalInr,
    });
  };

  const hoveredPoint = useMemo(
    () => forecast.points.find((p) => p.hour24 === hoveredHour) ?? forecast.points[10],
    [forecast.points, hoveredHour]
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Top 4-Column KPI Strip */}
      <section
        aria-label="Live Shift Summary"
        className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Active Tables</p>
          <p className="font-mono-nums mt-1 text-2xl font-bold text-slate-900">
            {metrics.activeCount} / {metrics.totalTables}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.billRequestedCount > 0
              ? `${metrics.billRequestedCount} awaiting settlement`
              : 'Floor running smoothly'}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Running Open Bills</p>
          <p className="font-mono-nums mt-1 text-2xl font-bold text-slate-900">
            {formatInr(metrics.runningRevenue, true)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Incl. 5% GST across occupied tables</p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Settled Shift Revenue</p>
          <p className="font-mono-nums mt-1 text-2xl font-bold text-emerald-700">
            {formatInr(metrics.settledRevenue, true)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {settledReceipts.length} paid receipts today
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Dinner Super Peak Forecast</p>
          <p className="font-mono-nums mt-1 text-2xl font-bold text-amber-700">
            {forecast.peakCovers} covers/hr
          </p>
          <p className="mt-1 text-xs text-slate-500">8:00 PM – 10:00 PM · {dayProfile}</p>
        </div>
      </section>

      {/* Dashboard Workspace Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => onChangeTab('billing')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'billing'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            <span>Floor Map &amp; Instant Billing</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('forecast')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'forecast'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Peak Demand Forecast</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('ml')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'ml'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Apriori &amp; TF-IDF Lab</span>
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Select any table to inspect live KOT batches, GST breakdown, and settle payment.
        </p>
      </div>

      {settlementNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{settlementNotice}</span>
        </div>
      )}

      {/* TAB 1: Live Floor Map + Instant Table Bill Lookup */}
      {activeTab === 'billing' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left 7 cols: Live 10-Table Floor Map + Kitchen Queue */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Live Restaurant Floor Map
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click a table to load its itemized receipt in the Cashier Lookup terminal.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span>Available</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-900">Occupied</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">Bill Requested</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {tables.map((table) => {
                  const bill = calculateTableBill(table);
                  const isSelected = table.tableNumber === selectedTableNumber;
                  const itemCount = bill.items.reduce((s, i) => s + i.quantity, 0);

                  let statusBorder = 'border-slate-200 bg-slate-50/70 text-slate-700';
                  let statusLabel = 'Available';
                  if (table.status === 'Occupied') {
                    statusBorder = 'border-slate-300 bg-white text-slate-900';
                    statusLabel = 'Occupied';
                  } else if (table.status === 'Bill Requested') {
                    statusBorder = 'border-amber-400 bg-amber-50/70 text-amber-950';
                    statusLabel = 'Bill Requested';
                  }

                  return (
                    <button
                      key={table.tableNumber}
                      type="button"
                      onClick={() => onSelectTable(table.tableNumber)}
                      className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${statusBorder} ${
                        isSelected ? 'ring-2 ring-slate-900 ring-offset-1' : 'hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-nums text-sm font-bold">T{table.tableNumber}</span>
                        <span className="text-[11px] text-slate-500">{table.seats}S</span>
                      </div>

                      <div className="mt-2">
                        <p className="truncate text-[11px] font-semibold">
                          {statusLabel}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">{table.zone}</p>
                      </div>

                      <div className="mt-3 border-t border-slate-200/80 pt-2">
                        {bill.totalInr > 0 ? (
                          <div className="flex items-baseline justify-between gap-1">
                            <span className="font-mono-nums text-xs font-bold text-slate-900">
                              {formatInr(bill.totalInr)}
                            </span>
                            <span className="text-[10px] text-slate-500">{itemCount} items</span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Ready</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recent Settled Receipts Ledger */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Recent Settled Counter Bills
              </h3>
              {settledReceipts.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No bills settled yet in this shift.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3 font-medium">Receipt</th>
                        <th className="py-2 pr-3 font-medium">Table</th>
                        <th className="py-2 pr-3 font-medium">Time</th>
                        <th className="py-2 pr-3 font-medium">Mode</th>
                        <th className="py-2 pr-3 text-right font-medium">Total (₹)</th>
                        <th className="py-2 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {settledReceipts.slice(0, 6).map((receipt) => (
                        <tr key={receipt.receiptNumber} className="hover:bg-slate-50">
                          <td className="font-mono-nums py-2.5 pr-3 font-medium text-slate-900">
                            {receipt.receiptNumber}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">Table {receipt.tableNumber}</td>
                          <td className="font-mono-nums py-2.5 pr-3 text-slate-500">
                            {receipt.settledAt}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">{receipt.paymentMethod}</td>
                          <td className="font-mono-nums py-2.5 pr-3 text-right font-semibold text-slate-900">
                            {formatInr(receipt.totalInr, true)}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setPreviewReceipt(receipt)}
                              className="text-xs font-semibold text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
                            >
                              View Receipt
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right 5 cols: Instant Table Bill Lookup & Cashier Terminal */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Instant Table Bill Lookup
                </h2>
                <p className="text-xs text-slate-500">
                  Enter or choose guest&apos;s Table # at the counter to settle immediately.
                </p>
              </div>
            </div>

            {/* Quick Table # Lookup Controls */}
            <form onSubmit={handleTableLookupSubmit} className="mt-4 flex items-center gap-2">
              <select
                aria-label="Lookup table number"
                value={selectedTableNumber}
                onChange={(e) => onSelectTable(Number(e.target.value))}
                className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {tables.map((t) => {
                  const total = calculateTableBill(t).totalInr;
                  return (
                    <option key={t.tableNumber} value={t.tableNumber}>
                      Table {t.tableNumber} · {t.status}
                      {total > 0 ? ` (${formatInr(total)})` : ''}
                    </option>
                  );
                })}
              </select>
              <input
                type="text"
                inputMode="numeric"
                value={tableSearchInput}
                onChange={(e) => setTableSearchInput(e.target.value)}
                placeholder="Table #"
                aria-label="Type table number 1 to 10"
                className="font-mono-nums h-10 w-24 rounded-lg border border-slate-200 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Lookup
              </button>
            </form>

            {/* Selected Table Status Metadata */}
            <div className="mt-4 flex items-center justify-between border-b border-slate-100 pb-3 text-xs text-slate-600">
              <span>
                <strong className="text-slate-900">{selectedTable.label}</strong> · {selectedTable.zone} ·{' '}
                {selectedTable.seats} seats
              </span>
              <span
                className={`font-semibold ${
                  selectedTable.status === 'Bill Requested'
                    ? 'text-amber-700'
                    : selectedTable.status === 'Occupied'
                    ? 'text-emerald-700'
                    : 'text-slate-500'
                }`}
              >
                {selectedTable.status}
                {selectedTable.seatedAt ? ` since ${selectedTable.seatedAt}` : ''}
              </span>
            </div>

            {selectedBill.items.length === 0 ? (
              <div className="my-8 rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <p className="text-sm font-semibold text-slate-800">
                  {selectedTable.label} has no active orders
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Place an order for {selectedTable.label} using the Customer QR view on the left, or select an occupied table (e.g., Table 3, 5, 6, or 8).
                </p>
              </div>
            ) : (
              <>
                {/* Kitchen Ticket Statuses */}
                {selectedTable.batches.some((b) => b.status === 'Preparing') && (
                  <div className="mt-3 space-y-2">
                    {selectedTable.batches
                      .filter((b) => b.status === 'Preparing')
                      .map((batch) => (
                        <div
                          key={batch.batchId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 text-amber-900">
                            <ChefHat className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              <strong>{batch.batchId}</strong> · Preparing ({batch.placedAt})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onMarkBatchServed(selectedTable.tableNumber, batch.batchId)}
                            className="rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
                          >
                            Mark Served
                          </button>
                        </div>
                      ))}
                  </div>
                )}

                {/* Itemized Bill Table */}
                <div className="mt-4">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-2 font-medium">Item</th>
                        <th className="py-2 px-2 text-center font-medium">Qty</th>
                        <th className="py-2 px-2 text-right font-medium">Rate</th>
                        <th className="py-2 pl-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedBill.items.map((line) => (
                        <tr key={line.menuItemId}>
                          <td className="py-2.5 pr-2">
                            <div className="flex items-center gap-1.5">
                              <VegMark isVeg={line.isVeg} />
                              <span className="font-medium text-slate-900">{line.name}</span>
                            </div>
                          </td>
                          <td className="font-mono-nums py-2.5 px-2 text-center text-slate-700">
                            {line.quantity}
                          </td>
                          <td className="font-mono-nums py-2.5 px-2 text-right text-slate-600">
                            {formatInr(line.unitPriceInr)}
                          </td>
                          <td className="font-mono-nums py-2.5 pl-2 text-right font-semibold text-slate-900">
                            {formatInr(line.unitPriceInr * line.quantity)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Subtotal + GST + Net Total */}
                <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono-nums">{formatInr(selectedBill.subtotalInr, true)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>CGST (2.5%)</span>
                    <span className="font-mono-nums">{formatInr(selectedBill.cgstInr, true)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>SGST (2.5%)</span>
                    <span className="font-mono-nums">{formatInr(selectedBill.sgstInr, true)}</span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
                    <span className="text-sm font-bold text-slate-900">Net Payable</span>
                    <span className="font-mono-nums text-xl font-bold text-slate-900">
                      {formatInr(selectedBill.totalInr, true)}
                    </span>
                  </div>
                </div>

                {/* Payment Mode & Settlement Actions */}
                <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-slate-700">Settlement Mode</p>
                    <div className="grid grid-cols-3 gap-2">
                      {(['UPI', 'Cash', 'Card'] as PaymentMethod[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setPaymentMethod(mode)}
                          className={`h-10 rounded-lg border text-xs font-semibold transition-colors ${
                            paymentMethod === mode
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handlePreviewCurrentDraft}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Printer className="h-4 w-4" />
                      <span>Print Receipt</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSettleAndVacate}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>Mark Paid &amp; Vacate</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AI Peak Dining Demand Forecasting (11 AM - 11 PM) */}
      {activeTab === 'forecast' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Peak Dining Demand Forecast (11 AM – 11 PM)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Time-series cover prediction identifying Lunch Rush and Dinner Super Peak windows.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(['Weekday', 'Friday', 'Weekend'] as DayProfile[]).map((profile) => (
                  <button
                    key={profile}
                    type="button"
                    onClick={() => setDayProfile(profile)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      dayProfile === profile
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {profile}
                  </button>
                ))}
              </div>
            </div>

            {/* Selected Hour Readout Strip */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-6">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Inspected Hour</p>
                  <p className="font-mono-nums text-base font-bold text-slate-900">
                    {hoveredPoint.hourLabel} · {hoveredPoint.regime}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Predicted Covers</p>
                  <p className="font-mono-nums text-base font-bold text-slate-900">
                    {hoveredPoint.predictedCovers} guests ({hoveredPoint.expectedOrders} tables)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <ChefHat className="h-3.5 w-3.5 text-slate-600" />
                  <strong className="font-mono-nums">{hoveredPoint.recommendedCooks}</strong> Line Cooks
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-slate-600" />
                  <strong className="font-mono-nums">{hoveredPoint.recommendedServers}</strong> Servers
                </span>
              </div>
            </div>

            {/* Interactive Bar Chart */}
            <div className="mt-6">
              <div className="flex h-64 items-end gap-2 border-b border-slate-200 pb-2 sm:gap-3">
                {forecast.points.map((point) => {
                  const heightPercent = Math.max(
                    10,
                    Math.round((point.predictedCovers / (forecast.peakCovers * 1.1)) * 100)
                  );
                  const isHovered = hoveredPoint.hour24 === point.hour24;

                  let barColor = 'bg-slate-300 hover:bg-slate-400';
                  if (point.regime === 'Dinner Super Peak') {
                    barColor = 'bg-amber-600 hover:bg-amber-700';
                  } else if (point.regime === 'Lunch Rush') {
                    barColor = 'bg-slate-800 hover:bg-slate-900';
                  } else if (point.regime === 'Steady') {
                    barColor = 'bg-slate-500 hover:bg-slate-600';
                  }

                  return (
                    <button
                      key={point.hour24}
                      type="button"
                      onMouseEnter={() => setHoveredHour(point.hour24)}
                      onFocus={() => setHoveredHour(point.hour24)}
                      onClick={() => setHoveredHour(point.hour24)}
                      className="group flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                      aria-label={`${point.hourLabel}: ${point.predictedCovers} predicted covers`}
                    >
                      <span className="font-mono-nums mb-1.5 text-[11px] font-semibold text-slate-700">
                        {point.predictedCovers}
                      </span>
                      <div
                        style={{ height: `${heightPercent}%` }}
                        className={`w-full max-w-[38px] rounded-t-md transition-all ${barColor} ${
                          isHovered ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* X-Axis Hour Labels */}
              <div className="mt-2 flex gap-2 sm:gap-3">
                {forecast.points.map((point) => (
                  <div
                    key={point.hour24}
                    className="font-mono-nums flex-1 text-center text-[10px] font-medium text-slate-500"
                  >
                    {point.hourLabel.replace(' ', '')}
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-slate-800" />
                    Lunch Rush ({forecast.lunchRushRange})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" />
                    Dinner Super Peak ({forecast.dinnerPeakRange})
                  </span>
                </div>
                <span className="font-mono-nums font-semibold text-slate-800">
                  Total Daily Forecast: {forecast.totalPredictedCovers} covers
                </span>
              </div>
            </div>
          </div>

          {/* Staffing & Kitchen Prep Advisories */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {forecast.advisories.map((adv) => (
              <div key={adv.window} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{adv.window}</span>
                </div>
                <p className="font-display mt-2 text-base font-bold text-slate-900">{adv.title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{adv.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Apriori & TF-IDF Machine Learning Inspector */}
      {activeTab === 'ml' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Apriori Association Rules */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Apriori Association Rules (Live Basket Mining)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Mined from historical transactions + live table orders to trigger upsells in Customer QR cart.
              </p>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Antecedent (In Cart)</th>
                    <th className="py-2 pr-3 font-medium">Consequent (Upsell)</th>
                    <th className="py-2 px-2 text-right font-medium">Support</th>
                    <th className="py-2 px-2 text-right font-medium">Confidence</th>
                    <th className="py-2 pl-2 text-right font-medium">Lift</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {aprioriRules.slice(0, 8).map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {rule.antecedentName}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-amber-800">
                        → {rule.consequentName}
                      </td>
                      <td className="font-mono-nums py-2.5 px-2 text-right text-slate-600">
                        {(rule.support * 100).toFixed(1)}%
                      </td>
                      <td className="font-mono-nums py-2.5 px-2 text-right font-bold text-slate-900">
                        {Math.round(rule.confidence * 100)}%
                      </td>
                      <td className="font-mono-nums py-2.5 pl-2 text-right text-emerald-700 font-semibold">
                        {rule.lift.toFixed(2)}×
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* TF-IDF Cosine Similarity Tester */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900">
                TF-IDF Content Similarity Explorer
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Select any dish to compute real-time cosine similarity across flavor and ingredient vectors.
              </p>
            </div>

            <div className="mt-4">
              <label htmlFor="tfidf-dish-select" className="block text-xs font-medium text-slate-700">
                Source Dish
              </label>
              <select
                id="tfidf-dish-select"
                value={tfidfDishId}
                onChange={(e) => setTfidfDishId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {MENU_ITEMS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.cuisine} · {formatInr(item.priceInr)})
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-slate-500">
                Feature tags: {inspectedTfidfItem.tags.slice(0, 6).join(' · ')}
              </p>
            </div>

            <div className="mt-4 space-y-2.5">
              {tfidfMatches.map(({ item, similarity, sharedTerms }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <VegMark isVeg={item.isVeg} />
                      <p className="truncate text-xs font-semibold text-slate-900">{item.name}</p>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {item.cuisine} · Shared tokens: {sharedTerms.join(', ') || 'flavor base'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-nums text-sm font-bold text-slate-900">
                      {(similarity * 100).toFixed(1)}%
                    </p>
                    <p className="text-[10px] text-slate-500">Cosine score</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ThermalReceiptModal
        receipt={previewReceipt}
        onClose={() => setPreviewReceipt(null)}
      />
    </div>
  );
};
