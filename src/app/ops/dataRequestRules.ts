// Kiểu, nhãn và luật hiện nút của hàng chờ yêu cầu dữ liệu cá nhân (docs/data-requests-api.md mục 3).
// Không import gì để chạy được bằng `node --test`. Backend vẫn là nơi quyết định; ở đây chỉ để không hiện nút chắc chắn bị từ chối.

export type DataRequest = {
  id: string; type: string; source: string; status: string; outcome: string | null;
  receivedAt: string; ackDueAt: string | null; acknowledgedAt: string | null; completeDueAt: string; completedAt: string | null;
  assignee: { userId: string; displayName: string | null } | null;
  customer: { userId: string | null; maskedEmail: string | null; deletionPending: boolean; deleted: boolean };
  ticketId: string | null; overdue: boolean; dueSoon: boolean;
};
export type DataRequestEvent = { kind: string; actorUserId: string | null; at: string; detail: Record<string, unknown> | null };
export type DataRequestDetail = { request: DataRequest; ruleSnapshot: Record<string, unknown> | null; scheduledHardDeleteAt: string | null; events: DataRequestEvent[] };
export type DataRequestPage = { items: DataRequest[]; nextCursor: string | null };

export const TYPE_LABEL: Record<string, string> = { access: 'Xem hoặc lấy dữ liệu', erasure: 'Xoá dữ liệu', other: 'Yêu cầu khác' };
export const SOURCE_LABEL: Record<string, string> = { app_export: 'Khách xuất dữ liệu trên app', app_deletion: 'Khách xoá tài khoản trên app', ticket: 'Từ ca hỗ trợ', staff: 'Nhân viên nhập tay', backfill: 'Yêu cầu xoá có từ trước' };
export const REQUEST_STATUS_LABEL: Record<string, string> = { open: 'Đang mở', completed: 'Hoàn thành', rejected: 'Từ chối', withdrawn: 'Khách rút' };
export const OUTCOME_LABEL: Record<string, string> = { fulfilled: 'Đã đáp ứng', unverifiable: 'Không xác minh được người yêu cầu', not_a_request: 'Không phải yêu cầu dữ liệu', duplicate: 'Trùng yêu cầu khác', customer_withdrew: 'Khách rút yêu cầu', deletion_cancelled: 'Yêu cầu xoá đã bị huỷ' };
export const REJECT_OUTCOMES = ['unverifiable', 'not_a_request', 'duplicate', 'customer_withdrew'] as const;
export const CHANNEL_LABEL: Record<string, string> = { email: 'Email', ticket: 'Ca hỗ trợ', other: 'Kênh khác' };
export const EVENT_LABEL: Record<string, string> = {
  received: 'Nhận yêu cầu', acknowledged: 'Xác nhận đã nhận', claimed: 'Nhận xử lý', assigned: 'Phân công', type_changed: 'Đổi loại', linked: 'Gắn thêm vào yêu cầu',
  completed: 'Hoàn thành', rejected: 'Từ chối', withdrawn: 'Rút yêu cầu', rescheduled: 'Đổi lịch xoá', ticket_closed: 'Ca hỗ trợ đã đóng',
};

export type DataRequestActions = { claim: boolean; assign: boolean; acknowledge: boolean; changeType: boolean; complete: boolean; reject: boolean };

export function availableActions(r: DataRequest, me: { id: string; capabilities: string[] }): DataRequestActions {
  const open = r.status === 'open';
  const mine = open && r.assignee?.userId === me.id;
  return {
    claim: open && !r.assignee,
    assign: open && me.capabilities.includes('ViewDataRequestCompliance'),
    acknowledge: mine && r.ackDueAt !== null && r.acknowledgedAt === null,
    changeType: mine && (r.source === 'ticket' || r.source === 'staff') && r.acknowledgedAt === null,
    complete: mine && r.type === 'other',   // access / erasure tự đóng khi gói sẵn sàng hoặc khi xoá xong
    reject: mine,
  };
}
