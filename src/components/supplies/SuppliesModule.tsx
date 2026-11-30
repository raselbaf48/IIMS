import React, { useState, useMemo } from 'react';
import {
  PackageCheck,
  Plus,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  History,
  Trash2,
  Edit2,
  Calendar,
  Send,
  Sparkles
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SupplyItem, SupplyUnit } from '../../types';
import { formatDateDDMMMYY, toISODate, addMonthsToDate, getDaysDifference } from '../../utils/format';
import { Modal } from '../common/Modal';
import { ConfirmModal } from '../common/ConfirmModal';

// IIMS-style helpers for the Due Items panel
const UNIT_LABELS: Record<SupplyUnit, string> = { Ea: 'EA', Pair: 'PR', Set: 'SET' };
const qtyWithUnit = (qty: number, unit: SupplyUnit) => `${qty} (${UNIT_LABELS[unit]})`;

const DUE_MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

// Format an ISO date like the IIMS table: "16 Nov 2026"
const formatDueDate = (isoDate: string): string => {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('T')[0].split('-').map(Number);
  if (!y || !m || !d) return '—';
  return `${d} ${DUE_MONTH_NAMES[m - 1]} ${y}`;
};

// Row background bands by lifetime (months), modeled on the IIMS due items page
const LIFETIME_BANDS: Record<number, string> = {
  6: '#bbf7c9',
  9: '#bfdbfe',
  12: '#ccfbf1',
  18: '#dbeafe',
  24: '#fef08a',
  36: '#fef3c7',
  60: '#fed7aa',
};
const lifetimeBand = (cycleMonths: number) => LIFETIME_BANDS[cycleMonths] || '#f8fafc';

export const SuppliesModule: React.FC = () => {
  const { data, addSupplyItem, updateSupplyItem, deleteSupplyItem, issueSupplyItem } = useApp();

  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'due_now' | 'due' | 'soon' | 'not_due'>('all');

  // Modals state
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SupplyItem | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);

  const [issueItemModalTarget, setIssueItemModalTarget] = useState<SupplyItem | null>(null);
  const [issueDate, setIssueDate] = useState(toISODate());
  const [issueQty, setIssueQty] = useState('1');
  const [issueRemarks, setIssueRemarks] = useState('');

  const [historyItemTarget, setHistoryItemTarget] = useState<SupplyItem | null>(null);

  // Form state for add/edit item
  const [serNoInput, setSerNoInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [cycleInput, setCycleInput] = useState('6');
  const [lastDateInput, setLastDateInput] = useState(toISODate());
  const [maxQtyInput, setMaxQtyInput] = useState('1');
  const [unitInput, setUnitInput] = useState<SupplyUnit>('Ea');
  const [remarksInput, setRemarksInput] = useState('');
  const [formError, setFormError] = useState('');

  const todayStr = toISODate();
  const warningDays = data.settings?.defaultDueWarningDays || 30;

  // Compute table data with exact mathematical formulas
  const processedItems = useMemo(() => {
    return data.supplyItems
      .filter(item => !item.deleted)
      .map(item => {
        // Next Due Date = Last Issue Date + Issue Cycle (months)
        const nextDueDate = addMonthsToDate(item.lastIssueDate, item.cycleMonths);

        // Days calculation
        // diffDays = Next Due Date - Today
        const diffDays = getDaysDifference(nextDueDate, todayStr);

        // Days Left = Next Due Date - Today (min 0)
        const daysLeft = Math.max(0, diffDays);

        // Days Over = Today - Next Due Date (min 0)
        const daysOver = Math.max(0, -diffDays);

        // Status logic:
        // "Item Due" (green) when today >= Next Due Date (diffDays <= 0)
        // "Due Soon" (blue) when due date is within 30 days (0 < diffDays <= warningDays)
        // "Not Due" (red) otherwise (diffDays > warningDays)
        let status: 'Item Due' | 'Due Soon' | 'Not Due' = 'Not Due';
        if (diffDays <= 0) {
          status = 'Item Due';
        } else if (diffDays <= warningDays) {
          status = 'Due Soon';
        } else {
          status = 'Not Due';
        }

        // Today's Max Issuable Qty = Max Issuable Qty if item is due, otherwise 0
        const todayMaxIssuableQty = status === 'Item Due' ? item.maxQty : 0;

        return {
          ...item,
          nextDueDate,
          daysLeft,
          daysOver,
          todayMaxIssuableQty,
          status,
          rawDiffDays: diffDays,
        };
      });
  }, [data.supplyItems, todayStr, warningDays]);

  // Aggregate counts for the Due Overview cards.
  // Derived from the same computed fields the table uses (status / daysOver):
  // "Item Due" splits into Overdue (due date already passed, daysOver > 0)
  // and Due Now (due date is today, daysOver === 0).
  const counts = useMemo(() => {
    let due = 0;
    let overdue = 0;
    let dueNow = 0;
    let soon = 0;
    let notDue = 0;
    processedItems.forEach(i => {
      if (i.status === 'Item Due') {
        due++;
        if (i.daysOver > 0) overdue++;
        else dueNow++;
      } else if (i.status === 'Due Soon') soon++;
      else notDue++;
    });
    return { due, overdue, dueNow, soon, notDue, total: processedItems.length };
  }, [processedItems]);

  // Filtered for the IIMS-style Due Items table.
  // Default sort: Next Due Date ascending (most urgent first, overdue at the
  // top), with Ser No as the tie-breaker.
  const displayItems = useMemo(() => {
    return processedItems
      .filter(item => {
        if (statusFilter === 'overdue' && !(item.status === 'Item Due' && item.daysOver > 0)) return false;
        if (statusFilter === 'due_now' && !(item.status === 'Item Due' && item.daysOver === 0)) return false;
        if (statusFilter === 'due' && item.status !== 'Item Due') return false;
        if (statusFilter === 'soon' && item.status !== 'Due Soon') return false;
        if (statusFilter === 'not_due' && item.status !== 'Not Due') return false;

        return true;
      })
      .sort((a, b) =>
        a.nextDueDate < b.nextDueDate ? -1
          : a.nextDueDate > b.nextDueDate ? 1
            : a.serNo - b.serNo
      );
  }, [processedItems, statusFilter]);

  // Item history records
  const currentItemHistory = useMemo(() => {
    if (!historyItemTarget) return [];
    return data.supplyHistory
      .filter(h => !h.deleted && h.itemId === historyItemTarget.id)
      .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime());
  }, [data.supplyHistory, historyItemTarget]);

  // Handlers
  const openAddItemModal = () => {
    setEditingItem(null);
    const maxSer = data.supplyItems.reduce((m, i) => (!i.deleted && i.serNo > m ? i.serNo : m), 0);
    setSerNoInput((maxSer + 1).toString());
    setNameInput('');
    setCycleInput('6');
    setLastDateInput(todayStr);
    setMaxQtyInput('1');
    setUnitInput('Ea');
    setRemarksInput('');
    setFormError('');
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: SupplyItem) => {
    setEditingItem(item);
    setSerNoInput(item.serNo.toString());
    setNameInput(item.name);
    setCycleInput(item.cycleMonths.toString());
    setLastDateInput(item.lastIssueDate);
    setMaxQtyInput(item.maxQty.toString());
    setUnitInput(item.unit);
    setRemarksInput(item.remarks || '');
    setFormError('');
    setIsItemModalOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setFormError('Please enter an item name');
      return;
    }
    const cycle = parseInt(cycleInput, 10);
    const maxQty = parseInt(maxQtyInput, 10);
    const ser = parseInt(serNoInput, 10) || 1;

    if (isNaN(cycle) || cycle <= 0) {
      setFormError('Issue cycle must be at least 1 month');
      return;
    }

    if (editingItem) {
      updateSupplyItem(editingItem.id, {
        serNo: ser,
        name: nameInput.trim(),
        cycleMonths: cycle,
        lastIssueDate: lastDateInput,
        maxQty: maxQty || 1,
        unit: unitInput,
        remarks: remarksInput.trim() || undefined,
      });
    } else {
      addSupplyItem({
        serNo: ser,
        name: nameInput.trim(),
        cycleMonths: cycle,
        lastIssueDate: lastDateInput,
        maxQty: maxQty || 1,
        unit: unitInput,
        remarks: remarksInput.trim() || undefined,
      });
    }
    setIsItemModalOpen(false);
  };

  const openIssueModal = (item: SupplyItem) => {
    setIssueItemModalTarget(item);
    setIssueDate(todayStr);
    setIssueQty(item.maxQty.toString());
    setIssueRemarks(`Issued official periodic entitlement`);
  };

  const handleConfirmIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueItemModalTarget) return;
    const qty = parseInt(issueQty, 10) || 1;
    issueSupplyItem(issueItemModalTarget.id, issueDate, qty, issueRemarks.trim() || undefined);
    setIssueItemModalTarget(null);
  };

  return (
    <div className="space-y-6 pb-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-100 flex items-center gap-2">
            <PackageCheck className="w-6 h-6 text-emerald-400" />
            Supply Items Tracker
          </h2>
          <p className="text-xs text-slate-400">
            Your issued kit at a glance — what is due, what is overdue, and when each item is next due
          </p>
        </div>

        <button
          onClick={openAddItemModal}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs shadow-md shadow-emerald-500/20 active:scale-95 transition"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Add Supply Item</span>
        </button>
      </div>

      {/* Due Overview — colour-coded summary cards (tap a card to filter the table) */}
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-2 md:mb-2.5 px-0.5">
          <h3 className="text-[13px] md:text-sm font-bold text-slate-200">Due Overview</h3>
          <span className="text-[9px] md:text-[10px] text-slate-500">Tap a card to filter the list below</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 md:gap-4">
          {/* Overdue (red) — due date already passed */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'overdue' ? 'all' : 'overdue')}
            className={`p-3 md:p-3.5 rounded-xl border cursor-pointer transition ${
              statusFilter === 'overdue' ? 'bg-red-950/60 border-red-500' : 'bg-slate-900 border-slate-800 hover:border-red-500/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] md:text-xs text-red-400 font-semibold">Overdue</span>
              <AlertCircle className="w-3.5 h-3.5 text-red-400" />
            </div>
            <div className="text-xl md:text-3xl font-extrabold font-mono text-red-300 mt-0.5">
              {counts.overdue}
            </div>
            <span className="text-[9px] md:text-[10px] text-red-400/80">Past due date — already due</span>
          </div>

          {/* Due Now (green) — due date is today, issuable today */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'due_now' ? 'all' : 'due_now')}
            className={`p-3 md:p-3.5 rounded-xl border cursor-pointer transition ${
              statusFilter === 'due_now' ? 'bg-emerald-950/60 border-emerald-500' : 'bg-slate-900 border-slate-800 hover:border-emerald-500/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] md:text-xs text-emerald-400 font-semibold">Due Now</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            </div>
            <div className="text-xl md:text-3xl font-extrabold font-mono text-emerald-300 mt-0.5">
              {counts.dueNow}
            </div>
            <span className="text-[9px] md:text-[10px] text-emerald-400/80">Due today · ready to issue</span>
          </div>

          {/* Due in Next 30 Days (amber) — the existing "Due Soon" window */}
          <div
            onClick={() => setStatusFilter(statusFilter === 'soon' ? 'all' : 'soon')}
            className={`p-3 md:p-3.5 rounded-xl border cursor-pointer transition ${
              statusFilter === 'soon' ? 'bg-amber-950/60 border-amber-500' : 'bg-slate-900 border-slate-800 hover:border-amber-500/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] md:text-xs text-amber-400 font-semibold">Due in Next {warningDays} Days</span>
              <Clock className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-xl md:text-3xl font-extrabold font-mono text-amber-300 mt-0.5">
              {counts.soon}
            </div>
            <span className="text-[9px] md:text-[10px] text-amber-400/80">Coming due soon</span>
          </div>

          {/* Total Items */}
          <div
            onClick={() => setStatusFilter('all')}
            className={`p-3 md:p-3.5 rounded-xl border cursor-pointer transition ${
              statusFilter === 'all' ? 'bg-slate-800 border-teal-500/50' : 'bg-slate-900 border-slate-800 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] md:text-xs text-slate-400">Total Items</span>
              <PackageCheck className="w-3.5 h-3.5 text-teal-400" />
            </div>
            <div className="text-xl md:text-3xl font-bold font-mono text-slate-100 mt-0.5">
              {counts.total}
            </div>
            <span className="text-[9px] md:text-[10px] text-slate-500">All registered items</span>
          </div>
        </div>
      </div>

      {/* IIMS-style Due Items Panel */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden shadow-sm text-slate-800">
        {/* Due Items Table — scrolls in both directions; the heading row
            stays fixed (sticky) while the item rows scroll under it */}
        <div className="overflow-auto max-h-[65vh]">
          <table className="w-full min-w-[780px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#2f9be8] text-white font-bold">
                <th className="py-3 px-3 text-center whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Ser No</th>
                <th className="py-3 px-4 whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Item Name</th>
                <th className="py-3 px-3 text-center whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Scale</th>
                <th className="py-3 px-3 text-center whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Lifetime</th>
                <th className="py-3 px-3 text-center whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Current/Next Due Date</th>
                <th className="py-3 px-3 text-center whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Max. Issuable Qty</th>
                <th className="py-3 px-3 text-center whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Current/Today's Due Qty</th>
                <th className="py-3 px-3 text-center whitespace-nowrap sticky top-0 z-10 bg-[#2f9be8]">Action</th>
              </tr>
            </thead>
            <tbody>
              {displayItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 bg-white">
                    No supply items match the selected filter.
                  </td>
                </tr>
              ) : (
                displayItems.map(item => {
                  const scaleLabel = qtyWithUnit(item.maxQty, item.unit);
                  // Overdue = already due and the due date has passed; Due Now = due date is today
                  const isOverdue = item.status === 'Item Due' && item.daysOver > 0;
                  const isDueNow = item.status === 'Item Due' && item.daysOver === 0;
                  return (
                    <tr
                      key={item.id}
                      style={{ backgroundColor: lifetimeBand(item.cycleMonths) }}
                      className="border-t border-white/60 hover:brightness-[0.98] transition"
                    >
                      {/* Ser No */}
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-600">
                        {item.serNo}
                      </td>

                      {/* Item Name & remarks */}
                      <td className="py-3 px-4 font-medium text-slate-800">
                        <div className="font-semibold">{item.name}</div>
                        {item.remarks && (
                          <div className="text-[10px] text-slate-500 italic mt-0.5 truncate max-w-xs">
                            {item.remarks}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>
                            Status: <span className={`font-bold ${isOverdue ? 'text-red-700' : ''}`}>{item.status}</span>
                            {isOverdue ? ` · ${item.daysOver} days over` : ''}
                            {isDueNow ? ' · Due today' : ''}
                            {item.status !== 'Item Due' && item.daysLeft > 0 ? ` · ${item.daysLeft} days left` : ''}
                          </span>
                          {isOverdue && (
                            <span className="px-1.5 py-px rounded-full bg-red-600 text-white text-[9px] font-bold uppercase tracking-wide">
                              Overdue
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Scale = Max Qty (Unit) */}
                      <td className="py-3 px-3 text-center font-mono text-slate-700">
                        {scaleLabel}
                      </td>

                      {/* Lifetime */}
                      <td className="py-3 px-3 text-center text-slate-700 whitespace-nowrap">
                        {item.cycleMonths} Months
                      </td>

                      {/* Current/Next Due Date — bold red when overdue */}
                      <td className={`py-3 px-3 text-center whitespace-nowrap ${isOverdue ? 'font-extrabold text-red-700' : 'font-semibold text-slate-800'}`}>
                        {formatDueDate(item.nextDueDate)}
                      </td>

                      {/* Max. Issuable Qty */}
                      <td className="py-3 px-3 text-center font-mono font-semibold text-slate-700">
                        {scaleLabel}
                      </td>

                      {/* Current/Today's Due Qty */}
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-800">
                        {qtyWithUnit(item.todayMaxIssuableQty, item.unit)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setHistoryItemTarget(item)}
                            className="px-3.5 py-1.5 rounded-full bg-[#2f9be8] hover:bg-[#1e87d6] text-white text-[11px] font-semibold shadow-sm active:scale-95 transition"
                            title="View details & issue history"
                          >
                            Details
                          </button>

                          {/* Issue */}
                          <button
                            onClick={() => openIssueModal(item)}
                            className="p-1.5 rounded-lg text-teal-700 hover:bg-white/70 transition"
                            title="Issue this item now"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>

                          {/* Edit */}
                          <button
                            onClick={() => openEditItemModal(item)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-700 hover:bg-white/70 transition"
                            title="Edit Item"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => setDeletingItemId(item.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-white/70 transition"
                            title="Delete Item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Supply Item Modal */}
      <Modal
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
        title={editingItem ? 'Edit Supply Item' : 'Add Supply Item'}
        subtitle="Configure entitlement cycle and maximum issuable quantity"
        maxWidth="md"
      >
        <form onSubmit={handleSaveItem} className="space-y-3">
          {formError && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-4 gap-2">
            <div className="col-span-1">
              <label className="block text-xs font-medium text-slate-300 mb-1">Ser No *</label>
              <input
                type="number"
                required
                value={serNoInput}
                onChange={(e) => setSerNoInput(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 font-mono"
              />
            </div>
            <div className="col-span-3">
              <label className="block text-xs font-medium text-slate-300 mb-1">Item Name *</label>
              <input
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Shoes BL, Socks Nylon BL, Towel Hand"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Issue Cycle (Months) *</label>
              <input
                type="number"
                required
                min={1}
                value={cycleInput}
                onChange={(e) => setCycleInput(e.target.value)}
                placeholder="e.g. 6, 9, 48"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Last Issue Date *</label>
              <input
                type="date"
                required
                value={lastDateInput}
                onChange={(e) => setLastDateInput(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Max Issuable Qty *</label>
              <input
                type="number"
                required
                min={1}
                value={maxQtyInput}
                onChange={(e) => setMaxQtyInput(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Unit *</label>
              <select
                value={unitInput}
                onChange={(e) => setUnitInput(e.target.value as SupplyUnit)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
              >
                <option value="Ea">Ea (Each)</option>
                <option value="Pair">Pair</option>
                <option value="Set">Set</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Remarks</label>
            <input
              type="text"
              value={remarksInput}
              onChange={(e) => setRemarksInput(e.target.value)}
              placeholder="e.g. Black nylon official issue"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setIsItemModalOpen(false)}
              className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs"
            >
              {editingItem ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Issue Item Action Modal */}
      <Modal
        isOpen={!!issueItemModalTarget}
        onClose={() => setIssueItemModalTarget(null)}
        title="Issue Item"
        subtitle={`Item: ${issueItemModalTarget?.name}`}
        maxWidth="md"
      >
        <form onSubmit={handleConfirmIssue} className="space-y-3">
          <p className="text-xs text-slate-300">
            Issuing this item will update the <strong>Last Issue Date</strong> to the selected date and calculate the next due date forward by {issueItemModalTarget?.cycleMonths} months.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Issue Date *</label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Issued Quantity ({issueItemModalTarget?.unit}) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={issueQty}
                onChange={(e) => setIssueQty(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-emerald-400 font-mono font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Issue Remarks / Reference</label>
            <input
              type="text"
              value={issueRemarks}
              onChange={(e) => setIssueRemarks(e.target.value)}
              placeholder="e.g. Periodic replacement issued"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setIssueItemModalTarget(null)}
              className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs"
            >
              Confirm Issue
            </button>
          </div>
        </form>
      </Modal>

      {/* History Modal */}
      <Modal
        isOpen={!!historyItemTarget}
        onClose={() => setHistoryItemTarget(null)}
        title="Issue History"
        subtitle={`Item: ${historyItemTarget?.name}`}
        maxWidth="md"
      >
        <div className="space-y-3">
          {currentItemHistory.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No historical issues recorded yet. The initial issue date was {historyItemTarget ? formatDateDDMMMYY(historyItemTarget.lastIssueDate) : '—'}.
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {currentItemHistory.map(h => (
                <div
                  key={h.id}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-200">
                      {formatDateDDMMMYY(h.issueDate)}
                    </div>
                    {h.remarks && (
                      <div className="text-[11px] text-slate-400 mt-0.5">{h.remarks}</div>
                    )}
                  </div>
                  <div className="font-mono font-bold text-emerald-400">
                    +{h.qty} {historyItemTarget?.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Delete Item Confirmation */}
      <ConfirmModal
        isOpen={!!deletingItemId}
        onClose={() => setDeletingItemId(null)}
        onConfirm={() => {
          if (deletingItemId) deleteSupplyItem(deletingItemId);
        }}
        title="Delete Supply Item"
        message="Are you sure you want to delete this supply item and its calculation cycle?"
      />
    </div>
  );
};
