import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Trash2,
  UploadCloud,
  FileText,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  Save,
  Send,
  Loader2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { documentService } from '../services/documentService';

export default function CreateRequisition() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const { requisitions, saveRequisition, suppliers, organization, addToast } = useApp();
  const { currentUser } = useAuth();

  const existingReq = isEditing ? requisitions.find((r) => r.id === id) : null;

  const [formData, setFormData] = useState({
    title: '',
    department: 'Engineering',
    requiredDate: '',
    priority: 'Medium',
    justification: '',
    preferredSupplierId: '',
    deliveryLocation: '',
    taxRate: 7.5,
  });

  const [items, setItems] = useState([
    {
      id: 1,
      name: '',
      description: '',
      quantity: 1,
      unit: 'Units',
      unitPrice: 0,
      totalPrice: 0,
    },
  ]);

  const [attachments, setAttachments] = useState([]);
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (existingReq) {
      setFormData({
        title: existingReq.title || '',
        department: existingReq.department || 'Engineering',
        requiredDate: existingReq.requiredDate || '',
        priority: existingReq.priority || 'Medium',
        justification: existingReq.justification || '',
        preferredSupplierId: existingReq.preferredSupplierId || '',
        deliveryLocation: existingReq.deliveryLocation || '',
        taxRate: existingReq.taxRate ?? 7.5,
      });
      if (existingReq.items?.length) {
        setItems(
          existingReq.items.map((itm, i) => ({
            id: itm.id || i + 1,
            name: itm.name,
            description: itm.description || '',
            quantity: itm.quantity,
            unit: itm.unit || 'Units',
            unitPrice: itm.unitPrice,
            totalPrice: itm.totalPrice,
          }))
        );
      }
      setAttachments(existingReq.attachments || []);
    }
  }, [existingReq]);

  const handleItemChange = (index, field, value) => {
    const updated = items.map((itm, idx) => {
      if (idx !== index) return itm;
      const next = { ...itm, [field]: value };
      if (field === 'quantity' || field === 'unitPrice') {
        const q = parseFloat(field === 'quantity' ? value : next.quantity) || 0;
        const p = parseFloat(field === 'unitPrice' ? value : next.unitPrice) || 0;
        next.totalPrice = q * p;
      }
      return next;
    });
    setItems(updated);
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: Date.now(),
        name: '',
        description: '',
        quantity: 1,
        unit: 'Units',
        unitPrice: 0,
        totalPrice: 0,
      },
    ]);
  };

  const handleRemoveItem = (index) => {
    if (items.length <= 1) {
      addToast('A requisition must contain at least one line item.', 'error');
      return;
    }
    setItems(items.filter((_, idx) => idx !== index));
  };

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const meta = await documentService.uploadFile(
          file,
          `requisitions/${currentUser.organizationId}/${currentUser.id}`
        );
        uploaded.push(meta);
      }
      setAttachments((prev) => [...prev, ...uploaded]);
      addToast(`Uploaded ${uploaded.length} document(s) to Supabase Storage.`, 'success');
    } catch (err) {
      addToast(err.message || 'File upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const subtotal = items.reduce((acc, curr) => acc + (Number(curr.totalPrice) || 0), 0);
  const taxAmount = (subtotal * Number(formData.taxRate || 0)) / 100;
  const grandTotal = subtotal + taxAmount;

  const validateForm = (isDraft) => {
    const errs = {};
    if (!formData.title.trim()) errs.title = 'Requisition title is required';
    if (!formData.department) errs.department = 'Department is required';
    if (!isDraft) {
      if (!formData.requiredDate) errs.requiredDate = 'Required delivery date is required';
      if (!formData.justification.trim()) errs.justification = 'Business justification is required';
    }
    const hasInvalidItem = items.some(
      (itm) => !itm.name.trim() || Number(itm.quantity) <= 0 || Number(itm.unitPrice) <= 0
    );
    if (hasInvalidItem) {
      errs.items = 'All line items must have a valid name, quantity > 0, and unit price > 0';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handlePersist = async (status) => {
    const isDraft = status === 'Draft';
    if (!validateForm(isDraft)) {
      addToast('Please complete all required fields before saving.', 'error');
      return;
    }

    const matchedSupplier = suppliers.find((s) => s.id === formData.preferredSupplierId);

    setSubmitting(true);
    try {
      await saveRequisition({
        id: isEditing ? id : null,
        title: formData.title,
        department: formData.department,
        requiredDate: formData.requiredDate || null,
        priority: formData.priority,
        justification: formData.justification,
        preferredSupplierId: matchedSupplier?.id || null,
        preferredSupplier: matchedSupplier?.name || null,
        deliveryLocation: formData.deliveryLocation,
        taxRate: Number(formData.taxRate),
        status,
        items: items.map((itm) => ({
          name: itm.name,
          description: itm.description,
          quantity: Number(itm.quantity),
          unit: itm.unit,
          unitPrice: Number(itm.unitPrice),
        })),
        attachments,
      });
      navigate('/requisitions');
    } catch (err) {
      addToast(err.message || 'Failed to save requisition.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const directorLimit = Number(organization?.dofp_director_limit || 5000000);
  const leadLimit = Number(organization?.dofp_lead_limit || 500000);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/requisitions')}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
            title="Back to Requisitions"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              {isEditing ? `Edit Requisition ${existingReq?.code || ''}` : 'Create Requisition'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Requester: <strong className="text-slate-700">{currentUser?.name}</strong> • Persisted to Supabase with multi-tier DOFP routing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handlePersist('Draft')}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-slate-500" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handlePersist('Pending')}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm shadow-teal-600/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{isEditing ? 'Update & Submit' : 'Submit for Approval'}</span>
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handlePersist('Pending');
        }}
        className="space-y-6"
      >
        {/* Section 1 */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">1. Request Information</h3>
            <p className="text-xs text-slate-500 mt-0.5">Core procurement intent and business justification</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="md:col-span-2 space-y-1">
              <label className="font-semibold text-slate-700">
                Requisition Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="e.g. Dell Precision 5680 Workstations for Engineering Team"
                className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
                  errors.title ? 'border-rose-400 bg-rose-50/20' : 'border-slate-200'
                }`}
              />
              {errors.title && <p className="text-[11px] text-rose-500">{errors.title}</p>}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">
                Department <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                <option value="Engineering">Engineering</option>
                <option value="Information Technology">Information Technology</option>
                <option value="Facilities & Admin">Facilities & Admin</option>
                <option value="Operations">Operations</option>
                <option value="Marketing & Comms">Marketing & Comms</option>
                <option value="Human Resources">Human Resources</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Authenticated Requester</label>
              <input
                type="text"
                disabled
                value={currentUser?.name || ''}
                className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">
                Required Delivery Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={formData.requiredDate}
                onChange={(e) => setFormData({ ...formData, requiredDate: e.target.value })}
                className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
                  errors.requiredDate ? 'border-rose-400 bg-rose-50/20' : 'border-slate-200'
                }`}
              />
              {errors.requiredDate && <p className="text-[11px] text-rose-500">{errors.requiredDate}</p>}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Priority Level</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                <option value="Low">Low — Standard Replenishment</option>
                <option value="Medium">Medium — Scheduled Need</option>
                <option value="High">High — Project Milestone Dependency</option>
                <option value="Critical">Critical — Immediate Operational Impact</option>
              </select>
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="font-semibold text-slate-700">
                Business Justification & Impact <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={formData.justification}
                onChange={(e) => setFormData({ ...formData, justification: e.target.value })}
                placeholder="Explain operational necessity, ROI, or project requirement driving this requisition..."
                className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 ${
                  errors.justification ? 'border-rose-400 bg-rose-50/20' : 'border-slate-200'
                }`}
              />
              {errors.justification && <p className="text-[11px] text-rose-500">{errors.justification}</p>}
            </div>
          </div>
        </div>

        {/* Section 2: Line Items */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">2. Item Details & Specifications</h3>
              <p className="text-xs text-slate-500 mt-0.5">Specify individual goods, quantities, and unit estimates</p>
            </div>
            <button
              type="button"
              onClick={handleAddItem}
              className="px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>

          {errors.items && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errors.items}</span>
            </div>
          )}

          <div className="space-y-3">
            {items.map((item, index) => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/40 relative space-y-3"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 pb-1 border-b border-slate-200/60">
                  <span className="font-semibold text-slate-700">Line Item #{index + 1}</span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(index)}
                      className="text-rose-500 hover:text-rose-700 text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                  <div className="md:col-span-4 space-y-1">
                    <label className="font-medium text-slate-700">Item Name *</label>
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => handleItemChange(index, 'name', e.target.value)}
                      placeholder="e.g. Dell Precision 5680"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div className="md:col-span-3 space-y-1">
                    <label className="font-medium text-slate-700">Specification / Notes</label>
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                      placeholder="e.g. i9, 32GB RAM, 1TB SSD"
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div className="md:col-span-1 space-y-1">
                    <label className="font-medium text-slate-700">Qty</label>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 text-center font-mono focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-1 space-y-1">
                    <label className="font-medium text-slate-700">Unit</label>
                    <select
                      value={item.unit}
                      onChange={(e) => handleItemChange(index, 'unit', e.target.value)}
                      className="w-full px-1.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 text-xs focus:outline-none"
                    >
                      <option value="Units">Units</option>
                      <option value="Boxes">Boxes</option>
                      <option value="Licenses">Licenses</option>
                      <option value="Sets">Sets</option>
                      <option value="Hours">Hours</option>
                    </select>
                  </div>

                  <div className="md:col-span-2 space-y-1">
                    <label className="font-medium text-slate-700">Unit Price (BDT)</label>
                    <input
                      type="number"
                      min="0"
                      value={item.unitPrice}
                      onChange={(e) => handleItemChange(index, 'unitPrice', e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono text-right focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-1 space-y-1 text-right">
                    <label className="font-medium text-slate-500">Line Total</label>
                    <div className="py-1.5 font-bold font-mono text-slate-900 text-xs truncate">
                      ৳{(Number(item.totalPrice) || 0).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 3 & 4 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">3. Additional Information & Storage Uploads</h3>
              <p className="text-xs text-slate-500 mt-0.5">Supplier preference, logistics, and real Supabase Storage files</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Preferred Supplier (Optional)</label>
                <select
                  value={formData.preferredSupplierId}
                  onChange={(e) => setFormData({ ...formData, preferredSupplierId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none"
                >
                  <option value="">-- Open for competitive quotes --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Delivery Location</label>
                <input
                  type="text"
                  value={formData.deliveryLocation}
                  onChange={(e) => setFormData({ ...formData, deliveryLocation: e.target.value })}
                  placeholder={organization?.address || 'Enter delivery address'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2 space-y-2">
                <label className="font-semibold text-slate-700">Supporting Documents (Supabase Storage)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xlsx,.png,.jpg,.jpeg,.zip,.csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div
                  onClick={() => !uploading && fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 hover:border-teal-400 rounded-xl p-5 text-center bg-slate-50/50 hover:bg-teal-50/20 transition-all cursor-pointer"
                >
                  {uploading ? (
                    <Loader2 className="w-6 h-6 text-teal-600 mx-auto mb-1.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-6 h-6 text-teal-600 mx-auto mb-1.5" />
                  )}
                  <p className="text-xs font-semibold text-slate-800">
                    {uploading ? 'Uploading to private bucket...' : 'Click to attach supporting documents'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    PDF, DOCX, XLSX, PNG, JPG, ZIP up to 25MB
                  </p>
                </div>

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((file, i) => (
                      <div
                        key={i}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700"
                      >
                        <FileText className="w-3.5 h-3.5 text-teal-600" />
                        <span className="font-medium">{file.name}</span>
                        <span className="text-[11px] text-slate-500">({file.size})</span>
                        <button
                          type="button"
                          onClick={() => setAttachments(attachments.filter((_, idx) => idx !== i))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card flex flex-col justify-between">
            <div>
              <div className="border-b border-slate-100 pb-3 mb-4">
                <h3 className="text-sm font-bold text-slate-900">4. Cost Summary</h3>
                <p className="text-xs text-slate-500 mt-0.5">Server-verified calculation (BDT)</p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Subtotal ({items.length} items):</span>
                  <span className="font-mono font-semibold text-slate-800">
                    BDT {subtotal.toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span>VAT Rate (%):</span>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      step="0.5"
                      value={formData.taxRate}
                      onChange={(e) => setFormData({ ...formData, taxRate: Number(e.target.value) })}
                      className="w-16 px-1.5 py-0.5 bg-slate-50 border border-slate-200 rounded text-right font-mono text-[11px]"
                    />
                  </div>
                  <span className="font-mono font-semibold text-slate-800">
                    BDT {Math.round(taxAmount).toLocaleString()}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Total Estimated Amount</span>
                    <span className="text-[10px] text-slate-500">Re-verified on server</span>
                  </div>
                  <span className="text-lg font-bold font-mono text-teal-700">
                    BDT {Math.round(grandTotal).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="mt-5 p-3 rounded-xl bg-teal-50/70 border border-teal-200/80 text-[11px] text-teal-900 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>DOFP Authorization Route</span>
                </div>
                <p className="text-teal-800 leading-relaxed">
                  {grandTotal > leadLimit
                    ? `Exceeds Tier 1 limit (BDT ${leadLimit.toLocaleString()}). Multi-tier approval (Committee + Executive Director up to BDT ${directorLimit.toLocaleString()}) will automatically trigger.`
                    : `Within Tier 1 threshold (≤ BDT ${leadLimit.toLocaleString()}). Routes directly to Evaluation Committee sign-off.`}
                </p>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-100 mt-6 space-y-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{isEditing ? 'Update & Submit for Approval' : 'Submit for Approval'}</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handlePersist('Draft')}
                  className="w-1/2 py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/requisitions')}
                  className="w-1/2 py-2 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
