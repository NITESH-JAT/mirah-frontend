import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { exploreService } from '../services/exploreService';

/**
 * Whether Inspire (Pinterest swipe feed) is switched on for customers, shared by the nav and the page.
 * Cached for a minute; refreshInspireStatus() reloads it (after connecting / disconnecting).
 */
let cache = null; // { at, data }
let inflight = null;
const listeners = new Set();
const TTL_MS = 60_000;

const load = (force = false) => {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.data);
  if (inflight) return inflight;
  inflight = exploreService
    .status()
    .then((data) => {
      cache = { at: Date.now(), data: { enabled: Boolean(data?.enabled), connected: Boolean(data?.connected), username: data?.username ?? null } };
      listeners.forEach((l) => l(cache.data));
      return cache.data;
    })
    .catch(() => {
      cache = { at: Date.now(), data: { enabled: false, connected: false, username: null } };
      listeners.forEach((l) => l(cache.data));
      return cache.data;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
};

export const refreshInspireStatus = () => load(true);

export function useInspireStatus() {
  const { user } = useAuth();
  const isCustomer = String(user?.userType ?? '').trim().toLowerCase() === 'customer';
  const [data, setData] = useState(cache?.data ?? null);
  useEffect(() => {
    if (!isCustomer) return undefined;
    listeners.add(setData);
    load().then(setData);
    return () => listeners.delete(setData);
  }, [isCustomer]);
  return { loading: isCustomer && !data, enabled: isCustomer && Boolean(data?.enabled), connected: Boolean(data?.connected), username: data?.username ?? null };
}
