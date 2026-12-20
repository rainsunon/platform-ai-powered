import React, { useState } from 'react';
import { useLedgerStore } from '../store/useLedgerStore';
import { translations } from '../i18n/translations';
import { StatusBadge } from '../components/common/Badge';
import { Invoice, InvoiceItem, InvoiceStatus } from '../types';
import { 
  Plus, 
  Search, 
  FileText, 
  Database, 
  CheckCircle, 
  Download, 
  X, 
  Trash2, 
  Calendar, 
  Building, 
  Mail, 
  Receipt,
  Edit3,
  Copy,
  Shield,
  UserCheck,
  Building2,
  DollarSign
} from 'lucide-react';

export default function InvoicingScreen() {
  const { 
    language, 
    createInvoice, 
    editInvoice,
    deleteInvoice,
    duplicateInvoice,
    changeInvoiceStatus,
    markInvoicePaid, 
    openJsonbInspector, 
    formatCurrencyAmount,
    userRole,
    activeClientId,
    clients,
    members,
    activeMemberId,
    getVisibleInvoices
  } = useLedgerStore();

  const t = translations[language];

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Create Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-2026-0${Math.floor(100 + Math.random() * 900)}`);
  const [clientName, setClientName] = useState('Apex Horizon Capital LLC');
  const [clientEmail, setClientEmail] = useState('treasury@apexhorizon.com');
  const [dueDate, setDueDate] = useState('2026-10-15');
  const [lineItems, setLineItems] = useState<Array<Omit<InvoiceItem, 'id'> & { id: string }>>([
    { id: '1', description: 'Enterprise Platform Subscription - Annual Tier', quantity: 1, unitPrice: 12000, taxRate: 0.0825, total: 12000 },
  ]);

  // Edit Modal State
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editFormData, setEditFormData] = useState({
    clientName: '',
    clientEmail: '',
    dueDate: '',
    status: 'PENDING' as InvoiceStatus,
    totalAmount: 0,
    memo: '',
  });

  const activeClient = clients.find((c) => c.id === activeClientId) || clients[0];
  const activeMember = members.find((m) => m.id === activeMemberId) || members[0];

  const canCreateInvoices = userRole === 'ADMIN' || (userRole === 'MEMBER' && activeMember.rights.canManageInvoices);
  const canEditInvoices = userRole === 'ADMIN' || (userRole === 'MEMBER' && activeMember.rights.canManageInvoices);
  const canDeleteInvoices = userRole === 'ADMIN';

  // Role visibility gating
  const visibleInvoices = getVisibleInvoices();

  // Calculations for Create Modal
  const subtotal = lineItems.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0);
  const taxTotal = lineItems.reduce((acc, item) => acc + (item.quantity * item.unitPrice * item.taxRate), 0);
  const totalAmount = subtotal + taxTotal;

  const handleAddLineItem = () => {
    setLineItems([
      ...lineItems,
      {
        id: String(Date.now()),
        description: '',
        quantity: 1,
        unitPrice: 1000,
        taxRate: 0.0825,
        total: 1000,
      },
    ]);
  };

  const handleRemoveLineItem = (id: string) => {
    if (lineItems.length === 1) return;
    setLineItems(lineItems.filter((item) => item.id !== id));
  };

  const handleLineItemChange = (id: string, field: string, value: any) => {
    setLineItems(
      lineItems.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unitPrice') {
          updated.total = updated.quantity * updated.unitPrice;
        }
        return updated;
      })
    );
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName || !clientEmail || lineItems.length === 0) return;

    createInvoice({
      invoiceNumber,
      clientName,
      clientEmail,
      issueDate: new Date().toISOString().split('T')[0],
      dueDate,
      subtotal,
      taxTotal,
      totalAmount,
      currency: 'USD',
      status: 'PENDING',
      items: lineItems.map((item) => ({
        id: `item-${Date.now()}-${Math.random()}`,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        taxRate: item.taxRate,
        total: item.total,
      })),
      jsonbPayload: {
        payment_terms_days: 30,
        payment_terms: 'Net 30',
        billing_address: {
          street: '100 Wall Street, Floor 32',
          city: 'New York',
          state: 'NY',
          zip: '10005',
          country: 'USA'
        },
        wire_routing: {
          beneficiary_bank: 'JPMorgan Chase NY',
          swift: 'CHASUS33',
        },
        billing_entity: 'LedgerSpine Global Inc',
        originating_role: userRole,
      },
    });

    setIsModalOpen(false);
    setInvoiceNumber(`INV-2026-0${Math.floor(100 + Math.random() * 900)}`);
  };

  const handleOpenEdit = (inv: Invoice) => {
    setEditingInvoice(inv);
    setEditFormData({
      clientName: inv.clientName,
      clientEmail: inv.clientEmail,
      dueDate: inv.dueDate,
      status: inv.status,
      totalAmount: inv.totalAmount,
      memo: (inv.jsonbPayload?.notes as string) || '',
    });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice) return;

    editInvoice(editingInvoice.id, {
      clientName: editFormData.clientName,
      clientEmail: editFormData.clientEmail,
      dueDate: editFormData.dueDate,
      status: editFormData.status,
      totalAmount: Number(editFormData.totalAmount),
      jsonbPayload: {
        ...editingInvoice.jsonbPayload,
        notes: editFormData.memo,
        last_modified_by: `${userRole.toLowerCase()}_user`,
      },
    });

    setEditingInvoice(null);
  };

  // Filter Invoices
  const filteredInvoices = visibleInvoices.filter((inv) => {
    const matchesSearch =
      inv.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.clientEmail.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || inv.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const totalOutstanding = filteredInvoices
    .filter((i) => i.status === 'PENDING' || i.status === 'OVERDUE')
    .reduce((acc, i) => acc + i.totalAmount, 0);

  const totalPaid = filteredInvoices
    .filter((i) => i.status === 'PAID')
    .reduce((acc, i) => acc + i.totalAmount, 0);

  return (
    <div className="space-y-6">
      {/* Role Context Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <div className={`p-1.5 rounded-md ${
            userRole === 'ADMIN' ? 'bg-amber-100 text-amber-900' : userRole === 'MEMBER' ? 'bg-indigo-100 text-indigo-900' : 'bg-emerald-100 text-emerald-900'
          }`}>
            {userRole === 'ADMIN' && <Shield className="w-4 h-4" />}
            {userRole === 'MEMBER' && <UserCheck className="w-4 h-4" />}
            {userRole === 'CLIENT' && <Building2 className="w-4 h-4" />}
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-800 flex items-center gap-2">
              <span>Current Role: {userRole}</span>
              {userRole === 'CLIENT' && (
                <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-mono">
                  {activeClient.name} (Client Invoice Portal)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {userRole === 'ADMIN' && 'Full permissions: Generate, edit, duplicate, change status, and delete institutional client invoices.'}
              {userRole === 'MEMBER' && `Member mode (${activeMember.name}): Assist clients by issuing, editing, and managing their invoice cycles.`}
              {userRole === 'CLIENT' && 'Client isolation active: Only invoices issued to your organization are visible for settlement.'}
            </p>
          </div>
        </div>

        {canCreateInvoices && (
          <button
            id="create-invoice-btn"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.invoicing.createInvoice}</span>
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Total Receivables Volume</span>
            <DollarSign className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold font-headline text-slate-900 tabular-nums">
            {formatCurrencyAmount(filteredInvoices.reduce((acc, i) => acc + i.totalAmount, 0))}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {filteredInvoices.length} invoices generated
          </div>
        </div>

        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Pending / In Flight</span>
            <Receipt className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold font-headline text-amber-600 tabular-nums">
            {formatCurrencyAmount(totalOutstanding)}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Awaiting bank settlement
          </div>
        </div>

        <div className="p-4 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Cleared &amp; Collected</span>
            <CheckCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold font-headline text-emerald-600 tabular-nums">
            {formatCurrencyAmount(totalPaid)}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Reconciled via automated bank feed
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search invoice number, client..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-[6px] border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 bg-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter invoices by status"
            className="px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs bg-white text-slate-700 font-medium focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">Paid</option>
            <option value="PENDING">Pending</option>
            <option value="OVERDUE">Overdue</option>
            <option value="DRAFT">Draft</option>
          </select>
          <span className="text-xs text-slate-400 font-mono whitespace-nowrap">
            {filteredInvoices.length} invoices
          </span>
        </div>
      </div>

      {/* Invoices List with Expanded Action Column */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-4">{t.invoicing.invoiceNumber}</th>
                <th className="py-2.5 px-4">{t.invoicing.client}</th>
                <th className="py-2.5 px-4">Issue Date</th>
                <th className="py-2.5 px-4">{t.invoicing.dueDate}</th>
                <th className="py-2.5 px-4 text-right">{t.invoicing.amount}</th>
                <th className="py-2.5 px-4">{t.invoicing.status}</th>
                <th className="py-2.5 px-4">JSONB Items</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {inv.invoiceNumber}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{inv.clientName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{inv.clientEmail}</div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 font-mono">{inv.issueDate}</td>
                  <td className="py-3.5 px-4 text-slate-500 font-mono">{inv.dueDate}</td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums text-sm">
                    {formatCurrencyAmount(inv.totalAmount)}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={inv.status} />
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {inv.items.length} line items
                    </span>
                  </td>

                  {/* Expanded Action Column: Edit, Delete, Duplicate, Status, Mark Paid, JSONB */}
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {/* Mark Paid (Quick Action) */}
                      {inv.status !== 'PAID' && canEditInvoices && (
                        <button
                          onClick={() => markInvoicePaid(inv.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
                          title="Mark Invoice Paid"
                        >
                          <CheckCircle className="w-3 h-3" />
                          <span>Pay</span>
                        </button>
                      )}

                      {/* Status Selector */}
                      <select
                        value={inv.status}
                        disabled={!canEditInvoices}
                        onChange={(e) => changeInvoiceStatus(inv.id, e.target.value as InvoiceStatus)}
                        className="text-[10px] font-semibold py-0.5 px-1.5 rounded border border-slate-200 bg-white text-slate-700"
                        title="Change Invoice Status"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="PAID">PAID</option>
                        <option value="OVERDUE">OVERDUE</option>
                        <option value="DRAFT">DRAFT</option>
                      </select>

                      {/* Edit Action */}
                      <button
                        onClick={() => handleOpenEdit(inv)}
                        disabled={!canEditInvoices}
                        title="Edit Invoice"
                        className={`p-1.5 rounded transition-colors ${
                          canEditInvoices
                            ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer'
                            : 'text-slate-300 cursor-not-allowed'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      {/* Duplicate Action */}
                      <button
                        onClick={() => duplicateInvoice(inv.id)}
                        disabled={!canCreateInvoices}
                        title="Clone / Duplicate Invoice"
                        className={`p-1.5 rounded transition-colors ${
                          canCreateInvoices
                            ? 'text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer'
                            : 'text-slate-300 cursor-not-allowed'
                        }`}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete Action */}
                      <button
                        onClick={() => deleteInvoice(inv.id)}
                        disabled={!canDeleteInvoices}
                        title={canDeleteInvoices ? "Delete Invoice" : "Admin rights required to delete"}
                        className={`p-1.5 rounded transition-colors ${
                          canDeleteInvoices
                            ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50 cursor-pointer'
                            : 'text-slate-300 cursor-not-allowed'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {/* JSONB Inspector */}
                      <button
                        onClick={() => openJsonbInspector(`${inv.invoiceNumber} - ${inv.clientName}`, {
                          invoice_id: inv.id,
                          line_items: inv.items,
                          ...inv.jsonbPayload,
                        })}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors shadow-2xs"
                      >
                        <Database className="w-3 h-3 text-indigo-600" />
                        JSONB
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900 font-headline">
                  Generate Client Invoice with JSONB Line Items
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Invoice Identifier
                  </label>
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs font-mono font-bold text-slate-900 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client Organization Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Apex Horizon Capital LLC"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Billing Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="billing@apexhorizon.com"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-[6px] border border-slate-200 text-xs text-slate-900"
                  />
                </div>
              </div>

              {/* Line Items Builder (Nested JSONB Structure) */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 uppercase font-mono tracking-wider">
                    Invoice Line Items (Stored in Postgres JSONB)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="inline-flex items-center gap-1 text-xs text-indigo-600 font-semibold hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {lineItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-[6px] border border-slate-200"
                    >
                      <div className="col-span-6">
                        <input
                          type="text"
                          required
                          placeholder="Item Description"
                          value={item.description}
                          onChange={(e) => handleLineItemChange(item.id, 'description', e.target.value)}
                          className="w-full px-2.5 py-1 rounded-[4px] border border-slate-200 text-xs bg-white"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          required
                          min="1"
                          placeholder="Qty"
                          value={item.quantity}
                          onChange={(e) => handleLineItemChange(item.id, 'quantity', Number(e.target.value))}
                          className="w-full px-2 py-1 rounded-[4px] border border-slate-200 text-xs font-mono bg-white"
                        />
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          required
                          min="0"
                          placeholder="Unit Price"
                          value={item.unitPrice}
                          onChange={(e) => handleLineItemChange(item.id, 'unitPrice', Number(e.target.value))}
                          className="w-full px-2 py-1 rounded-[4px] border border-slate-200 text-xs font-mono bg-white"
                        />
                      </div>
                      <div className="col-span-1 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveLineItem(item.id)}
                          disabled={lineItems.length === 1}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="pt-3 border-t border-slate-200 space-y-1 text-right text-xs">
                <div className="text-slate-500">
                  Subtotal: <span className="font-mono text-slate-800">{formatCurrencyAmount(subtotal)}</span>
                </div>
                <div className="text-slate-500">
                  Tax (8.25%): <span className="font-mono text-slate-800">{formatCurrencyAmount(taxTotal)}</span>
                </div>
                <div className="text-sm font-bold text-slate-900 pt-1">
                  Total Due: <span className="font-mono text-indigo-600 font-headline">{formatCurrencyAmount(totalAmount)}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-[6px] border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-[6px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs"
                >
                  Issue Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Invoice Modal */}
      {editingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900 font-headline">
                  Edit Invoice: {editingInvoice.invoiceNumber}
                </h3>
              </div>
              <button
                onClick={() => setEditingInvoice(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Client Organization</label>
                <input
                  type="text"
                  required
                  value={editFormData.clientName}
                  onChange={(e) => setEditFormData({ ...editFormData, clientName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Contact Email</label>
                <input
                  type="email"
                  required
                  value={editFormData.clientEmail}
                  onChange={(e) => setEditFormData({ ...editFormData, clientEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={editFormData.dueDate}
                    onChange={(e) => setEditFormData({ ...editFormData, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value as InvoiceStatus })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="PAID">PAID</option>
                    <option value="OVERDUE">OVERDUE</option>
                    <option value="DRAFT">DRAFT</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Total Amount ($)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editFormData.totalAmount}
                  onChange={(e) => setEditFormData({ ...editFormData, totalAmount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes / Wire Memo</label>
                <textarea
                  rows={2}
                  value={editFormData.memo}
                  onChange={(e) => setEditFormData({ ...editFormData, memo: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingInvoice(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
