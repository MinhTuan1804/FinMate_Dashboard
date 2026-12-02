// node --experimental-strip-types --test scripts/test-data-requests.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { availableActions } from '../src/app/ops/dataRequestRules.ts';

const me = { id: 'me', capabilities: ['HandleDataRequests'] };
const base = { status: 'open', type: 'other', source: 'staff', assignee: { userId: 'me' }, ackDueAt: '2030-01-02T00:00:00Z', acknowledgedAt: null };
const on = actions => Object.keys(actions).filter(key => actions[key]);

test('người phụ trách, yêu cầu nhập tay chưa tiếp nhận', () => {
  assert.deepEqual(on(availableActions(base, me)), ['acknowledge', 'changeType', 'complete', 'reject']);
});
test('chưa ai nhận thì chỉ nhận xử lý; phân công cần quyền theo dõi hạn', () => {
  assert.deepEqual(on(availableActions({ ...base, assignee: null }, me)), ['claim']);
  assert.deepEqual(on(availableActions({ ...base, assignee: null }, { ...me, capabilities: ['ViewDataRequestCompliance'] })), ['claim', 'assign']);
});
test('người khác phụ trách thì không có nút nào', () => {
  assert.deepEqual(on(availableActions({ ...base, assignee: { userId: 'x' } }, me)), []);
});
test('xoá và lấy dữ liệu tự đóng; yêu cầu từ app không đổi loại, không có mốc tiếp nhận', () => {
  assert.deepEqual(on(availableActions({ ...base, type: 'erasure', source: 'app_deletion', ackDueAt: null, acknowledgedAt: '2030-01-01T00:00:00Z' }, me)), ['reject']);
});
test('đã đóng thì không thao tác được', () => {
  assert.deepEqual(on(availableActions({ ...base, status: 'completed' }, { ...me, capabilities: ['ViewDataRequestCompliance'] })), []);
});
