import { useState } from 'react';
import { api } from '../shared/api';
import { EditDialog, type Field, type Row } from './modules/ModuleParts';
import { EmptyState } from './Shared';

export type FormatField = { id: string; field_key: string; maps_to: string | null; data_type: string; is_required: boolean; source_kind: string; source_ref: string; normalizer: string | null; is_sensitive: boolean };
type Format = { id: string; status: string; priority: number; notes: string | null; fields: FormatField[] };

// Giá trị hợp lệ lấy theo db/models/provider_format.py của ai-service.
const MAPS: [string, string][] = [['amount_cents', 'Số tiền'], ['transaction_type', 'Chiều tiền'], ['merchant_name', 'Đối tác / nơi mua'], ['description', 'Nội dung'], ['transacted_at', 'Thời điểm giao dịch'], ['balance_after_cents', 'Số dư sau giao dịch']];
const TYPES: [string, string][] = [['text', 'Chữ'], ['amount', 'Số tiền'], ['datetime', 'Ngày giờ']];
const SOURCES: [string, string][] = [['regex_group', 'Nhóm có tên trong biểu thức'], ['literal', 'Giá trị cố định']];
const NORMALIZERS: [string, string][] = [['vnd_amount', 'Chuẩn hóa số tiền VND'], ['clean_text', 'Làm sạch chữ']];
const text = (options: [string, string][], key: string) => options.find(([k]) => k === key)?.[1] ?? key;

const fieldForm = (editing: boolean): Field[] => [
  { key: 'field_key', label: 'Mã trường', required: !editing, disabled: editing, pattern: '[a-z][a-z0-9_]{0,63}', maxLength: 64, hint: 'Chữ thường, số và gạch dưới. Không đổi được sau khi tạo.' },
  { key: 'maps_to', label: 'Điền vào thông tin giao dịch', type: 'select', options: MAPS, hint: 'Không chọn = trường phụ, chỉ lưu vào nhật ký phân tích.' },
  { key: 'data_type', label: 'Kiểu dữ liệu', type: 'select', options: TYPES, required: true },
  { key: 'source_kind', label: 'Lấy từ', type: 'select', options: SOURCES, required: true },
  { key: 'source_ref', label: 'Tên nhóm hoặc giá trị cố định', required: true, maxLength: 500 },
  { key: 'normalizer', label: 'Cách chuẩn hóa', type: 'select', options: NORMALIZERS },
  { key: 'is_required', label: 'Bắt buộc phải đọc được', type: 'checkbox' },
  { key: 'is_sensitive', label: 'Nhạy cảm', type: 'checkbox' },
];

/** Thông tin bản định dạng và các trường cần đọc. Backend chỉ cho sửa bản nháp. */
export function FormatFields({ format, onChanged, onDelete }: { format: Format; onChanged: () => Promise<void>; onDelete: (title: string, run: () => Promise<void>) => void }) {
  const [editing, setEditing] = useState<Row | null>(null), [info, setInfo] = useState(false);
  const base = `/admin/provider-formats/${format.id}`, draft = format.status === 'draft';

  async function saveField(values: Row) {
    const { id, field_key, ...rest } = values;
    const body = { ...rest, maps_to: rest.maps_to || null, normalizer: rest.normalizer || null };
    if (id) await api.patch(`${base}/fields/${String(id)}`, body);
    else await api.post(`${base}/fields`, { ...body, field_key });
    await onChanged();
  }

  return <>
    <div className="fm-card"><div className="fm-toolbar"><h3>Thông tin bản định dạng</h3>{draft && <button className="btn btn--small" onClick={() => setInfo(true)}>Sửa thông tin</button>}</div>
      <dl className="result-kv"><div><dt>Ưu tiên</dt><dd>{format.priority}</dd></div><div><dt>Ghi chú</dt><dd>{format.notes || '—'}</dd></div></dl></div>
    <div className="fm-card"><div className="fm-toolbar"><h3>Trường cần đọc ({format.fields.length})</h3>{draft && <button className="btn btn--small" onClick={() => setEditing({ field_key: '', maps_to: '', data_type: 'text', source_kind: 'regex_group', source_ref: '', normalizer: '', is_required: false, is_sensitive: false })}>Thêm trường</button>}</div>
      {format.fields.length ? format.fields.map(f => <div className="fm-list-row" key={f.id}>
        <span><strong>{f.maps_to ? text(MAPS, f.maps_to) : 'Trường phụ'}</strong> <small>{f.field_key} · {text(TYPES, f.data_type)}{f.is_required ? ' · bắt buộc' : ''}{f.is_sensitive ? ' · nhạy cảm' : ''}</small><br /><small>{text(SOURCES, f.source_kind)}: <code>{f.source_ref}</code>{f.normalizer ? ` · ${text(NORMALIZERS, f.normalizer)}` : ''}</small></span>
        {draft && <span className="fm-actions"><button className="btn btn--small" onClick={() => setEditing({ ...f, maps_to: f.maps_to ?? '', normalizer: f.normalizer ?? '' })}>Sửa</button><button className="btn btn--small" onClick={() => onDelete(`Xóa trường ${f.field_key}`, async () => { await api.delete(`${base}/fields/${f.id}`); })}>Xóa</button></span>}
      </div>) : <EmptyState message="Chưa khai báo trường riêng." />}</div>
    {editing && <EditDialog title={editing.id ? 'Sửa trường' : 'Thêm trường'} fields={fieldForm(Boolean(editing.id))} initial={editing} onClose={() => setEditing(null)} onSave={saveField}
      validate={d => d.is_sensitive && !d.maps_to ? 'Trường phụ không được đánh dấu nhạy cảm.' : ''} />}
    {info && <EditDialog title="Sửa thông tin bản định dạng" initial={{ priority: format.priority, notes: format.notes ?? '' }} onClose={() => setInfo(false)}
      fields={[{ key: 'priority', label: 'Ưu tiên', type: 'number', required: true, min: 0, max: 100000 }, { key: 'notes', label: 'Ghi chú', type: 'textarea', maxLength: 1000 }]}
      onSave={async d => { await api.patch(base, { priority: d.priority, notes: d.notes || null }); await onChanged(); }} />}
  </>;
}
