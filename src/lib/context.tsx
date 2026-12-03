'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CHANNELS, ChannelId, PLATFORM_META, PlatformId, PlatformMeta, normalizeChannel, normalizePlatform } from './platformConfig';

interface ReportContextValue {
  company: string;
  setCompany: (c: string) => void;
  companies: string[];
  platform: PlatformId;
  setPlatform: (p: PlatformId) => void;
  platformMeta: PlatformMeta;
  channel: ChannelId;
  channelLabel: string;
  setChannel: (c: ChannelId) => void;
  dateSpan: string;
  minDate: string;
  maxDate: string;
  rowStats: string;
  refreshNonce: number;
  triggerRefresh: () => void;
  buildApiQuery: (extra?: Record<string, string>) => string;
}

const ReportContext = createContext<ReportContextValue | null>(null);


export function ReportProvider({ children }: { children: React.ReactNode }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();

  const platform = normalizePlatform(sp.get('platform'));
  const channel = normalizeChannel(sp.get('ch'));
  const urlCompany = sp.get('company') || '';

  const [companies, setCompanies] = useState<string[]>(['Tất cả']);
  const [dateSpan, setDateSpan] = useState<string>('');
  const [minDate, setMinDate] = useState<string>('');
  const [maxDate, setMaxDate] = useState<string>('');
  const [rowStats, setRowStats] = useState<string>('');
  const [refreshNonce, setRefreshNonce] = useState<number>(0);

  useEffect(() => {
    document.body.dataset.platform = platform;
  }, [platform]);

  const setParam = useCallback(
    (key: string, val: string) => {
      const next = new URLSearchParams(sp.toString());
      if (!val) next.delete(key);
      else next.set(key, val);
      router.replace(`${path}?${next.toString()}`, { scroll: false });
    },
    [sp, router, path]
  );

  useEffect(() => {
    let alive = true;
    const qs = new URLSearchParams();
    if (refreshNonce > 0) qs.set('refresh', '1');

    fetch(`/api/companies?${qs.toString()}`)
      .then((r) => r.json())
      .then((info) => {
        if (!alive) return;
        if (Array.isArray(info.companies) && info.companies.length > 0) {
          setCompanies(info.companies);
          if (urlCompany && !info.companies.includes(urlCompany)) {
            setParam('company', info.companies[0]);
          }
        }
        if (info.minDate && info.maxDate) {
          setMinDate(info.minDate);
          setMaxDate(info.maxDate);
          setDateSpan(`${info.minDate} → ${info.maxDate}`);
        }
        if (info.adsRows != null || info.saleRows != null) {
          setRowStats(`${info.adsRows || 0} dòng Ads · ${info.saleRows || 0} đơn`);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [refreshNonce]);

  const company = urlCompany || companies[0] || 'Tất cả';
  const setCompany = (c: string) => setParam('company', c === 'Tất cả' ? '' : c);
  const setPlatform = (p: PlatformId) => setParam('platform', p);
  const setChannel = (c: ChannelId) => {
    const next = new URLSearchParams(sp.toString());
    if (c === 'all') next.delete('ch');
    else next.set('ch', c);
    if (c === 'facebook' || c === 'youtube' || c === 'tiktok') next.set('platform', c);
    router.replace(`${path}?${next.toString()}`, { scroll: false });
  };

  const triggerRefresh = () => setRefreshNonce((n) => n + 1);

  const buildApiQuery = useCallback(
    (extra: Record<string, string> = {}) => {
      const q = new URLSearchParams();
      q.set('company', company);
      q.set('platform', platform);
      if (refreshNonce > 0) q.set('refresh', '1');
      Object.entries(extra).forEach(([k, v]) => {
        if (v != null && v !== '') q.set(k, v);
      });
      return q.toString();
    },
    [company, platform, refreshNonce]
  );

  return (
    <ReportContext.Provider
      value={{
        company,
        setCompany,
        companies,
        platform,
        setPlatform,
        platformMeta: PLATFORM_META[platform],
        channel,
        channelLabel: CHANNELS.find((c) => c.id === channel)?.label || 'Tất cả kênh',
        setChannel,
        dateSpan,
        minDate,
        maxDate,
        rowStats,
        refreshNonce,
        triggerRefresh,
        buildApiQuery,
      }}
    >
      {children}
    </ReportContext.Provider>
  );
}

export function useReportContext() {
  const ctx = useContext(ReportContext);
  if (!ctx) throw new Error('useReportContext must be used inside ReportProvider');
  return ctx;
}
