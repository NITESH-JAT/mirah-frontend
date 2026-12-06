import React, { useCallback, useEffect, useRef, useState } from 'react';

const SWIPE_X = 110;
const SWIPE_UP = 110;

export const PinterestMark = ({ className = 'h-[18px] w-[18px] text-[11px]' }) => (
  <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#E60023] font-extrabold leading-none text-white ${className}`} aria-hidden>
    P
  </span>
);

/** "From Pinterest · View on Pinterest ↗" — every pin we show links back to its source (Pinterest's rule). */
export const PinAttribution = ({ href, label = 'View on Pinterest' }) => (
  <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-mid">
    <PinterestMark />
    From Pinterest ·
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2" onPointerDown={(e) => e.stopPropagation()}>
      {label} ↗
    </a>
  </span>
);

const Stamp = ({ kind, opacity }) => {
  const cfg = {
    like: { text: 'LIKE', cls: 'left-4 top-5 -rotate-12 border-[#2f6b3a] text-[#2f6b3a]' },
    nope: { text: 'NOPE', cls: 'right-4 top-5 rotate-12 border-[#b4231f] text-[#b4231f]' },
    make: { text: 'MAKE THIS ↑', cls: 'bottom-5 left-1/2 -translate-x-1/2 border-walnut text-walnut' },
  }[kind];
  return (
    <span
      className={`pointer-events-none absolute whitespace-nowrap rounded-lg border-[3px] bg-white/85 px-3 py-1 text-[18px] font-extrabold tracking-wider ${cfg.cls}`}
      style={{ opacity }}
    >
      {cfg.text}
    </span>
  );
};

/**
 * Card stack: drag a card left (not for me), right (love it) or up (make this). Buttons and arrow keys do the same.
 * The top card stays put while `busyPinId` is set (swipe-up in progress) and shows `failure` with Retry / Skip.
 */
export default function SwipeDeck({ cards, onDecide, busyPinId, failure, onRetry, onSkip }) {
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [leaving, setLeaving] = useState(null); // { pinId, dir }
  const start = useRef(null);
  const top = cards[0];
  const locked = Boolean(busyPinId || failure || leaving);

  const decide = useCallback(
    (dir) => {
      if (!top || locked) return;
      if (dir === 'up') {
        setDrag({ x: 0, y: 0, active: false });
        onDecide(top, 'up');
        return;
      }
      setLeaving({ pinId: top.pinId, dir });
      setTimeout(() => {
        setLeaving(null);
        setDrag({ x: 0, y: 0, active: false });
        onDecide(top, dir);
      }, 320);
    },
    [top, locked, onDecide],
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.closest?.('input, textarea, select')) return;
      if (e.key === 'ArrowLeft') decide('left');
      else if (e.key === 'ArrowRight') decide('right');
      else if (e.key === 'ArrowUp') {
        e.preventDefault();
        decide('up');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decide]);

  const onPointerDown = (e) => {
    if (!top || locked || e.button > 0) return;
    if (e.target.closest('a,button')) return;
    start.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ x: 0, y: 0, active: true });
  };
  const onPointerMove = (e) => {
    if (!start.current) return;
    setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, active: true });
  };
  const onPointerUp = () => {
    if (!start.current) return;
    start.current = null;
    const { x, y } = drag;
    if (y < -SWIPE_UP && Math.abs(y) > Math.abs(x)) return decide('up');
    if (x > SWIPE_X) return decide('right');
    if (x < -SWIPE_X) return decide('left');
    setDrag({ x: 0, y: 0, active: false });
  };

  const visible = cards.slice(0, 3);

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative h-[min(62vh,520px)] w-full max-w-[400px] select-none touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-testid="inspire-deck"
      >
        {[...visible].reverse().map((card) => {
          const i = visible.indexOf(card);
          const isTop = i === 0;
          let transform = `translateY(${Math.min(i, 2) * 10}px) scale(${1 - Math.min(i, 2) * 0.04})`;
          let transition = 'transform .25s ease-out, opacity .3s';
          let opacity = 1;
          if (isTop && leaving?.pinId === card.pinId) {
            const dx = leaving.dir === 'left' ? -640 : 640;
            transform = `translate(${dx}px, 40px) rotate(${dx / 20}deg)`;
            transition = 'transform .32s ease-in, opacity .32s';
            opacity = 0;
          } else if (isTop && drag.active) {
            transform = `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)`;
            transition = 'none';
          }
          const like = isTop ? Math.max(0, Math.min(1, drag.x / 90)) : 0;
          const nope = isTop ? Math.max(0, Math.min(1, -drag.x / 90)) : 0;
          const make = isTop ? Math.max(0, Math.min(1, -drag.y / 90 - Math.abs(drag.x) / 160)) : 0;
          return (
            <article
              key={card.pinId}
              className="absolute inset-0 flex flex-col overflow-hidden rounded-3xl border border-pale bg-white shadow-[0_10px_26px_rgba(58,42,30,.14)]"
              style={{ transform, transition, opacity, zIndex: 10 - i }}
              data-testid={isTop ? 'inspire-card' : undefined}
              data-pin-id={card.pinId}
            >
              <div className="relative min-h-0 flex-1 bg-cream">
                {/* Shown as Pinterest sends it: never cropped by filters or covered. */}
                <img src={card.imageUrl} alt={card.title || 'Jewellery pin from Pinterest'} draggable={false} className="h-full w-full object-contain" />
                {isTop ? (
                  <>
                    <Stamp kind="like" opacity={like} />
                    <Stamp kind="nope" opacity={nope} />
                    <Stamp kind="make" opacity={make} />
                  </>
                ) : null}
                {isTop && busyPinId === card.pinId ? (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-cream/95 p-6 text-center" data-testid="inspire-preparing">
                    <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-pale border-t-walnut" />
                    <p className="text-[15px] font-extrabold text-ink">Preparing your design…</p>
                    <p className="text-[11px] text-muted">Adding this photo to a new project</p>
                  </div>
                ) : null}
                {isTop && failure ? (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-cream/95 p-6 text-center" data-testid="inspire-failed">
                    <span className="text-[28px]">⚠︎</span>
                    <p className="text-[15px] font-extrabold text-ink">Couldn’t get this image</p>
                    <p className="max-w-[260px] text-[11px] leading-relaxed text-muted">{failure}</p>
                    <div className="mt-1 flex gap-2">
                      <button type="button" onClick={onRetry} className="rounded-xl bg-walnut px-4 py-2.5 text-[12px] font-bold text-blush">
                        Retry
                      </button>
                      <button type="button" onClick={onSkip} className="rounded-xl border border-pale bg-white px-4 py-2.5 text-[12px] font-bold text-mid">
                        Skip
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="border-t border-pale px-4 py-3">
                {card.title ? (
                  <p className="line-clamp-2 text-[15px] font-extrabold leading-snug text-ink">{card.title}</p>
                ) : (
                  <p className="text-[14px] font-semibold italic text-muted">No title on Pinterest</p>
                )}
                {card.tags?.length ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {card.tags.map((t) => (
                      <span key={t} className="rounded-full border border-pale bg-cream px-2 py-0.5 text-[10.5px] font-bold text-mid">
                        {t}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className="mt-2">
                  <PinAttribution href={card.sourceLink} />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className={`mt-4 flex items-center justify-center gap-3.5 ${locked ? 'pointer-events-none opacity-40' : ''}`}>
        <button
          type="button"
          onClick={() => decide('left')}
          aria-label="Not for me"
          title="Not for me (←)"
          className="flex h-14 w-14 items-center justify-center rounded-full border border-pale bg-white shadow-[0_4px_12px_rgba(58,42,30,.10)]"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#b4231f" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <button
          type="button"
          onClick={() => decide('up')}
          title="Make this (↑)"
          className="flex h-14 items-center gap-2 rounded-full bg-walnut px-5 text-[13px] font-extrabold text-blush shadow-[0_4px_12px_rgba(58,42,30,.18)]"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          Make this
        </button>
        <button
          type="button"
          onClick={() => decide('right')}
          aria-label="Love it"
          title="Love it (→)"
          className="flex h-14 w-14 items-center justify-center rounded-full border border-pale bg-white shadow-[0_4px_12px_rgba(58,42,30,.10)]"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="#2f6b3a"><path d="M12 21s-7.5-4.6-9.5-9.3C1 8 3.3 4.5 6.9 4.5c2.1 0 3.7 1.2 5.1 3 1.4-1.8 3-3 5.1-3 3.6 0 5.9 3.5 4.4 7.2C19.5 16.4 12 21 12 21z" /></svg>
        </button>
      </div>
      <p className="mt-2 text-center text-[10.5px] text-muted">Swipe ← not for me · → love it · ↑ make this</p>
    </div>
  );
}
