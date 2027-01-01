const XLSX = require('xlsx');
const sql = require('mssql');

const clean = (value) => String(value ?? '').trim() || null;
const uniqueText = (values) => [...new Set(values.map(clean).filter(Boolean))].join('; ') || null;
const sum = (values) => values.reduce((total, value) => total + (Number(value) || 0), 0);
const recordNo = (record) => clean(record.SoPhieu) || clean(record.SoBienBan) || `BB#${record.Id}`;
const productionUnit = (record) => clean(record.CustomFields?.TenBoPhan) || clean(record.SourceProductionUnit);
const productName = (record) => clean(record.CustomFields?.TenSanPham) || clean(record.InspectionProductName);
const referenceQty = (rows) => {
    const values = [...new Set(rows.map((row) => Number(row.SoLuongKiem)).filter((value) => Number.isFinite(value) && value > 0))];
    return values.length === 1 ? values[0] : null;
};

const group = (rows, key) => rows.reduce((map, row) => {
    const list = map.get(row[key]) || [];
    list.push(row);
    map.set(row[key], list);
    return map;
}, new Map());

async function loadKphData(pool, fromDate, toDate) {
    const result = await pool.request()
        .input('StartDate', sql.Date, fromDate)
        .input('EndDate', sql.Date, toDate)
        .query(`
        SET NOCOUNT ON;
        DECLARE @EndExclusive date=DATEADD(day,1,@EndDate);
        SELECT bb.Id,bb.SoBienBan,bb.LoaiBienBan,bb.TrangThai,bb.CreatedAt,bb.PhieuKiemId,
          bb.MucDoKhongPhuHop,bb.MoTaChung,bb.KetLuan,ISNULL(bb.MauPhieuVersion,'V00') MauPhieuVersion,
          ISNULL(bb.ReviewRound,1) ReviewRound,pk.SoPhieu,pk.Lot InspectionLot,pk.SoLuong InspectionQuantity,
          pk.SoLuongThucTe,pk.NgayKiem,pk.KetLuan InspectionConclusion,sp.MaSanPham InspectionProductCode,
          sp.TenSanPham InspectionProductName,creator.FullName NguoiLap,creatorDept.MaBoPhan MaBoPhanLap,
          creatorDept.TenBoPhan BoPhanLap,COALESCE(planSourceDept.Ten_BoPhan,receiptSourceDept.Ten_BoPhan) SourceProductionUnit
        FROM dbo.BIEN_BAN_KIEM bb
        LEFT JOIN dbo.PHIEU_KIEM pk ON pk.Id=bb.PhieuKiemId
        LEFT JOIN dbo.DM_SAN_PHAM sp ON sp.Id=pk.SanPhamId
        LEFT JOIN dbo.USERS creator ON creator.Id=bb.NguoiLapId
        LEFT JOIN dbo.DM_BO_PHAN creatorDept ON creatorDept.Id=COALESCE(bb.BoPhanTaoId,creator.BoPhanId)
        LEFT JOIN TAG_QTKD.dbo.PhieuNhapBTP receipt ON receipt.ID_PhieuNhapBTP=COALESCE(pk.SxbtPhieuNhapBtpId,CASE WHEN pk.SxbtKeHoachNhapId IS NULL THEN pk.SourceId END)
        LEFT JOIN TAG_System.dbo.DM_BoPhan receiptSourceDept ON receiptSourceDept.ID_BoPhan=receipt.ID_BoPhan
        LEFT JOIN TAG_QLSX.dbo.KeHoachSanXuat_NhaThau_ThamChieu_Nhap importPlan ON importPlan.ID_TuTang=pk.SxbtKeHoachNhapId
        LEFT JOIN TAG_QLSX.dbo.KeHoachSanXuat productionPlan ON productionPlan.ID_KeHoachSanXuat=importPlan.ID_KeHoachSanXuat
        LEFT JOIN TAG_System.dbo.DM_BoPhan planSourceDept ON planSourceDept.ID_BoPhan=productionPlan.ID_BoPhan
        WHERE bb.CreatedAt>=@StartDate AND bb.CreatedAt<@EndExclusive ORDER BY bb.CreatedAt,bb.Id;

        SELECT cf.BienBanId,cf.FieldName,cf.FieldValue,1 Priority FROM dbo.BienBan_CustomFields cf
        JOIN dbo.BIEN_BAN_KIEM bb ON bb.Id=cf.BienBanId WHERE bb.CreatedAt>=@StartDate AND bb.CreatedAt<@EndExclusive
        UNION ALL SELECT bb.Id,cf.FieldName,cf.FieldValue,2 Priority FROM dbo.BIEN_BAN_KIEM bb
        JOIN dbo.PhieuKiem_CustomFields cf ON cf.PhieuKiemId=bb.PhieuKiemId
        WHERE bb.CreatedAt>=@StartDate AND bb.CreatedAt<@EndExclusive ORDER BY BienBanId,Priority,FieldName;

        SELECT d.BienBanId,d.Id,d.DefectId,COALESCE(NULLIF(d.MaLoi,''),catalog.MaLoi) MaLoi,
          COALESCE(NULLIF(d.TenLoi,''),catalog.TenLoi) TenLoi,d.TenLoiTuNhap,
          COALESCE(NULLIF(d.DefectType,''),catalog.DefectType) DefectType,COALESCE(NULLIF(d.MoTa,''),catalog.MoTa) MoTa,
          d.SoLuong,d.SoLuongKiem,d.GhiChu,d.TenDoiTuong,d.SortOrder,
          COALESCE(NULLIF(d.TenLoiTuNhap,''),NULLIF(d.TenLoi,''),catalog.TenLoi,NULLIF(d.MaLoi,''),catalog.MaLoi) TenLoiHienThi
        FROM dbo.BIEN_BAN_DEFECT d JOIN dbo.BIEN_BAN_KIEM bb ON bb.Id=d.BienBanId
        LEFT JOIN dbo.DM_DEFECT catalog ON catalog.Id=d.DefectId
        WHERE bb.CreatedAt>=@StartDate AND bb.CreatedAt<@EndExclusive ORDER BY d.BienBanId,d.SortOrder,d.Id;

        SELECT x.Id,x.BienBanId,x.NoiDung,COALESCE(NULLIF(dx.Ten,''),NULLIF(x.DeNghiXuLy,'')) DeNghiXuLy,
          x.TrachNhiem,x.TheoDoi,x.ThoiHan,x.CreatedAt,bp.MaBoPhan,COALESCE(bp.TenBoPhan,NULLIF(x.BoPhan,'')) BoPhan,
          handler.FullName NguoiXuLy,creator.FullName NguoiTaoXuLy
        FROM dbo.BIEN_BAN_XU_LY x JOIN dbo.BIEN_BAN_KIEM bb ON bb.Id=x.BienBanId
        LEFT JOIN dbo.DM_DE_NGHI_XU_LY dx ON dx.Id=x.DeNghiXuLyId LEFT JOIN dbo.DM_BO_PHAN bp ON bp.Id=x.BoPhanId
        LEFT JOIN dbo.USERS handler ON handler.Id=x.NguoiXuLyId LEFT JOIN dbo.USERS creator ON creator.Id=x.CreatedBy
        WHERE bb.CreatedAt>=@StartDate AND bb.CreatedAt<@EndExclusive ORDER BY x.BienBanId,x.CreatedAt,x.Id;

        SELECT opinion.BienBanId,COALESCE(dept.MaBoPhan,opinion.BoPhan) MaBoPhan,
          COALESCE(dept.TenBoPhan,opinion.BoPhan) TenBoPhan
        FROM dbo.XIN_Y_KIEN opinion JOIN dbo.BIEN_BAN_KIEM bb ON bb.Id=opinion.BienBanId
        LEFT JOIN dbo.DM_BO_PHAN dept ON dept.Id=opinion.BoPhanId
        WHERE bb.CreatedAt>=@StartDate AND bb.CreatedAt<@EndExclusive AND ISNULL(opinion.IsActive,1)=1
        ORDER BY opinion.BienBanId,opinion.ThuTu,opinion.Id;

        SELECT assignment.BienBanId,assignment.Id,dept.MaBoPhan,dept.TenBoPhan,handler.FullName NguoiXuLy,
          assigner.FullName NguoiPhanCong,assignment.AssignedAt
        FROM dbo.BIEN_BAN_ASSIGN assignment JOIN dbo.BIEN_BAN_KIEM bb ON bb.Id=assignment.BienBanId
        LEFT JOIN dbo.DM_BO_PHAN dept ON dept.Id=assignment.BoPhanId LEFT JOIN dbo.USERS handler ON handler.Id=assignment.NguoiXuLyId
        LEFT JOIN dbo.USERS assigner ON assigner.Id=assignment.AssignedBy
        WHERE bb.CreatedAt>=@StartDate AND bb.CreatedAt<@EndExclusive ORDER BY assignment.BienBanId,assignment.AssignedAt,assignment.Id;`);

    const [recordRows = [], customRows = [], defects = [], processingRows = [], opinionRows = [], assignmentRows = []] = result.recordsets || [];
    const customById = group(customRows, 'BienBanId');
    const processingById = group(processingRows, 'BienBanId');
    const opinionsById = group(opinionRows, 'BienBanId');
    const assignmentsById = group(assignmentRows, 'BienBanId');
    const records = recordRows.map((record) => {
        const fields = customById.get(record.Id) || [];
        const customFields = {};
        for (const priority of [2, 1]) for (const field of fields.filter((row) => row.Priority === priority)) customFields[field.FieldName] = field.FieldValue;
        return { ...record, CustomFields: customFields, Processing: processingById.get(record.Id) || [], OpinionDepartments: opinionsById.get(record.Id) || [], Assignments: assignmentsById.get(record.Id) || [] };
    });
    return { records, defects, processingRows };
}

const addSheet = (workbook, name, rows, widths) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = widths.map((wch) => ({ wch }));
    if (rows.length && rows[0].length) sheet['!autofilter'] = { ref: XLSX.utils.encode_range({ r: 0, c: 0 }, { r: Math.max(rows.length - 1, 0), c: rows[0].length - 1 }) };
    XLSX.utils.book_append_sheet(workbook, sheet, name);
};

const workbookBuffer = (workbook) => XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', compression: true, cellDates: true });

function buildProductionWorkbook({ records, defects }) {
    const defectsByRecord = group(defects, 'BienBanId');

    const production = XLSX.utils.book_new();
    const productionHeaders = ['Năm','Quý','Tháng','Tuần','Ngày lập BB','Số BB','BP lập BB','BP gây ra lỗi','VT/BTP/TP','Dạng lỗi','Chi tiết lỗi','Tỷ lệ','Kết luận BB'];
    addSheet(production, 'Data', [productionHeaders, ...records.map((record) => {
        const created = new Date(record.CreatedAt);
        const rows = defectsByRecord.get(record.Id) || [];
        const denominator = Number(record.CustomFields?.SoLuongKPH) || referenceQty(rows) || Number(record.SoLuongThucTe) || Number(record.InspectionQuantity) || null;
        const firstDay = new Date(created.getFullYear(), 0, 1);
        const week = Math.ceil((((created - firstDay) / 86400000) + firstDay.getDay() + 1) / 7);
        return [created.getFullYear(),Math.ceil((created.getMonth()+1)/3),created.getMonth()+1,Number(`${String(created.getFullYear()).slice(-2)}${String(week).padStart(2,'0')}`),created,recordNo(record),clean(record.BoPhanLap),productionUnit(record),productName(record),uniqueText(rows.map((r) => clean(r.TenLoiHienThi)||clean(r.TenLoi))),uniqueText(rows.map((r) => r.MoTa)),denominator?sum(rows.map((r) => r.SoLuong))/denominator:null,clean(record.Processing?.[0]?.NoiDung)||clean(record.KetLuan)||clean(record.MoTaChung)];
    })], [8,8,8,10,15,20,24,28,34,40,55,12,50]);
    return workbookBuffer(production);
}

async function createProductionReport(pool, fromDate, toDate) {
    const data = await loadKphData(pool, fromDate, toDate);
    const slug = [fromDate, toDate].map((date) => date.replaceAll('-', '')).join('_');
    return {
        buffer: buildProductionWorkbook(data),
        fileName: `TH_BB_phat_sinh_trong_qua_trinh_san_xuat_tuan_${slug}.xlsx`,
    };
}

module.exports = { createProductionReport, buildProductionWorkbook };
