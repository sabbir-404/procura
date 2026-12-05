import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Filter, Clock, Eye, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import Modal from '../../components/Modal';

export default function VendorTenders() {
  const navigate = useNavigate();
  const { tenders, bids } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedTender, setSelectedTender] = useState(null);

  const publishedTenders = tenders.filter((t) => t.status === 'Published');
  const todayUtc = new Date().toISOString().split('T')[0];
  const submittedTenderIds = new Set(
    bids.filter((b) => !['Draft', 'Withdrawn'].includes(b.status)).map((b) => b.tenderId)
  );
  const draftTenderIds = new Set(
    bids.filter((b) => b.status === 'Draft').map((b) => b.tenderId)
  );

  const filtered = publishedTenders.filter((t) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      t.code.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q);
    const matchesCat =
      selectedCategory === 'All'
        ? true
        : t.category.toLowerCase().includes(selectedCategory.toLowerCase());
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Available Tenders for Bidding</h2>
          <p className="text-xs text-slate-500 mt-1">
            Browse live published tenders open for sealed double-blind bidding.
          </p>
        </div>

        <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 self-start sm:self-auto">
          {publishedTenders.length} Open Tender(s)
        </span>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-card flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search tenders by title, keyword, code..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700"
          >
            <option value="All">All Categories</option>
            <option value="IT Hardware">IT Hardware & Infrastructure</option>
            <option value="Enterprise Networking">Enterprise Networking</option>
            <option value="Ergonomic Furniture">Ergonomic Furniture</option>
            <option value="Software">Software & Cyber Security</option>
            <option value="Industrial">Industrial Equipment</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-xs text-slate-500">
          {publishedTenders.length === 0
            ? 'No tenders are currently available.'
            : 'No open tenders match your current filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((tender) => {
            const alreadyBid = submittedTenderIds.has(tender.id);
            const hasDraft = draftTenderIds.has(tender.id);
            const isExpired = Boolean(tender.submissionDeadline && tender.submissionDeadline < todayUtc);
            return (
              <div
                key={tender.id}
                className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card hover:border-teal-300 transition-all flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono font-bold text-xs text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded border border-teal-200">
                      {tender.code}
                    </span>
                    <span className="text-xs text-rose-600 font-semibold flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Due: {tender.submissionDeadline}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900">{tender.title}</h3>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-3 leading-relaxed">
                    {tender.description}
                  </p>

                  <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Category:</span>
                      <span className="font-semibold text-slate-800">{tender.category}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Budget Ceiling:</span>
                      <span className="font-mono font-bold text-teal-700">{tender.budgetFormatted}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Quantity:</span>
                      <span className="font-semibold text-slate-800">
                        {tender.quantity} {tender.unit}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => setSelectedTender(tender)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-500" />
                    <span>View Dossier</span>
                  </button>

                  {alreadyBid ? (
                    <button
                      onClick={() => navigate('/vendor/my-bids')}
                      className="px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Bid Registered</span>
                    </button>
                  ) : isExpired ? (
                    <span className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
                      Deadline Passed
                    </span>
                  ) : (
                    <button
                      onClick={() => navigate(`/vendor/tenders/${tender.id}/submit-bid`)}
                      className="px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm flex items-center gap-1 cursor-pointer"
                    >
                      <span>{hasDraft ? 'Resume Draft' : 'Submit Bid'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedTender && (
        <Modal
          isOpen={!!selectedTender}
          onClose={() => setSelectedTender(null)}
          title={`Tender Requirements — ${selectedTender.code}`}
          subtitle={selectedTender.title}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4 text-xs text-slate-600">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 gap-2">
              <div>
                <span className="text-[11px] text-slate-500 block uppercase font-bold">Budget Ceiling</span>
                <span className="font-mono font-bold text-slate-900 text-sm">{selectedTender.budgetFormatted}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block uppercase font-bold">Submission Deadline</span>
                <span className="font-semibold text-rose-600">{selectedTender.submissionDeadline}</span>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-1">Technical Specifications</h4>
              <p className="p-3 bg-white rounded-lg border border-slate-200 font-mono text-[11px] leading-relaxed">
                {selectedTender.technicalSpecs}
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-1">Eligibility Criteria</h4>
              <p className="p-3 bg-white rounded-lg border border-slate-200 leading-relaxed">
                {selectedTender.eligibilityCriteria}
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider mb-2">Required Bidding Documents</h4>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                {(selectedTender.requiredDocuments || []).map((doc, idx) => (
                  <li key={idx}>{doc}</li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                onClick={() => setSelectedTender(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Close
              </button>
              {!submittedTenderIds.has(selectedTender.id) && (
                <button
                  onClick={() => {
                    navigate(`/vendor/tenders/${selectedTender.id}/submit-bid`);
                    setSelectedTender(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm cursor-pointer"
                >
                  Proceed to Bid Submission →
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
