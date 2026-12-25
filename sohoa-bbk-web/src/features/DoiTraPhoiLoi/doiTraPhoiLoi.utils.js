export const DOI_TRA_STATUS_META = {
    TAO_MOI: { label: 'Phiếu nháp', color: 'default', step: 0 },
    DANG_KIEM: { label: 'KCS đang kiểm', color: 'primary', step: 0 },
    CHO_TBP_KCS_XAC_NHAN: { label: 'Chờ TBP KCS xác nhận', color: 'secondary', step: 1 },
    TRA_LAI_KCS: { label: 'Trả lại KCS', color: 'warning', step: 0 },
    CHO_B7_NHAP_DINH_MUC: { label: 'Chờ nhập số lượng đổi trả', color: 'info', step: 2 },
    CHO_CAC_KE_HOACH_KCS: { label: 'Chờ các kế hoạch hoàn tất KCS', color: 'warning', step: 1 },
    CHO_THIET_LAP_KPH: { label: 'Chờ thiết lập KPH', color: 'info', step: 2 },
    CHO_Y_KIEN_KPH: { label: 'Chờ ý kiến phòng ban', color: 'warning', step: 3 },
    CHO_XAC_NHAN_CUOI_KPH: { label: 'Chờ xác nhận cuối KPH', color: 'secondary', step: 4 },
    CHO_BGD_XAC_NHAN: { label: 'Chờ Ban giám đốc xác nhận', color: 'secondary', step: 5 },
    CHO_THEO_DOI: { label: 'Chờ theo dõi đánh giá', color: 'warning', step: 6 },
    KPH_HOAN_TAT_CHO_B7: { label: 'KPH hoàn tất, chờ xác nhận số lượng', color: 'info', step: 7 },
    KPH_HOAN_TAT_CHO_KHO: { label: 'KPH hoàn tất, chờ Kho', color: 'info', step: 7 },
    HOAN_TAT: { label: 'Hoàn tất', color: 'success', step: 8 },
    DA_HUY: { label: 'Đã hủy', color: 'error', step: 0 }
};

export const doiTraStatusMeta = (status) =>
    DOI_TRA_STATUS_META[status] || { label: status || 'Không xác định', color: 'default', step: 0 };

export const DOI_TRA_DINH_MUC_STATUS_META = {
    CHUA_NHAP: { label: 'Chưa nhập số lượng đổi trả', color: 'default' },
    DANG_NHAP: { label: 'Đang nhập số lượng đổi trả', color: 'info' },
    DA_XAC_NHAN: { label: 'Đã xác nhận số lượng', color: 'success' },
    CAN_XAC_NHAN_LAI: { label: 'Cần xác nhận lại số lượng', color: 'warning' },
    KHONG_AP_DUNG: { label: 'Không áp dụng B7', color: 'default' }
};

export const doiTraDinhMucStatusMeta = (status) =>
    DOI_TRA_DINH_MUC_STATUS_META[status]
    || { label: status || 'Chưa nhập số lượng đổi trả', color: 'default' };

export const DOI_TRA_HISTORY_ACTION_LABELS = {
    CREATE_DRAFT: 'Tạo phiếu',
    SAVE_PHOI_DRAFT: 'Lưu nháp kết quả kiểm',
    SAVE_RETURN_QUANTITY_DRAFT: 'Lưu nháp số lượng đổi trả',
    KCS_SUBMIT: 'KCS hoàn tất, tạo phiếu nhập và mở KPH',
    KCS_RESUBMIT: 'KCS hoàn tất lại, tạo phiếu nhập và mở KPH',
    KCS_RECREATE_RECEIPT: 'KCS tạo lại phiếu nhập BTP lỗi',
    TBP_CONFIRM: 'TBP KCS duyệt',
    TBP_RETURN: 'TBP KCS trả lại',
    B7_CONFIRM: 'Xác nhận số lượng và tạo LXVT',
    KHO_CONFIRM: 'Kho xác nhận nhập BTP lỗi',
    KHO_CANCEL: 'Kho hủy phiếu nhập BTP lỗi',
    STOCK_CARD_RECORD: 'Ghi thẻ kho phiếu nhập BTP lỗi',
    KPH_SETUP: 'Thiết lập bộ phận lấy ý kiến KPH',
    KPH_UPDATE_DESCRIPTION: 'Cập nhật mô tả chi tiết KPH',
    KPH_ALL_OPINIONS_CONFIRMED: 'Hoàn tất lấy ý kiến KPH',
    KPH_OPINION_RETURN: 'TBP trả KPH về thiết lập',
    KPH_CREATOR_CONFIRM: 'TBP bộ phận lập xác nhận KPH',
    KPH_EXECUTIVE_APPROVE: 'Ban giám đốc xác nhận KPH',
    KPH_EXECUTIVE_RETURN: 'Ban giám đốc trả KPH về thiết lập',
    KPH_FOLLOW_UP: 'Hoàn tất theo dõi KPH',
    KCS_UPDATE_BTP_TYPE: 'KCS thay đổi loại BTP phiếu nhập',
    CANCEL_DRAFT: 'Hủy phiếu nháp'
};

export const doiTraHistoryActionLabel = (actionCode) =>
    DOI_TRA_HISTORY_ACTION_LABELS[actionCode] || actionCode || '---';

export const formatDoiTraDate = (value, includeTime = false) => {
    if (!value) return '---';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '---';
    return date.toLocaleString('vi-VN', includeTime
        ? { dateStyle: 'short', timeStyle: 'short' }
        : { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export const formatDoiTraQuantity = (value, maximumFractionDigits = 3) => {
    if (value === null || value === undefined || value === '') return '---';
    const number = Number(value);
    return Number.isFinite(number)
        ? number.toLocaleString('vi-VN', { maximumFractionDigits })
        : String(value);
};

export const doiTraPhoiCount = (item) => {
    const value = Number(String(item?.SoPhoi ?? '').trim());
    return Number.isFinite(value) && value > 0 ? value : 1;
};

export const doiTraDefectiveSetQuantity = (item) => Math.ceil(
    (Number(item?.SoLuongPhoiLoi) || 0) / doiTraPhoiCount(item)
);

export const maxDoiTraDefectiveSetQuantity = (items = []) => (items || []).reduce(
    (maximum, item) => Math.max(maximum, doiTraDefectiveSetQuantity(item)), 0
);

const normalizeDoiTraText = (value) => String(value ?? '').trim().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase();

export const isDoiTraSxbtDepartment = (item = {}) => {
    const unitCode = String(item.UnitCode ?? '').trim();
    const unitName = normalizeDoiTraText(item.UnitName);
    const departmentName = normalizeDoiTraText(item.DepartmentName);
    return unitCode === '32' || unitName === 'SXBT' || departmentName.startsWith('SXBT');
};

export const doiTraProductionDepartmentLabel = (item = {}, fallback = '') => {
    if (isDoiTraSxbtDepartment(item)) {
        return String(item.SxbtUnitCode ?? '').trim() || '---';
    }
    return fallback || item.DepartmentName || item.UnitName || item.DepartmentCode || '---';
};
