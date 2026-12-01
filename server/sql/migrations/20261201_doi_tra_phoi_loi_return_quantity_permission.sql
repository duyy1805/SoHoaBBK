/*
    Tách quyền nhập, xác nhận số mét đổi phôi lỗi và tạo LXVT khỏi điều kiện tài khoản thuộc B7.
    Role chuyên biệt có thể được gán cho tài khoản của các đơn vị phân xưởng
    trong màn Quản lý người dùng. B7 hiện hữu được gán role để không gián đoạn.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.PERMISSIONS', N'U') IS NULL
        THROW 51000, N'Thiếu bảng dbo.PERMISSIONS.', 1;
    IF OBJECT_ID(N'dbo.ROLES', N'U') IS NULL
        THROW 51000, N'Thiếu bảng dbo.ROLES.', 1;
    IF OBJECT_ID(N'dbo.ROLE_PERMISSION', N'U') IS NULL
        THROW 51000, N'Thiếu bảng dbo.ROLE_PERMISSION.', 1;
    IF OBJECT_ID(N'dbo.USER_ROLE', N'U') IS NULL
        THROW 51000, N'Thiếu bảng dbo.USER_ROLE.', 1;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.PERMISSIONS
        WHERE PermissionCode=N'NHAP_SO_MET_DOI_PHOI_LOI'
    )
    BEGIN
        INSERT dbo.PERMISSIONS(PermissionCode,PermissionName)
        VALUES(N'NHAP_SO_MET_DOI_PHOI_LOI',N'Nhập, xác nhận số mét đổi phôi lỗi và tạo LXVT');
    END;

    UPDATE dbo.PERMISSIONS
    SET PermissionName=N'Nhập, xác nhận số mét đổi phôi lỗi và tạo LXVT'
    WHERE PermissionCode=N'NHAP_SO_MET_DOI_PHOI_LOI';

    IF NOT EXISTS (
        SELECT 1 FROM dbo.ROLES
        WHERE RoleCode=N'NHAP_SO_MET_DOI_PHOI_LOI'
    )
    BEGIN
        INSERT dbo.ROLES(RoleCode,RoleName,TrangThai)
        VALUES(N'NHAP_SO_MET_DOI_PHOI_LOI',N'Nhập, xác nhận số mét đổi phôi lỗi và tạo LXVT',1);
    END;

    UPDATE dbo.ROLES
    SET RoleName=N'Nhập, xác nhận số mét đổi phôi lỗi và tạo LXVT',TrangThai=1
    WHERE RoleCode=N'NHAP_SO_MET_DOI_PHOI_LOI';

    INSERT dbo.ROLE_PERMISSION(RoleId,PermissionId)
    SELECT roleRow.Id,permissionRow.Id
    FROM dbo.ROLES roleRow
    CROSS JOIN dbo.PERMISSIONS permissionRow
    WHERE roleRow.RoleCode IN(N'NHAP_SO_MET_DOI_PHOI_LOI',N'ADMIN')
      AND permissionRow.PermissionCode=N'NHAP_SO_MET_DOI_PHOI_LOI'
      AND NOT EXISTS (
          SELECT 1 FROM dbo.ROLE_PERMISSION existing
          WHERE existing.RoleId=roleRow.Id
            AND existing.PermissionId=permissionRow.Id
      );

    INSERT dbo.USER_ROLE(UserId,RoleId)
    SELECT userRow.Id,roleRow.Id
    FROM dbo.USERS userRow
    JOIN dbo.DM_BO_PHAN department ON department.Id=userRow.BoPhanId
    CROSS JOIN dbo.ROLES roleRow
    WHERE roleRow.RoleCode=N'NHAP_SO_MET_DOI_PHOI_LOI'
      AND ISNULL(userRow.TrangThai,0)=1
      AND ISNULL(department.TrangThai,1)=1
      AND UPPER(LTRIM(RTRIM(department.MaBoPhan)))=N'B7'
      AND NOT EXISTS (
          SELECT 1 FROM dbo.USER_ROLE existing
          WHERE existing.UserId=userRow.Id
            AND existing.RoleId=roleRow.Id
      );

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT N'Đã tạo role và permission NHAP_SO_MET_DOI_PHOI_LOI.' AS KetQua;
