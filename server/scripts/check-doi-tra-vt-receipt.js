// Integration verification against SQL Server; every write is rolled back.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const sql = require('mssql');
const { poolPromise } = require('../db');
const { warehouseType } = require('../services/doiTraVtReceipt');
const { createDoiTraDefectReceipts, cancelDefectReceiptByWarehouse, confirmDefectReceiptByWarehouse, recordDefectReceiptStockCard } = require('../services/doiTraDefectReceipt');
(async () => {
    const pool = await poolPromise;
    const transaction = new sql.Transaction(pool);
    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        assert.equal(await warehouseType(transaction, 3), 'VT');
        assert.equal(await warehouseType(transaction, 4), 'BTP');
        await assert.rejects(warehouseType(transaction, 6), /Chỉ hỗ trợ/);
        await assert.rejects(warehouseType(transaction, 2), /Chỉ hỗ trợ/);
        assert.equal((await new sql.Request(transaction).query(`
            SELECT DB_NAME() AS DbName;`)).recordset[0].DbName, 'TAG_Duy');
        const fixture = await new sql.Request(transaction).query(`
            SELECT p.Id,p.SoPhieu,f.Id AS PhoiId
            FROM dbo.DOI_TRA_PHOI_LOI p JOIN dbo.DOI_TRA_PHOI_LOI_PHOI f ON f.PhieuId=p.Id
            WHERE p.SoPhieu=N'DTP-261230-004' AND f.MaVatTu=N'BĐ01033';`);
        assert.equal(fixture.recordset.length, 1);
        const { Id: phieuId, SoPhieu: soPhieu, PhoiId: phoiId } = fixture.recordset[0];
        // Isolate the fixture link in this rollback transaction without touching its ERP receipt.
        await new sql.Request(transaction).input('Id', sql.Int, phieuId).query(`
            UPDATE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP SET TrangThai=N'CANCELLED'
            WHERE PhieuId=@Id AND TrangThai=N'ACTIVE';`);
        const args = { phieuId, userId: 1, soPhieu, receipts: [{ warehouseId: 3, processId: null, quantity: 10000, phoiItems: [{ phoiId, suggestedProcessId: 5 }] }] };
        const result = await createDoiTraDefectReceipts(transaction, args);
        const receipt = result.receipts.find((r) => r.ReceiptType === 'VT');
        assert.ok(receipt);
        assert.equal(Number(receipt.SoLuongBtpLoi), 10000);
        const draft = await new sql.Request(transaction).input('Id', sql.Int, receipt.SourcePhieuNhapVtId).query(`
            SELECT r.ID_HinhThucNhapVT,r.ID_LoaiNhapVT,r.ID_DonVi_Xuat,r.ID_DonVi,r.ID_BoPhan,
                r.ID_KhachHang,r.LuongQT,r.TrangThai,d.ID_DonHang_VatTu,r.GhiChu
            FROM TAG_QTKD.dbo.PhieuNhapVT r JOIN TAG_QTKD.dbo.PhieuNhapVT_ChiTiet d ON d.ID_PhieuNhapVT=r.ID_PhieuNhapVT
            WHERE r.ID_PhieuNhapVT=@Id;`);
        const { GhiChu, ...header } = draft.recordset[0];
        assert.deepEqual(header, {
            ID_HinhThucNhapVT: 4, ID_LoaiNhapVT: 4, ID_DonVi_Xuat: null, ID_DonVi: 32,
            ID_BoPhan: 1195, ID_KhachHang: 29, LuongQT: 2, TrangThai: 1, ID_DonHang_VatTu: 254520
        });
        assert.match(GhiChu, /1195 - CÔNG TY TNHH HOA SEN THÀNH LỘC/);
        assert.equal((await createDoiTraDefectReceipts(transaction, args)).idempotent, true);
        await assert.rejects(recordDefectReceiptStockCard(transaction, args), /trên ERP/);
        await assert.rejects(confirmDefectReceiptByWarehouse(transaction, args), /trên ERP/);
        // Simulate ERP posting in the rollback transaction; app only observes it.
        await new sql.Request(transaction).input('Id', sql.Int, receipt.SourcePhieuNhapVtId).query(`
            UPDATE TAG_QTKD.dbo.PhieuNhapVT SET TrangThai=5,TaiKhoan_PheDuyet1=1,Ngay_PheDuyet1=GETDATE(),
                TaiKhoan_PheDuyet2=1,Ngay_PheDuyet2=GETDATE() WHERE ID_PhieuNhapVT=@Id;
            EXEC TAG_QTKD.dbo.pr_PhieuNhapVT_GhiTheKho_NhapDauKy @ID_PhieuNhapVT=@Id;`);
        const refreshed = await createDoiTraDefectReceipts(transaction, args);
        assert.equal(refreshed.receipts[0].ErpTrangThai, 5);
        assert.ok(refreshed.receipts[0].StockCardRecordedAt);
        const report = await new sql.Request(transaction).input('Keyword', sql.NVarChar(200), receipt.SoPhieuNhapBtp).execute('sp_DTPL_BaoCaoNhapXuatLoi');
        assert.ok(JSON.stringify(report.recordsets).includes(receipt.SoPhieuNhapBtp));
        const stock = await new sql.Request(transaction).input('Id', sql.Int, receipt.SourcePhieuNhapVtId).query(`
            SELECT COUNT(*) CountRows,SUM(SoLuong_BanDau) Qty FROM TAG_QTKD.dbo.TheKhoVT WHERE ID_PhieuNhapVT=@Id AND TonTai=1;
            SELECT TrangThai,ID_DonVi_Xuat FROM TAG_QTKD.dbo.PhieuNhapVT WHERE ID_PhieuNhapVT=@Id;`);
        assert.equal(stock.recordsets[0][0].CountRows, 1);
        assert.equal(Number(stock.recordsets[0][0].Qty), 10000);
        assert.equal(stock.recordsets[1][0].TrangThai, 5);
        assert.equal(stock.recordsets[1][0].ID_DonVi_Xuat, null);
        await assert.rejects(cancelDefectReceiptByWarehouse(transaction, { ...args, reason: 'Must reject' }), /không thể hủy/);
        console.log('PASS: warehouse routing, reject unsupported/inactive, VT create/idempotency, app approval/posting blocked, ERP stock posting observed, reject cancel after posting. All writes rolled back.');
    } finally {
        try { await transaction.rollback(); } finally { await pool.close(); }
    }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
