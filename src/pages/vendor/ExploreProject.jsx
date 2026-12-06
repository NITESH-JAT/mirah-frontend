import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PinSourceLine from '../../components/inspire/PinSourceLine';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { projectService } from '../../services/projectService';
import ImageWithFullscreenZoom from '../../components/ImageWithFullscreenZoom';
import VendorProjectMetaCard from '../../components/vendor/VendorProjectMetaRows';
import VendorKycRequiredCard from '../../components/vendor/VendorKycRequiredCard';
import PresetAvatar from '../../components/profile/PresetAvatar';
import { BidsTableSkeleton, VendorExploreProjectSkeleton } from '../../components/project/VendorProjectPageSkeleton';
import { formatCurrency } from '../../utils/formatMoney';
import { useRegion } from '../../context/RegionProvider';
import { vendorPresentmentCurrency } from '../../utils/projectMoney';
import {
  bidAmountFieldLabel,
  estimateOrderBudget,
  quantityPiecesLabel,
} from '../../utils/vendorBidOrderCopy';
import { formatStoneQualityForManufacturer, isStoneQualityBracketKey, isStoneQualityCustomKey } from '../../utils/stoneQualityBracket';

function isCanceledRequest(err) {
  const e = err ?? {};
  return e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED' || e?.name === 'AbortError';
}

function formatCountdown(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const dd = Math.floor(t / (24 * 3600));
  const hh = Math.floor((t % (24 * 3600)) / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  return `${dd}d ${hh}h ${mm}m ${ss}s`;
}

function toTitleCase(text) {
  return String(text || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function coerceUrlArray(input) {
  const raw = input ?? [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return raw ? [raw] : [];
}

function filenameFromUrl(url, fallback = 'Attachment') {
  const raw = String(url || '').trim();
  if (!raw) return fallback;
  const noQuery = raw.split('?')[0] || raw;
  const parts = noQuery.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || fallback;
  try {
    const decoded = decodeURIComponent(last);
    return decoded || fallback;
  } catch {
    return last || fallback;
  }
}

function extOfFilename(name) {
  const n = String(name || '');
  const base = n.split('?')[0] || n;
  const i = base.lastIndexOf('.');
  if (i <= 0) return '';
  return base.slice(i + 1).toLowerCase();
}

function attachmentIcon(name) {
  const ext = extOfFilename(name);
  const isPdf = ext === 'pdf';
  const isImg = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(ext);
  if (isPdf) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
        <path d="M14 2v6h6" />
        <path d="M8 13h8" />
        <path d="M8 17h8" />
      </svg>
    );
  }
  if (isImg) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <path d="M13 2v7h7" />
    </svg>
  );
}

function isLikelyImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return false;
  const base = (raw.split('?')[0] || raw).toLowerCase();
  return ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg'].some((ext) => base.endsWith(ext));
}

/** Notice that other jewellers have bid — no names, amounts, or counts. */
function SealedCompetitorBidRow({ asCard = false }) {
  const content = (
    <div className="inline-flex items-center justify-center gap-2.5 text-muted">
      <span className="w-8 h-8 rounded-full border border-pale bg-white/80 flex items-center justify-center shrink-0 text-mid">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="16" height="16" aria-hidden>
          <rect x="22" y="120" width="110" height="22" rx="11" transform="rotate(-45 22 120)" fill="currentColor" />
          <rect x="52" y="28" width="70" height="24" rx="12" transform="rotate(-45 52 28)" fill="currentColor" />
          <rect x="108" y="74" width="70" height="24" rx="12" transform="rotate(-45 108 74)" fill="currentColor" />
          <rect x="85" y="48" width="42" height="42" transform="rotate(-45 85 48)" fill="currentColor" />
          <rect x="70" y="130" width="70" height="26" rx="8" fill="currentColor" />
          <rect x="60" y="140" width="90" height="22" rx="10" fill="currentColor" />
          <rect x="50" y="168" width="110" height="8" rx="4" fill="currentColor" />
        </svg>
      </span>
      <span className="text-[13px] font-semibold text-mid">Other manufacturer bids exist for this project.</span>
    </div>
  );
  if (asCard) {
    return (
      <div className="rounded-2xl border border-pale bg-cream/40 px-5 py-5 flex items-center justify-center">
        {content}
      </div>
    );
  }
  return (
    <tr className="border-b border-pale last:border-b-0 bg-cream/40">
      <td colSpan={3} className="px-4 py-5 text-center align-middle">
        {content}
      </td>
    </tr>
  );
}

function pickThumbnailUrl(attachments) {
  const arr = Array.isArray(attachments) ? attachments : attachments ? [attachments] : [];
  const img = arr.find((u) => isLikelyImageUrl(u));
  return img || null;
}

function metaRowsOf(project) {
  const meta = project?.meta ?? project?.projectMeta ?? null;
  const values = meta?.values ?? meta?.data ?? null;
  const schema = meta?.schema ?? meta?.fields ?? null;
  if (!values || typeof values !== 'object') return [];
  const rows = [];
  for (const [k, v] of Object.entries(values)) {
    if (!k) continue;
    const label =
      k === 'stonesIncluded' || k === 'stones_included'
        ? 'Does your design include diamonds?'
        : (schema?.[k]?.label ?? toTitleCase(k));
    let value = v;
    if (Array.isArray(value)) value = value.filter(Boolean).join(', ');
    else if (value && typeof value === 'object') {
      try {
        value = JSON.stringify(value);
      } catch {
        value = String(value);
      }
    }
    const key = String(k).trim();
    // Custom stone quality text is shown inside the bracket row, not as its own row.
    if (isStoneQualityCustomKey(key)) continue;
    if (isStoneQualityBracketKey(key) && typeof value === 'string') {
      value = formatStoneQualityForManufacturer(value, values.stoneQualityCustom ?? values.stone_quality_custom);
    }
    if ((key === 'sizeMode' || key === 'size_mode') && typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'custom') value = 'Custom';
      else if (normalized === 'standard') value = 'Standard';
    }
    rows.push({ key: k, label: String(label || k), value: value == null || value === '' ? '—' : String(value) });
  }
  return rows;
}

function parseLocalDateInput(value) {
  const raw = String(value || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(y, mo - 1, day, 0, 0, 0, 0);
  if (!d || Number.isNaN(d.getTime())) return null;
  return d;
}

function startOfLocalDay(date) {
  const d = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  if (!d || Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDateOnlyFromInput(value) {
  const d = parseLocalDateInput(value);
  if (!d) return String(value || '').trim() || '—';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

function bidPlaceholderBudgetAmount(budgetPerPieceRaw) {
  const n = Number(String(budgetPerPieceRaw ?? '').replace(/,/g, '').trim());
  if (Number.isFinite(n) && n > 0) return Math.round(n);
  return 700000;
}

function bidPlaceholderDeliveryDays(preferredDeliveryRaw) {
  const raw = String(preferredDeliveryRaw || '').trim();
  if (!raw) return 23;
  const base = startOfLocalDay(new Date());
  const target = parseLocalDateInput(raw);
  if (!base || !target) return 23;
  const diffMs = startOfLocalDay(target)?.getTime() - base.getTime();
  const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000));
  if (!Number.isFinite(diffDays) || diffDays <= 0) return 23;
  return diffDays;
}

function bidVendorIdOf(b) {
  return b?.vendorId ?? b?.vendor_id ?? b?.vendor?.id ?? b?.vendor?._id ?? null;
}

function bidVendorNameOf(b) {
  const joined = `${b?.vendor?.firstName ?? ''} ${b?.vendor?.lastName ?? ''}`.trim();
  const name = b?.vendorName ?? b?.vendor_name ?? b?.vendor?.fullName ?? b?.vendor?.name ?? joined ?? null;
  const trimmed = typeof name === 'string' ? name.trim() : name;
  return trimmed ? trimmed : null;
}

function bidPriceOf(b) {
  const v = b?.price ?? b?.amount ?? b?.bidAmount ?? b?.bid_amount ?? null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function bidDaysOf(b) {
  const v = b?.daysToComplete ?? b?.days_to_complete ?? b?.noOfDays ?? b?.no_of_days ?? b?.timeline ?? null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function customerIdOf(project, details) {
  const p = project ?? {};
  const d = details ?? {};
  const c =
    p?.customer ??
    p?.customerSummary ??
    p?.user ??
    d?.customer ??
    d?.customerSummary ??
    d?.data?.customer ??
    null;
  return c?.id ?? c?._id ?? p?.customerId ?? p?.customer_id ?? null;
}

function customerNameOf(project, details) {
  const p = project ?? {};
  const d = details ?? {};
  const c =
    p?.customer ??
    p?.customerSummary ??
    p?.user ??
    d?.customer ??
    d?.customerSummary ??
    d?.data?.customer ??
    null;
  const joined = String(c?.firstName ?? '').trim();
  const name = c?.fullName ?? c?.name ?? joined ?? null;
  const trimmed = typeof name === 'string' ? name.trim() : name;
  return trimmed ? trimmed : null;
}

function daysLabel(days) {
  const d = Number(days);
  if (!Number.isFinite(d) || d <= 0) return '—';
  return `${d} days`;
}

function bidStableId(b) {
  return b?.bidEntryId ?? b?.bid_entry_id ?? b?.id ?? b?._id ?? null;
}

export default function VendorExploreProject() {
  const { id } = useParams();
  const projectId = id;
  const navigate = useNavigate();
  const { addToast } = useOutletContext();
  const { user } = useAuth();
  const { currency: regionCurrency, ready: regionReady } = useRegion();

  const vendorKycStatus = String(user?.kyc?.status ?? user?.kycStatus ?? user?.kyc_status ?? '').toLowerCase();
  const kycAccepted = vendorKycStatus === 'accepted';

  const abortRef = useRef(null);

  const [hasLoaded, setHasLoaded] = useState(false);
  const [details, setDetails] = useState(null);
  const [bidsLoading, setBidsLoading] = useState(true);
  const [bids, setBids] = useState([]);
  const [hasOtherSealedBids, setHasOtherSealedBids] = useState(false);
  const [bidModalOpen, setBidModalOpen] = useState(false);
  const [bidForm, setBidForm] = useState({ price: '', daysToComplete: '' });
  const [bidSubmitting, setBidSubmitting] = useState(false);
  const [bidPreview, setBidPreview] = useState({
    loading: false,
    commission: null,
    pgFee: null,
    inboundShipping: null,
    jewelleryTax: null,
    jewelleryTaxKind: null,
    jewelleryTaxWaived: false,
    net: null,
    forPrice: null,
  });
  const [nowTs, setNowTs] = useState(Date.now());

  const project = details?.project ?? details?.data?.project ?? details?.item ?? details?.data ?? details ?? null;
  const moneyCurrency = vendorPresentmentCurrency(project, regionCurrency || 'INR');
  const activeBidWindow = details?.activeBidWindow ?? details?.active_bid_window ?? details?.bidWindow ?? details?.bid_window ?? null;
  const finishingAt =
    activeBidWindow?.finishingTimestamp ??
    activeBidWindow?.finishingAt ??
    activeBidWindow?.finishing_at ??
    null;
  const finishesMs = finishingAt ? new Date(finishingAt).getTime() : null;
  const timeLeftMs = finishesMs != null ? Math.max(0, finishesMs - nowTs) : null;
  const bidEnded = timeLeftMs != null ? timeLeftMs <= 0 : false;

  const attachments = useMemo(() => coerceUrlArray(project?.attachments), [project]);
  const referenceImage = useMemo(
    () => String(project?.referenceImage ?? project?.reference_image ?? '').trim(),
    [project],
  );
  const thumbnailUrl = useMemo(
    () => (referenceImage && /^https?:\/\//i.test(referenceImage) ? referenceImage : pickThumbnailUrl(attachments)),
    [attachments, referenceImage],
  );
  const metaRows = useMemo(() => metaRowsOf(project), [project]);
  const metaIndex = useMemo(() => new Map(metaRows.map((r) => [String(r?.key || '').trim(), r])), [metaRows]);
  const budgetPerPieceRaw = String(metaIndex.get('budgetPerPiece')?.value ?? metaIndex.get('budget_per_piece')?.value ?? '').trim();
  const quantityRequiredRaw = String(metaIndex.get('quantityRequired')?.value ?? metaIndex.get('quantity_required')?.value ?? '').trim();
  const preferredDeliveryRaw = String(
    metaIndex.get('preferredDeliveryTimeline')?.value ?? metaIndex.get('preferred_delivery_timeline')?.value ?? '',
  ).trim();
  const sizeModeRaw = String(metaIndex.get('sizeMode')?.value ?? metaIndex.get('size_mode')?.value ?? '').trim().toLowerCase();
  const customSizeValueRaw = String(
    metaIndex.get('sizeCustomValue')?.value ?? metaIndex.get('size_custom_value')?.value ?? '',
  ).trim();
  const customSizeUnitRaw = String(
    metaIndex.get('sizeCustomUnit')?.value ?? metaIndex.get('size_custom_unit')?.value ?? '',
  ).trim();
  const customSizeDisplay = `${customSizeValueRaw}${customSizeUnitRaw ? ` ${customSizeUnitRaw}` : ''}`.trim();
  const remainingMetaRows = useMemo(() => {
    const skip = new Set([
      'budgetPerPiece',
      'budget_per_piece',
      'quantityRequired',
      'quantity_required',
      'preferredDeliveryTimeline',
      'preferred_delivery_timeline',
      'sizeCustomValue',
      'size_custom_value',
      'sizeCustomUnit',
      'size_custom_unit',
      'confirmSpecs',
      'confirm_specs',
    ]);
    const rows = (metaRows || []).filter((r) => !skip.has(String(r?.key || '').trim()));
    if (sizeModeRaw === 'custom') {
      const customRow = { key: 'customSizeDisplay', label: 'Custom Size', value: customSizeDisplay || '—' };
      const sizeModeIndex = rows.findIndex((r) => {
        const key = String(r?.key || '').trim();
        return key === 'sizeMode' || key === 'size_mode';
      });
      if (sizeModeIndex >= 0) rows.splice(sizeModeIndex + 1, 0, customRow);
      else rows.unshift(customRow);
    }
    return rows;
  }, [customSizeDisplay, metaRows, sizeModeRaw]);

  const myVendorId = user?.id ?? user?._id ?? user?.vendorId ?? user?.vendor_id ?? null;
  const hasMyBid = useMemo(() => {
    const list = Array.isArray(bids) ? bids : [];
    const isActiveBid = (b) => !(b?.isWithdrawn ?? b?.is_withdrawn);
    if (!myVendorId) return list.some(isActiveBid);
    return list.some(
      (b) => isActiveBid(b) && String(bidVendorIdOf(b) ?? '') === String(myVendorId),
    );
  }, [bids, myVendorId]);
  // Sealed bidding: do not show winning status from a self-only bid list.
  const winningBidId = null;

  const customerId = useMemo(() => customerIdOf(project, details), [details, project]);
  const customerName = useMemo(() => customerNameOf(project, details), [details, project]);

  const load = useCallback(async () => {
    if (!projectId) return;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const res = await projectService.getDetails(projectId, { signal: ctrl.signal });
      if (abortRef.current !== ctrl) return;
      setDetails(res || null);
      setHasLoaded(true);
    } catch (e) {
      if (isCanceledRequest(e) || abortRef.current !== ctrl) return;
      addToast(e?.message || 'Failed to load project', 'error');
      setDetails(null);
      setHasLoaded(true);
    }
  }, [addToast, projectId]);

  const loadBids = useCallback(async () => {
    if (!projectId) return;
    setBidsLoading(true);
    try {
      const result = await projectService.listBids(projectId);
      const list = Array.isArray(result?.bids) ? result.bids : Array.isArray(result) ? result : [];
      setBids(list);
      setHasOtherSealedBids(Boolean(result?.hasOtherSealedBids));
    } catch (e) {
      if (isCanceledRequest(e)) return;
      addToast(e?.message || 'Failed to load bids', 'error');
      setBids([]);
      setHasOtherSealedBids(false);
    } finally {
      setBidsLoading(false);
    }
  }, [addToast, projectId]);

  useEffect(() => {
    if (!kycAccepted) return;
    load();
    loadBids();
    return () => abortRef.current?.abort();
  }, [load, loadBids, kycAccepted]);

  // After a jeweller has bid, Explore detail always hands off to Manage Bidding.
  useEffect(() => {
    if (!projectId || !hasLoaded || bidsLoading) return;
    if (!hasMyBid) return;
    navigate(`/vendor/bids/${encodeURIComponent(String(projectId))}?tab=active`, { replace: true });
  }, [bidsLoading, hasLoaded, hasMyBid, navigate, projectId]);

  useEffect(() => {
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Live commission + net-payable preview as the jeweller types their bid.
  useEffect(() => {
    if (!bidModalOpen) return undefined;
    const price = Number(bidForm.price);
    if (!Number.isFinite(price) || price <= 0) {
      setBidPreview({
        loading: false,
        commission: null,
        pgFee: null,
        inboundShipping: null,
        jewelleryTax: null,
        jewelleryTaxKind: null,
        jewelleryTaxWaived: false,
        net: null,
        forPrice: null,
      });
      return undefined;
    }
    setBidPreview((prev) => ({ ...prev, loading: true }));
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await projectService.previewBid(projectId, price, { signal: controller.signal, currency: moneyCurrency });
        const commission = Number(data?.commissionC);
        const pgFee = Number(data?.paymentGatewayDeductionOnP);
        const inboundShipping = Number(data?.inboundShippingInr);
        const jewelleryTax = Number(data?.jewelleryGstGj);
        const net = Number(data?.jewellerEstimatedNetAfterFees);
        setBidPreview({
          loading: false,
          commission: Number.isFinite(commission) ? commission : null,
          pgFee: Number.isFinite(pgFee) ? pgFee : null,
          inboundShipping: Number.isFinite(inboundShipping) ? inboundShipping : null,
          jewelleryTax: Number.isFinite(jewelleryTax) ? jewelleryTax : null,
          jewelleryTaxKind: data?.jewelleryTaxKind ?? data?.jewellery_tax_kind ?? null,
          jewelleryTaxWaived: Boolean(data?.jewelleryGstWaived ?? data?.jewellery_gst_waived),
          net: Number.isFinite(net) ? net : null,
          forPrice: price,
        });
      } catch (e) {
        if (isCanceledRequest(e)) return;
        setBidPreview({
          loading: false,
          commission: null,
          pgFee: null,
          inboundShipping: null,
          jewelleryTax: null,
          jewelleryTaxKind: null,
          jewelleryTaxWaived: false,
          net: null,
          forPrice: null,
        });
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [bidModalOpen, bidForm.price, projectId, moneyCurrency]);

  const submitBid = async () => {
    if (bidSubmitting || !projectId || hasMyBid) return;
    if (!regionReady) {
      addToast('Currency is still loading. Try again in a moment.', 'error');
      return;
    }
    const price = Number(bidForm.price);
    const daysToComplete = Number(bidForm.daysToComplete);
    if (!Number.isFinite(price) || price <= 0) {
      addToast('Enter a valid order bid amount.', 'error');
      return;
    }
    if (!Number.isFinite(daysToComplete) || daysToComplete <= 0) {
      addToast('Enter a valid delivery duration (days).', 'error');
      return;
    }
    setBidSubmitting(true);
    try {
      await projectService.placeBid(projectId, { price, daysToComplete, currency: moneyCurrency });
      addToast('Bid submitted.', 'success');
      setBidModalOpen(false);
      setBidForm({ price: '', daysToComplete: '' });
      navigate(`/vendor/bids/${encodeURIComponent(String(projectId))}?tab=active`, { replace: true });
    } catch (e) {
      addToast(e?.message || 'Failed to submit bid', 'error');
    } finally {
      setBidSubmitting(false);
    }
  };

  const DetailsCard = ({ className = '' }) => (
    <div className={`rounded-2xl border border-pale bg-white p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[16px] font-extrabold text-ink break-words">{project?.title ?? 'Project'}</p>
          <div className="mt-3 space-y-1.5 text-[12px] text-mid">
            <p>
              Budget per piece:{' '}
              <span className="font-extrabold text-ink">
                {budgetPerPieceRaw ? formatCurrency(Number(budgetPerPieceRaw) || 0, moneyCurrency) : '—'}
              </span>
            </p>
            <p>
              Quantity required:{' '}
              <span className="font-extrabold text-ink">{quantityRequiredRaw || '—'}</span>
            </p>
            {estimateOrderBudget(budgetPerPieceRaw, quantityRequiredRaw) != null ? (
              <p>
                Order budget:{' '}
                <span className="font-extrabold text-ink">
                  {formatCurrency(estimateOrderBudget(budgetPerPieceRaw, quantityRequiredRaw), moneyCurrency)}
                </span>
              </p>
            ) : null}
            <p className="text-[11px] text-muted leading-relaxed">
              Your bid is for the entire order
              {quantityPiecesLabel(quantityRequiredRaw) ? ` (${quantityPiecesLabel(quantityRequiredRaw)})` : ''}
              , not per piece.
            </p>
            <p>
              Expected delivery:{' '}
              <span className="font-extrabold text-ink">
                {preferredDeliveryRaw ? formatDateOnlyFromInput(preferredDeliveryRaw) : '—'}
              </span>
            </p>
            {customerName ? (
              <p>
                Customer: <span className="font-extrabold text-ink">{customerName}</span>
              </p>
            ) : null}
          </div>
        </div>

        <span className="shrink-0 px-3 py-1.5 rounded-full bg-walnut text-blush text-[11px] font-extrabold inline-flex items-center gap-1.5 tabular-nums">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2 2" />
            <path d="M5 3 2 6" />
            <path d="m22 6-3-3" />
            <path d="M6.38 18.7 4 21" />
            <path d="M17.64 18.67 20 21" />
          </svg>
          {timeLeftMs == null ? '—' : bidEnded ? 'Bid Ended' : formatCountdown(timeLeftMs)}
        </span>
      </div>
    </div>
  );

  const AttachmentsCard = ({ className = '' }) =>
    attachments.length > 0 ? (
      <div className={`rounded-2xl border border-pale bg-white p-5 ${className}`}>
        <p className="text-[12px] font-extrabold text-ink">Attachments</p>
        <div className="mt-3 space-y-2">
          {attachments.map((u, idx) => {
            const name = filenameFromUrl(u, `Attachment ${idx + 1}`);
            return (
              <a
                key={`${u}-${idx}`}
                href={u}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-pale bg-cream hover:bg-blush transition-colors"
                title="Open attachment"
              >
                <span className="min-w-0 inline-flex items-center gap-2 text-[12px] font-semibold text-mid">
                  <span className="text-muted shrink-0">{attachmentIcon(name)}</span>
                  <span className="truncate">{name}</span>
                </span>
                <span className="shrink-0 text-muted">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M7 17 17 7" />
                    <path d="M7 7h10v10" />
                  </svg>
                </span>
              </a>
            );
          })}
        </div>
      </div>
    ) : null;

  if (!kycAccepted) {
    return <VendorKycRequiredCard message="Please complete your KYC to explore this commission." />;
  }

  return (
    <div className="w-full pt-4 sm:pt-5 pb-10 animate-fade-in">
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="px-3 py-2 rounded-xl bg-white border border-pale text-[12px] font-extrabold text-mid hover:bg-cream inline-flex items-center gap-2"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back
        </button>
      </div>

      {!hasLoaded ? (
        <VendorExploreProjectSkeleton />
      ) : !project ? (
        <div className="min-h-[calc(100vh-260px)] flex flex-col items-center justify-center text-center">
          <p className="font-serif text-5xl font-extrabold text-ink">404</p>
          <p className="mt-2 text-[13px] text-muted">Project not found.</p>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          {/* Match customer View Bids ratio: fixed left, fluid right */}
          <div className="w-full lg:w-[400px] shrink-0 lg:self-start">
            <div className="rounded-2xl border border-pale bg-white overflow-hidden">
              <div className="relative h-[280px] sm:h-[340px] bg-gradient-to-br from-cream via-blush to-pale overflow-hidden">
                {thumbnailUrl ? (
                  <ImageWithFullscreenZoom
                    src={thumbnailUrl}
                    alt={project?.title ?? 'Project'}
                    imageClassName="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-muted bg-white">
                    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <path d="M21 15l-5-5L5 21" />
                    </svg>
                  </div>
                )}
              </div>
              <PinSourceLine project={project} />
              <div className="p-4 border-t border-pale">
                <div className="flex flex-row items-stretch gap-2">
                  {customerId ? (
                    <button
                      type="button"
                      onClick={() => navigate('/vendor/messages', { state: { openRecipientId: customerId } })}
                      className="flex-1 min-w-0 px-3 sm:px-5 py-3 rounded-2xl bg-white border border-pale text-[13px] font-extrabold text-mid hover:bg-cream inline-flex items-center justify-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                      <span className="truncate">Send Message</span>
                    </button>
                  ) : null}
                  {hasMyBid ? (
                    <div className="flex-1 min-w-0 px-3 sm:px-5 py-3 rounded-2xl border border-pale bg-cream text-center text-[13px] font-extrabold text-ink">
                      Bid placed
                      <p className="mt-1 text-[11px] font-semibold text-muted">Sealed — cannot be changed or replaced</p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setBidModalOpen(true)}
                      disabled={bidEnded || bidSubmitting}
                      className="flex-1 min-w-0 px-3 sm:px-5 py-3 rounded-2xl bg-walnut text-blush text-[13px] font-extrabold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="16" height="16" className="shrink-0" aria-hidden>
                        <rect x="22" y="120" width="110" height="22" rx="11" transform="rotate(-45 22 120)" fill="currentColor" />
                        <rect x="52" y="28" width="70" height="24" rx="12" transform="rotate(-45 52 28)" fill="currentColor" />
                        <rect x="108" y="74" width="70" height="24" rx="12" transform="rotate(-45 108 74)" fill="currentColor" />
                        <rect x="85" y="48" width="42" height="42" transform="rotate(-45 85 48)" fill="currentColor" />
                        <rect x="70" y="130" width="70" height="26" rx="8" fill="currentColor" />
                        <rect x="60" y="140" width="90" height="22" rx="10" fill="currentColor" />
                        <rect x="50" y="168" width="110" height="8" rx="4" fill="currentColor" />
                      </svg>
                      <span className="truncate">Bid Now</span>
                    </button>
                  )}
                </div>
                {bidEnded ? <p className="mt-2 text-[11px] text-muted text-center">Bidding window has ended.</p> : null}
              </div>
            </div>

            {/* Desktop-only: meta + attachments below image/buttons */}
            <div className="hidden lg:block mt-4 space-y-4">
              <VendorProjectMetaCard rows={remainingMetaRows} projectId={projectId} projectTitle={project?.title} />
              <AttachmentsCard />
            </div>
          </div>

          <div className="w-full lg:flex-1 min-w-0 space-y-4">
            {/* Second action row + mobile-only details/meta/attachments */}
            <div className="lg:hidden">
              <DetailsCard />
              <div className="mt-4">
                <VendorProjectMetaCard rows={remainingMetaRows} projectId={projectId} projectTitle={project?.title} />
              </div>
              <div className="mt-4">
                <AttachmentsCard />
              </div>
            </div>



            {/* Desktop-only: project details above bids */}
            <div className="hidden lg:block">
              <DetailsCard />
            </div>

            {bidsLoading ? (
              <BidsTableSkeleton />
            ) : bids.length === 0 && !hasOtherSealedBids ? (
                <>
                  <div className="md:hidden rounded-2xl border border-pale bg-white p-8">
                    <div className="flex flex-col items-center text-center">
                      <div className="w-14 h-14 rounded-2xl bg-cream border border-pale flex items-center justify-center text-muted">
                        <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M9 11l3 3L22 4" />
                          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                        </svg>
                      </div>
                      <p className="mt-3 text-[14px] font-bold text-ink">No bid placed yet</p>
                      <p className="mt-1 text-[12px] text-muted">Place your sealed bid.</p>
                    </div>
                  </div>
                  <div className="hidden md:block rounded-xl border border-pale bg-white shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] text-left border-collapse">
                        <thead>
                          <tr className="border-b border-pale bg-walnut/[0.07]">
                            <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted">Manufacturer</th>
                            <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted">Delivery</th>
                            <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted text-right">Order bid</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td colSpan={3} className="px-4 py-10 text-center align-middle bg-cream/20">
                              <div className="inline-flex flex-col items-center">
                                <div className="w-14 h-14 rounded-2xl bg-cream border border-pale flex items-center justify-center text-muted">
                                  <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M9 11l3 3L22 4" />
                                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                                  </svg>
                                </div>
                                <p className="mt-3 text-[14px] font-bold text-ink">No bid placed yet</p>
                                <p className="mt-1 text-[12px] text-muted">Place your sealed bid.</p>
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Mobile: cards (aligned with customer View Bids) */}
                  <div className="md:hidden space-y-3">
                    {hasOtherSealedBids ? <SealedCompetitorBidRow asCard /> : null}
                    {bids.map((b, idx) => {
                      const bidId = bidStableId(b);
                      const vendorId = bidVendorIdOf(b);
                      const vendorName = bidVendorNameOf(b);
                      const price = bidPriceOf(b);
                      const days = bidDaysOf(b);
                      const isMe = myVendorId != null && vendorId != null && String(vendorId) === String(myVendorId);
                      const displayName = isMe ? `${vendorName || 'Me'} (me)` : vendorName || `Manufacturer #${vendorId ?? '—'}`;
                      const isWinning =
                        winningBidId != null && bidId != null && String(winningBidId) === String(bidId);
                      return (
                        <div
                          key={String(bidId ?? idx)}
                          className={`rounded-2xl border px-5 py-4 bg-white ${
                            isWinning ? 'border-green-300 bg-green-50/40' : 'border-pale'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 flex flex-1 items-start gap-3">
                              <div className="w-10 h-10 rounded-full overflow-hidden border border-pale bg-white shrink-0">
                                <PresetAvatar
                                  profileImageUrl={b?.vendor?.profileImageUrl}
                                  seed={vendorId || vendorName}
                                  className="w-full h-full"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[14px] font-extrabold text-ink truncate">{displayName}</p>
                                <p className="mt-2 text-[11px] text-muted">
                                  <span className="inline-flex items-center gap-1.5">
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      className="h-4 w-4 shrink-0 text-muted"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                    >
                                      <circle cx="12" cy="12" r="10" />
                                      <path d="M12 6v6l4 2" />
                                    </svg>
                                    Delivery: {daysLabel(days)}
                                  </span>
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right pl-1">
                              <p className="text-[15px] font-extrabold text-ink tabular-nums leading-tight">
                                {price != null ? formatCurrency(price, moneyCurrency) : '—'}
                              </p>
                            </div>
                          </div>
                          {isWinning ? (
                            <div className="mt-3">
                              <span className="inline-flex px-2 py-1 rounded-lg text-[10px] font-bold border bg-green-50 border-green-200 text-green-700">
                                Winning
                              </span>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop: table (aligned with customer View Bids) */}
                  <div className="hidden md:block">
                    <div className="rounded-xl border border-pale bg-white shadow-sm overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[520px] text-left border-collapse">
                          <thead>
                            <tr className="border-b border-pale bg-walnut/[0.07]">
                              <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted">Manufacturer</th>
                              <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted">Delivery</th>
                              <th className="px-4 py-3 text-[11px] font-extrabold uppercase tracking-wide text-muted text-right">Order bid</th>
                            </tr>
                          </thead>
                          <tbody>
                            {hasOtherSealedBids ? <SealedCompetitorBidRow /> : null}
                            {bids.map((b, idx) => {
                              const bidId = bidStableId(b);
                              const vendorId = bidVendorIdOf(b);
                              const vendorName = bidVendorNameOf(b);
                              const price = bidPriceOf(b);
                              const days = bidDaysOf(b);
                              const isMe = myVendorId != null && vendorId != null && String(vendorId) === String(myVendorId);
                              const displayName = isMe ? `${vendorName || 'Me'} (me)` : vendorName || `Manufacturer #${vendorId ?? '—'}`;
                              const isWinning =
                                winningBidId != null && bidId != null && String(winningBidId) === String(bidId);
                              return (
                                <tr
                                  key={String(bidId ?? idx)}
                                  className={`border-b border-pale last:border-b-0 transition-colors ${
                                    isWinning ? 'bg-green-50/50' : 'odd:bg-white even:bg-cream/50'
                                  }`}
                                >
                                  <td className="px-4 py-3 align-top">
                                    <div className="flex items-start gap-3 min-w-0">
                                      <div className="w-10 h-10 rounded-full overflow-hidden border border-pale bg-white shrink-0">
                                        <PresetAvatar
                                          profileImageUrl={b?.vendor?.profileImageUrl}
                                          seed={vendorId || vendorName}
                                          className="w-full h-full"
                                        />
                                      </div>
                                      <div className="min-w-0 pt-0.5">
                                        <p className="text-[13px] font-extrabold text-ink truncate">{displayName}</p>
                                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                          {isWinning ? (
                                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold border bg-green-50 border-green-200 text-green-700">
                                              Winning
                                            </span>
                                          ) : null}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 align-middle">
                                    <span className="inline-flex items-center gap-2 text-[13px] text-mid">
                                      <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="h-6 w-6 shrink-0 text-muted"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        aria-hidden
                                      >
                                        <circle cx="12" cy="12" r="10" />
                                        <path d="M12 6v6l4 2" />
                                      </svg>
                                      <span className="font-semibold text-ink">{daysLabel(days)}</span>
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 align-middle text-right">
                                    <p className="text-[14px] font-extrabold text-ink tabular-nums">
                                      {price != null ? formatCurrency(price, moneyCurrency) : '—'}
                                    </p>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </>
              )}
          </div>
        </div>
      )}

      {bidModalOpen ? (
        <div
          className="fixed inset-0 z-[90] bg-ink/25 flex items-end md:items-center justify-center px-3 md:px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+12px)]"
          onMouseDown={() => !bidSubmitting && setBidModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-2xl md:rounded-2xl shadow-sm border border-pale overflow-hidden"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-pale flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[14px] font-extrabold text-ink">Place Your Bid</p>
                <p className="mt-1 text-[12px] text-muted truncate">{project?.title ?? 'Project'}</p>
                <p className="mt-1 text-[11px] text-mid leading-relaxed">
                  Enter your total for the entire order
                  {quantityPiecesLabel(quantityRequiredRaw)
                    ? ` (${quantityPiecesLabel(quantityRequiredRaw)})`
                    : ''}
                  — not a per-piece price.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBidModalOpen(false)}
                disabled={bidSubmitting}
                className="p-2 rounded-xl hover:bg-cream text-muted cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                aria-label="Close"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <div className="px-5 py-4">
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-muted mb-1">
                    {bidAmountFieldLabel(quantityRequiredRaw, moneyCurrency)}{' '}
                    <span className="text-walnut" aria-hidden>*</span>
                  </p>
                  <input
                    type="number"
                    value={bidForm.price}
                    onChange={(e) => setBidForm((p) => ({ ...(p || {}), price: e.target.value }))}
                    placeholder={
                      estimateOrderBudget(budgetPerPieceRaw, quantityRequiredRaw) != null
                        ? `Order budget ${formatCurrency(
                            estimateOrderBudget(budgetPerPieceRaw, quantityRequiredRaw),
                            moneyCurrency,
                          )}`
                        : budgetPerPieceRaw
                          ? `Budget per piece ${formatCurrency(
                              bidPlaceholderBudgetAmount(budgetPerPieceRaw),
                              moneyCurrency,
                            )}`
                          : 'Enter total order amount'
                    }
                    inputMode="numeric"
                    min="0"
                    step="1"
                    className="w-full px-4 py-3 rounded-2xl border border-pale bg-white text-[13px] font-semibold text-ink placeholder:text-muted focus:outline-none focus:border-walnut"
                  />
                  <p className="mt-1.5 text-[11px] text-muted leading-relaxed">
                    Customer listed{' '}
                    {budgetPerPieceRaw
                      ? `${formatCurrency(Number(budgetPerPieceRaw) || 0, moneyCurrency)} per piece`
                      : 'a per-piece budget'}
                    {quantityPiecesLabel(quantityRequiredRaw)
                      ? ` × ${quantityPiecesLabel(quantityRequiredRaw)}`
                      : ''}
                    {estimateOrderBudget(budgetPerPieceRaw, quantityRequiredRaw) != null
                      ? ` (about ${formatCurrency(
                          estimateOrderBudget(budgetPerPieceRaw, quantityRequiredRaw),
                          moneyCurrency,
                        )} for the order)`
                      : ''}
                    . Your bid amount must cover all pieces.
                  </p>
                  {Number(bidForm.price) > 0 ? (
                    <div className="mt-2 rounded-2xl border border-pale bg-cream/40 px-4 py-3">
                      {bidPreview.loading && bidPreview.commission == null ? (
                        <p className="text-[12px] text-muted">Calculating commission…</p>
                      ) : bidPreview.commission != null && bidPreview.net != null ? (
                        <>
                          {bidPreview.jewelleryTax != null && bidPreview.jewelleryTax > 0 ? (
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[12px] font-semibold text-mid">
                                {bidPreview.jewelleryTaxKind === 'local_tax'
                                  ? 'Local tax on jewellery (pass-through)'
                                  : 'GST on jewellery (pass-through)'}
                              </span>
                              <span className="text-[12px] font-extrabold text-ink tabular-nums">
                                + {formatCurrency(bidPreview.jewelleryTax, moneyCurrency)}
                              </span>
                            </div>
                          ) : bidPreview.jewelleryTaxWaived ? (
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[12px] font-semibold text-mid">GST on jewellery</span>
                              <span className="text-[12px] font-extrabold text-ink tabular-nums">Waived</span>
                            </div>
                          ) : null}
                          <div className={`${bidPreview.jewelleryTax > 0 || bidPreview.jewelleryTaxWaived ? 'mt-1.5 ' : ''}flex items-center justify-between gap-3`}>
                            <span className="text-[12px] font-semibold text-mid">Arviah Commission</span>
                            <span className="text-[12px] font-extrabold text-ink tabular-nums">
                              − {formatCurrency(bidPreview.commission, moneyCurrency)}
                            </span>
                          </div>
                          {(bidPreview.pgFee != null && bidPreview.pgFee > 0) ||
                          (bidPreview.inboundShipping != null && bidPreview.inboundShipping > 0) ? (
                            <>
                              {bidPreview.pgFee != null && bidPreview.pgFee > 0 ? (
                                <div className="mt-1.5 flex items-center justify-between gap-3">
                                  <span className="text-[12px] font-semibold text-mid">Est. Payment Gateway Fee</span>
                                  <span className="text-[12px] font-extrabold text-ink tabular-nums">
                                    − {formatCurrency(bidPreview.pgFee, moneyCurrency)}
                                  </span>
                                </div>
                              ) : null}
                              {bidPreview.inboundShipping != null && bidPreview.inboundShipping > 0 ? (
                                <div className="mt-1.5 flex items-center justify-between gap-3">
                                  <span className="text-[12px] font-semibold text-mid">Est. Inbound Shipping</span>
                                  <span className="text-[12px] font-extrabold text-ink tabular-nums">
                                    − {formatCurrency(bidPreview.inboundShipping, moneyCurrency)}
                                  </span>
                                </div>
                              ) : null}
                            </>
                          ) : null}
                          <div className="mt-1.5 flex items-center justify-between gap-3 border-t border-pale/70 pt-1.5">
                            <span className="text-[12px] font-extrabold text-ink">Your Net Payable</span>
                            <span className="text-[13px] font-extrabold text-walnut tabular-nums">
                              {formatCurrency(bidPreview.net, moneyCurrency)}
                            </span>
                          </div>
                          <p className="mt-2 text-[10px] text-muted leading-snug">
                            Net ≈ bid
                            {bidPreview.jewelleryTax > 0 ? ' + jewellery tax' : ''}
                            {' − commission'}
                            {bidPreview.pgFee > 0 ? ' − estimated payment gateway fee' : ''}
                            {bidPreview.inboundShipping > 0 ? ' − estimated inbound shipping' : ''}
                            . Jewellery tax is passed through for remittance.
                          </p>
                        </>
                      ) : (
                        <p className="text-[12px] text-muted">Enter a valid amount to see your net payable.</p>
                      )}
                    </div>
                  ) : null}
                </div>
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-muted mb-1">
                    Delivery duration (days) <span className="text-walnut" aria-hidden>*</span>
                  </p>
                  <input
                    type="number"
                    value={bidForm.daysToComplete}
                    onChange={(e) => setBidForm((p) => ({ ...(p || {}), daysToComplete: e.target.value }))}
                    placeholder={`Preferred delivery in ${bidPlaceholderDeliveryDays(preferredDeliveryRaw)} days`}
                    inputMode="numeric"
                    min="1"
                    step="1"
                    className="w-full px-4 py-3 rounded-2xl border border-pale bg-white text-[13px] font-semibold text-ink placeholder:text-muted focus:outline-none focus:border-walnut"
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBidModalOpen(false)}
                  disabled={bidSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-pale text-[12px] font-extrabold text-mid hover:bg-cream disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitBid}
                  disabled={bidSubmitting || bidEnded}
                  className="px-4 py-2.5 rounded-xl bg-walnut text-blush text-[12px] font-extrabold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {bidSubmitting ? 'Submitting…' : 'Submit Bid'}
                </button>
              </div>

              {bidEnded ? (
                <p className="mt-3 text-[11px] text-muted">Bidding window has ended.</p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

