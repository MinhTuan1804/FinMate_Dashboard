import { useState, type FormEvent } from 'react';
import { errorText, getData } from '../../shared/api';
import { fmtDateTime } from './opsApi';

type Group = {
  id: string; name: string; type: string;
  members: { userId: string; displayName: string; role: string; joinedAt: string }[];
  activities: { type: string; actorUserId?: string | null; createdAt: string }[];
};
const GROUP_ROLE: Record<string, string> = { Owner: 'Chủ nhóm', Manager: 'Quản lý nhóm', Member: 'Thành viên', Viewer: 'Người xem' };
const GUID =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tra một nhóm khi xử lý ca hỗ trợ (GET /ops/groups/{id}?ticketId=). Backend chỉ cho tra khi ca còn mở và người tạo ca là (hoặc từng là) thành viên nhóm,
 * và chỉ trả thành viên, vai trò, loại hoạt động: không có giao dịch hay số tiền. Mọi từ chối (403/404/422) hiện nguyên thông báo của backend.
 */
export function GroupLookupPanel({ ticketId }: { ticketId: string }) {
  const [groupId, setGroupId] = useState(''), [group, setGroup] = useState<Group | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function lookup(event: FormEvent) {
    event.preventDefault(); setError(''); setGroup(null);
    const id = groupId.trim();
    if (!GUID.test(id)) { setError('Mã nhóm phải là một mã dạng xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx do khách cung cấp.'); return; }
    setBusy(true);
    try { setGroup(await getData<Group>(`/ops/groups/${id}`, { ticketId })); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return <section className="fm-card" aria-label="Tra cứu nhóm">
    <h3>Tra nhóm của khách</h3>
    <p className="fm-hint">Chỉ xem thành viên, vai trò và loại hoạt động; không có giao dịch hay số tiền. Mỗi lần tra được ghi nhật ký.</p>
    <form className="fm-toolbar" onSubmit={lookup}>
      <label>Mã nhóm<input value={groupId} onChange={e => setGroupId(e.target.value)} placeholder="Mã nhóm khách cung cấp" /></label>
      <button className="btn" disabled={busy || !groupId.trim()}>{busy ? 'Đang tra…' : 'Tra nhóm'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {group && <div className="module-detail">
      <p><strong>{group.name}</strong> · {group.type}</p>
      <h4>Thành viên ({group.members.length})</h4>
      <ul>{group.members.map(m => <li key={m.userId}>{m.displayName} · {GROUP_ROLE[m.role] ?? m.role} · tham gia {fmtDateTime(m.joinedAt)}</li>)}</ul>
      <h4>Hoạt động gần đây ({group.activities.length})</h4>
      {group.activities.length ? <ul>{group.activities.map((a, i) => <li key={i}>{a.type} · {fmtDateTime(a.createdAt)}</li>)}</ul> : <p className="fm-hint">Chưa có hoạt động.</p>}
    </div>}
  </section>;
}
