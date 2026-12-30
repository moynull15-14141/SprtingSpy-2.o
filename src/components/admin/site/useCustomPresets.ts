'use client';

/**
 * SS-DEV-04X-P02 §4 — the saved custom design presets.
 *
 * One fetch for the whole homepage editor, shared by every section's
 * appearance toolbar, through the same `apiCall` path as the rest of the CMS
 * (cookies, CSRF echo, the shared error notification). The presets are stored
 * server-side under the reserved `presets` site-experience area, so they
 * persist across sessions and are available to every authorized editor —
 * never in browser local storage.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { MAX_CUSTOM_PRESETS, type CustomPreset, type CustomPresetsConfig } from '../../../lib/siteExperience/types';

export interface CustomPresetStore {
  items: CustomPreset[];
  loading: boolean;
  saving: boolean;
  error: string | null;
  /** Replaces the whole set. Returns false when the server refused it. */
  save: (items: CustomPreset[]) => Promise<boolean>;
  full: boolean;
}

export function useCustomPresets(): CustomPresetStore {
  const { apiCall, showNotification } = useApp();
  const api = useRef(apiCall);
  api.current = apiCall;
  const [items, setItems] = useState<CustomPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const res = await api.current<CustomPresetsConfig>('/api/site-experience/custom-presets');
      if (!live) return;
      if (res.data) setItems(res.data.items);
      else setError(res.error ?? 'The saved presets could not be loaded.');
      setLoading(false);
    })();
    return () => { live = false; };
  }, []);

  const save = useCallback(async (next: CustomPreset[]) => {
    setSaving(true);
    const res = await api.current<CustomPresetsConfig>('/api/site-experience/custom-presets', {
      method: 'PUT', body: { document: { items: next } },
    });
    setSaving(false);
    if (!res.data) { setError(res.error ?? 'The presets could not be saved.'); return false; }
    setItems(res.data.items);
    setError(null);
    showNotification('Design presets saved.', 'success');
    return true;
  }, [showNotification]);

  return { items, loading, saving, error, save, full: items.length >= MAX_CUSTOM_PRESETS };
}
