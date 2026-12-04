'use client';
import { useEffect, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

/** Cài đặt chỉ số của một trang: thứ tự, chỉ số đang bật và các chỉ số đã từng thấy. Lưu theo trình duyệt. */
export type KpiLayout = { order: string[]; on: string[]; known: string[] };

const storeKey = (key: string) => `kpi-layout:${key}`;
const CATALOG_KEY = 'kpi-catalog';

/** Danh sách chỉ số của từng trang, ghi lại mỗi lần trang được mở để trang Cài đặt biết có những chỉ số nào. */
export type KpiCatalog = Record<string, { labels: string[]; defaultOn: string[] }>;

export function readKpiCatalog(): KpiCatalog {
  try {
    return JSON.parse(window.localStorage.getItem(CATALOG_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function registerKpiCatalog(key: string, labels: string[], defaultOn: string[]) {
  try {
    const cat = readKpiCatalog();
    const prev = cat[key];
    // Gộp với danh sách cũ: chỉ số bằng 0 trong kỳ này có thể bị ẩn khỏi dữ liệu nhưng vẫn cần chỉnh được
    const merged = Array.from(new Set([...(prev?.labels || []), ...labels]));
    const on = Array.from(new Set([...(prev?.defaultOn || []), ...defaultOn]));
    if (prev && merged.length === prev.labels.length && on.length === prev.defaultOn.length) return;
    cat[key] = { labels: merged, defaultOn: on };
    window.localStorage.setItem(CATALOG_KEY, JSON.stringify(cat));
  } catch {
    /* trình duyệt chặn lưu trữ */
  }
}

function readLayout(key: string): KpiLayout | null {
  try {
    const raw = window.localStorage.getItem(storeKey(key));
    if (!raw) return null;
    const j = JSON.parse(raw);
    return Array.isArray(j?.order) && Array.isArray(j?.on) && Array.isArray(j?.known) ? j : null;
  } catch {
    return null;
  }
}

function writeLayout(key: string, v: KpiLayout | null) {
  try {
    if (v) window.localStorage.setItem(storeKey(key), JSON.stringify(v));
    else window.localStorage.removeItem(storeKey(key));
  } catch {
    /* trình duyệt chặn lưu trữ: vẫn dùng được trong phiên */
  }
}

/**
 * Áp cài đặt lên danh sách chỉ số. `labels` là mọi chỉ số có thể hiện, `defaultOn` là các chỉ số hiện mặc định.
 * Chỉ số mới (chưa có trong cài đặt) giữ trạng thái mặc định và nằm cuối danh sách.
 */
export function useKpiLayout(key: string | undefined, labels: string[], defaultOn: string[]) {
  const [layout, setLayout] = useState<KpiLayout | null>(null);
  useEffect(() => {
    if (key) setLayout(readLayout(key));
  }, [key]);

  const saved = key ? layout : null;
  const order = saved ? [...saved.order.filter((l) => labels.includes(l)), ...labels.filter((l) => !saved.order.includes(l))] : labels;
  const isOn = (l: string) => (saved && saved.known.includes(l) ? saved.on.includes(l) : defaultOn.includes(l));
  const visible = order.filter(isOn);

  const save = (next: { order: string[]; on: string[] }) => {
    if (!key) return;
    const v = { ...next, known: Array.from(new Set([...(saved?.known || []), ...labels])) };
    setLayout(v);
    writeLayout(key, v);
  };
  const reset = () => {
    if (!key) return;
    setLayout(null);
    writeLayout(key, null);
  };
  return {
    order,
    visible,
    isOn,
    customized: !!saved,
    toggle: (l: string) => save({ order, on: isOn(l) ? visible.filter((x) => x !== l) : order.filter((x) => x === l || isOn(x)) }),
    move: (from: number, to: number) => save({ order: arrayMove(order, from, to), on: visible }),
    reset,
  };
}

function Row({ id, index, total, on, onToggle, onMove }: { id: string; index: number; total: number; on: boolean; onToggle: () => void; onMove: (to: number) => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} className={'kc-row' + (isDragging ? ' dragging' : '') + (on ? '' : ' off')} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <button type="button" ref={setActivatorNodeRef} className="kc-handle" aria-label={`Kéo để đổi vị trí ${id}`} {...attributes} {...listeners}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" /><circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" /></svg>
      </button>
      <label className="kc-label">
        <input type="checkbox" checked={on} onChange={onToggle} />
        <span>{id}</span>
      </label>
      <span className="kc-moves">
        <button type="button" aria-label={`Đưa ${id} lên`} disabled={index === 0} onClick={() => onMove(index - 1)}>↑</button>
        <button type="button" aria-label={`Đưa ${id} xuống`} disabled={index === total - 1} onClick={() => onMove(index + 1)}>↓</button>
      </span>
    </li>
  );
}

export function KpiCustomizer({ lay, title = 'Tuỳ chỉnh chỉ số', onClose }: { lay: ReturnType<typeof useKpiLayout>; title?: string; onClose?: () => void }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    lay.move(lay.order.indexOf(String(e.active.id)), lay.order.indexOf(String(e.over.id)));
  };
  return (
    <div className="kc-panel" role="region" aria-label={title}>
      <div className="kc-head">
        <div>
          <b>{title}</b>
          <span>Đang hiện {lay.visible.length}/{lay.order.length} chỉ số. Ô đứng đầu là ô lớn trên trang.</span>
        </div>
        <div className="kc-actions">
          <button type="button" className="kc-link" onClick={lay.reset} disabled={!lay.customized}>Khôi phục mặc định</button>
          {onClose && <button type="button" className="kc-done" onClick={onClose}>Xong</button>}
        </div>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={lay.order} strategy={verticalListSortingStrategy}>
          <ul className="kc-list">
            {lay.order.map((l, i) => (
              <Row key={l} id={l} index={i} total={lay.order.length} on={lay.isOn(l)} onToggle={() => lay.toggle(l)} onMove={(to) => lay.move(i, to)} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
}
