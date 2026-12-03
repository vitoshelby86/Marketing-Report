'use client';
import { useState } from 'react';
import { Card, DataTable, Insight, PageShell, State, useFetch } from './kit';
import { int } from './format';
import { useReportContext } from '@/lib/context';

type Source = { key: string; platform: string; tab: string; title: string; rows: number; sheetUrl: string; error: string | null };

const ORDER = ['Facebook', 'YouTube', 'Shopee', 'TikTok'];

export default function PoscakePanel() {
  const { triggerRefresh } = useReportContext();
  const [nonce, setNonce] = useState(0);
  const { data, loading, error } = useFetch<{ sources: Source[] }>(`/api/sources${nonce ? `?refresh=1&n=${nonce}` : ''}`);
  const sources = data?.sources || [];

  return (
    <PageShell crumbs={['Cài đặt', 'Nguồn dữ liệu']} title="Nguồn dữ liệu">
      <Insight>
        Mỗi nền tảng đọc từ một Google Sheet riêng (chia sẻ dạng ai có link đều xem được). Dữ liệu được làm mới sau 60 giây hoặc khi bấm Tải lại.
        Muốn đổi Sheet, đặt biến môi trường FACEBOOK_SHEET_ID, YOUTUBE_SHEET_ID, SHOPEE_SHEET_ID hoặc TIKTOK_SHEET_ID trên Vercel.
      </Insight>
      <div style={{ margin: '0 0 14px' }}>
        <button
          type="button"
          className="btn"
          disabled={loading}
          onClick={() => {
            setNonce((n) => n + 1);
            triggerRefresh();
          }}
        >
          {loading ? 'Đang tải…' : 'Tải lại từ Google Sheet'}
        </button>
      </div>
      <State loading={loading} error={error} empty={!loading && !error && !sources.length} />
      {ORDER.map((pf) => {
        const list = sources.filter((s) => s.platform === pf);
        if (!list.length) return null;
        const errs = list.filter((s) => s.error).length;
        return (
          <Card
            key={pf}
            title={pf}
            sub={`${list.length} tab · ${int(list.reduce((a, s) => a + s.rows, 0))} dòng${errs ? ` · ${errs} tab lỗi` : ''}`}
            right={<a href={list[0].sheetUrl} target="_blank" rel="noreferrer">Mở Google Sheet</a>}
          >
            <DataTable
              first={{ key: 'title', label: 'Báo cáo' }}
              rows={list.map((s) => ({ ...s, status: s.error ? `Lỗi: ${s.error}` : s.rows ? 'Đang đọc' : 'Tab trống' }))}
              cols={[
                { key: 'tab', label: 'Tab', align: 'left' },
                { key: 'rows', label: 'Số dòng', fmt: (v: number) => int(v) },
                { key: 'status', label: 'Trạng thái', align: 'left' },
              ]}
            />
          </Card>
        );
      })}
    </PageShell>
  );
}
