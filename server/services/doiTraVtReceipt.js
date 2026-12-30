const sql = require('mssql');
const fail = (message, number = 52425) => { throw Object.assign(new Error(message), { number }); };
const request = (executor) => new sql.Request(executor);

const warehouseType = async (executor, warehouseId) => {
    const result = await request(executor).input('Id', sql.SmallInt, warehouseId).query(`
        SELECT UPPER(LTRIM(RTRIM(LoaiKho))) LoaiKho FROM TAG_QTKD.dbo.DM_Kho
        WHERE ID_Kho=@Id AND SuDung=1 AND TonTai=1;`);
    const type = result.recordset?.[0]?.LoaiKho;
    if (!['VT', 'BTP'].includes(type)) fail('Chỉ hỗ trợ kho loại VT hoặc BTP. Kho khác không được tạo phiếu nhập đổi phôi lỗi.');
    return type;
};
const erpAccount = async (executor, userId) => {
    const result = await request(executor).input('Id', sql.Int, userId).query(`
        SELECT e.ID_TaiKhoanDangNhap Id FROM dbo.USERS u JOIN TAG_System.dbo.TaiKhoanDangNhap e
        ON LOWER(LTRIM(RTRIM(u.Username))) COLLATE DATABASE_DEFAULT=LOWER(LTRIM(RTRIM(e.TenDangNhap))) COLLATE DATABASE_DEFAULT
        WHERE u.Id=@Id;`);
    if (result.recordset?.length !== 1) fail('Tài khoản chưa được ánh xạ duy nhất với ERP.', 52430);
    return result.recordset[0].Id;
};

const createVtReceipt = async (executor, { phieuId, userId, soPhieu, warehouseId, processId, phoiItems, quantity }) => {
    if (await warehouseType(executor, warehouseId) !== 'VT') fail('Kho nhập VT không hợp lệ.');
    const actor = await erpAccount(executor, userId);
    const context = await request(executor).input('Id', sql.Int, phieuId)
        .input('Phoi', sql.NVarChar(sql.MAX), JSON.stringify(phoiItems.map((item) => item.phoiId))).query(`
        SELECT u.ID_DonVi UnitId,b.ID_BoPhan DepartmentId,b.Ten_BoPhan DepartmentName,
            h.ID_DonHang OrderId,h.ID_KhachHang CustomerId
        FROM dbo.DOI_TRA_PHOI_LOI_PLAN s
        JOIN TAG_QLSX.dbo.KeHoachSanXuat p ON p.ID_KeHoachSanXuat=TRY_CONVERT(INT,s.PlanID) AND p.TonTai=1
        JOIN TAG_QLSX.dbo.LenhSanXuat o ON o.ID_LenhSanXuat=p.ID_LenhSanXuat AND o.TonTai=1
        LEFT JOIN TAG_QTKD.dbo.DonHang h ON h.ID_DonHang=o.ID_DonHang AND h.TonTai=1
        LEFT JOIN TAG_System.dbo.DM_DonVi u ON u.ID_DonVi=o.ID_DonVi AND u.SuDung=1 AND u.TonTai=1
        LEFT JOIN TAG_System.dbo.DM_BoPhan b ON b.ID_BoPhan=p.ID_BoPhan AND b.ID_DonVi=o.ID_DonVi AND b.TonTai=1 AND b.SuDung=1
        WHERE s.PhieuId=@Id;
        SELECT f.Id,f.SourceVatTuId,f.SoLuongPhoiLoi,m.Ma_VatTu,m.ID_DonViTinh,
            (SELECT MAX(t.ID_DonViTinh_QuyDoi) FROM TAG_QTKD.dbo.TheKhoVT t
             JOIN TAG_QTKD.dbo.PhieuNhapVT r ON r.ID_PhieuNhapVT=t.ID_PhieuNhapVT
             WHERE t.ID_VatTu=m.ID_VatTu AND r.TonTai=1) HistoricalUom
        FROM dbo.DOI_TRA_PHOI_LOI_PHOI f
        JOIN OPENJSON(@Phoi) WITH(Id INT '$') selected ON selected.Id=f.Id
        LEFT JOIN TAG_QTKD.dbo.DM_VatTu m ON m.ID_VatTu=f.SourceVatTuId AND m.TonTai=1
        LEFT JOIN TAG_QTKD.dbo.DM_DonViTinh u ON u.ID_DonViTinh=m.ID_DonViTinh AND u.SuDung=1 AND u.TonTai=1
        WHERE f.PhieuId=@Id AND u.ID_DonViTinh IS NOT NULL;`);
    if (context.recordsets[0]?.length !== 1) fail('Không xác định được duy nhất kế hoạch sản xuất còn hiệu lực.');
    const plan = context.recordsets[0][0];
    if (!plan.UnitId) fail('Kế hoạch đã chọn chưa có đơn vị sản xuất còn hiệu lực trong ERP.');
    // ERP identifies outsourced production (SXBT) by production unit 32.
    const isSubcontract = plan.UnitId === 32;
    if (isSubcontract && (!plan.OrderId || !plan.CustomerId || !plan.DepartmentId))
        fail('Kế hoạch gia công thiếu đơn hàng, khách hàng hoặc bộ phận còn hiệu lực.');
    const note = plan.DepartmentName
        ? `Đổi phôi lỗi ${soPhieu}; Bộ phận theo kế hoạch: ${plan.DepartmentId} - ${plan.DepartmentName}`
        : `Đổi phôi lỗi ${soPhieu}`;
    const rows = context.recordsets[1] || [];
    if (!rows.length || rows.length !== phoiItems.length || rows.some((r) => !r.SourceVatTuId || !(Number(r.SoLuongPhoiLoi) > 0)))
        fail('Nhập kho VT yêu cầu từng phôi có mã vật tư ERP, đơn vị tính và số lượng lỗi hợp lệ.');
    if (rows.some((r) => r.HistoricalUom && r.HistoricalUom !== r.ID_DonViTinh))
        fail('Đơn vị quy đổi lịch sử khác đơn vị của phôi. Cần cấu hình quy đổi trước khi nhập VT.');
    if (new Set(rows.map((row) => row.ID_DonViTinh)).size !== 1) fail('Các phôi khác đơn vị tính phải tách thành phiếu nhập VT riêng.');
    const total = rows.reduce((sum, row) => sum + Number(row.SoLuongPhoiLoi), 0);
    if (Math.abs(total - quantity) > 0.001) fail('Số lượng nhập VT phải bằng tổng số phôi lỗi đã chọn; không dùng số mét cấp bù.');
    const orderMaterials = new Map();
    if (isSubcontract) {
        const matches = await request(executor).input('Order', sql.Int, plan.OrderId)
            .input('Materials', sql.NVarChar(sql.MAX), JSON.stringify([...new Set(rows.map((row) => row.SourceVatTuId))]))
            .query(`
                SELECT m.ID_VatTu MaterialId,MIN(m.ID_DonHang_VatTu) OrderMaterialId
                FROM TAG_QTKD.dbo.DonHang_VatTu m
                JOIN OPENJSON(@Materials) WITH(Id INT '$') selected ON selected.Id=m.ID_VatTu
                WHERE m.ID_DonHang=@Order AND m.TonTai=1
                GROUP BY m.ID_VatTu HAVING COUNT(*)=1;`);
        for (const row of matches.recordset) orderMaterials.set(row.MaterialId, row.OrderMaterialId);
        const missing = rows.find((row) => !orderMaterials.has(row.SourceVatTuId));
        if (missing) fail(`Không xác định được duy nhất vật tư ${missing.Ma_VatTu} trên đơn hàng của kế hoạch gia công.`);
    }
    const inserted = await request(executor).input('Warehouse', sql.SmallInt, warehouseId)
        .input('Form', sql.TinyInt, isSubcontract ? 4 : 8)
        .input('InspectionId', sql.Int, isSubcontract ? null : 0)
        .input('Customer', sql.Int, isSubcontract ? plan.CustomerId : null)
        .input('ProductionUnit', sql.SmallInt, isSubcontract ? plan.UnitId : null)
        .input('Department', sql.SmallInt, isSubcontract ? plan.DepartmentId : null)
        .input('DispatchUnit', sql.SmallInt, isSubcontract ? null : plan.UnitId)
        .input('LuongQT', sql.TinyInt, isSubcontract ? 2 : null)
        .input('Status', sql.TinyInt, isSubcontract ? 1 : 0)
        .input('Actor', sql.SmallInt, actor)
        .input('Note', sql.NVarChar(255), note)
        .query(`
        DECLARE @Lock INT,@ReceiptId INT,@Now DATETIME=GETDATE();
        EXEC @Lock=sys.sp_getapplock @Resource=N'TAG_QTKD_PHIEUNHAPVT_NUMBER',@LockMode=N'Exclusive',@LockOwner=N'Transaction',@LockTimeout=10000;
        IF @Lock<0 THROW 52417,N'Không thể cấp số phiếu nhập VT.',1;
        -- The ERP insert procedure allocates its own number. Lock its source range too.
        DECLARE @NumberCount INT=(SELECT COUNT(*) FROM TAG_QTKD.dbo.PhieuNhapVT WITH(UPDLOCK,HOLDLOCK)
            WHERE So_PhieuNhapVT LIKE N'PNVT-'+CONVERT(CHAR(7),GETDATE(),120)+N'-%');
        EXEC TAG_QTKD.dbo.pr_PhieuNhapVT_Insert
         @ID_HinhThucNhapVT=@Form,@ID_LoaiNhapVT=@Form,@So_PhieuNhapVT=N'',@Ngay_NhapVT=@Now,
         @ID_GiamDinhVT=@InspectionId,@ID_PhieuXuatVT=NULL,@ID_KiemKeVT=NULL,@ID_PhieuXuatTP=NULL,
         @ID_KhoNhap=@Warehouse,@ID_KhoXuat=NULL,@ID_KhachHang=@Customer,@ID_DonVi=@ProductionUnit,@ID_BoPhan=@Department,
         @ID_DonVi_Xuat=@DispatchUnit,@ID_NhaCungCap=NULL,@ID_DoiTuongVT=NULL,@LuongQT=@LuongQT,
         @NguoiGiaoHang=NULL,@GhiChu=@Note,@TaiKhoan_Lap=@Actor,@Ngay_Lap=@Now,
         @TaiKhoan_SuaCuoi=@Actor,@Ngay_SuaCuoi=@Now,@TaiKhoan_PheDuyet1=NULL,@Ngay_PheDuyet1=NULL,
         @TaiKhoan_PheDuyet2=NULL,@Ngay_PheDuyet2=NULL,@TaiKhoan_DuyetKy=NULL,@Ngay_DuyetKy=NULL,
         @TrangThai=@Status,@TonTai=1,@ID_PhieuNhapVT=@ReceiptId OUTPUT;
        SELECT ID_PhieuNhapVT Id,So_PhieuNhapVT Number FROM TAG_QTKD.dbo.PhieuNhapVT WHERE ID_PhieuNhapVT=@ReceiptId;`);
    const receipt = inserted.recordset?.[0];
    if (!receipt) fail('ERP không trả về phiếu nhập VT.', 52418);
    const grouped = new Map();
    for (const row of rows) {
        const prior = grouped.get(row.SourceVatTuId);
        if (prior) prior.Quantity += Number(row.SoLuongPhoiLoi);
        else grouped.set(row.SourceVatTuId, { ...row, Quantity: Number(row.SoLuongPhoiLoi) });
    }
    for (const row of grouped.values()) {
        await request(executor).input('Receipt', sql.Int, receipt.Id).input('Material', sql.Int, row.SourceVatTuId)
            .input('OrderMaterial', sql.Int, orderMaterials.get(row.SourceVatTuId) || 0)
            .input('Uom', sql.SmallInt, row.ID_DonViTinh).input('Qty', sql.Decimal(18, 2), row.Quantity).query(`
            EXEC TAG_QTKD.dbo.pr_PhieuNhapVT_ChiTiet_Insert @ID_PhieuNhapVT=@Receipt,@ID_DonHang_VatTu=@OrderMaterial,
             @ID_VatTu=@Material,@ID_ChungTuNhap_ChiTiet=0,@ID_NhaCungCap=NULL,@ID_DonViTinh=@Uom,
             @ID_DonViTinh_QuyDoi=@Uom,@GiaTri_QuyDoi=1,@SoLuong_NhapKho=@Qty,@SoLuong_NhapKho_QuyDoi=@Qty,
             @DonGia_QuyDoi=NULL,@ThanhTien=NULL;`);
    }
    await request(executor).input('Phieu', sql.Int, phieuId).input('Receipt', sql.Int, receipt.Id)
        .input('Number', sql.NVarChar(50), receipt.Number).input('Warehouse', sql.SmallInt, warehouseId)
        .input('Process', sql.TinyInt, processId).input('Qty', sql.Decimal(18, 2), total).input('User', sql.Int, userId)
        .input('Phoi', sql.NVarChar(sql.MAX), JSON.stringify(phoiItems)).query(`
        INSERT dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP(PhieuId,ReceiptType,SourcePhieuNhapVtId,
            SoPhieuNhapBtp,SoLuongBtpLoi,SourceKhoNhapId,SourceQuyTrinhSanXuatId,TrangThai,CreatedBy)
        VALUES(@Phieu,'VT',@Receipt,@Number,@Qty,@Warehouse,@Process,N'ACTIVE',@User);
        DECLARE @Link INT=SCOPE_IDENTITY();
        INSERT dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP_PHOI(ReceiptLinkId,PhoiId,SuggestedProcessId,SelectedProcessId)
        SELECT @Link,j.Id,j.ProcessId,@Process FROM OPENJSON(@Phoi) WITH(Id INT '$.phoiId',ProcessId TINYINT '$.suggestedProcessId') j;
        UPDATE dbo.DOI_TRA_PHOI_LOI SET SoLuongBtpLoi=CASE WHEN SoLuongBtpLoi IS NULL OR SoLuongBtpLoi<@Qty THEN @Qty ELSE SoLuongBtpLoi END WHERE Id=@Phieu;`);
    return receipt;
};

// VT approval and inventory posting remain in ERP. The application only creates
// drafts, reads ERP status, and cancels unused drafts when the workflow requires it.
const actOnVtReceipts = async (executor, { phieuId, userId, reason }, action) => {
    const actor = await erpAccount(executor, userId);
    const result = await request(executor).input('Id', sql.Int, phieuId).query(`
        SELECT r.*,l.Id LinkId FROM dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP l WITH(UPDLOCK,HOLDLOCK)
        JOIN TAG_QTKD.dbo.PhieuNhapVT r WITH(UPDLOCK,HOLDLOCK) ON r.ID_PhieuNhapVT=l.SourcePhieuNhapVtId
        WHERE l.PhieuId=@Id AND l.TrangThai=N'ACTIVE' AND l.ReceiptType='VT';`);
    for (const row of result.recordset || []) {
        if (!row.TonTai || ![0, 1, 4, 5].includes(Number(row.TrangThai))) fail('Phiếu nhập VT đã hủy hoặc trạng thái ERP không hợp lệ.');
        if (action === 'CANCEL' || action === 'RETURN') {
            if (Number(row.TrangThai) === 5 || (action === 'RETURN' && (![0, 1].includes(Number(row.TrangThai)) || row.TaiKhoan_PheDuyet1 || row.TaiKhoan_PheDuyet2))) fail('Phiếu VT đã xử lý, không thể hủy hoặc trả lại KCS.');
            await request(executor).input('Receipt', sql.Int, row.ID_PhieuNhapVT).input('Link', sql.Int, row.LinkId)
                .input('Actor', sql.SmallInt, actor).input('User', sql.Int, userId).input('Reason', sql.NVarChar(1000), reason || 'KCS trả lại').query(`
                IF EXISTS(SELECT 1 FROM TAG_QTKD.dbo.TheKhoVT WHERE ID_PhieuNhapVT=@Receipt AND TonTai=1)
                 THROW 52435,N'Phiếu VT đã có thẻ kho, không thể hủy.',1;
                UPDATE TAG_QTKD.dbo.PhieuNhapVT SET TonTai=0,TaiKhoan_SuaCuoi=@Actor,Ngay_SuaCuoi=GETDATE() WHERE ID_PhieuNhapVT=@Receipt;
                UPDATE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP SET TrangThai=N'CANCELLED',CancelledBy=@User,CancelledAt=SYSDATETIME(),CancelReason=@Reason WHERE Id=@Link;`);
            continue;
        }
        fail('Phiếu nhập VT được xác nhận và ghi thẻ kho trên ERP.');
    }
};
module.exports = { warehouseType, erpAccount, createVtReceipt, actOnVtReceipts };
