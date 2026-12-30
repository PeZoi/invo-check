export type TicketCategory =
  | 'support'
  | 'payment'
  | 'complaint'
  | 'privacy'
  | 'security';

export type PrivacyAction =
  | 'access'
  | 'edit'
  | 'export'
  | 'delete'
  | 'withdraw';

export type TicketStatus =
  | 'new'
  | 'received'
  | 'processing'
  | 'answered'
  | 'closed';

export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  support: 'Hỗ trợ sử dụng',
  payment: 'Thanh toán & Gói Pro',
  complaint: 'Khiếu nại',
  privacy: 'Dữ liệu cá nhân',
  security: 'Bảo mật',
};

export const PRIVACY_ACTION_LABELS: Record<PrivacyAction, string> = {
  access: 'Xem dữ liệu cá nhân (hạn 10 ngày)',
  edit: 'Sửa dữ liệu cá nhân (hạn 10 ngày)',
  export: 'Cung cấp / xuất dữ liệu (hạn 10 ngày)',
  withdraw: 'Rút đồng ý / hạn chế / phản đối (hạn 15 ngày)',
  delete: 'Xoá dữ liệu cá nhân (hạn 20 ngày)',
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'Mới',
  received: 'Đã tiếp nhận',
  processing: 'Đang xử lý',
  answered: 'Đã trả lời',
  closed: 'Đóng',
};

/**
 * Tính hạn xử lý (due_at) theo đúng bảng mục 20.
 */
export function computeTicketDueAt(
  category: TicketCategory,
  privacyAction?: PrivacyAction | null,
  fromDate = new Date()
): string {
  let days = 3;
  if (category === 'privacy') {
    if (privacyAction === 'delete') days = 20;
    else if (privacyAction === 'withdraw') days = 15;
    else days = 10;
  } else if (category === 'complaint') {
    days = 7;
  } else if (category === 'payment' || category === 'security') {
    days = 2;
  }
  return new Date(fromDate.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function getTicketSlaState(
  dueAt: string | null,
  status: TicketStatus
): 'normal' | 'soon' | 'overdue' {
  if (!dueAt || status === 'closed') return 'normal';
  const diffMs = new Date(dueAt).getTime() - Date.now();
  if (diffMs < 0) return 'overdue';
  if (diffMs <= 24 * 60 * 60 * 1000) return 'soon';
  return 'normal';
}
