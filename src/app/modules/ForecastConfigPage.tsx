import { useState } from 'react';
import { api, type OpsMe } from '../../shared/api';
import { fmtDate } from '../../shared/format';
import { displayValue } from '../../shared/labels';
import { PageHeader } from '../Shared';
import { useResource } from '../ui/useResource';
import { useServerList } from '../ui/useServerList';
import { useUrlState } from '../ui/useUrlState';
import { Details, EditDialog, Facts, FilterSelect, ModuleTabs, Refresh, RejectDialog, ResourceTable, type Field } from './ModuleParts';
import { useActions, useModuleTab } from './useModuleActions';

const BASE = '/ops/forecast-config';
type Meta = { path: string; type: string; default: unknown; min?: number | null; max?: number | null; notAbove?: string | null; below?: string | null; maxItems?: number | null; description: string; options?: string[] | null };
type Change = { path: string; before: unknown; after: unknown };
type Conflict = { path: string; baseValue: unknown; activeValue: unknown; draftValue: unknown };
type Draft = {
  id: string; status: string; reason: string; createdBy: string; createdAt: string; updatedAt?: string | null; baseVersion: number; approvedVersion?: number | null;
  submittedAt?: string | null; decidedBy?: string | null; decidedAt?: string | null; decisionNote?: string | null; stale: boolean;
  sections: Record<string, unknown>; diff: Change[]; conflicts: Conflict[]; validation: { field: string; message: string }[];
};
type Current = { version: number; sections: Record<string, unknown>; pendingId?: string | null };

const tabs: [string, string][] = [['drafts', 'Bản nháp'], ['active', 'Đang chạy']];
const statuses: [string, string][] = [['draft', 'Nháp'], ['pending_approval', 'Chờ duyệt'], ['rejected', 'Đã từ chối'], ['cancelled', 'Đã huỷ'], ['active', 'Đang chạy'], ['archived', 'Đã thay thế']];
const statusLabel = Object.fromEntries(statuses) as Record<string, string>;

/** Đọc giá trị theo đường dẫn "forecast.lowBalanceHorizonDays" từ hai nhóm cấu hình. */
function valueAt(sections: Record<string, unknown> | undefined, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined), sections);
}
function show(value: unknown): string {
  if (value === undefined || value === null) return '—';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
/** Dựng object lồng nhau từ các đường dẫn đã đổi: chỉ có phần thay đổi (JSON merge patch). */
function toPatch(entries: [string, unknown][]): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const [path, value] of entries) {
    const parts = path.split('.');
    let node = patch;
    parts.slice(0, -1).forEach(part => { node = (node[part] ??= {}) as Record<string, unknown>; });
    node[parts[parts.length - 1]] = value;
  }
  return patch;
}
function rangeText(m: Meta): string {
  const parts = [m.min != null && m.max != null ? `${m.min} đến ${m.max}` : '', m.notAbove ? `không lớn hơn ${m.notAbove}` : '', m.below ? `nhỏ hơn ${m.below}` : '', m.maxItems ? `tối đa ${m.maxItems} mục` : ''];
  return parts.filter(Boolean).join('; ');
}

export function ForecastConfigPage({ me }: { me: OpsMe }) {
  const tab = useModuleTab(tabs), [status, setStatus] = useUrlState('status');
  const caps = me.capabilities, canDraft = caps.includes('DraftForecastConfig'), canApprove = caps.includes('ApproveForecastConfig');
  const current = useResource<Current>(BASE), meta = useResource<Meta[]>(`${BASE}/meta`);
  const list = useServerList<Draft>(`${BASE}/drafts`, { params: { status: status || undefined }, enabled: tab === 'drafts' });
  const [selectedId, setSelectedId] = useState<string | null>(null), [editing, setEditing] = useState<Draft | null | false>(false), [rejecting, setRejecting] = useState<Draft | null>(null);
  const [fromVersion, setFromVersion] = useState('');
  const detail = useResource<Draft>(`${BASE}/drafts/${selectedId}`, {}, Boolean(selectedId));
  const actions = useActions(BASE);
  const fields = meta.data || [];
  const draft = detail.data;
  const isOwn = (d: Draft) => d.createdBy === me.id;

  async function createFrom(body: Record<string, unknown>, success: string) {
    await actions.execute(async () => { const response = await api.post(BASE + '/drafts', body); setSelectedId(response.data?.data?.id ?? null); }, success);
  }
  const post = (path: string, success: string, body?: unknown) => actions.execute(() => api.post(`${BASE}/drafts/${selectedId}/${path}`, body), success);

  function formFields(): Field[] {
    const numeric = (m: Meta): Field => ({ key: m.path, label: m.description || m.path, type: 'number', required: true, min: m.min ?? undefined, max: m.max ?? undefined, step: 1, hint: [m.path, rangeText(m)].filter(Boolean).join(' · ') });
    const holidays = (m: Meta): Field => ({ key: m.path, label: m.description || m.path, type: 'textarea', hint: `${m.path} · Nhập mảng JSON.` });
    const choice = (m: Meta): Field => ({ key: m.path, label: m.description || m.path, type: 'select', required: true, options: (m.options ?? []).map(o => [o, o]), hint: m.path });
    return [...fields.map(m => m.type === 'integer' ? numeric(m) : m.type === 'choice' ? choice(m) : holidays(m)),{ key: '__reason', label: 'Lý do thay đổi', type: 'textarea', required: true, maxLength: 1000, hint: 'Người duyệt đọc lý do này.' }];
  }
  function initialValues(source: Record<string, unknown> | undefined, reason: string) {
    const values: Record<string, unknown> = { __reason: reason };
    fields.forEach(m => { const v = valueAt(source, m.path); values[m.path] = m.type === 'holidays' ? JSON.stringify(v ?? []) : v; });
    return values;
  }
  /** Chỉ gửi trường KHÁC bản nền (không gửi cả 45 tham số): bản nháp đang sửa, hoặc bản đang chạy khi soạn mới. Server gộp vào đúng bản nền đó. */
  function changesOf(values: Record<string, unknown>): Record<string, unknown> {
    const entries: [string, unknown][] = [];
    for (const m of fields) {
      const base = valueAt(editing ? editing.sections : current.data?.sections, m.path);
      const next = m.type === 'integer' ? Number(values[m.path]) : m.type === 'holidays' ? JSON.parse(String(values[m.path] || '[]')) : values[m.path];
      if (JSON.stringify(next) !== JSON.stringify(base)) entries.push([m.path, next]);
    }
    return toPatch(entries);
  }
  function validateForm(values: Record<string, unknown>): string {
    try { fields.filter(m => m.type === 'holidays').forEach(m => { if (!Array.isArray(JSON.parse(String(values[m.path] || '[]')))) throw new Error(); }); }
    catch { return 'Danh sách ngày lễ phải là mảng JSON hợp lệ.'; }
    if (!editing && !Object.keys(changesOf(values)).length) return 'Chưa đổi tham số nào so với bản đang chạy.';
    return '';
  }

  const columns = [
    { key: 'reason', label: 'Lý do', render: (d: Draft) => d.reason },
    { key: 'status', label: 'Trạng thái', render: (d: Draft) => <>{statusLabel[d.status] || displayValue(d.status)}{d.stale && ['draft', 'pending_approval'].includes(d.status) ? ' · đã cũ' : ''}</> },
    { key: 'baseVersion', label: 'Phiên bản gốc' },
    { key: 'createdAt', label: 'Tạo lúc', render: (d: Draft) => fmtDate(d.createdAt) },
  ];

  return <>
    <PageHeader title="Tham số dự báo" description="Nhân viên soạn bản nháp, quản lý vận hành duyệt hoặc từ chối. Bản nháp chưa ảnh hưởng gì đến dự báo; duyệt xong có hiệu lực trong vòng 10 giây."
      action={canDraft && <button className="btn btn--primary" disabled={actions.busy || !fields.length || !current.data} onClick={() => setEditing(null)}>Soạn bản nháp mới</button>} />
    <ModuleTabs tabs={tabs} />{actions.feedback}
    {tab === 'drafts' && <div className="fm-card">
      <div className="fm-toolbar fm-filter-bar"><FilterSelect label="Trạng thái" value={status} onChange={setStatus} options={statuses} />
        {canApprove && <button className="btn" onClick={() => setStatus('pending_approval')}>Hàng chờ duyệt</button>}
        <Refresh onClick={list.reload} busy={list.refreshing} updatedAt={list.updatedAt} /></div>
      <ResourceTable resource={list} filtered={Boolean(status)} columns={columns} onOpen={d => setSelectedId(d.id)} actions={d => <button className="btn btn--small" onClick={() => setSelectedId(d.id)}>Chi tiết</button>} />
    </div>}
    {tab === 'active' && <div className="fm-card">
      <div className="fm-toolbar fm-filter-bar"><span>Phiên bản đang chạy: <strong>{current.data?.version ?? '—'}</strong>{current.data?.pendingId && <> · <button className="btn btn--small" onClick={() => setSelectedId(current.data!.pendingId!)}>Xem bản đang chờ duyệt</button></>}</span><Refresh onClick={() => { current.reload(); meta.reload(); }} busy={current.refreshing} updatedAt={current.updatedAt} /></div>
      {canDraft && <div className="fm-toolbar"><label>Hoàn tác về phiên bản<input type="number" min={1} value={fromVersion} onChange={e => setFromVersion(e.target.value)} placeholder="Số phiên bản" /></label>
        <button className="btn" disabled={!fromVersion || actions.busy} onClick={() => actions.confirm(`Tạo bản nháp từ phiên bản ${fromVersion}?`, 'Bản nháp lấy nguyên hai nhóm tham số của phiên bản đó. Chưa có hiệu lực cho đến khi được duyệt.', () => createFrom({ fromVersion: Number(fromVersion), reason: `Hoàn tác về phiên bản ${fromVersion}` }, 'Đã tạo bản nháp hoàn tác.'))}>Tạo bản nháp hoàn tác</button></div>}
      <ResourceTable resource={{ loading: current.loading || meta.loading, error: current.error || meta.error, reload: current.reload, rows: fields }} columns={[
        { key: 'path', label: 'Tham số' }, { key: 'value', label: 'Giá trị', render: (m: Meta) => show(valueAt(current.data?.sections, m.path)) },
        { key: 'default', label: 'Mặc định', render: (m: Meta) => show(m.default) }, { key: 'range', label: 'Giới hạn', render: rangeText }, { key: 'description', label: 'Ý nghĩa' }]} />
    </div>}

    {editing !== false && <EditDialog title={editing ? 'Sửa bản nháp' : 'Soạn bản nháp tham số dự báo'} fields={formFields()}
      initial={initialValues(editing ? editing.sections : current.data?.sections, editing ? editing.reason : '')} onClose={() => setEditing(false)} validate={validateForm}
      onSave={async values => {
        const changes = changesOf(values), reason = String(values.__reason).trim();
        if (editing) await actions.execute(() => api.patch(`${BASE}/drafts/${editing.id}`, { changes, reason, expectedUpdatedAt: editing.updatedAt }), 'Đã lưu bản nháp.');
        else await createFrom({ changes, reason }, 'Đã tạo bản nháp.');
      }} />}
    {rejecting && <RejectDialog title="Từ chối bản nháp tham số dự báo" onClose={() => setRejecting(null)} onReject={async note => { await actions.execute(() => api.post(`${BASE}/drafts/${rejecting.id}/reject`, { note }), 'Đã từ chối bản nháp.'); setRejecting(null); }} />}

    {selectedId && <Details title="Bản nháp tham số dự báo" onClose={() => setSelectedId(null)} actions={draft && <>
      {isOwn(draft) && canDraft && draft.status === 'draft' && <button className="btn" onClick={() => setEditing(draft)}>Sửa</button>}
      {isOwn(draft) && canDraft && draft.status === 'draft' && !draft.stale && <button className="btn btn--primary" disabled={actions.busy || draft.validation.length > 0} onClick={() => actions.confirm('Gửi duyệt?', 'Mỗi lúc chỉ có một bản chờ duyệt. Sau khi gửi, bạn không sửa được cho đến khi rút lại.', () => post('submit', 'Đã gửi duyệt.'))}>Gửi duyệt</button>}
      {isOwn(draft) && canDraft && draft.status === 'pending_approval' && <button className="btn" onClick={() => actions.confirm('Rút về nháp?', 'Bản nháp quay về trạng thái nháp để bạn sửa tiếp.', () => post('withdraw', 'Đã rút về nháp.'))}>Rút lại</button>}
      {isOwn(draft) && canDraft && draft.status === 'draft' && <button className="btn" onClick={() => actions.confirm('Huỷ bản nháp?', 'Bản nháp sẽ không dùng được nữa.', () => post('cancel', 'Đã huỷ bản nháp.'))}>Huỷ</button>}
      {canApprove && draft.status === 'pending_approval' && !isOwn(draft) && <>
        <button className="btn btn--primary" disabled={actions.busy || draft.stale} onClick={() => actions.confirm('Duyệt bản này?', 'Tham số mới có hiệu lực trên toàn hệ thống trong vòng 10 giây.', () => post('approve', 'Đã duyệt, bản này đang chạy.'))}>Duyệt</button>
        <button className="btn" onClick={() => setRejecting(draft)}>Từ chối</button></>}
      {canDraft && (['rejected', 'cancelled'].includes(draft.status) || (draft.stale && ['draft', 'pending_approval'].includes(draft.status) && isOwn(draft))) &&
        <button className="btn" onClick={() => actions.confirm('Làm lại từ bản này?', 'Phần đã đổi được áp lên bản đang chạy thành một bản nháp mới.', () => createFrom({ fromDraftId: draft.id, reason: `Làm lại: ${draft.reason}`.slice(0, 1000) }, 'Đã tạo bản nháp mới.'))}>Làm lại</button>}
    </>}>
      {detail.loading && <p>Đang tải…</p>}{detail.error && <p role="alert">{detail.error}</p>}
      {draft && <>
        <Facts items={[['Trạng thái', statusLabel[draft.status] || draft.status], ['Phiên bản gốc', String(draft.baseVersion)], ['Phiên bản đã duyệt', draft.approvedVersion != null ? String(draft.approvedVersion) : '—'], ['Tạo lúc', fmtDate(draft.createdAt)],
          ['Lý do', draft.reason], ['Gửi duyệt lúc', draft.submittedAt ? fmtDate(draft.submittedAt) : '—'], ['Quyết định lúc', draft.decidedAt ? fmtDate(draft.decidedAt) : '—'], ['Ghi chú của người duyệt', draft.decisionNote || '—']]} />
        {draft.stale && ['draft', 'pending_approval'].includes(draft.status) && <p className="fm-hint" role="status">Bản này đã cũ: cấu hình đã thay đổi sau khi tạo. Không gửi duyệt hay duyệt được; dùng "Làm lại" để áp phần đã đổi lên bản đang chạy.</p>}
        {draft.validation.length > 0 && <div className="error-box" role="alert"><strong>Chưa hợp lệ</strong><ul>{draft.validation.map(v => <li key={v.field}>{v.field}: {v.message}</li>)}</ul></div>}
        {draft.conflicts.length > 0 && <><h3>Xung đột</h3><p className="fm-hint">Cả bản đang chạy lẫn bản nháp đều đã đổi các tham số này; giá trị của bản nháp được giữ.</p>
          <ResourceTable resource={{ loading: false, error: '', reload: () => undefined, rows: draft.conflicts }} columns={[{ key: 'path', label: 'Tham số' }, { key: 'baseValue', label: 'Gốc', render: (c: Conflict) => show(c.baseValue) }, { key: 'activeValue', label: 'Đang chạy', render: (c: Conflict) => show(c.activeValue) }, { key: 'draftValue', label: 'Bản nháp', render: (c: Conflict) => show(c.draftValue) }]} /></>}
        <h3>Thay đổi</h3>
        <ResourceTable resource={{ loading: false, error: '', reload: () => undefined, rows: draft.diff }} columns={[{ key: 'path', label: 'Tham số' }, { key: 'before', label: 'Trước', render: (c: Change) => show(c.before) }, { key: 'after', label: 'Sau', render: (c: Change) => show(c.after) }]} />
      </>}
    </Details>}
  </>;
}
