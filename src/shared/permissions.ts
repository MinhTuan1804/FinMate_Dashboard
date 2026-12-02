export const CAPABILITY_LABEL: Record<string, string> = {
  HandleTickets:'Xử lý ca hỗ trợ', AccessCustomerData:'Xin và xem dữ liệu khách theo sự đồng ý của khách', CreateDraftTransactions:'Tạo giao dịch nháp hỗ trợ',
  EmergencyLock:'Khóa tài khoản khẩn cấp', ProposeApprovals:'Tạo đề xuất', ManageTickets:'Điều phối ca hỗ trợ', DecideApprovals:'Duyệt đề xuất',
  ViewDashboard:'Xem tổng quan vận hành', ManageCannedReplies:'Quản lý câu trả lời mẫu', ViewOpsAudit:'Xem nhật ký vận hành', ViewAiStats:'Xem thống kê AI',
  ManageSystem:'Quản trị hệ thống và xuất bản pháp lý (Quản trị viên)', ViewMonitoring:'Xem giám sát và độ chính xác dự báo', ManageIncidents:'Xử lý sự cố',
  ModerateCommunity:'Kiểm duyệt ảnh, báo cáo và nội dung cộng đồng', MuteCommunityAuthors:'Tạm cấm tác giả theo nội dung',
  ManageSubscriptionPlans:'Quản lý gói và xem đơn đăng ký', ManageLegalDocuments:'Soạn nháp và xem lịch sử pháp lý',
  ViewProductKpi:'Xem KPI sản phẩm', MaintainCatalog:'Duy trì danh mục, thương hiệu và từ khóa phân loại', DraftForecastConfig:'Soạn bản nháp tham số dự báo', ApproveForecastConfig:'Duyệt hoặc từ chối tham số dự báo',
  ManageAgentContent:'Xem và soạn nháp kho tri thức, giả định kinh tế', ApproveAgentContent:'Duyệt và gỡ kho tri thức, giả định kinh tế',
  HandleDataRequests:'Xử lý yêu cầu dữ liệu cá nhân', ViewDataRequestCompliance:'Phân công yêu cầu dữ liệu cá nhân và nhận cảnh báo hạn',
};
/** Khớp policy AdminOnly của backend (mọi endpoint /admin/* trừ nội dung agent). */
export const isAdminRole = (role: string) => role === 'Admin';
/** Khớp policy ManagerOrAbove của backend: duyệt tri thức, giả định, quản lý gói đăng ký. */
export const isManagerOrAbove = (role: string) => role === 'Admin' || role === 'OpsManager';
export function hasAny(caps: string[], required: string | string[]): boolean { return (Array.isArray(required) ? required : [required]).some(c => caps.includes(c)); }
export function homeFor(role: string, caps: string[]): string {
  if (role === 'Admin') return '/';
  const pages = [['ViewDashboard','/ops/dashboard'],['HandleTickets','/ops/tickets'],['HandleDataRequests','/ops/data-requests'],['ModerateCommunity','/ops/community'],['ManageLegalDocuments','/ops/legal'],['ManageAgentContent','/ops/knowledge'],['ManageSubscriptionPlans','/ops/subscriptions'],['ViewMonitoring','/ops/monitoring'],['MaintainCatalog','/ops/catalog'],['DraftForecastConfig','/ops/forecast-config'],['ViewProductKpi','/ops/kpi']];
  return pages.find(([cap]) => caps.includes(cap))?.[1] || '/profile';
}
