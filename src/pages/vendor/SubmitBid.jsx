import React, { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  UploadCloud,
  FileText,
  CheckCircle2,
  Send,
  Lock,
  Loader2,
  X,
  Save,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/Modal';
import { documentService } from '../../services/documentService';
import { formatDateTime } from '../../utils/formatters';

export default function SubmitBid() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const { tenders, bids, saveBidDraft, submitBid, addToast } = useApp();
  const { currentUser } = useAuth();

  const tender = tenders.find((t) => t.id === id || t.code === id) || null;
  const existingDraft = tender
    ? bids.find((b) => b.tenderId === tender.id && b.status === 'Draft')
    : null;
  const todayUtc = new Date().toISOString().split('T')[0];
  const isExpired = Boolean(tender?.submissionDeadline && tender.submissionDeadline < todayUtc);

  const [formData, setFormData] = useState({
    unitPrice: '',
    deliveryDays: '',
    warranty: '',
    paymentTerms: 'Net 30 Days',
    technicalProposalText: '',
    agreedToTerms: false,
  });

  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationModal, setConfirmationModal] = useState({ open: false, bid: null });

  useEffect(() => {
    if (existingDraft) {
      setFormData((prev) => ({
        ...prev,
        unitPrice: existingDraft.unitPrice || prev.unitPrice,
        deliveryDays: existingDraft.deliveryDays || prev.deliveryDays,
        warranty: existingDraft.warranty || prev.warranty,
        paymentTerms: existingDraft.paymentTerms || prev.paymentTerms,
        technicalProposalText: existingDraft.technicalProposalText || '',
      }));
      setUploadedFiles(existingDraft.attachments || []);
    }
  }, [existingDraft?.id]);

  if (!tender) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-xs text-slate-500">
        Tender not found or no longer accepting bids.
      </div>
    );
  }

  const totalBidAmount = Number(formData.unitPrice || 0) * (tender.quantity || 1);

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (!currentUser?.supplierId || !currentUser?.organizationId) {
      addToast('Your vendor account is missing an active supplier or organization context.', 'error');
      return;
    }

    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const meta = await documentService.uploadAnonymousBidFile(
          file,
          currentUser.organizationId,
          tender.id
        );
        uploaded.push(meta);
      }
      setUploadedFiles((prev) => [...prev, ...uploaded]);
      addToast(`Uploaded ${uploaded.length} sealed anonymous bid document(s).`, 'success');
    } catch (err) {
      addToast(err.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveDraft = async () => {
    if (Number(formData.unitPrice) <= 0 || Number(formData.deliveryDays) <= 0) {
      addToast('Please provide valid unit pricing and delivery lead time before saving a draft.', 'error');
      return;
    }
    setSavingDraft(true);
    try {
      await saveBidDraft({
        tenderId: tender.id,
        unitPrice: Number(formData.unitPrice),
        deliveryDays: Number(formData.deliveryDays),
        warranty: formData.warranty,
        paymentTerms: formData.paymentTerms,
        technicalProposalText: formData.technicalProposalText,
        attachments: uploadedFiles,
      });
    } catch (err) {
      addToast(err.message || 'Failed to save bid draft.', 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.agreedToTerms) {
      addToast('Please confirm the anti-collusion and legal integrity declaration.', 'error');
      return;
    }

    if (Number(formData.unitPrice) <= 0 || Number(formData.deliveryDays) <= 0) {
      addToast('Please provide valid unit pricing and delivery lead time.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitBid({
        tenderId: tender.id,
        unitPrice: Number(formData.unitPrice),
        deliveryDays: Number(formData.deliveryDays),
        warranty: formData.warranty,
        paymentTerms: formData.paymentTerms,
        technicalProposalText: formData.technicalProposalText,
        attachments: uploadedFiles,
      });
      setConfirmationModal({ open: true, bid: created });
    } catch (err) {
      addToast(err.message || 'Failed to submit sealed bid.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/vendor/tenders')}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">Submit Competitive Sealed Bid</h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1">
                <Lock className="w-3 h-3 text-teal-600" />
                Sealed Envelope Protocol
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tender: <strong className="text-slate-800">{tender.code}</strong> — {tender.title}
            </p>
          </div>
        </div>
      </div>

      {isExpired && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block text-sm">Submission Deadline Passed ({tender.submissionDeadline})</span>
            <p className="mt-0.5">
              Late bid submissions are rejected server-side by PostgreSQL. This tender is closed for new sealed bids.
            </p>
          </div>
        </div>
      )}

      <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-900 flex items-start gap-3">
        <Shield className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-bold block text-sm">Server-Generated Anonymous Token & Opaque Storage</span>
          Upon submission, PostgreSQL seals your bid, isolates your identity in a locked mapping table, assigns a randomized <code>BIDDER-XXXXXX</code> token, and stores documents under opaque UUID paths with redacted filenames so neither competitors nor evaluators can identify your company before authorized disclosure.
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1 */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">1. Tender Scope & Authenticated Vendor</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Tender Scope</span>
              <div className="font-bold text-slate-900">{tender.title}</div>
              <div className="text-slate-600">Deadline: {tender.submissionDeadline}</div>
              <div className="font-mono text-teal-700 font-bold">
                Ceiling: {tender.budgetFormatted} ({tender.quantity} {tender.unit})
              </div>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Bidding Entity</span>
              <div className="font-bold text-slate-900">{currentUser?.organization}</div>
              <div className="text-slate-600">Authorized Officer: {currentUser?.name}</div>
              <div className="text-slate-500">{currentUser?.email}</div>
            </div>
          </div>
        </div>

        {/* Section 2 */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">2. Technical Proposal & SLA</h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Technical Compliance Statement & Methodology *</label>
              <textarea
                rows={4}
                required
                value={formData.technicalProposalText}
                onChange={(e) => setFormData({ ...formData, technicalProposalText: e.target.value })}
                placeholder="Detail exact models, specifications, OEM certifications, and fulfillment plan..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Committed Delivery SLA (Business Days) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={formData.deliveryDays}
                  onChange={(e) => setFormData({ ...formData, deliveryDays: e.target.value === '' ? '' : Number(e.target.value) })}
                  placeholder="e.g. 14"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-center"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Warranty & Support Terms *</label>
                <input
                  type="text"
                  required
                  value={formData.warranty}
                  onChange={(e) => setFormData({ ...formData, warranty: e.target.value })}
                  placeholder="e.g. 24 Months Manufacturer Warranty"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3 */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">3. Financial Proposal (BDT)</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Quoted Unit Price (BDT) *</label>
              <input
                type="number"
                min="1"
                required
                value={formData.unitPrice}
                onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value === '' ? '' : Number(e.target.value) })}
                placeholder="Enter quoted unit price"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono text-right font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Quantity Required</label>
              <input
                type="text"
                disabled
                value={`${tender.quantity} ${tender.unit}`}
                className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono text-center"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Payment Terms *</label>
              <select
                value={formData.paymentTerms}
                onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
              >
                <option value="Net 45 Days">Net 45 Days</option>
                <option value="Net 30 Days">Net 30 Days</option>
                <option value="100% on Inspection & Sign-off">100% on Inspection & Sign-off</option>
                <option value="20% Advance, 80% on Delivery">20% Advance, 80% on Delivery</option>
              </select>
            </div>
          </div>

          <div className="p-4 bg-teal-50/50 rounded-xl border border-teal-200 flex items-center justify-between text-xs">
            <div>
              <span className="font-bold text-slate-900 text-sm block">Total Financial Quotation</span>
              <span className="text-[11px] text-slate-500">Server-verified upon sealed submission</span>
            </div>
            <span className="text-xl font-bold font-mono text-teal-800">
              BDT {totalBidAmount.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Section 4: Storage Uploads & Integrity Declaration */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-card space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">4. Sealed Documents & Integrity Declaration</h3>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xlsx,.png,.jpg,.jpeg,.zip"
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
              {uploading ? 'Encrypting & uploading to private vendor folder...' : 'Click to attach OEM certificates & BOQ schedules'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Private Supabase Storage (isolated by supplier RLS) • PDF/DOCX/XLSX/ZIP up to 25MB
            </p>
          </div>

          {uploadedFiles.length > 0 && (
            <div className="space-y-1.5">
              {uploadedFiles.map((f, i) => (
                <div key={i} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-teal-600" />
                    <span className="font-medium text-slate-800">{f.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 font-mono">{f.size}</span>
                    <button
                      type="button"
                      onClick={() => setUploadedFiles(uploadedFiles.filter((_, idx) => idx !== i))}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs">
            <input
              type="checkbox"
              required
              checked={formData.agreedToTerms}
              onChange={(e) => setFormData({ ...formData, agreedToTerms: e.target.checked })}
              className="mt-0.5 rounded text-teal-600"
            />
            <span className="text-slate-700 leading-relaxed">
              I declare that this sealed proposal for {tender.code} is legally binding, accurate, and compliant with anti-collusion standards under Procura's Double-Blind Anonymous Bidding Protocol.
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/vendor/tenders')}
            className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={savingDraft || submitting || uploading || isExpired}
            onClick={handleSaveDraft}
            className="px-4 py-2.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 disabled:opacity-50 rounded-lg flex items-center gap-2 cursor-pointer"
          >
            {savingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{existingDraft ? 'Update Draft' : 'Save Draft'}</span>
          </button>
          <button
            type="submit"
            disabled={submitting || savingDraft || uploading || isExpired}
            className="px-6 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg shadow-sm flex items-center gap-2 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Submit Sealed Bid</span>
          </button>
        </div>
      </form>

      {confirmationModal.open && confirmationModal.bid && (
        <Modal
          isOpen={confirmationModal.open}
          onClose={() => {
            setConfirmationModal({ open: false, bid: null });
            navigate('/vendor/my-bids');
          }}
          title="Sealed Bid Registered in Supabase!"
          subtitle="Double-Blind Anonymous Bidding Confirmation"
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-center text-xs text-slate-600 py-2">
            <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-left">
              <div className="flex justify-between">
                <span className="text-slate-500">Anonymous Token:</span>
                <span className="font-mono font-bold text-teal-700">{confirmationModal.bid.bidder_token}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bid Code:</span>
                <span className="font-mono font-bold text-slate-800">{confirmationModal.bid.code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Quoted Total:</span>
                <span className="font-mono font-bold text-slate-900">
                  BDT {Number(confirmationModal.bid.total_amount).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Timestamp:</span>
                <span className="font-medium text-slate-700">
                  {formatDateTime(confirmationModal.bid.submission_date)}
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                setConfirmationModal({ open: false, bid: null });
                navigate('/vendor/my-bids');
              }}
              className="w-full py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg cursor-pointer"
            >
              View My Submitted Bids
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
