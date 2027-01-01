// Authorized maintenance: convert only the incorrect receipt for DTP-261230-004.
// Default dry-run; pass --apply to commit. Audit user 1 denotes maintenance,
// not the original KCS or an ERP warehouse approver. Never approves/posts VT.
require('dotenv').config({ quiet: true });
const sql = require('mssql');
const { poolPromise } = require('../db');
const { cancelDefectReceiptByWarehouse, createDoiTraDefectReceipts } = require('../services/doiTraDefectReceipt');
(async () => {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    let committed = false;
    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        await new sql.Request(transaction).query(`
            IF DB_NAME()<>N'TAG_Duy' THROW 52900,N'Unexpected database',1;
            IF NOT EXISTS(SELECT 1 FROM dbo.DOI_TRA_PHOI_LOI WITH(UPDLOCK,HOLDLOCK)
                WHERE Id=1229 AND SoPhieu=N'DTP-261230-004' AND TrangThai<>N'DA_HUY')
                THROW 52901,N'Unexpected ticket',1;`);
        const existing = await new sql.Request(transaction).query(`
            SELECT l.*,r.TrangThai ErpStatus,r.TonTai
            FROM dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP l WITH(UPDLOCK,HOLDLOCK)
            LEFT JOIN TAG_QTKD.dbo.PhieuNhapBTP r WITH(UPDLOCK,HOLDLOCK) ON r.ID_PhieuNhapBTP=l.SourcePhieuNhapBtpId
            WHERE l.PhieuId=1229 AND l.TrangThai=N'ACTIVE';`);
        if (existing.recordset.length === 1 && existing.recordset[0].ReceiptType === 'VT') {
            console.log(JSON.stringify({ idempotent: true, receipt: existing.recordset[0].SoPhieuNhapBtp }));
            return;
        }
        const old = existing.recordset[0];
        if (existing.recordset.length !== 1 || old.Id !== 1099 || old.SourcePhieuNhapBtpId !== 286191
            || !old.TonTai || ![0, 4].includes(Number(old.ErpStatus))) throw new Error('Old receipt changed; review before conversion.');
        await new sql.Request(transaction).query(`
            IF EXISTS(SELECT 1 FROM TAG_QTKD.dbo.TheKhoKienBTP WITH(UPDLOCK,HOLDLOCK) WHERE ID_PhieuNhapBTP=286191)
              OR EXISTS(SELECT 1 FROM TAG_QTKD.dbo.TheKhoKienBTP_ChiTiet WITH(UPDLOCK,HOLDLOCK) WHERE ID_PhieuNhapBTP=286191)
              OR EXISTS(SELECT 1 FROM TAG_QTKD.dbo.PhieuNhapTH_ChiTiet WHERE ID_PhieuNhapBTP=286191)
                THROW 52902,N'Old receipt already has inventory/aggregate references.',1;
            IF EXISTS(SELECT 1 FROM TAG_QTKD.dbo.PhieuNhapVT r WITH(UPDLOCK,HOLDLOCK)
                JOIN TAG_QTKD.dbo.PhieuNhapVT_ChiTiet d WITH(UPDLOCK,HOLDLOCK) ON d.ID_PhieuNhapVT=r.ID_PhieuNhapVT
                WHERE r.TonTai=1 AND r.ID_KhoNhap=3 AND d.ID_VatTu=4175
                  AND (r.GhiChu LIKE N'%DTP-261230-004%' OR (r.ID_DonVi_Xuat=32 AND d.SoLuong_NhapKho=10000 AND r.Ngay_NhapVT>=CONVERT(DATE,GETDATE()))))
                THROW 52903,N'Possible existing VT replacement; review before creating.',1;`);
        await cancelDefectReceiptByWarehouse(transaction, { phieuId: 1229, userId: 1,
            reason: 'Bảo trì theo yêu cầu: phiếu BTP tạo sai vào kho VT; thay bằng phiếu VT nhập lại từ đơn vị gia công.' });
        const result = await createDoiTraDefectReceipts(transaction, { phieuId: 1229, userId: 1, soPhieu: 'DTP-261230-004',
            receipts: [{ warehouseId: 3, processId: null, quantity: 10000, phoiItems: [{ phoiId: 1718, suggestedProcessId: 5 }] }] });
        const receipt = result.receipts[0];
        await new sql.Request(transaction).input('Number', sql.NVarChar(50), receipt.SoPhieuNhapBtp).query(`
            INSERT dbo.DOI_TRA_PHOI_LOI_HISTORY(PhieuId,ActionCode,FromStatus,ToStatus,ActionBy,GhiChu)
            SELECT Id,N'CONVERT_RECEIPT_TO_VT',TrangThai,TrangThai,1,
                N'Bảo trì tự động theo yêu cầu người dùng: hủy PNBTP-2026-12-5684 (ERP ID 286191); thay bằng '+@Number+
                N'; nhập lại gia công 4/4; kho phụ liệu 3; vật tư đơn hàng 254520; VT 4175/BĐ01033; 10000 cái; đơn vị 32/SXBT, bộ phận 1195/Hoa Sen Thành Lộc.'
            FROM dbo.DOI_TRA_PHOI_LOI WHERE Id=1229;
            UPDATE dbo.DOI_TRA_PHOI_LOI SET UpdatedAt=SYSDATETIME() WHERE Id=1229;`);
        if (process.argv.includes('--apply')) { await transaction.commit(); committed = true; }
        console.log(JSON.stringify({ applied: committed, oldReceipt: 'PNBTP-2026-12-5684', newReceipt: receipt, stockPosted: false }, null, 2));
    } finally {
        if (!committed) await transaction.rollback();
        await pool.close();
    }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
