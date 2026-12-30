SET XACT_ABORT ON;
IF DB_NAME()<>N'TAG_Duy' THROW 52900,N'Unexpected database',1;
BEGIN TRANSACTION;
IF COL_LENGTH(N'dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP',N'ReceiptType') IS NULL
 ALTER TABLE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP ADD ReceiptType VARCHAR(3) NOT NULL CONSTRAINT DF_DTPL_ReceiptType DEFAULT('BTP'),SourcePhieuNhapVtId INT NULL;
IF EXISTS(SELECT 1 FROM sys.key_constraints WHERE name=N'UQ_DTPL_PHIEU_NHAP_BTP_Source')
 ALTER TABLE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP DROP CONSTRAINT UQ_DTPL_PHIEU_NHAP_BTP_Source;
IF EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID('dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP') AND name='SourcePhieuNhapBtpId' AND is_nullable=0)
 ALTER TABLE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP ALTER COLUMN SourcePhieuNhapBtpId INT NULL;
EXEC sys.sp_executesql N'
IF EXISTS(SELECT 1 FROM sys.indexes WHERE name=''UX_DTPL_PHIEU_NHAP_BTP_ActiveProcess'' AND object_id=OBJECT_ID(''dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP''))
 DROP INDEX UX_DTPL_PHIEU_NHAP_BTP_ActiveProcess ON dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP;
IF EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(''dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP'') AND name=''SourceQuyTrinhSanXuatId'' AND is_nullable=0)
 ALTER TABLE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP ALTER COLUMN SourceQuyTrinhSanXuatId TINYINT NULL;
IF EXISTS(SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(''dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP_PHOI'') AND name=''SelectedProcessId'' AND is_nullable=0)
 ALTER TABLE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP_PHOI ALTER COLUMN SelectedProcessId TINYINT NULL;
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE name=''UX_DTPL_ReceiptActiveGroup'' AND object_id=OBJECT_ID(''dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP''))
 CREATE UNIQUE INDEX UX_DTPL_ReceiptActiveGroup ON dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP(PhieuId,ReceiptType,SourceKhoNhapId,SourceQuyTrinhSanXuatId) WHERE TrangThai=N''ACTIVE'';
IF NOT EXISTS(SELECT 1 FROM sys.check_constraints WHERE name=''CK_DTPL_ReceiptSource'')
 ALTER TABLE dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP ADD CONSTRAINT CK_DTPL_ReceiptSource CHECK(
 (ReceiptType=''BTP'' AND SourcePhieuNhapBtpId IS NOT NULL AND SourcePhieuNhapVtId IS NULL) OR
 (ReceiptType=''VT'' AND SourcePhieuNhapVtId IS NOT NULL AND SourcePhieuNhapBtpId IS NULL));
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE name=''UX_DTPL_ReceiptBtpSource'' AND object_id=OBJECT_ID(''dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP''))
 CREATE UNIQUE INDEX UX_DTPL_ReceiptBtpSource ON dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP(SourcePhieuNhapBtpId) WHERE SourcePhieuNhapBtpId IS NOT NULL;
IF NOT EXISTS(SELECT 1 FROM sys.indexes WHERE name=''UX_DTPL_ReceiptVtSource'' AND object_id=OBJECT_ID(''dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP''))
 CREATE UNIQUE INDEX UX_DTPL_ReceiptVtSource ON dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP(SourcePhieuNhapVtId) WHERE SourcePhieuNhapVtId IS NOT NULL;';
EXEC sys.sp_executesql N'CREATE OR ALTER VIEW dbo.v_DTPL_ERP_Receipt AS
 SELECT CAST(''BTP'' AS VARCHAR(3)) ReceiptType,ID_PhieuNhapBTP,So_PhieuNhapBTP,Ngay_NhapBTP,TrangThai,TonTai,
 ID_KhoNhap,ID_QuyTrinhSanXuat,TaiKhoan_PheDuyet1,Ngay_PheDuyet1,TaiKhoan_PheDuyet2,Ngay_PheDuyet2
 FROM TAG_QTKD.dbo.PhieuNhapBTP
 UNION ALL
 SELECT ''VT'',ID_PhieuNhapVT,So_PhieuNhapVT,Ngay_NhapVT,TrangThai,TonTai,ID_KhoNhap,CAST(NULL AS TINYINT),
 TaiKhoan_PheDuyet1,Ngay_PheDuyet1,TaiKhoan_PheDuyet2,Ngay_PheDuyet2 FROM TAG_QTKD.dbo.PhieuNhapVT;';
EXEC sys.sp_executesql N'CREATE OR ALTER VIEW dbo.v_DTPL_ERP_ReceiptDetail AS
 SELECT CAST(''BTP'' AS VARCHAR(3)) ReceiptType,d.ID_PhieuNhapBTP,d.ID_DonHang_SanPham,d.ID_DonHang_LoSanXuat,
 CAST(NULL AS NVARCHAR(100)) MaterialCode,CAST(NULL AS NVARCHAR(1000)) MaterialName
 FROM TAG_QTKD.dbo.PhieuNhapBTP_ChiTiet d
 UNION ALL
 SELECT ''VT'',d.ID_PhieuNhapVT,NULL,NULL,
 STUFF((SELECT N'', ''+m.Ma_VatTu FROM TAG_QTKD.dbo.PhieuNhapVT_ChiTiet x
 JOIN TAG_QTKD.dbo.DM_VatTu m ON m.ID_VatTu=x.ID_VatTu WHERE x.ID_PhieuNhapVT=d.ID_PhieuNhapVT
 FOR XML PATH(N''''),TYPE).value(N''.'',N''nvarchar(max)''),1,2,N''''),
 STUFF((SELECT N'', ''+m.QuyCach FROM TAG_QTKD.dbo.PhieuNhapVT_ChiTiet x
 JOIN TAG_QTKD.dbo.DM_VatTu m ON m.ID_VatTu=x.ID_VatTu WHERE x.ID_PhieuNhapVT=d.ID_PhieuNhapVT
 FOR XML PATH(N''''),TYPE).value(N''.'',N''nvarchar(max)''),1,2,N'''')
 FROM TAG_QTKD.dbo.PhieuNhapVT_ChiTiet d GROUP BY d.ID_PhieuNhapVT;';

-- Preserve the deployed report definition; add VT receipt movements exactly once.
DECLARE @Report NVARCHAR(MAX)=OBJECT_DEFINITION(OBJECT_ID(N'dbo.sp_DTPL_BaoCaoNhapXuatLoi'));
IF @Report IS NOT NULL AND CHARINDEX(N'DTPL_VT_INTERNAL_RECEIPT',@Report)=0
BEGIN
 DECLARE @Source INT=CHARINDEX(N'FROM TAG_QTKD.dbo.PhieuNhapBTP AS receipt',@Report);
 DECLARE @At INT=CHARINDEX(N'INSERT #Movement(',@Report,@Source);
 IF @Source=0 OR @At=0 THROW 52903,N'Unexpected report layout; review VT movement insertion.',1;
 SET @Report=STUFF(@Report,@At,0,N'    -- DTPL_VT_INTERNAL_RECEIPT: only linked internal receipts, not all ERP internal movements.
    INSERT #Movement(
        FlowType,EventType,LegType,MovementType,FormId,BalanceSign,
        VoucherId,VoucherNo,VoucherDate,ErpStatus,IsApproved,
        CounterpartyKey,CounterpartyLabel,UnitId,UnitName,DepartmentId,DepartmentName,
        PlanId,PlanNo,OrderId,OrderCode,ProductId,ProductCode,ProductName,LotId,LotNo,
        WarehouseId,WarehouseName,UomId,UomName,Quantity)
    SELECT ''PRODUCTION_WAREHOUSE'',''PRODUCTION_RETURN_DEFECT'',''SENT'',''IN'',8,1,
        r.ID_PhieuNhapVT,r.So_PhieuNhapVT,CONVERT(DATE,r.Ngay_NhapVT),r.TrangThai,
        CONVERT(BIT,CASE WHEN r.TrangThai=5 THEN 1 ELSE 0 END),
        CASE WHEN b.ID_BoPhan IS NOT NULL THEN N''DEPARTMENT:''+CONVERT(NVARCHAR(20),b.ID_BoPhan)
             ELSE N''UNIT:''+CONVERT(NVARCHAR(20),r.ID_DonVi_Xuat) END,
        COALESCE(b.Ten_BoPhan,u.Ten_DonVi),r.ID_DonVi_Xuat,u.Ten_DonVi,b.ID_BoPhan,b.Ten_BoPhan,
        TRY_CONVERT(INT,s.PlanID),s.PlanNo,o.ID_DonHang,s.OrderCode,
        NULL,m.Ma_VatTu,m.QuyCach,NULL,NULL,r.ID_KhoNhap,w.Ten_Kho,
        d.ID_DonViTinh_QuyDoi,um.Ten_DonViTinh,CONVERT(DECIMAL(18,3),d.SoLuong_NhapKho_QuyDoi)
    FROM dbo.DOI_TRA_PHOI_LOI_PHIEU_NHAP_BTP l
    JOIN TAG_QTKD.dbo.PhieuNhapVT r ON r.ID_PhieuNhapVT=l.SourcePhieuNhapVtId
    JOIN TAG_QTKD.dbo.PhieuNhapVT_ChiTiet d ON d.ID_PhieuNhapVT=r.ID_PhieuNhapVT
    JOIN TAG_QTKD.dbo.DM_VatTu m ON m.ID_VatTu=d.ID_VatTu
    JOIN dbo.DOI_TRA_PHOI_LOI_PLAN s ON s.PhieuId=l.PhieuId
    LEFT JOIN TAG_QLSX.dbo.KeHoachSanXuat kp ON kp.ID_KeHoachSanXuat=TRY_CONVERT(INT,s.PlanID)
    LEFT JOIN TAG_QLSX.dbo.LenhSanXuat o ON o.ID_LenhSanXuat=kp.ID_LenhSanXuat
    LEFT JOIN TAG_System.dbo.DM_BoPhan b ON b.ID_BoPhan=kp.ID_BoPhan
    LEFT JOIN TAG_System.dbo.DM_DonVi u ON u.ID_DonVi=r.ID_DonVi_Xuat
    LEFT JOIN TAG_QTKD.dbo.DM_Kho w ON w.ID_Kho=r.ID_KhoNhap
    LEFT JOIN TAG_QTKD.dbo.DM_DonViTinh um ON um.ID_DonViTinh=d.ID_DonViTinh_QuyDoi
    WHERE l.ReceiptType=''VT'' AND l.TrangThai=N''ACTIVE'' AND r.TonTai=1
        AND (@NgayBatDauDuLieu IS NULL OR r.Ngay_NhapVT>=@NgayBatDauDuLieu)
        AND r.Ngay_NhapVT<DATEADD(DAY,1,@ToDate);

');
 SET @Report=REPLACE(REPLACE(@Report,N'CREATE OR ALTER PROCEDURE',N'ALTER PROCEDURE'),N'CREATE PROCEDURE',N'ALTER PROCEDURE');
 EXEC sys.sp_executesql @Report;
END;

COMMIT;
