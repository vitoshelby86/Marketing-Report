'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PLATFORM_META, PlatformId, PlatformMeta, normalizePlatform } from './platformConfig';

interface ReportContextValue {
  company: string;
  setCompany: (c: string) => void;
  companies: string[];
  platform: PlatformId;
  setPlatform: (p: PlatformId) => void;
  platformMeta: PlatformMeta;
  sheetId: string;
  fbTab: string;
  ttTab: string;
  ytTab: string;
  orgTab: string;
  dataSource: 'sheet' | 'export';
  dateSpan: string;
  minDate: string;
  maxDate: string;
  rowStats: string;
  connectSheet: (urlOrId: string, tabs?: { fbTab?: string; ttTab?: string; ytTab?: string; orgTab?: string }) => void;
  resetDefaultExports: () => void;
  refreshNonce: number;
  triggerRefresh: () => void;
  buildApiQuery: (extra?: Record<string, string>) => string;
}

const ReportContext = createContext<ReportContextValue | null>(null);

const DEFAULT_SHEET_ID = '1e1XXqxK4Oq4moQXGJTjGaGgUjytASfuRxVjQqpPurcE';

export function extractSheetId(input: string): string {
  const s = String(input || '').trim();
  if (!s) return '';
  const m = s.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(s)) return s;
  return '';
}

export function ReportProvider({ children }: { children: React.ReactNode }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();

  const platform = normalizePlatform(sp.get('platform'));
  const urlCompany = sp.get('company') || '';

  const [companies, setCompanies] = useState<string[]>(['Tất cả']);
  const [sheetId, setSheetId] = useState<string>(DEFAULT_SHEET_ID);
  const [fbTab, setFbTab] = useState<string>('Facebook_Ads');
  const [ttTab, setTtTab] = useState<string>('TikTok_Ads');
  const [ytTab, setYtTab] = useState<string>('YouTube_Ads');
  const [orgTab, setOrgTab] = useState<string>('Organic_Orders');
  const [dataSource, setDataSource] = useState<'sheet' | 'export'>('sheet');
  const [dateSpan, setDateSpan] = useState<string>('');
  const [minDate, setMinDate] = useState<string>('');
  const [maxDate, setMaxDate] = useState<string>('');
  const [rowStats, setRowStats] = useState<string>('');
  const [refreshNonce, setRefreshNonce] = useState<number>(0);

  useEffect(() => {
    try {
      const savedId = localStorage.getItem('report_mkt_v2_sheet_id');
      const savedFb = localStorage.getItem('report_mkt_v2_fb_tab');
      const savedTt = localStorage.getItem('report_mkt_v2_tt_tab');
      const savedYt = localStorage.getItem('report_mkt_v2_yt_tab');
      const savedOrg = localStorage.getItem('report_mkt_v2_org_tab');
      if (savedId) setSheetId(savedId);
      if (savedFb) setFbTab(savedFb);
      if (savedTt) setTtTab(savedTt);
      if (savedYt) setYtTab(savedYt);
      if (savedOrg) setOrgTab(savedOrg);
    } catch {}
  }, []);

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
    if (sheetId) qs.set('sheetId', sheetId);
    if (fbTab) qs.set('adsTab', fbTab);
    if (orgTab) qs.set('saleTab', orgTab);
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
        setDataSource(info.source === 'sheet' ? 'sheet' : 'export');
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
  }, [sheetId, fbTab, ttTab, ytTab, orgTab, refreshNonce]);

  const company = urlCompany || companies[0] || 'Tất cả';
  const setCompany = (c: string) => setParam('company', c === 'Tất cả' ? '' : c);
  const setPlatform = (p: PlatformId) => setParam('platform', p);

  const connectSheet = (
    urlOrId: string,
    tabs?: { fbTab?: string; ttTab?: string; ytTab?: string; orgTab?: string }
  ) => {
    const id = extractSheetId(urlOrId);
    const tFb = tabs?.fbTab?.trim() || 'Facebook_Ads';
    const tTt = tabs?.ttTab?.trim() || 'TikTok_Ads';
    const tYt = tabs?.ytTab?.trim() || 'YouTube_Ads';
    const tOrg = tabs?.orgTab?.trim() || 'Organic_Orders';
    setSheetId(id);
    setFbTab(tFb);
    setTtTab(tTt);
    setYtTab(tYt);
    setOrgTab(tOrg);
    try {
      localStorage.setItem('report_mkt_v2_sheet_id', id);
      localStorage.setItem('report_mkt_v2_fb_tab', tFb);
      localStorage.setItem('report_mkt_v2_tt_tab', tTt);
      localStorage.setItem('report_mkt_v2_yt_tab', tYt);
      localStorage.setItem('report_mkt_v2_org_tab', tOrg);
    } catch {}
    setRefreshNonce((n) => n + 1);
  };

  const resetDefaultExports = () => {
    setSheetId('');
    setFbTab('Facebook_Ads');
    setTtTab('TikTok_Ads');
    setYtTab('YouTube_Ads');
    setOrgTab('Organic_Orders');
    try {
      localStorage.removeItem('report_mkt_v2_sheet_id');
      localStorage.removeItem('report_mkt_v2_fb_tab');
      localStorage.removeItem('report_mkt_v2_tt_tab');
      localStorage.removeItem('report_mkt_v2_yt_tab');
      localStorage.removeItem('report_mkt_v2_org_tab');
    } catch {}
    setRefreshNonce((n) => n + 1);
  };

  const triggerRefresh = () => setRefreshNonce((n) => n + 1);

  const buildApiQuery = useCallback(
    (extra: Record<string, string> = {}) => {
      const q = new URLSearchParams();
      q.set('company', company);
      q.set('platform', platform);
      if (sheetId) q.set('sheetId', sheetId);
      if (fbTab) q.set('adsTab', fbTab);
      if (orgTab) q.set('saleTab', orgTab);
      if (refreshNonce > 0) q.set('refresh', '1');
      Object.entries(extra).forEach(([k, v]) => {
        if (v != null && v !== '') q.set(k, v);
      });
      return q.toString();
    },
    [company, platform, sheetId, fbTab, orgTab, refreshNonce]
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
        sheetId,
        fbTab,
        ttTab,
        ytTab,
        orgTab,
        dataSource,
        dateSpan,
        minDate,
        maxDate,
        rowStats,
        connectSheet,
        resetDefaultExports,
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
