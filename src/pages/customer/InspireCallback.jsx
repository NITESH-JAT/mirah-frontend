import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PinterestMark } from '../../components/inspire/SwipeDeck';
import { exploreService } from '../../services/exploreService';
import { refreshInspireStatus } from '../../hooks/useInspireStatus';

/** Pinterest sends the customer back here after login (the registered redirect URI); we hand the code to our server. */
export default function InspireCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const code = params.get('code');
  const state = params.get('state');
  const declined = !code || !state || Boolean(params.get('error'));
  const [error, setError] = useState(declined ? 'You cancelled on Pinterest, or the link expired. Nothing was saved.' : '');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current || declined) return;
    ran.current = true;
    exploreService
      .finishConnect({ code, state })
      .then(async () => {
        await refreshInspireStatus();
        navigate('/customer/inspire', { replace: true });
      })
      .catch((e) => setError(e.message || 'Pinterest was not connected.'));
  }, [code, state, declined, navigate]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[380px] flex-col items-center justify-center gap-3 px-4 text-center" data-testid="inspire-callback">
      {error ? (
        <>
          <PinterestMark className="h-11 w-11 bg-soft text-[22px]" />
          <p className="text-[15px] font-extrabold text-ink">Pinterest wasn’t connected</p>
          <p className="text-[12px] leading-relaxed text-muted">{error}</p>
          <button type="button" onClick={() => navigate('/customer/inspire', { replace: true })} className="mt-1 rounded-xl bg-[#E60023] px-5 py-2.5 text-[13px] font-bold text-white">
            Try again
          </button>
          <button type="button" onClick={() => navigate('/customer/projects?tab=create', { replace: true })} className="rounded-xl border border-pale bg-white px-5 py-2.5 text-[13px] font-bold text-mid">
            Upload your own photo instead
          </button>
        </>
      ) : (
        <>
          <PinterestMark className="h-11 w-11 text-[22px]" />
          <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-pale border-t-walnut" />
          <p className="text-[15px] font-extrabold text-ink">Connecting your Pinterest…</p>
          <p className="text-[12px] text-muted">Finding the jewellery on your boards. This takes a few seconds.</p>
        </>
      )}
    </div>
  );
}
