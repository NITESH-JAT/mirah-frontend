import { apiClient as api } from './apiClient';

function unwrap(response) {
  return response?.data?.data ?? response?.data;
}

function coerceArray(maybe) {
  if (Array.isArray(maybe)) return maybe;
  if (!maybe) return [];
  return [maybe];
}

function parseFilenameFromDisposition(disposition) {
  const raw = String(disposition || '');
  // RFC 5987 (filename*=UTF-8''...)
  const m5987 = raw.match(/filename\*\s*=\s*([^']*)''([^;]+)/i);
  if (m5987 && m5987[2]) {
    try {
      return decodeURIComponent(m5987[2].trim());
    } catch {
      return m5987[2].trim();
    }
  }
  const m = raw.match(/filename\s*=\s*"?([^"]+)"?/i);
  return m?.[1]?.trim() || null;
}

/** Normalize legacy brand token in download names (client fallback + older Content-Disposition). */
function normalizeInvoiceDownloadFilename(name) {
  const s = String(name || '').trim();
  if (!s) return 'invoice.pdf';
  return s.replace(/mirah/gi, 'arviah');
}

/** Matches backend `buildProjectInvoiceContentDisposition` basename when headers are missing */
function fallbackProjectInvoiceFilename(projectId, rawTitle) {
  const id = Number(projectId) || 0;
  const slug = String(rawTitle || '')
    .trim()
    .replace(/[/\\:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  const unicodeBase = `${slug ? slug : id ? `project-${id}` : 'arviah-project'}-arviah-invoice`;
  let ascii = unicodeBase.replace(/[^\x20-\x7E]/g, '_').replace(/[*?:\\/\"<>|]+/g, '_').replace(/\s+/g, '-').slice(0, 120);
  if (!ascii.replace(/[\W_]+/g, '')) ascii = id ? `project-${id}-arviah-invoice` : 'arviah-invoice';
  return /\.pdf$/i.test(ascii) ? ascii : `${ascii}.pdf`;
}

export const projectService = {
  list: async ({ page = 1, limit = 10, status, search, filter, signal } = {}) => {
    const params = { page, limit };
    if (status) params.status = status;
    if (search) params.search = search;
    if (filter && filter !== 'all') params.filter = filter;
    const res = await api.get('/api/user/projects', { params, signal });
    const data = unwrap(res) || {};
    const itemsRaw = data?.projects ?? data?.items ?? data?.results ?? data?.data ?? data ?? [];
    const items = coerceArray(itemsRaw).filter(Boolean);
    const metaRaw = data?.meta ?? data?.pagination ?? data?.pageInfo ?? data ?? {};
    const totalPages = Number(metaRaw?.totalPages ?? metaRaw?.pages ?? metaRaw?.lastPage ?? 1) || 1;
    const total = metaRaw?.total ?? metaRaw?.totalItems ?? metaRaw?.count ?? data?.total ?? null;
    const currentPage = Number(metaRaw?.page ?? metaRaw?.currentPage ?? page) || page;
    const filterCounts = data?.filterCounts ?? metaRaw?.filterCounts ?? null;
    return { items, meta: { page: currentPage, totalPages, total, filterCounts } };
  },

  getFirstProjectVideo: async () => {
    const res = await api.get('/api/user/system/first-project-video');
    const data = unwrap(res) || {};
    return String(data.videoUrl || '').trim();
  },

  create: async (payload, { signal } = {}) => {
    const res = await api.post('/api/user/projects', payload, { signal });
    const data = unwrap(res);
    return data?.project ?? data?.item ?? data?.data ?? data;
  },

  getById: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.get(`/api/user/projects/${projectId}`, { signal });
    const data = unwrap(res);
    return data?.project ?? data?.item ?? data?.data ?? data;
  },

  update: async (projectId, payload, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.patch(`/api/user/projects/${projectId}`, payload, { signal });
    const data = unwrap(res);
    return data?.project ?? data?.item ?? data?.data ?? data;
  },

  delete: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.delete(`/api/user/projects/${projectId}`, { signal });
    return unwrap(res);
  },

  uploadAttachments: async (files, { signal, purpose } = {}) => {
    const formData = new FormData();
    const list = Array.isArray(files) ? files : files ? [files] : [];
    for (const f of list) formData.append('files', f);
    if (purpose) formData.append('purpose', purpose);
    const res = await api.post('/api/user/projects/attachments/upload', formData, { signal });
    const data = unwrap(res) || {};
    const urls = data?.urls ?? data?.data?.urls ?? [];
    return { urls: Array.isArray(urls) ? urls : urls ? [urls] : [] };
  },

  reviewFeasibility: async (payload, { signal } = {}) => {
    const res = await api.post('/api/user/projects/review', payload, { signal });
    return unwrap(res);
  },

  getBidCloseDuration: async ({ signal } = {}) => {
    const res = await api.get('/api/user/projects/bid-close-duration', { signal });
    const data = unwrap(res) || {};
    const days = Number(data?.bidCloseDuration ?? data?.data?.bidCloseDuration ?? data?.days ?? 0);
    return Number.isFinite(days) && days > 0 ? days : null;
  },

  getMetalTypes: async ({ signal } = {}) => {
    const res = await api.get('/api/user/projects/metal-types', { signal });
    const data = unwrap(res) || {};
    const metals = Array.isArray(data?.metals) ? data.metals : [];
    return metals
      .map((m) => ({
        id: String(m?.id || '').trim(),
        label: String(m?.label || '').trim(),
        sortOrder: Number(m?.sortOrder) || 0,
      }))
      .filter((m) => m.id && m.label)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  cancel: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/cancel`, {}, { signal });
    return unwrap(res);
  },

  complete: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/complete`, {}, { signal });
    return unwrap(res);
  },

  startBid: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    // Backend uses system configuration to determine bid end date/time.
    const res = await api.post(`/api/user/projects/${projectId}/start-bid`, {}, { signal });
    return unwrap(res);
  },

  manualEndBid: async (projectId, { endWithAutoWinner = true, signal } = {}) => {
    if (!projectId) return null;
    const body = { endWithAutoWinner: Boolean(endWithAutoWinner) };
    const res = await api.post(`/api/user/projects/${projectId}/manual-end`, body, { signal });
    return unwrap(res);
  },

  listBids: async (projectId, { signal } = {}) => {
    if (!projectId) return { bids: [], hasOtherSealedBids: false };
    const res = await api.get(`/api/user/projects/${projectId}/bids`, { signal });
    const data = unwrap(res);
    const items = data?.bids ?? data?.items ?? data?.results ?? data?.data ?? data ?? [];
    const bids = Array.isArray(items) ? items : items ? [items] : [];
    return {
      bids,
      hasOtherSealedBids: Boolean(data?.hasOtherSealedBids),
    };
  },

  listActiveBids: async (projectId, { signal } = {}) => {
    if (!projectId) return [];
    const res = await api.get(`/api/user/projects/${projectId}/bids/active`, { signal });
    const data = unwrap(res);
    const items = data?.bids ?? data?.items ?? data?.results ?? data?.data ?? data ?? [];
    return Array.isArray(items) ? items : items ? [items] : [];
  },

  // Vendor bid participation list (projects where vendor has placed at least one bid)
  listBidParticipation: async ({ page = 1, limit = 24, signal } = {}) => {
    const params = { page, limit };
    const res = await api.get('/api/user/projects/bid-participation', { params, signal });
    const data = unwrap(res) || {};
    const itemsRaw = data?.projects ?? data?.items ?? data?.results ?? data?.data ?? data ?? [];
    const items = coerceArray(itemsRaw).filter(Boolean);
    const pagination = data?.pagination ?? data?.meta ?? data?.pageInfo ?? {};
    const totalPages = Number(pagination?.totalPages ?? pagination?.pages ?? pagination?.lastPage ?? 1) || 1;
    const total = pagination?.total ?? pagination?.totalItems ?? pagination?.count ?? null;
    const currentPage = Number(pagination?.page ?? pagination?.currentPage ?? page) || page;
    return { items, meta: { page: currentPage, totalPages, total }, pagination };
  },

  // Vendor marketplace: running projects list for bidding
  listRunning: async ({ page = 1, limit = 12, signal } = {}) => {
    const params = { page, limit };
    const res = await api.get('/api/user/projects/running', { params, signal });
    const data = unwrap(res) || {};
    const itemsRaw = data?.projects ?? data?.items ?? data?.results ?? data?.data ?? data ?? [];
    const items = coerceArray(itemsRaw).filter(Boolean);
    const metaRaw = data?.meta ?? data?.pagination ?? data?.pageInfo ?? data ?? {};
    const totalPages = Number(metaRaw?.totalPages ?? metaRaw?.pages ?? metaRaw?.lastPage ?? 1) || 1;
    const total = metaRaw?.total ?? metaRaw?.totalItems ?? metaRaw?.count ?? data?.total ?? null;
    const currentPage = Number(metaRaw?.page ?? metaRaw?.currentPage ?? page) || page;
    return { items, meta: { page: currentPage, totalPages, total } };
  },

  // Customer assignments
  listCustomerAssignments: async ({ page = 1, limit = 10, status, isActive, signal } = {}) => {
    const params = { page, limit };
    if (status) params.status = status;
    if (typeof isActive === 'boolean') params.isActive = isActive;
    const res = await api.get('/api/user/projects/assignments', { params, signal });
    const data = unwrap(res) || {};
    const itemsRaw = data?.projects ?? data?.items ?? data?.results ?? data?.data ?? data ?? [];
    const items = coerceArray(itemsRaw).filter(Boolean);
    const metaRaw = data?.meta ?? data?.pagination ?? data?.pageInfo ?? data ?? {};
    const totalPages = Number(metaRaw?.totalPages ?? metaRaw?.pages ?? metaRaw?.lastPage ?? 1) || 1;
    const total = metaRaw?.total ?? metaRaw?.totalItems ?? metaRaw?.count ?? data?.total ?? null;
    const currentPage = Number(metaRaw?.page ?? metaRaw?.currentPage ?? page) || page;
    return { items, meta: { page: currentPage, totalPages, total }, pagination: data?.pagination ?? null };
  },

  // Vendor assignments
  listAssignments: async ({ page = 1, limit = 24, status, isActive, signal } = {}) => {
    const params = { page, limit };
    if (status) params.status = status;
    if (typeof isActive === 'boolean') params.isActive = isActive;
    const res = await api.get('/api/user/assignments', { params, signal });
    const data = unwrap(res) || {};
    const itemsRaw = data?.assignments ?? data?.items ?? data?.results ?? data?.data ?? data ?? [];
    const items = coerceArray(itemsRaw)
      .filter(Boolean)
      .map((row) => {
        const project = row?.project ?? row?.projectDetails ?? null;
        if (!project || typeof project !== 'object') return row;
        const referenceImage = project.referenceImage ?? project.reference_image ?? null;
        return {
          ...row,
          project: {
            ...project,
            referenceImage,
          },
        };
      });
    const metaRaw = data?.meta ?? data?.pagination ?? data?.pageInfo ?? data ?? {};
    const totalPages = Number(metaRaw?.totalPages ?? metaRaw?.pages ?? metaRaw?.lastPage ?? 1) || 1;
    const total = metaRaw?.total ?? metaRaw?.totalItems ?? metaRaw?.count ?? data?.total ?? null;
    const currentPage = Number(metaRaw?.page ?? metaRaw?.currentPage ?? page) || page;
    return { items, meta: { page: currentPage, totalPages, total }, pagination: data?.pagination ?? null };
  },

  acceptAssignment: async (assignmentId, { signal } = {}) => {
    if (!assignmentId) return null;
    const res = await api.post(`/api/user/assignments/${assignmentId}/accept`, {}, { signal });
    return unwrap(res);
  },

  rejectAssignment: async (assignmentId, { signal } = {}) => {
    if (!assignmentId) return null;
    const res = await api.post(`/api/user/assignments/${assignmentId}/reject`, {}, { signal });
    return unwrap(res);
  },

  // Vendor bid actions
  placeBid: async (projectId, { price, daysToComplete, currency } = {}, { signal } = {}) => {
    if (!projectId) return null;
    const payload = { price, daysToComplete };
    if (currency) payload.currency = currency;
    const res = await api.post(`/api/user/projects/${projectId}/bid`, payload, { signal });
    return unwrap(res);
  },

  previewBid: async (projectId, price, { signal, currency } = {}) => {
    if (!projectId) return null;
    const payload = { price };
    if (currency) payload.currency = currency;
    const res = await api.post(`/api/user/projects/${projectId}/bid/preview`, payload, { signal });
    return unwrap(res);
  },

  withdrawLatestBid: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.delete(`/api/user/projects/${projectId}/bid/latest`, { signal });
    return unwrap(res);
  },

  withdrawAllBids: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/withdraw`, {}, { signal });
    return unwrap(res);
  },

  selectWinner: async (projectId, payload, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/select-winner`, payload, { signal });
    return unwrap(res);
  },

  reassignWinner: async (projectId, payload, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/reassign-winner`, payload, { signal });
    return unwrap(res);
  },

  updateStatus: async (projectId, projectStatus, { signal } = {}) => {
    if (!projectId || !projectStatus) return null;
    const payload = { projectStatus };
    const res = await api.patch(`/api/user/projects/${projectId}/status`, payload, { signal });
    return unwrap(res);
  },

  generateInboundShipment: async (projectId, packageDetails, { signal } = {}) => {
    if (!projectId) return null;
    if (!packageDetails || typeof packageDetails !== 'object') {
      throw new Error('Package details are required.');
    }
    const res = await api.post(
      `/api/user/projects/${projectId}/shipments/inbound/generate`,
      packageDetails,
      { signal },
    );
    return unwrap(res);
  },

  markInboundSelfShipped: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(
      `/api/user/projects/${projectId}/shipments/inbound/self-ship/mark-shipped`,
      {},
      { signal },
    );
    return unwrap(res);
  },

  /** Shipping label PDF (stored when the Sequel pickup was booked). */
  getShipmentLabelBlob: async (projectId, shipmentId, { signal } = {}) => {
    if (!projectId || !shipmentId) return null;
    let res;
    try {
      res = await api.get(`/api/user/projects/${projectId}/shipments/${shipmentId}/label`, { signal, responseType: 'blob' });
    } catch (e) {
      // With responseType 'blob' the error body is a Blob too: read the server's message from it.
      const body = e?.response?.data;
      if (body instanceof Blob) {
        const text = await body.text().catch(() => '');
        let message = '';
        try {
          message = JSON.parse(text)?.message || '';
        } catch {
          /* not JSON */
        }
        if (message) throw new Error(message);
      }
      throw e;
    }
    const blob = res?.data instanceof Blob ? res.data : new Blob([res?.data], { type: 'application/pdf' });
    if (blob.type && !/pdf/.test(blob.type)) {
      // An error came back as JSON instead of the PDF.
      const text = await blob.text().catch(() => '');
      let message = 'Label not available';
      try {
        message = JSON.parse(text)?.message || message;
      } catch {
        /* keep the default */
      }
      throw new Error(message);
    }
    return blob;
  },

  discardShipment: async (projectId, shipmentId, { reason, signal } = {}) => {
    if (!projectId || !shipmentId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/shipments/${shipmentId}/discard`, { reason }, { signal });
    return unwrap(res);
  },

  downloadShipmentLabel: async (projectId, shipmentId) => {
    const blob = await projectService.getShipmentLabelBlob(projectId, shipmentId);
    if (!blob) throw new Error('Label not available');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Sequel-label-${shipmentId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  },

  getDetails: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.get(`/api/user/projects/${projectId}`, { signal });
    const data = unwrap(res);
    const project = data?.project ?? data?.projectDetails ?? null;
    if (!project || typeof project !== 'object') return data;
    const referenceImage = project.referenceImage ?? project.reference_image ?? null;
    return {
      ...data,
      project: {
        ...project,
        referenceImage,
      },
    };
  },

  createPaymentOrder: async (projectId, { type } = {}, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/payments/razorpay/create-order`, { type }, { signal });
    return unwrap(res);
  },

  verifyPayment: async (projectId, payload, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/payments/razorpay/verify`, payload, { signal });
    return unwrap(res);
  },

  getCheckout: async (projectId, { type } = {}, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.get(`/api/user/projects/${projectId}/payments/checkout`, {
      params: { type },
      signal,
    });
    return unwrap(res);
  },

  /** Applies a promo code to the project (discount on the manufacturer quote, before GST). */
  applyPromo: async (projectId, code) => {
    if (!projectId) return null;
    const res = await api.post(`/api/user/projects/${projectId}/promo`, { code });
    return unwrap(res);
  },

  removePromo: async (projectId) => {
    if (!projectId) return null;
    const res = await api.delete(`/api/user/projects/${projectId}/promo`);
    return unwrap(res);
  },

  initiateBankTransfer: async (projectId, { type, transferKind } = {}, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(
      `/api/user/projects/${projectId}/payments/bank-transfer/initiate`,
      { type, transferKind },
      { signal },
    );
    return unwrap(res);
  },

  reportBankTransfer: async (projectId, payload = {}, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.post(
      `/api/user/projects/${projectId}/payments/bank-transfer/report`,
      payload,
      { signal },
    );
    return unwrap(res);
  },

  downloadInvoice: async (projectId, { title } = {}) => {
    if (!projectId) return;
    const res = await api.get(`/api/user/projects/${projectId}/invoice`, { responseType: 'blob' });
    const blob = res?.data instanceof Blob ? res.data : new Blob([res?.data], { type: 'application/pdf' });
    const disp = res?.headers?.['content-disposition'] ?? res?.headers?.['Content-Disposition'];
    const filename = normalizeInvoiceDownloadFilename(
      parseFilenameFromDisposition(disp) || fallbackProjectInvoiceFilename(projectId, title),
    );

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  /** Customer: the project's current proforma, receipt vouchers and invoice. */
  listDocuments: async (projectId, { signal } = {}) => {
    if (!projectId) return [];
    const res = await api.get(`/api/user/projects/${projectId}/documents`, { signal });
    const data = unwrap(res) || {};
    return Array.isArray(data.documents) ? data.documents : [];
  },

  /** Customer: documents plus whether GST documents are on (then the old basic invoice isn't offered). */
  listDocumentsState: async (projectId, { signal } = {}) => {
    if (!projectId) return { documents: [], documentsEnabled: false };
    const res = await api.get(`/api/user/projects/${projectId}/documents`, { signal });
    const data = unwrap(res) || {};
    return { documents: Array.isArray(data.documents) ? data.documents : [], documentsEnabled: Boolean(data.documentsEnabled) };
  },

  /** Customer: one document's PDF as a Blob (for viewing on the page). */
  getDocumentBlob: async (projectId, doc) => {
    const res = await api.get(`/api/user/projects/${projectId}/documents/${doc.id}/pdf`, { responseType: 'blob' });
    const blob = res?.data instanceof Blob ? res.data : new Blob([res?.data], { type: 'application/pdf' });
    return blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
  },

  /**
   * Customer: open a document's PDF in a new tab. The tab is opened before the download so browsers don't block it.
   */
  viewDocument: async (projectId, doc) => {
    if (!projectId || !doc?.id) return;
    const tab = window.open('', '_blank');
    try {
      const blob = await projectService.getDocumentBlob(projectId, doc);
      const url = window.URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else window.location.href = url;
      setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      throw e;
    }
  },

  /** Customer: download one document (proforma / receipt / invoice) as PDF. */
  downloadDocument: async (projectId, doc) => {
    if (!projectId || !doc?.id) return;
    const res = await api.get(`/api/user/projects/${projectId}/documents/${doc.id}/pdf`, { responseType: 'blob' });
    const blob = res?.data instanceof Blob ? res.data : new Blob([res?.data], { type: 'application/pdf' });
    const disp = res?.headers?.['content-disposition'] ?? res?.headers?.['Content-Disposition'];
    const fallback = `Arviah-${String(doc.number || 'document').replace(/[^A-Za-z0-9-]+/g, '-')}.pdf`;
    const filename = parseFilenameFromDisposition(disp) || fallback;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  /** Customer: business name, tax ID and billing address for the order's documents. */
  saveBuyerDetails: async (projectId, body) => {
    try {
      const res = await api.put(`/api/user/projects/${projectId}/buyer-details`, body);
      return unwrap(res);
    } catch (error) {
      throw error.response?.data || { message: 'Could not save details' };
    }
  },

  /** Manufacturer: the project brief as a PDF to hand to the factory. */
  downloadManufacturingBrief: async (projectId, { title } = {}) => {
    if (!projectId) return;
    const res = await api.get(`/api/user/projects/${projectId}/manufacturing-brief`, { responseType: 'blob' });
    const blob = res?.data instanceof Blob ? res.data : new Blob([res?.data], { type: 'application/pdf' });
    const disp = res?.headers?.['content-disposition'] ?? res?.headers?.['Content-Disposition'];
    const slug = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    const filename = parseFilenameFromDisposition(disp) || `${slug || `project-${projectId}`}-manufacturing-brief.pdf`;

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  getVendorPaymentDetails: async (projectId, { signal } = {}) => {
    if (!projectId) return null;
    const res = await api.get(`/api/user/projects/${projectId}/payment-details`, { signal });
    const data = unwrap(res) || {};
    return {
      projectId: data.projectId ?? data.project_id ?? projectId,
      vendorId: data.vendorId ?? data.vendor_id ?? null,
      totalAmount: data.totalAmount ?? data.total_amount ?? null,
      totalCommission: data.totalCommission ?? data.total_commission ?? null,
      totalPayableToVendor: data.totalPayableToVendor ?? data.total_payable_to_vendor ?? null,
      pricingBreakdown: data.pricingBreakdown ?? data.pricing_breakdown ?? null,
      vendorSettlementDone: Boolean(
        data.vendorSettlementDone ??
          data.vendor_settlement_done ??
          data.vendorSettlement ??
          data.vendor_settlement ??
          false,
      ),
      settlementMarkedAt:
        data.settlementMarkedAt ??
        data.settlement_marked_at ??
        data.settlementMarked ??
        data.settlement_marked ??
        null,
      settlementTransactionId:
        data.settlementTransactionId ??
        data.settlement_transaction_id ??
        data.transactionId ??
        data.transaction_id ??
        null,
      inboundShippingInr: data.inboundShippingInr ?? data.inbound_shipping_inr ?? null,
      inboundShippingIsEstimate:
        data.inboundShippingIsEstimate ?? data.inbound_shipping_is_estimate ?? null,
      returnShippingInr: data.returnShippingInr ?? data.return_shipping_inr ?? null,
      inboundShippingLegs: data.inboundShippingLegs ?? data.inbound_shipping_legs ?? null,
      returnShippingLegs: data.returnShippingLegs ?? data.return_shipping_legs ?? null,
      raw: data,
    };
  },
};
