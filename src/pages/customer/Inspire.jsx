import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import SwipeDeck, { PinterestMark } from '../../components/inspire/SwipeDeck';
import { exploreService } from '../../services/exploreService';
import { refreshInspireStatus, useInspireStatus } from '../../hooks/useInspireStatus';

const LOAD_MORE_AT = 5;

function Centered({ children }) {
  return <div className="mx-auto flex min-h-[55vh] max-w-[420px] flex-col items-center justify-center gap-2.5 px-4 text-center">{children}</div>;
}

/** Inspire: swipe the jewellery on your own Pinterest boards; swipe up to start a project from a pin. */
export default function Inspire() {
  const navigate = useNavigate();
  const { addToast } = useOutletContext() || {};
  const toast = useCallback((msg, kind = 'success') => addToast?.(msg, kind), [addToast]);
  const status = useInspireStatus();

  const [cards, setCards] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [feedState, setFeedState] = useState('idle'); // idle | loading | ready | error
  const [feedError, setFeedError] = useState('');
  const [swipedAny, setSwipedAny] = useState(false);
  const [busyPinId, setBusyPinId] = useState(null);
  const [failure, setFailure] = useState('');
  const [connecting, setConnecting] = useState(false);
  const loadingMore = useRef(false);
  // Pins already decided on this visit never come back, even if a slower feed reply arrives after the swipe.
  const decided = useRef(new Set());
  // Only the newest feed request may update the stack (a fresh load cancels an older one).
  const feedRequest = useRef(0);

  const handleAuthLost = useCallback(
    async (e) => {
      if (e?.code === 'NOT_CONNECTED') {
        await refreshInspireStatus();
        toast(e.message || 'Connect Pinterest again', 'error');
        return true;
      }
      return false;
    },
    [toast],
  );

  const loadFeed = useCallback(
    async (fromCursor = null) => {
      const requestId = ++feedRequest.current;
      if (fromCursor === null) setFeedState('loading');
      try {
        const data = await exploreService.feed(fromCursor);
        if (requestId !== feedRequest.current) return;
        const next = (Array.isArray(data?.cards) ? data.cards : []).filter((c) => !decided.current.has(c.pinId));
        setCards((prev) => {
          const base = fromCursor === null ? [] : prev;
          const seen = new Set(base.map((c) => c.pinId));
          return [...base, ...next.filter((c) => !seen.has(c.pinId))];
        });
        setCursor(data?.nextCursor ?? null);
        setFeedState('ready');
      } catch (e) {
        if (requestId !== feedRequest.current) return;
        if (await handleAuthLost(e)) return;
        if (fromCursor === null) {
          setFeedError(e.message || 'Could not load your pins');
          setFeedState('error');
        }
      }
    },
    [handleAuthLost],
  );

  useEffect(() => {
    if (status.enabled && status.connected && feedState === 'idle') loadFeed(null);
  }, [status.enabled, status.connected, feedState, loadFeed]);

  // Fetch the next page before the stack runs out.
  useEffect(() => {
    if (feedState !== 'ready' || !cursor || cards.length > LOAD_MORE_AT || loadingMore.current) return;
    loadingMore.current = true;
    loadFeed(cursor).finally(() => {
      loadingMore.current = false;
    });
  }, [cards.length, cursor, feedState, loadFeed]);

  const connect = async () => {
    setConnecting(true);
    try {
      const url = await exploreService.connectUrl();
      if (!url) throw new Error('Could not start the Pinterest login');
      window.location.assign(url);
    } catch (e) {
      toast(e.message || 'Could not start the Pinterest login', 'error');
      setConnecting(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect your Pinterest? You can connect again any time.')) return;
    try {
      await exploreService.disconnect();
      setCards([]);
      setCursor(null);
      setFeedState('idle');
      await refreshInspireStatus();
      toast('Pinterest disconnected');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const startFromPin = async (card) => {
    setFailure('');
    setBusyPinId(card.pinId);
    try {
      const res = await exploreService.usePin(card.pinId);
      const params = new URLSearchParams({ tab: 'create', draft: String(res.projectId) });
      if (res.reopened) params.set('reopened', '1');
      navigate(`/customer/projects?${params.toString()}`);
    } catch (e) {
      setBusyPinId(null);
      if (await handleAuthLost(e)) return;
      // Nothing was created: stay on this card until the customer retries or skips.
      setFailure(e.message || 'Pinterest didn’t send the photo. Nothing was created. Try again, or skip this pin.');
    }
  };

  const onDecide = (card, dir) => {
    if (dir === 'up') {
      startFromPin(card);
      return;
    }
    decided.current.add(card.pinId);
    setCards((prev) => prev.filter((c) => c.pinId !== card.pinId));
    setSwipedAny(true);
    exploreService.swipe({ pinId: card.pinId, action: dir, tags: card.tags }).catch(() => {});
    toast(dir === 'right' ? 'Saved to your likes' : 'Got it, less like this');
  };

  const uploadOwn = () => navigate('/customer/projects?tab=create');

  if (status.loading) {
    return (
      <Centered>
        <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-pale border-t-walnut" />
      </Centered>
    );
  }

  if (!status.enabled) {
    return (
      <Centered>
        <span className="text-[30px]">🔒</span>
        <p className="text-[16px] font-extrabold text-ink">This feature isn’t available right now</p>
        <p className="text-[12px] text-muted">Inspire has been switched off. Your projects aren’t affected.</p>
        <button type="button" onClick={() => navigate('/customer/projects?tab=list')} className="mt-2 rounded-xl bg-walnut px-5 py-2.5 text-[13px] font-bold text-blush">
          Go to My Artisan
        </button>
      </Centered>
    );
  }

  if (!status.connected) {
    return (
      <div className="mx-auto w-full max-w-[560px] px-4 pb-10 pt-4 sm:pt-6" data-testid="inspire-connect">
        <h1 className="text-[22px] font-extrabold tracking-tight text-ink">Inspire</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-mid">
          Swipe through the jewellery you’ve saved on Pinterest. Love one? Swipe up and we’ll start a custom piece from it.
        </p>
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-pale bg-white px-5 py-6 text-center">
          <PinterestMark className="h-11 w-11 text-[22px]" />
          <p className="mt-3 text-[15px] font-extrabold text-ink">Connect your Pinterest</p>
          <p className="mt-1.5 max-w-[300px] text-[11.5px] leading-relaxed text-muted">
            We only read your boards and pins to show you the jewellery in them. We never post to Pinterest. You can disconnect any time.
          </p>
          <button
            type="button"
            onClick={connect}
            disabled={connecting}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#E60023] px-4 py-3 text-[13px] font-extrabold text-white disabled:opacity-60"
          >
            <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-[11px] font-extrabold text-[#E60023]">P</span>
            {connecting ? 'Opening Pinterest…' : 'Connect Pinterest'}
          </button>
          <button type="button" onClick={uploadOwn} className="mt-2.5 w-full rounded-xl border border-pale bg-white px-4 py-3 text-[13px] font-bold text-mid">
            Upload your own photo instead
          </button>
        </div>
        <div className="mt-3.5 rounded-2xl border border-pale bg-white px-4 py-3.5">
          <p className="text-[12px] font-extrabold text-ink">How it works</p>
          <div className="mt-2 grid grid-cols-[24px_1fr] gap-x-2.5 gap-y-1.5 text-[12px] leading-snug text-mid">
            <span className="font-extrabold text-[#b4231f]">←</span>
            <span>Not for me: we’ll show you less like it.</span>
            <span className="font-extrabold text-[#2f6b3a]">→</span>
            <span>Love it: saved to your likes.</span>
            <span className="font-extrabold text-walnut">↑</span>
            <span>Make this: opens a new project with the photo already added.</span>
          </div>
        </div>
      </div>
    );
  }

  const header = (
    <div className="mx-auto flex w-full max-w-[440px] items-start justify-between gap-3 px-4 pt-3">
      <div>
        <h1 className="text-[20px] font-extrabold tracking-tight text-ink">Inspire</h1>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
          <PinterestMark />
          Your Pinterest{status.username ? ` · @${status.username}` : ''} ·
          <button type="button" onClick={disconnect} className="underline underline-offset-2">
            Disconnect
          </button>
        </p>
      </div>
      {cards.length ? <span className="mt-1 rounded-full border border-pale bg-cream px-2.5 py-0.5 text-[10.5px] font-bold text-mid">{cards.length}{cursor ? '+' : ''} pins</span> : null}
    </div>
  );

  if (feedState === 'loading' || feedState === 'idle') {
    return (
      <>
        {header}
        <Centered>
          <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-pale border-t-walnut" />
          <p className="text-[12px] text-muted">Finding the jewellery on your boards…</p>
        </Centered>
      </>
    );
  }

  if (feedState === 'error') {
    return (
      <>
        {header}
        <Centered>
          <p className="text-[15px] font-extrabold text-ink">Couldn’t load your pins</p>
          <p className="text-[12px] text-muted">{feedError}</p>
          <button type="button" onClick={() => loadFeed(null)} className="mt-2 rounded-xl bg-walnut px-5 py-2.5 text-[13px] font-bold text-blush">
            Try again
          </button>
        </Centered>
      </>
    );
  }

  if (!cards.length) {
    return (
      <>
        {header}
        <Centered>
          {swipedAny ? (
            <>
              <span className="text-[32px]">✨</span>
              <p className="text-[16px] font-extrabold text-ink">You’ve seen all your jewellery pins</p>
              <p className="text-[12px] leading-relaxed text-muted">Save more jewellery on Pinterest and come back, or start a project with your own photo.</p>
            </>
          ) : (
            <>
              <PinterestMark className="h-10 w-10 text-[20px]" />
              <p className="text-[16px] font-extrabold text-ink">No jewellery on your boards yet</p>
              <p className="text-[12px] leading-relaxed text-muted">
                We look for rings, necklaces, earrings, bangles and more. Save some jewellery pins on Pinterest, then come back.
              </p>
            </>
          )}
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => loadFeed(null)} className="rounded-xl bg-walnut px-5 py-2.5 text-[13px] font-bold text-blush">
              Refresh
            </button>
            <button type="button" onClick={uploadOwn} className="rounded-xl border border-pale bg-white px-5 py-2.5 text-[13px] font-bold text-mid">
              Upload your own photo
            </button>
          </div>
        </Centered>
      </>
    );
  }

  return (
    <div className="pb-6">
      {header}
      <div className="mt-2 px-4">
        <SwipeDeck
          cards={cards}
          onDecide={onDecide}
          busyPinId={busyPinId}
          failure={failure}
          onRetry={() => startFromPin(cards[0])}
          onSkip={() => {
            setFailure('');
            if (cards[0]) decided.current.add(cards[0].pinId);
            setCards((prev) => prev.slice(1));
          }}
        />
      </div>
    </div>
  );
}
