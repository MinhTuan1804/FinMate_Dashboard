import { Check, X } from 'lucide-react';

/** Một điều kiện của mật khẩu: nhãn hiển thị + hàm kiểm tra khớp STRONG_PASSWORD (shared/api.ts) từng phần một. */
const RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: 'Ít nhất 8 ký tự', test: (v) => v.length >= 8 },
  { label: 'Có chữ hoa (A-Z)', test: (v) => /[A-Z]/.test(v) },
  { label: 'Có chữ thường (a-z)', test: (v) => /[a-z]/.test(v) },
  { label: 'Có số (0-9)', test: (v) => /\d/.test(v) },
  { label: 'Có ký tự đặc biệt (!@#...)', test: (v) => /[^A-Za-z0-9]/.test(v) },
];

/**
 * Hiện từng điều kiện của mật khẩu kèm dấu đúng/sai, để người dùng biết chính xác đang thiếu gì thay vì
 * chỉ thấy nút "Đổi mật khẩu" không bấm được. `repeat` tùy chọn: có thì thêm dòng "hai ô khớp nhau"
 * (chưa gõ ô nhập lại thì để trung tính, không báo sai ngay).
 */
type ChecklistItem = { label: string; state: 'ok' | 'bad' | 'pending' };

export function PasswordChecklist({ value, repeat }: { value: string; repeat?: string }) {
  const items: ChecklistItem[] = RULES.map((rule) => ({ label: rule.label, state: rule.test(value) ? 'ok' : 'bad' }));
  if (repeat !== undefined) {
    items.push({
      label: 'Hai ô mật khẩu khớp nhau',
      state: repeat === '' ? 'pending' : value === repeat ? 'ok' : 'bad',
    });
  }
  return (
    <ul className="pw-checklist" aria-live="polite">
      {items.map((item) => (
        <li key={item.label} className={item.state}>
          {item.state === 'ok' ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
