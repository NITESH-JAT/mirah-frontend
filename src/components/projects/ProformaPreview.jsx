import React, { useEffect, useState } from 'react';
import { projectService } from '../../services/projectService';
import { formatCurrency } from '../../utils/formatMoney';

const formatDate = (v) =>
  v ? new Date(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

/** Phones' browsers can't show a PDF inside the page; they get View / Download buttons instead. */
const canEmbedPdf = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(min-width: 768px)').matches &&
  !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

/**
 * The proforma the customer is paying, shown on the checkout: number, validity and amount, with the PDF itself
 * on larger screens and View / Download buttons everywhere.
 */
export default function ProformaPreview({ projectId, proforma, addToast }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(null);
  const [embed] = useState(canEmbedPdf);
  const doc = proforma ? { id: proforma.documentId, number: proforma.number } : null;

  useEffect(() => {
    if (!embed || !doc?.id) return undefined;
    let objectUrl = null;
    let cancelled = false;
    setFailed(false);
    projectService
      .getDocumentBlob(projectId, doc)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = window.URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, doc?.id, embed]);

  if (!doc) return null;

  const run = async (kind) => {
    if (busy) return;
    setBusy(kind);
    try {
      if (kind === 'view') await projectService.viewDocument(projectId, doc);
      else await projectService.downloadDocument(projectId, doc);
    } catch (e) {
      addToast?.(e?.message || 'Could not open the proforma', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-pale bg-white overflow-hidden" data-testid="proforma-preview">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Proforma invoice</p>
          <p className="mt-0.5 text-[15px] font-extrabold text-ink" data-testid="proforma-preview-number">
            {proforma.number}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            {proforma.amountDue != null ? `${formatCurrency(proforma.amountDue, proforma.currency)} due` : null}
            {proforma.validUntil ? ` · valid until ${formatDate(proforma.validUntil)}` : null}
          </p>
          <p className="mt-1.5 text-[11px] text-muted leading-relaxed max-w-[52ch]">
            This is what you're paying for: the full price breakdown, taxes, our company and bank details. Your
            receipt follows as soon as the payment arrives.
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => run('view')}
            disabled={Boolean(busy)}
            className="px-3.5 py-2 rounded-xl border border-walnut text-walnut text-[12px] font-bold hover:bg-walnut hover:text-blush disabled:opacity-50"
          >
            {busy === 'view' ? 'Opening…' : embed ? 'Open full size' : 'View proforma'}
          </button>
          <button
            type="button"
            onClick={() => run('download')}
            disabled={Boolean(busy)}
            className="px-3.5 py-2 rounded-xl border border-pale text-mid text-[12px] font-bold hover:bg-cream disabled:opacity-50"
          >
            {busy === 'download' ? 'Preparing…' : 'Download'}
          </button>
        </div>
      </div>
      {embed ? (
        <div className="border-t border-pale bg-cream/40">
          {url ? (
            <iframe
              title={`Proforma ${proforma.number}`}
              src={`${url}#toolbar=0&navpanes=0&view=FitH`}
              className="block w-full h-[640px] bg-white"
              data-testid="proforma-preview-frame"
            />
          ) : (
            <div className="h-[200px] flex items-center justify-center text-[12px] text-muted">
              {failed ? 'The preview could not load. Use “Open full size” or “Download”.' : 'Loading the proforma…'}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
