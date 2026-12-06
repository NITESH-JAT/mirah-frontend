import { apiClient as api } from './apiClient';

/** Inspire (Pinterest swipe feed): /api/user/explore. */
const unwrap = (res) => res?.data?.data ?? res?.data;
const fail = (error, fallback) => {
  const data = error?.response?.data || {};
  const e = new Error(data.message || fallback);
  e.code = data.code || null;
  e.status = error?.response?.status ?? null;
  return e;
};

export const exploreService = {
  status: async () => {
    try {
      return unwrap(await api.get('/api/user/explore/status'));
    } catch (error) {
      throw fail(error, 'Could not load Inspire');
    }
  },
  connectUrl: async () => {
    try {
      return unwrap(await api.get('/api/user/explore/pinterest/connect-url'))?.url;
    } catch (error) {
      throw fail(error, 'Could not start the Pinterest login');
    }
  },
  finishConnect: async ({ code, state }) => {
    try {
      return unwrap(await api.post('/api/user/explore/pinterest/callback', { code, state }));
    } catch (error) {
      throw fail(error, 'Pinterest was not connected');
    }
  },
  disconnect: async () => {
    try {
      return unwrap(await api.delete('/api/user/explore/pinterest'));
    } catch (error) {
      throw fail(error, 'Could not disconnect Pinterest');
    }
  },
  feed: async (cursor) => {
    try {
      return unwrap(await api.get('/api/user/explore/feed', { params: cursor ? { cursor } : {} }));
    } catch (error) {
      throw fail(error, 'Could not load your pins');
    }
  },
  swipe: async ({ pinId, action, tags }) => {
    try {
      return unwrap(await api.post('/api/user/explore/swipes', { pinId, action, tags }));
    } catch (error) {
      throw fail(error, 'Could not save that');
    }
  },
  usePin: async (pinId) => {
    try {
      return unwrap(await api.post(`/api/user/explore/pins/${encodeURIComponent(pinId)}/use`));
    } catch (error) {
      throw fail(error, "Couldn't get this image");
    }
  },
};
