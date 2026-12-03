'use client';
import { useEffect, useState } from 'react';
import { PageShell } from './kit';
import { int } from './format';
import { extractSheetId, useReportContext } from '@/lib/context';

const EXPORT_SCHEMAS = [
  {
    key: 'fb' as const,
    name: 'Facebook Ads Export',
    tab: 'Facebook_Ads',
    file: '/templates/Facebook_Ads_Export.csv',
    fields: 'Reporting starts, Reporting ends, Company, Account name, Page name, Campaign name, Ad set name, Ad name, Ad ID, Objective, Placement, Media type, Product code, Creative code, Amount spent (VND), Reach, Impressions, Frequency, CPM, Link clicks, Clicks (all), CTR (all), CPC (all), Messaging conversations started, Post comments, Post reactions, Purchases, Purchase conversion value',
  },
  {
    key: 'tt' as const,
    name: 'TikTok Ads / GMV Max Export',
    tab: 'TikTok_Ads',
    file: '/templates/TikTok_Ads_Export.csv',
    fields: 'Hỗ trợ trực tiếp file xuất TikTok GMV Max (ID chiến dịch, Theo ngày, Tên chiến dịch, Chi phí, Số lượng đơn hàng SKU, Doanh thu gộp, Đơn vị tiền tệ — tự động quy đổi USD → VNĐ 25.400đ) hoặc file TikTok Ads chuẩn.',
  },
  {
    key: 'tt_live' as const,
    name: 'TikTok Shop LIVE Export',
    tab: 'TikTok_Live',
    file: '',
    fields: 'File xuất trực tiếp từ TikTok Shop LIVE Analytics (tự động bỏ qua dòng Phạm vi ngày: ...; đọc Thời gian, GMV đến từ buổi LIVE, Buổi LIVE, Lượt xem phiên LIVE, Đơn hàng SKU đã ghi nhận, Tỷ lệ nhấp, CTOR).',
  },
  {
    key: 'tt_orders' as const,
    name: 'TikTok Shop Orders Export',
    tab: 'TikTok_Orders',
    file: '',
    fields: 'File xuất Đơn hàng TikTok Shop (Order ID, Order Status, Cancelation/Return Type, Seller SKU, Product Name, Quantity, Order Amount, Created Time, Province, Order Channel — tự động bỏ qua dòng mô tả cột ở hàng 2).',
  },
  {
    key: 'tt_finance' as const,
    name: 'TikTok Shop Finance Export',
    tab: 'TikTok_Finance',
    file: '',
    fields: 'File xuất Giao dịch / Quyết toán TikTok Shop (ID đơn hàng/điều chỉnh, Loại giao dịch, Thời gian tạo đơn hàng, Tổng số tiền quyết toán, Tổng doanh thu, Tổng phí, Phí hoa hồng, Phí giao dịch, Voucher Xtra, Hoa hồng liên kết).',
  },
  {
    key: 'yt' as const,
    name: 'YouTube Ads Export',
    tab: 'YouTube_Ads',
    file: '/templates/YouTube_Ads_Export.csv',
    fields: 'Day, Company, Account, YouTube channel, Campaign, Ad group, Ad, Ad ID, Ad format, Product code, Creative code, Cost, Impressions, Views, View rate, Avg. CPV, Watch time (hours), Earned subscribers, Clicks, CTR, Conversions, Conv. value',
  },
  {
    key: 'org' as const,
    name: 'Organic Orders Export',
    tab: 'Organic_Orders',
    file: '/templates/Organic_Orders_Export.csv',
    fields: 'Order ID, Order date, Company, Channel, Page / Store, Customer name, Phone, Province, Product name, Product code, Quantity, Gross sales, Discount, Shipping fee, Revenue, Status',
  },
];

export default function PoscakePanel() {
  const { sheetId, fbTab, ttTab, ytTab, orgTab, dataSource, connectSheet, resetDefaultExports, triggerRefresh } = useReportContext();

  const [sheetInput, setSheetInput] = useState('');
  const [fbTabInput, setFbTabInput] = useState('Facebook_Ads');
  const [ttTabInput, setTtTabInput] = useState('TikTok_Ads');
  const [ytTabInput, setYtTabInput] = useState('YouTube_Ads');
  const [orgTabInput, setOrgTabInput] = useState('Organic_Orders');
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetMsg, setSheetMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sheetInfo, setSheetInfo] = useState<any>(null);
  const [uploadMsg, setUploadMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [uploadedKeys, setUploadedKeys] = useState<string[]>([]);
  const [writer, setWriter] = useState<{ on: boolean; name?: string; id?: string; error?: string } | null>(null);
  const [syncMode, setSyncMode] = useState<'merge' | 'replace'>('merge');
  const [busyKey, setBusyKey] = useState<string>('');

  useEffect(() => {
    if (sheetId) setSheetInput(`https://docs.google.com/spreadsheets/d/${sheetId}/edit`);
    if (fbTab) setFbTabInput(fbTab);
    if (ttTab) setTtTabInput(ttTab);
    if (ytTab) setYtTabInput(ytTab);
    if (orgTab) setOrgTabInput(orgTab);
  }, [sheetId, fbTab, ttTab, ytTab, orgTab]);

  useEffect(() => {
    fetch('/api/import')
      .then((r) => r.json())
      .then((j) => {
        setUploadedKeys(j.uploaded || []);
        setWriter({ on: !!j.writer, name: j.writerSheet?.name, id: j.writerSheet?.spreadsheetId, error: j.writerError || '' });
      })
      .catch(() => setWriter({ on: false }));
  }, []);

  const handleUploadCsv = async (key: 'fb' | 'tt' | 'yt' | 'org' | 'tt_live' | 'tt_orders' | 'tt_finance', file?: File) => {
    if (!file) return;
    if (writer?.on && syncMode === 'replace') {
      const tab = EXPORT_SCHEMAS.find((s) => s.key === key)?.tab;
      if (!window.confirm(`Thay toàn bộ dữ liệu tab ${tab} bằng file ${file.name}? Tab cũ sẽ được sao lưu thành _bak_${tab}.`)) return;
    }
    setBusyKey(key);
    setUploadMsg(null);
    try {
      const csv = await file.text();
      const r = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: key, csv, mode: syncMode, sheetId }),
      }).then((x) => x.json());
      if (!r.ok) {
        setUploadMsg({ ok: false, text: r.message || 'Lỗi đọc file CSV' });
        return;
      }
      setUploadedKeys(r.uploaded || []);
      if (r.savedToSheet) {
        const st = r.stats;
        const range = st.firstKey === st.lastKey ? st.firstKey : `${st.firstKey} → ${st.lastKey}`;
        const detail =
          r.mode === 'replace'
            ? `thay toàn bộ tab bằng ${int(st.addedRows)} dòng`
            : `thêm ${int(st.addedRows)} dòng, thay ${int(st.replacedRows)} dòng cũ trùng ${st.keyLabel}, giữ ${int(st.keptRows)} dòng khác`;
        const skipped = st.skippedRows > 0 ? ` Bỏ qua ${int(st.skippedRows)} dòng không có ${st.keyLabel} hợp lệ.` : '';
        setUploadMsg({
          ok: true,
          text: `Đã ghi ${file.name} vào tab ${r.tab} (${r.sheetName}): ${detail}. Phạm vi ${st.keyLabel}: ${range}.${skipped} Bản sao lưu: ${r.backupTab}.`,
        });
      } else {
        setUploadMsg({ ok: true, text: `Đã nạp tạm file ${file.name} (${int(r.info?.adsRows)} dòng Ads · ${int(r.info?.saleRows)} đơn). Chưa lưu vào Google Sheet.` });
      }
      triggerRefresh();
    } catch (e: any) {
      setUploadMsg({ ok: false, text: String(e?.message || e) });
    } finally {
      setBusyKey('');
    }
  };

  const handleClearUploads = async () => {
    await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'clear' }),
    });
    setUploadedKeys([]);
    setUploadMsg({ ok: true, text: 'Đã khôi phục toàn bộ về 4 file export mẫu chuẩn.' });
    triggerRefresh();
  };

  const handleTestSheet = async () => {
    const extracted = extractSheetId(sheetInput);
    if (!extracted) {
      setSheetMsg({ ok: false, text: 'Link hoặc ID Google Sheet không hợp lệ.' });
      return;
    }
    setSheetBusy(true);
    setSheetMsg(null);
    try {
      const r = await fetch('/api/sheets/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sheetId: extracted,
          fbTab: fbTabInput || 'Facebook_Ads',
          ttTab: ttTabInput || 'TikTok_Ads',
          ytTab: ytTabInput || 'YouTube_Ads',
          orgTab: orgTabInput || 'Organic_Orders',
        }),
      }).then((x) => x.json());
      if (!r.ok) {
        setSheetMsg({ ok: false, text: r.message || 'Không kết nối được Google Sheet' });
        setSheetInfo(null);
        return;
      }
      setSheetInfo(r);
      setSheetMsg({
        ok: true,
        text: `Kết nối thành công · ${int(r.adsRows)} dòng Ads và ${int(r.saleRows)} đơn hàng (${r.minDate} → ${r.maxDate})`,
      });
    } catch (e: any) {
      setSheetMsg({ ok: false, text: String(e?.message || e) });
    } finally {
      setSheetBusy(false);
    }
  };

  const handleApplySheet = () => {
    const extracted = extractSheetId(sheetInput);
    if (!extracted) {
      setSheetMsg({ ok: false, text: 'Vui lòng nhập Link hoặc ID Google Sheet hợp lệ trước khi lưu.' });
      return;
    }
    connectSheet(extracted, {
      fbTab: fbTabInput || 'Facebook_Ads',
      ttTab: ttTabInput || 'TikTok_Ads',
      ytTab: ytTabInput || 'YouTube_Ads',
      orgTab: orgTabInput || 'Organic_Orders',
    });
    setSheetMsg({
      ok: true,
      text: 'Đã kết nối Google Sheet mới! Toàn bộ báo cáo đã tự động đồng bộ.',
    });
  };

  const handleResetExport = () => {
    resetDefaultExports();
    setSheetInput('');
    setSheetInfo(null);
    setSheetMsg({ ok: true, text: 'Đã chuyển về sử dụng bộ file Export chuẩn (Facebook, TikTok, YouTube, Organic).' });
  };

  return (
    <PageShell crumbs={['Cài đặt', 'Nguồn dữ liệu Export']} title="Cài đặt · Export Data Đa Nền Tảng">
      <section className="card">
        <header>
          <div>
            <h3>
              1. Bộ File Mẫu Export & Tải lên trực tiếp (Facebook · TikTok · YouTube · Organic){' '}
              <span className={'pill ' + (dataSource === 'export' ? 'on' : 'off')}>
                {dataSource === 'export' ? 'Đang dùng Export Data' : 'Đang dùng Google Sheet mới'}
              </span>
            </h3>
            <p>
              Tải 4 file CSV mẫu chuẩn bên dưới để đưa lên Google Drive (tạo Google Sheet mới gồm 4 tab) hoặc tải trực tiếp file export mới từ Ads Manager vào đây.
            </p>
          </div>
        </header>

        {writer && (
          writer.on && !writer.error ? (
            <div className="row wrap" style={{ marginBottom: 12, alignItems: 'center' }}>
              <p className="okbox" style={{ margin: 0 }}>
                File upload được ghi thẳng vào Google Sheet <b>{writer.name}</b>
                {writer.id && sheetId && writer.id !== sheetId ? ' (khác Sheet dashboard đang đọc, việc ghi sẽ bị chặn)' : ''}.
              </p>
              <label>
                Cách ghi{' '}
                <select value={syncMode} onChange={(e) => setSyncMode(e.target.value as 'merge' | 'replace')}>
                  <option value="merge">Cập nhật: thay các ngày / mã đơn có trong file, giữ phần còn lại</option>
                  <option value="replace">Thay toàn bộ tab bằng file mới</option>
                </select>
              </label>
            </div>
          ) : (
            <p className="warn" style={{ marginBottom: 12 }}>
              {writer.on
                ? `Không kết nối được Apps Script ghi Sheet: ${writer.error}`
                : 'Chưa bật ghi vào Google Sheet: file upload chỉ được nạp tạm và mất khi khởi động lại server. Cài Apps Script theo hướng dẫn apps-script/README.md rồi đặt SHEET_WRITER_URL và SHEET_WRITER_TOKEN.'}
            </p>
          )
        )}

        <div className="tablewrap" style={{ marginBottom: 12 }}>
          <table className="mini">
            <thead>
              <tr>
                <th>Nền tảng / Nhóm</th>
                <th>Tên tab Google Sheet</th>
                <th>Các trường dữ liệu chuẩn</th>
                <th>Tải mẫu & Upload</th>
              </tr>
            </thead>
            <tbody>
              {EXPORT_SCHEMAS.map((s) => (
                <tr key={s.key}>
                  <td><b>{s.name}</b></td>
                  <td><code>{s.tab}</code></td>
                  <td style={{ fontSize: 11.5, color: '#475569', maxWidth: 480 }}>{s.fields}</td>
                  <td>
                    <div className="row" style={{ margin: 0, gap: 6 }}>
                      {s.file && (
                        <a href={s.file} download className="top-pill" style={{ textDecoration: 'none', fontSize: 12 }}>Tải CSV mẫu</a>
                      )}
                      <label className="top-pill" style={{ cursor: 'pointer', fontSize: 12, margin: 0 }}>
                        {busyKey === s.key ? 'Đang ghi…' : uploadedKeys.includes(s.key) ? 'Đã nạp CSV ✓' : writer?.on ? 'Upload & ghi Sheet' : 'Upload CSV'}
                        <input
                          type="file"
                          accept=".csv,text/csv"
                          style={{ display: 'none' }}
                          disabled={!!busyKey}
                          onChange={(e) => {
                            handleUploadCsv(s.key, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {uploadedKeys.length > 0 && (
          <button type="button" onClick={handleClearUploads}>Xóa file vừa upload (về mẫu chuẩn)</button>
        )}
        {uploadMsg && <p className={uploadMsg.ok ? 'okbox' : 'warn'}>{uploadMsg.text}</p>}
      </section>

      <section className="card">
        <header>
          <div>
            <h3>
              2. Kết nối Google Sheet mới trên Google Drive{' '}
              <span className={'pill ' + (dataSource === 'sheet' ? 'on' : 'off')}>
                {dataSource === 'sheet' ? 'Đang dùng Live Sheet' : 'Chưa gắn Sheet'}
              </span>
            </h3>
            <p>
              Sau khi upload 4 file CSV mẫu lên Google Drive thành 1 Google Sheet mới (bật chia sẻ “Bất kỳ ai có đường liên kết đều có thể xem”), dán link tại đây để đồng bộ tự động.
            </p>
          </div>
        </header>

        <div className="fld">
          <span>Đường link Google Sheets mới</span>
          <div className="fld-row">
            <input
              type="text"
              placeholder="https://docs.google.com/spreadsheets/d/..."
              value={sheetInput}
              onChange={(e) => setSheetInput(e.target.value)}
            />
          </div>
        </div>

        <div className="row wrap">
          <label>Tab Facebook <input type="text" style={{ width: 140 }} value={fbTabInput} onChange={(e) => setFbTabInput(e.target.value)} /></label>
          <label>Tab TikTok <input type="text" style={{ width: 140 }} value={ttTabInput} onChange={(e) => setTtTabInput(e.target.value)} /></label>
          <label>Tab YouTube <input type="text" style={{ width: 140 }} value={ytTabInput} onChange={(e) => setYtTabInput(e.target.value)} /></label>
          <label>Tab Organic <input type="text" style={{ width: 140 }} value={orgTabInput} onChange={(e) => setOrgTabInput(e.target.value)} /></label>
        </div>

        <div className="row">
          <button type="button" disabled={sheetBusy} onClick={handleTestSheet}>
            {sheetBusy ? 'Đang kiểm tra…' : 'Kiểm tra kết nối Sheet'}
          </button>
          <button type="button" className="primary" disabled={sheetBusy} onClick={handleApplySheet}>
            Kết nối & Áp dụng ngay
          </button>
          {sheetId && (
            <button type="button" onClick={handleResetExport}>
              Dùng bộ Export mẫu nội bộ
            </button>
          )}
        </div>

        {sheetMsg && <p className={sheetMsg.ok ? 'okbox' : 'warn'}>{sheetMsg.text}</p>}

        {sheetInfo && (
          <ul className="kv" style={{ marginTop: 10 }}>
            <li><b>Tổng dòng quảng cáo</b><span>{int(sheetInfo.adsRows)} dòng (FB · TT · YT)</span></li>
            <li><b>Tổng đơn hàng</b><span>{int(sheetInfo.saleRows)} đơn (Paid + Organic)</span></li>
            <li><b>Nền tảng phát hiện</b><span>{sheetInfo.platforms.join(', ')}</span></li>
            <li><b>Khoảng ngày</b><span>{sheetInfo.minDate} → {sheetInfo.maxDate}</span></li>
          </ul>
        )}
      </section>
    </PageShell>
  );
}
