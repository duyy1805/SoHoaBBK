const test = require('node:test');
const assert = require('node:assert/strict');
const {
    canB7Work, statusAfterB7Confirm, statusAfterKphCompletion
} = require('../utils/doiTraParallelWorkflow');
const { buildIssueNote } = require('../services/doiTraSupplementIssue');

test('B7 hoàn tất trước không làm thay đổi trạng thái KPH', () => {
    assert.equal(statusAfterB7Confirm('CHO_Y_KIEN_KPH'), 'CHO_Y_KIEN_KPH');
    assert.equal(statusAfterKphCompletion('DA_XAC_NHAN'), 'HOAN_TAT');
});

test('KPH hoàn tất trước phải chờ B7', () => {
    assert.equal(statusAfterKphCompletion('DANG_NHAP'), 'KPH_HOAN_TAT_CHO_B7');
    assert.equal(statusAfterB7Confirm('KPH_HOAN_TAT_CHO_B7'), 'HOAN_TAT');
});

test('B7 chỉ làm việc sau khi workflow sẵn sàng và trước khi đã tạo LXVT', () => {
    assert.equal(canB7Work({ status: 'CHO_CAC_KE_HOACH_KCS', workflowReadyAt: new Date(), dinhMucStatus: 'CHUA_NHAP' }), true);
    assert.equal(canB7Work({ status: 'CHO_THIET_LAP_KPH', workflowReadyAt: new Date(), dinhMucStatus: 'CHUA_NHAP' }), true);
    assert.equal(canB7Work({ status: 'CHO_Y_KIEN_KPH', workflowReadyAt: null, dinhMucStatus: 'CHUA_NHAP' }), false);
    assert.equal(canB7Work({ status: 'CHO_THEO_DOI', workflowReadyAt: new Date(), dinhMucStatus: 'DA_XAC_NHAN' }), false);
    assert.equal(canB7Work({ status: 'CHO_THEO_DOI', workflowReadyAt: new Date(), dinhMucStatus: 'DANG_NHAP', hasActiveIssue: true }), false);
});

test('ghi chú LXVT dùng kế hoạch nguồn của phiếu đổi trả', () => {
    assert.equal(buildIssueNote('DTP-261202-001', {
        SourcePlanNo: 'KH-MAY-01',
        SourcePlanId: 123,
        SourceOrderCode: 'DH-456',
        SourceOperationCode: 'M',
        SourceProductCode: 'ITEM-789'
    }), 'Đổi trả DTP-261202-001; KH nguồn KH-MAY-01; ĐH DH-456; CĐ M; SP ITEM-789');
});

test('ghi chú LXVT dùng ID kế hoạch khi không có số kế hoạch và giới hạn 255 ký tự', () => {
    const note = buildIssueNote('DTP-1', {
        SourcePlanId: 123,
        SourceOrderCode: 'D'.repeat(300),
        SourceOperationCode: 'C'
    });
    assert.match(note, /^Đổi trả DTP-1; KH nguồn 123; ĐH /);
    assert.equal(note.length, 255);
});
