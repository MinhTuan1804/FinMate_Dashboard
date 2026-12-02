import { useState } from 'react';
import { api, errorText, type Envelope } from '../../shared/api';
import { Details } from './ModuleParts';

type Result = { url: string; created: boolean; source?: { name?: string } | null; warnings?: string[] | null; errorCode?: string | null; errorMessage?: string | null };

/** Dán mỗi dòng một địa chỉ → POST /admin/market-sources/bulk; backend kiểm từng dòng (robots, địa chỉ nội bộ, trùng) và trả kết quả riêng cho từng dòng. */
export function BulkSourcesDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [results, setResults] = useState<Result[] | null>(null);
  const urls = [...new Set(text.split(/\r?\n/).map(line => line.trim()).filter(Boolean))];
  async function submit() {
    setBusy(true); setError('');
    try { setResults((await api.post<Envelope<Result[]>>('/admin/market-sources/bulk', { urls })).data.data); onDone(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  return <Details title="Thêm nhiều nguồn thị trường" onClose={onClose} actions={results ? undefined : <button className="btn btn--primary" disabled={busy || !urls.length} onClick={() => void submit()}>{busy ? 'Đang kiểm tra…' : `Thêm ${urls.length} nguồn`}</button>}>
    {!results && <label>Mỗi dòng một địa chỉ website hoặc RSS
      <textarea rows={8} value={text} onChange={e => setText(e.target.value)} placeholder="https://example.com/rss" />
    </label>}
    {error && <p className="error-box" role="alert">{error}</p>}
    {results && <table className="fm-table"><thead><tr><th>Địa chỉ</th><th>Kết quả</th></tr></thead><tbody>
      {results.map((r, i) => <tr key={i}><td>{r.url}</td><td>{r.created ? `Đã thêm${r.source?.name ? `: ${r.source.name}` : ''}` : `Không thêm: ${r.errorMessage || r.errorCode || 'lỗi không rõ'}`}{r.warnings?.length ? ` · Lưu ý: ${r.warnings.join('; ')}` : ''}</td></tr>)}
    </tbody></table>}
  </Details>;
}
