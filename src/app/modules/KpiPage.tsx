import { calendarRange } from '../../shared/dateRange';
import { fmtDay, money } from '../../shared/format';
import { PageHeader } from '../Shared';
import { Refresh, ResourceTable } from './ModuleParts';
import { useResource } from '../ui/useResource';
import { useUrlState } from '../ui/useUrlState';

type Cell = number | string;
type Period = {
  start: string; end: string; partial: boolean; signups: number; emailVerified: number; onboardingCompleted: number; methodChosen: number; deletionRequests: number; transactingUsers: number;
  transactions: { total: number; bySource: Record<string, Cell> };
  notifications: { received: number; ignored: number; duplicate: number; converted: number; conversionRate: number | null };
  subscriptions: { payingTotal: number; payingByPlan: Record<string, Cell>; paidOrders: number; revenueCents: number; needsReview: number };
};
type Summary = { granularity: string; minCellSize: number; featureUsers: { budgets: number; goals: number; loans: number; groups: number; asOf: string }; notes: { manualIncludesChat: boolean }; periods: Period[] };

const presets: [string, string][] = [['7', '7 ngày'], ['30', '30 ngày'], ['90', '90 ngày'], ['custom', 'Tùy chọn']];
const grains: [string, string][] = [['day', 'Theo ngày'], ['week', 'Theo tuần'], ['month', 'Theo tháng']];
const sourceLabel: Record<string, string> = { notification: 'Thông báo ngân hàng', manual: 'Nhập tay và chat', voice: 'Giọng nói', receipt: 'Hóa đơn', support: 'Hỗ trợ' };
const sum = (periods: Period[], pick: (p: Period) => number) => periods.reduce((total, p) => total + pick(p), 0);
const pct = (value: number | null) => value == null ? '—' : `${(value * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
/** Ô nhóm nhỏ được backend che thành "<5": hiện nguyên văn, không cộng dồn. */
const cell = (value: Cell | undefined) => value === undefined ? '—' : typeof value === 'number' ? value.toLocaleString('vi-VN') : value;

/** KPI sản phẩm thật từ GET /ops/kpi/summary (quyền ViewProductKpi). Chỉ số đếm và tổng, không có dữ liệu từng người; không có DAU (backend cố ý không đo). */
export function KpiPage() {
  const [preset, setPreset] = useUrlState('range', '30'), [from, setFrom] = useUrlState('from'), [to, setTo] = useUrlState('to'), [grain, setGrain] = useUrlState('granularity', 'day');
  const range = calendarRange(preset, from, to);
  const params = { from: range.from.slice(0, 10), to: range.to.slice(0, 10), granularity: grains.some(([g]) => g === grain) ? grain : 'day' };
  const resource = useResource<Summary>('/ops/kpi/summary', params, !range.error);
  const data = resource.data, periods = data?.periods || [];
  const tiles: [string, string][] = data ? [
    ['Tài khoản mới', sum(periods, p => p.signups).toLocaleString('vi-VN')],
    ['Giao dịch đã xác nhận', sum(periods, p => p.transactions.total).toLocaleString('vi-VN')],
    ['Thông báo ngân hàng nhận', sum(periods, p => p.notifications.received).toLocaleString('vi-VN')],
    ['Đơn đã trả', sum(periods, p => p.subscriptions.paidOrders).toLocaleString('vi-VN')],
    ['Doanh thu', money(sum(periods, p => p.subscriptions.revenueCents))],
  ] : [];
  return <>
    <PageHeader title="Tổng quan KPI" description="Sức khỏe sản phẩm theo ngày Việt Nam: đăng ký, giao dịch, thông báo ngân hàng, thuê bao. Chỉ có số đếm và tổng; ô nhóm quá nhỏ hiện là “<5”." />
    <div className="fm-card fm-toolbar fm-filter-bar">
      <label>Khoảng ngày<select value={preset} onChange={e => setPreset(e.target.value)}>{presets.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
      {preset === 'custom' && <><label>Từ ngày<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>Đến ngày<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label></>}
      <label>Nhóm theo<select value={params.granularity} onChange={e => setGrain(e.target.value)}>{grains.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
      <Refresh onClick={resource.reload} busy={resource.refreshing} updatedAt={resource.updatedAt} />
    </div>
    {range.error && <p role="alert">{range.error}</p>}
    {resource.error && <p role="alert">{resource.error}</p>}
    {data && <>
      <div className="fm-stats">{tiles.map(([label, value]) => <div className="fm-card" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      <p className="fm-hint">Tổng của các kỳ trong khoảng đã chọn. Số của kỳ có hôm nay còn thay đổi trong ngày và có thể chậm tới 10 phút do lưu đệm. Giao dịch từ chat và giọng nói được lưu là “nhập tay”.</p>
      <div className="fm-card"><h2>Đang dùng tính năng (hiện tại)</h2><p className="fm-hint">Ảnh chụp lúc {fmtDay(data.featureUsers.asOf)}, không theo kỳ.</p>
        <div className="fm-stats">{([['Ngân sách', data.featureUsers.budgets], ['Mục tiêu', data.featureUsers.goals], ['Khoản vay nợ', data.featureUsers.loans], ['Nhóm', data.featureUsers.groups]] as [string, number][]).map(([label, value]) => <div key={label}><small>{label}</small><strong>{value.toLocaleString('vi-VN')}</strong></div>)}</div></div>
      <div className="fm-card"><h2>Theo kỳ</h2>
        <ResourceTable resource={{ loading: false, error: '', reload: resource.reload, rows: periods }} columns={[
          { key: 'start', label: 'Kỳ', render: (p: Period) => <>{fmtDay(p.start)}{p.start !== p.end ? ` – ${fmtDay(p.end)}` : ''}{p.partial ? ' · chưa trọn' : ''}</> },
          { key: 'signups', label: 'Đăng ký' }, { key: 'emailVerified', label: 'Đã xác minh email' }, { key: 'onboardingCompleted', label: 'Xong onboarding' }, { key: 'methodChosen', label: 'Chọn phương pháp' },
          { key: 'transactingUsers', label: 'Người có giao dịch' }, { key: 'tx', label: 'Giao dịch', render: (p: Period) => p.transactions.total.toLocaleString('vi-VN') },
          { key: 'bySource', label: 'Theo nguồn', render: (p: Period) => Object.entries(p.transactions.bySource).map(([k, v]) => `${sourceLabel[k] || k}: ${cell(v)}`).join(' · ') || '—' },
          { key: 'received', label: 'Thông báo nhận', render: (p: Period) => p.notifications.received.toLocaleString('vi-VN') },
          { key: 'conversion', label: 'Chuyển thành giao dịch', render: (p: Period) => pct(p.notifications.conversionRate) },
          { key: 'paying', label: 'Đang trả phí', render: (p: Period) => p.subscriptions.payingTotal.toLocaleString('vi-VN') },
          { key: 'revenue', label: 'Doanh thu', render: (p: Period) => money(p.subscriptions.revenueCents) },
          { key: 'review', label: 'Đơn cần xem lại', render: (p: Period) => p.subscriptions.needsReview.toLocaleString('vi-VN') },
        ]} /></div>
    </>}
  </>;
}
