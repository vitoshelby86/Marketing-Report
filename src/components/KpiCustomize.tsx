'use client';
import { useEffect, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useAuth } from '@/lib/authClient';
import type { Role } from '@/lib/roles';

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

function readLocal(key: string): KpiLayout | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const j = JSON.parse(raw);
    return Array.isArray(j?.order) && Array.isArray(j?.on) && Array.isArray(j?.known) ? j : null;
  } catch {
    return null;
  }
}

function writeLocal(key: string, v: KpiLayout | null) {
  try {
    if (v) window.localStorage.setItem(key, JSON.stringify(v));
    else window.localStorage.removeItem(key);
  } catch {
    /* trình duyệt chặn lưu trữ: vẫn dùng được trong phiên */
  }
}

/** Cài đặt lưu trên trình duyệt (khi chưa bật đăng nhập, hoặc phần tuỳ chỉnh riêng của Trưởng phòng). */
function useLocalLayout(storageKey: string | undefined): [KpiLayout | null, (v: KpiLayout | null) => void] {
  const [v, setV] = useState<KpiLayout | null>(null);
  useEffect(() => {
    setV(storageKey ? readLocal(storageKey) : null);
  }, [storageKey]);
  const set = (next: KpiLayout | null) => {
    setV(next);
    if (storageKey) writeLocal(storageKey, next);
  };
  return [v, set];
}

/* Bộ chỉ số theo vai trò, lưu trên server. Giữ một bản trong bộ nhớ cho mỗi vai trò, dùng chung giữa các trang. */
type RoleCache = { loaded: boolean; layouts: Record<string, KpiLayout> };
const roleCache = new Map<string, RoleCache>();
const roleListeners = new Set<() => void>();
const notify = () => roleListeners.forEach((f) => f());

function loadRole(role: string) {
  if (roleCache.has(role)) return;
  roleCache.set(role, { loaded: false, layouts: {} });
  fetch(`/api/kpi-layouts?role=${role}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((j) => roleCache.set(role, { loaded: true, layouts: j.layouts || {} }))
    .catch(() => roleCache.set(role, { loaded: true, layouts: {} }))
    .finally(notify);
}

export function useRoleLayouts(role: Role | null) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    roleListeners.add(f);
    return () => {
      roleListeners.delete(f);
    };
  }, []);
  useEffect(() => {
    if (role) loadRole(role);
  }, [role]);
  const c = (role && roleCache.get(role)) || { loaded: !role, layouts: {} };
  const setLayout = (key: string, v: KpiLayout | null) => {
    if (!role) return;
    const cur = roleCache.get(role) || { loaded: true, layouts: {} };
    const layouts = { ...cur.layouts };
    if (v) layouts[key] = v;
    else delete layouts[key];
    roleCache.set(role, { loaded: true, layouts });
    notify();
    fetch('/api/kpi-layouts', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, key, layout: v }) }).catch(() => {});
  };
  return { ...c, setLayout };
}

/** Áp cài đặt lên danh sách chỉ số. Chỉ số mới (chưa có trong cài đặt) giữ trạng thái mặc định và nằm cuối danh sách. */
export function computeLayout(saved: KpiLayout | null, labels: string[], defaultOn: string[]) {
  const order = saved ? [...saved.order.filter((l) => labels.includes(l)), ...labels.filter((l) => !saved.order.includes(l))] : labels;
  const isOn = (l: string) => (saved && saved.known.includes(l) ? saved.on.includes(l) : defaultOn.includes(l));
  return { order, isOn, visible: order.filter(isOn) };
}

function useLayoutEditor(saved: KpiLayout | null, setSaved: (v: KpiLayout | null) => void, labels: string[], defaultOn: string[]) {
  const { order, isOn, visible } = computeLayout(saved, labels, defaultOn);
  const save = (next: { order: string[]; on: string[] }) => setSaved({ ...next, known: Array.from(new Set([...(saved?.known || []), ...labels])) });
  return {
    order,
    visible,
    isOn,
    customized: !!saved,
    toggle: (l: string) => save({ order, on: isOn(l) ? visible.filter((x) => x !== l) : order.filter((x) => x === l || isOn(x)) }),
    move: (from: number, to: number) => save({ order: arrayMove(order, from, to), on: visible }),
    reset: () => setSaved(null),
  };
}
export type LayoutApi = ReturnType<typeof useLayoutEditor>;

/**
 * Chỉ số hiển thị trên trang. `labels` là mọi chỉ số có thể hiện, `defaultOn` là các chỉ số hiện mặc định.
 * - Chưa bật đăng nhập: cài đặt trên trình duyệt như trước.
 * - CEO: theo bộ chỉ số của vai trò CEO (chỉnh trong Cài đặt).
 * - Trưởng phòng: theo bộ chỉ số của vai trò, cộng phần ẩn/sắp xếp riêng trên trình duyệt.
 */
export function useKpiLayout(key: string | undefined, labels: string[], defaultOn: string[]) {
  const { enabled, user } = useAuth();
  const role = enabled && user ? user.role : null;
  const roleL = useRoleLayouts(key ? role : null);
  const base = computeLayout(role && key ? roleL.layouts[key] || null : null, labels, defaultOn);
  const tp = role === 'truong_phong';
  const localKey = !key ? undefined : !enabled ? storeKey(key) : tp && user ? `${storeKey(key)}:${user.username}` : undefined;
  const [local, setLocal] = useLocalLayout(localKey);
  const saved = !enabled || tp ? local : key ? roleL.layouts[key] || null : null;
  const setter = !enabled || tp ? setLocal : (v: KpiLayout | null) => key && roleL.setLayout(key, v);
  return useLayoutEditor(saved, setter, tp ? base.visible : labels, tp ? base.visible : defaultOn);
}

/**
 * Bộ chỉnh trong trang Cài đặt. CEO chỉnh bộ chỉ số của vai trò `editRole` (lưu server);
 * Trưởng phòng chỉnh phần riêng trong phạm vi vai trò được cấp; chưa bật đăng nhập thì lưu trên trình duyệt.
 */
export function useSettingsLayout(key: string, labels: string[], defaultOn: string[], editRole: Role | null) {
  const { enabled, user } = useAuth();
  const ceo = enabled && user?.role === 'ceo';
  const tp = enabled && user?.role === 'truong_phong';
  const roleL = useRoleLayouts(ceo ? editRole : tp ? 'truong_phong' : null);
  const base = computeLayout(tp ? roleL.layouts[key] || null : null, labels, defaultOn);
  const [local, setLocal] = useLocalLayout(!enabled ? storeKey(key) : tp && user ? `${storeKey(key)}:${user.username}` : undefined);
  if (ceo) return useLayoutEditor(roleL.layouts[key] || null, (v) => roleL.setLayout(key, v), labels, defaultOn); // eslint-disable-line react-hooks/rules-of-hooks
  return useLayoutEditor(local, setLocal, tp ? base.visible : labels, tp ? base.visible : defaultOn); // eslint-disable-line react-hooks/rules-of-hooks
}

function Row({ id, index, total, on, onToggle, onMove }: { id: string; index: number; total: number; on: boolean; onToggle: () => void; onMove: (to: number) => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} className={'kc-row' + (isDragging ? ' dragging' : '') + (on ? '' : ' off')} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <button type="button" ref={setActivatorNodeRef} className="kc-handle" aria-label={`Kéo để đổi vị trí ${id}`} {...attributes} {...listeners}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.8" /><circle cx="15" cy="6" r="1.8" /><circle cx="9" cy="12" r="1.8" /><circle cx="15" cy="12" r="1.8" /><circle cx="9" cy="18" r="1.8" /><circle cx="15" cy="18" r="1.8" /></svg>
      </button>
      <span className="kc-idx" aria-hidden="true">{index + 1}</span>
      <span className="kc-name">{id}</span>
      <span className="kc-moves">
        <button type="button" aria-label={`Đưa ${id} lên`} disabled={index === 0} onClick={() => onMove(index - 1)}>↑</button>
        <button type="button" aria-label={`Đưa ${id} xuống`} disabled={index === total - 1} onClick={() => onMove(index + 1)}>↓</button>
      </span>
      <label className="switch kc-switch" title={on ? 'Đang hiện' : 'Đang ẩn'}>
        <input type="checkbox" checked={on} onChange={onToggle} aria-label={`Hiện ${id}`} />
        <i />
      </label>
    </li>
  );
}

export function KpiCustomizer({ lay, title = 'Tuỳ chỉnh chỉ số', onClose, note }: { lay: LayoutApi; title?: string; onClose?: () => void; note?: string }) {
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
          <span>Hiện {lay.visible.length}/{lay.order.length} · ô bật đầu tiên là ô lớn trên trang{note ? ` · ${note}` : ''}</span>
        </div>
        <div className="kc-actions">
          {lay.customized && <button type="button" className="kc-link" onClick={lay.reset}>Khôi phục mặc định</button>}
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
