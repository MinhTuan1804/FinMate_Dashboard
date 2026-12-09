import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { errorText, type OpsMe } from '../../shared/api';
import { displayValue } from '../../shared/labels';
import { CursorPager, PageError, PageHeader } from '../Shared';
import { SearchField } from '../ui/ListControls';
import { useResource } from '../ui/useResource';
import { useServerList } from '../ui/useServerList';
import { useUrlState } from '../ui/useUrlState';
import { Details, EditDialog, Facts, FilterSelect, Refresh, ResourceTable } from '../modules/ModuleParts';
import { useActions } from '../modules/useModuleActions';
import { dueText, fmtDateTime, post } from './opsApi';
import {
  availableActions, CHANNEL_LABEL, EVENT_LABEL, OUTCOME_LABEL, REJECT_OUTCOMES, REQUEST_STATUS_LABEL, SOURCE_LABEL, TYPE_LABEL,
  type DataRequest, type DataRequestDetail, type DataRequestPage,
} from './dataRequestRules';

const BASE = '/ops/data-requests';
const options = (labels: Record<string, string>) => Object.entries(labels) as [string, string][];
const customerText = (r: DataRequest) => r.customer.deleted ? 'Khách đã bị xoá hẳn' : `${r.customer.maskedEmail ?? 'Chưa gắn khách'}${r.customer.deletionPending ? ' · đang chờ xoá' : ''}`;

function Due({ r }: { r: DataRequest }) {
  if (r.status !== 'open') return <>{REQUEST_STATUS_LABEL[r.status] ?? r.status} lúc {fmtDateTime(r.completedAt)}</>;
  return <><span className={`fm-badge ${r.overdue ? 'bad' : r.dueSoon ? 'warn' : 'info'}`}>{dueText(r.completeDueAt, r.overdue, false)}</span> <small>{fmtDateTime(r.completeDueAt)}</small></>;
}

/** Hàng chờ yêu cầu dữ liệu cá nhân: GET/POST /ops/data-requests. Lọc và phân trang đều ở server; danh sách xếp theo hạn gần nhất. */
export function OpsDataRequestsPage({ me }: { me: OpsMe }) {
  const [status, setStatus] = useUrlState('status', 'open'), [type, setType] = useUrlState('type'), [assignee, setAssignee] = useUrlState('assignee'), [due, setDue] = useUrlState('due');
  const [cursor, setCursor] = useUrlState('cursor', '', []), [selected, setSelected] = useUrlState('id', '', []);
  const [creating, setCreating] = useState(false);
  const [stack, setStack] = useState<string[]>([]);   // cursor của các trang trước, để quay lại được
  const page = useResource<DataRequestPage>(BASE, { status, type: type || undefined, assignee: assignee || undefined, due: due || undefined, cursor: cursor || undefined, limit: 20 });
  const action = useActions(BASE);

  return <>
    <PageHeader title="Yêu cầu dữ liệu cá nhân" description="Yêu cầu xem, xoá hoặc chỉnh dữ liệu của khách, xếp theo hạn trả lời gần nhất. Hạn được chụp lúc nhận yêu cầu."
      action={<button className="btn btn--primary" onClick={() => setCreating(true)}>Thêm yêu cầu</button>} />
    <div className="fm-card"><div className="fm-toolbar fm-filter-bar">
      <label>Trạng thái<select value={status} onChange={e => setStatus(e.target.value)}><option value="open">Đang mở</option><option value="closed">Đã đóng</option><option value="all">Tất cả</option></select></label>
      <FilterSelect label="Loại" value={type} onChange={setType} options={options(TYPE_LABEL)} />
      <FilterSelect label="Người phụ trách" value={assignee} onChange={setAssignee} options={[['me', 'Tôi'], ['none', 'Chưa ai nhận']]} />
      <FilterSelect label="Hạn" value={due} onChange={setDue} options={[['overdue', 'Quá hạn'], ['dueSoon', 'Sắp hạn']]} />
      <Refresh onClick={page.reload} busy={page.refreshing} updatedAt={page.updatedAt} />
    </div>
      <ResourceTable resource={{ loading: page.loading, error: page.error, reload: page.reload, rows: page.data?.items ?? [] }} filtered={Boolean(type || assignee || due || status !== 'open')}
        onOpen={r => setSelected(r.id)}
        columns={[
          { key: 'type', label: 'Loại', render: r => TYPE_LABEL[r.type] ?? r.type },
          { key: 'customer', label: 'Khách', render: customerText },
          { key: 'source', label: 'Nguồn', render: r => SOURCE_LABEL[r.source] ?? r.source },
          { key: 'receivedAt', label: 'Nhận lúc', render: r => fmtDateTime(r.receivedAt) },
          { key: 'completeDueAt', label: 'Hạn trả lời', render: r => <Due r={r} /> },
          { key: 'assignee', label: 'Phụ trách', render: r => r.assignee ? r.assignee.displayName ?? 'Nhân viên' : 'Chưa ai nhận' },
        ]}
        actions={r => <button className="btn btn--small" onClick={() => setSelected(r.id)}>Xem</button>} />
      <CursorPager back={Boolean(cursor)} next={Boolean(page.data?.nextCursor)}
        onBack={() => { setCursor(stack.at(-1) ?? ''); setStack(stack.slice(0, -1)); }}
        onNext={() => { setStack(cursor ? [...stack, cursor] : ['']); setCursor(page.data!.nextCursor!); }} />
    </div>
    {selected && <DetailDialog key={selected} id={selected} me={me} action={action} onClose={() => setSelected('')} />}
    {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={async id => { await action.refresh(); setCreating(false); setSelected(id); }} />}
    {action.feedback}
  </>;
}

type Actions = ReturnType<typeof useActions>;

function DetailDialog({ id, me, action, onClose }: { id: string; me: OpsMe; action: Actions; onClose: () => void }) {
  const detail = useResource<DataRequestDetail>(`${BASE}/${id}`);
  const [dialog, setDialog] = useState<'assign' | 'type' | 'reject' | null>(null);
  const data = detail.data, r = data?.request, can = r ? availableActions(r, me) : null;
  const url = `${BASE}/${id}`;
  const close = () => setDialog(null);

  if (r && dialog === 'assign') return <AssignDialog onClose={close} onAssign={async userId => { await action.execute(() => post(`${url}/assign`, { assigneeUserId: userId }), 'Đã phân công.'); close(); }} />;
  if (r && dialog === 'type') return <EditDialog title="Đổi loại yêu cầu" initial={{ type: r.type }} onClose={close}
    fields={[{ key: 'type', label: 'Loại', type: 'select', required: true, options: options(TYPE_LABEL), hint: 'Hạn được tính lại từ lúc nhận theo cấu hình hiện tại.' }]}
    validate={d => d.type === r.type ? 'Chọn loại khác loại hiện tại.' : ''} onSave={async body => { await action.execute(() => post(`${url}/type`, body), 'Đã đổi loại.'); }} />;
  if (r && dialog === 'reject') return <EditDialog title="Từ chối hoặc ghi khách rút" initial={{ outcome: '' }} onClose={close}
    fields={[{ key: 'outcome', label: 'Lý do', type: 'select', required: true, options: REJECT_OUTCOMES.map(key => [key, OUTCOME_LABEL[key]]), hint: 'Không hoàn tác được. “Khách rút yêu cầu” đóng yêu cầu với trạng thái Khách rút.' }]}
    onSave={async body => { await action.execute(() => post(`${url}/reject`, body), 'Đã đóng yêu cầu.'); }} />;

  return <Details title="Chi tiết yêu cầu" onClose={onClose} actions={r && can && Object.values(can).some(Boolean) ? <>
    {can.claim && <button className="btn btn--primary" disabled={action.busy} onClick={() => void action.execute(() => post(`${url}/claim`), 'Bạn đã nhận yêu cầu.').catch(() => {})}>Nhận xử lý</button>}
    {can.assign && <button className="btn" disabled={action.busy} onClick={() => setDialog('assign')}>Phân công</button>}
    {can.acknowledge && <button className="btn" disabled={action.busy} onClick={() => action.confirm('Xác nhận đã tiếp nhận?', 'Chỉ bấm sau khi đã báo cho khách là yêu cầu được tiếp nhận. Sau bước này không đổi được loại.', () => post(`${url}/acknowledge`), 'Đã ghi tiếp nhận.')}>Xác nhận đã nhận</button>}
    {can.changeType && <button className="btn" disabled={action.busy} onClick={() => setDialog('type')}>Đổi loại</button>}
    {can.complete && <button className="btn" disabled={action.busy} onClick={() => action.confirm('Đánh dấu hoàn thành?', 'Chỉ bấm sau khi đã làm xong việc khách yêu cầu. Không hoàn tác được.', () => post(`${url}/complete`), 'Đã hoàn thành.')}>Hoàn thành</button>}
    {can.reject && <button className="btn" disabled={action.busy} onClick={() => setDialog('reject')}>Từ chối</button>}
  </> : undefined}>
    {detail.loading && <p>Đang tải…</p>}
    <PageError message={detail.error || action.error} />
    {data && r && <>
      <Facts items={[
        ['Loại', TYPE_LABEL[r.type] ?? r.type],
        ['Trạng thái', `${REQUEST_STATUS_LABEL[r.status] ?? r.status}${r.outcome ? ` · ${OUTCOME_LABEL[r.outcome] ?? r.outcome}` : ''}`],
        ['Khách', customerText(r)],
        ['Mã khách', r.customer.userId ?? '—'],
        ['Nguồn', SOURCE_LABEL[r.source] ?? r.source],
        ['Ca hỗ trợ', r.ticketId ? <Link to={`/ops/tickets/${r.ticketId}`}>Mở ca</Link> : '—'],
        ['Nhận lúc', fmtDateTime(r.receivedAt)],
        ['Tiếp nhận', r.acknowledgedAt ? fmtDateTime(r.acknowledgedAt) : r.ackDueAt ? `Chưa · hạn ${fmtDateTime(r.ackDueAt)}` : '—'],
        ['Hạn trả lời', <Due key="due" r={r} />],
        ['Người phụ trách', r.assignee ? r.assignee.displayName ?? r.assignee.userId : 'Chưa ai nhận'],
        ...(data.scheduledHardDeleteAt ? [['Lịch xoá hẳn dữ liệu', fmtDateTime(data.scheduledHardDeleteAt)] as [string, string]] : []),
      ]} />
      {r.status === 'open' && r.type !== 'other' && <p className="fm-hint">Loại này tự đóng khi {r.type === 'access' ? 'gói dữ liệu của khách sẵn sàng' : 'dữ liệu đã được xoá hẳn'}. Nhân viên không tạo gói, không tải gói và không xoá thay khách. Huỷ một yêu cầu xoá đang chờ phải đi qua <Link to="/ops/approvals">đề xuất hai người duyệt</Link>.</p>}
      {r.status === 'open' && r.assignee?.userId !== me.id && <p className="fm-hint">Chỉ người phụ trách mới xác nhận, đổi loại, hoàn thành hoặc từ chối.</p>}
      <h4>Lịch sử</h4>
      <ul>{data.events.map((event, i) => <li key={i}>{fmtDateTime(event.at)} · {EVENT_LABEL[event.kind] ?? event.kind}
        {typeof event.detail?.outcome === 'string' ? ` · ${OUTCOME_LABEL[event.detail.outcome] ?? event.detail.outcome}` : ''}
        {event.actorUserId ? '' : ' · hệ thống'}</li>)}</ul>
    </>}
  </Details>;
}

function AssignDialog({ onClose, onAssign }: { onClose: () => void; onAssign: (userId: string) => Promise<void> }) {
  const people = useServerList<{ id: string; displayName: string; role: string }>('/ops/tickets/assignees');
  const [userId, setUserId] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const assign = async () => { setBusy(true); setError(''); try { await onAssign(userId); } catch (e) { setError(errorText(e)); setBusy(false); } };
  return <Details title="Phân công yêu cầu" onClose={onClose} actions={<button className="btn btn--primary" disabled={busy || !userId} onClick={() => void assign()}>{busy ? 'Đang phân công…' : 'Phân công'}</button>}>
    <PageError message={error || people.error} />
    <SearchField label="Tìm người nhận" value={people.search} onChange={people.setSearch} placeholder="Tên hoặc email" />
    <label>Phân công cho<select value={userId} onChange={e => setUserId(e.target.value)}><option value="">{people.loading ? 'Đang tìm…' : people.rows.length ? 'Chọn người…' : 'Không có ai khớp'}</option>{people.rows.map(p => <option key={p.id} value={p.id}>{p.displayName} · {displayValue(p.role)}</option>)}</select></label>
  </Details>;
}

type Found = { userId: string; maskedEmail: string; deletionPending: boolean };

/** Yêu cầu nhận ngoài app (email, thư…): nhân viên nhập tay và trở thành người phụ trách. */
function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => Promise<void> }) {
  const [form, setForm] = useState({ type: '', channel: 'email', receivedAt: '', ticketId: '', email: '' });
  const [found, setFound] = useState<Found | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => { setForm(current => ({ ...current, [key]: e.target.value })); if (key === 'email') setFound(null); };
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(''); try { await work(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } };
  const lookup = () => run(async () => { setFound(await post<Found>(`${BASE}/lookup-customer`, { email: form.email.trim() })); });
  function submit(event: FormEvent) {
    event.preventDefault();
    const ticketId = form.ticketId.trim();
    if (!form.type || (!form.receivedAt && !ticketId)) { setError('Chọn loại yêu cầu và lúc khách gửi (hoặc nhập mã ca hỗ trợ).'); return; }
    if (!ticketId && !found) { setError('Tìm khách theo email, hoặc nhập mã ca hỗ trợ của họ.'); return; }
    void run(async () => {
      // Có mã ca thì backend lấy lúc nhận và khách từ chính ca đó.
      const created = await post<DataRequestDetail>(BASE, {
        type: form.type, channel: form.channel, ticketId: ticketId || undefined, customerUserId: found?.userId,
        receivedAt: form.receivedAt ? new Date(form.receivedAt).toISOString() : undefined,
      });
      await onCreated(created.request.id);
    });
  }
  return <Details title="Thêm yêu cầu dữ liệu cá nhân" onClose={onClose}>
    <form className="fm-form" onSubmit={submit}>
      <PageError message={error} />
      <label>Loại yêu cầu *<select value={form.type} onChange={set('type')}><option value="">Chọn…</option>{options(TYPE_LABEL).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
      <label>Nhận qua<select value={form.channel} onChange={set('channel')}>{options(CHANNEL_LABEL).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
      <label>Lúc khách gửi (trong 30 ngày qua)<input type="datetime-local" value={form.receivedAt} onChange={set('receivedAt')} /></label>
      <label>Mã ca hỗ trợ (nếu có)<input value={form.ticketId} onChange={set('ticketId')} /></label>
      <label>Email khách (khớp chính xác)<input type="email" value={form.email} onChange={set('email')} /></label>
      <button type="button" className="btn" disabled={busy || !form.email.trim()} onClick={() => void lookup()}>Tìm khách</button>
      <p className="fm-hint">{found ? `Đã chọn ${found.maskedEmail}${found.deletionPending ? ' (đang chờ xoá)' : ''}.` : 'Mỗi lần tìm thấy khách được ghi nhật ký và có giới hạn số lần mỗi giờ.'}</p>
      <button className="btn btn--primary" disabled={busy}>{busy ? 'Đang xử lý…' : 'Tạo yêu cầu'}</button>
    </form>
  </Details>;
}
