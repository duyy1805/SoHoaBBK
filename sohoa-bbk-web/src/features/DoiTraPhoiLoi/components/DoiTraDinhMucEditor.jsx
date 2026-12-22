import { useEffect, useMemo, useState } from 'react';
import {
    Alert, Autocomplete, Box, Button, Chip, CircularProgress, Dialog, DialogActions,
    DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell,
    TableContainer, TableHead, TableRow, TextField, Typography
} from '@mui/material';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import {
    confirmDoiTraSoLuong, getDoiTraIssueOptions, reviewDoiTraHieuSuat, saveDoiTraSoLuong
} from '../../../api/doiTraPhoiLoi.api';
import {
    doiTraDefectiveSetQuantity, doiTraPhoiCount, formatDoiTraQuantity
} from '../doiTraPhoiLoi.utils';

const titleOf = (item) => [item.TenLoaiPhoi, item.SoPhoi && `Số phôi ${item.SoPhoi}`, item.KyHieu]
    .filter(Boolean).join(' — ') || `Phôi #${item.Id}`;
const defectTitleOf = (item) => [item.MaLoi, item.TenLoi].filter(Boolean).join(' — ') || 'Lỗi chưa có tên';
const formatPlanDate = (value) => value ? new Date(value).toLocaleDateString('vi-VN') : '';
const normalizeDepartmentSearchText = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
const filterDepartmentOptions = (options, { inputValue }) => {
    const query = normalizeDepartmentSearchText(inputValue);
    if (!query) return options;
    return options.filter((option) => normalizeDepartmentSearchText([
        option.Name,
        option.UnitName
    ].filter(Boolean).join(' ')).includes(query));
};
const departmentLabelOf = (option, showId = false) => {
    const label = [option.Name || `Bộ phận #${option.Id}`, option.UnitName]
        .filter(Boolean).join(' — ');
    return showId && option.Id ? `${label} · ID ${option.Id}` : label;
};
const issuePlanLabel = (item) => [
    [item.ProcessCode, item.ProcessName].filter(Boolean).join(' - '),
    `KH #${item.Id}`
].filter(Boolean).join(' · ');
const IssuePlanOption = ({ option }) => {
    const dateRange = [formatPlanDate(option.StartDate), formatPlanDate(option.EndDate)]
        .filter(Boolean).join(' → ');
    return <Box sx={{ width: '100%', py: 0.65 }}>
        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip size="small" color="primary" label={[option.ProcessCode, option.ProcessName].filter(Boolean).join(' - ') || 'Chưa có quy trình'} />
            <Chip size="small" variant="outlined" label={`KH #${option.Id}`} />
        </Stack>
        <Typography variant="body2" fontWeight={800} sx={{ mt: 0.75, color: 'text.primary' }}>
            Bộ phận: {option.DepartmentName || 'Chưa xác định'}
        </Typography>
        <Typography variant="caption" display="block" color="text.secondary">
            Đơn vị: {option.UnitName || 'Chưa xác định'}
        </Typography>
        <Stack direction="row" spacing={1.5} sx={{ mt: 0.4 }} flexWrap="wrap" useFlexGap>
            {dateRange && <Typography variant="caption" color="text.secondary">Thời gian: {dateRange}</Typography>}
            {option.PlanQuantity != null && <Typography variant="caption" color="text.secondary">
                Sản lượng: {formatDoiTraQuantity(option.PlanQuantity)}
            </Typography>}
        </Stack>
    </Box>;
};
const sourceNotePreview = (soPhieu, sourcePlan) => [
    soPhieu && `Đổi trả ${soPhieu}`,
    (sourcePlan?.SourcePlanNo || sourcePlan?.SourcePlanId) && `KH nguồn ${sourcePlan.SourcePlanNo || sourcePlan.SourcePlanId}`,
    sourcePlan?.SourceOrderCode && `ĐH ${sourcePlan.SourceOrderCode}`,
    sourcePlan?.SourceOperationCode && `CĐ ${sourcePlan.SourceOperationCode}`,
    sourcePlan?.SourceProductCode && `SP ${sourcePlan.SourceProductCode}`
].filter(Boolean).join('; ').slice(0, 255);
const DefectivePartList = ({ items = [] }) => <Stack spacing={0.75} sx={{ mt: 1 }}>
    {items.map((part, index) => <Box key={part.Id || `${part.SourceLoiPhoiId}-${index}`} sx={{
        px: 1, py: 0.75, border: 1, borderColor: 'divider', borderRadius: 1.25, bgcolor: '#fafbfc'
    }}>
        <Stack direction="row" spacing={1} justifyContent="space-between" alignItems="flex-start">
            <Typography variant="caption" fontWeight={700} sx={{ color: 'text.primary', lineHeight: 1.45 }}>
                {`Chi tiết ${index + 1}: ${titleOf(part)}`}
            </Typography>
            <Chip size="small" color="error" variant="outlined"
                label={`${formatDoiTraQuantity(part.SoLuongPhoiLoi)} lỗi`} sx={{ flexShrink: 0, fontWeight: 700 }} />
        </Stack>
        <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.35 }}>
            Dao chặt: {part.DaoChat || '---'}
        </Typography>
        <Typography variant="caption" display="block" color="text.secondary">
            {`${formatDoiTraQuantity(part.SoLuongPhoiLoi)} lỗi / ${formatDoiTraQuantity(doiTraPhoiCount(part))} phôi = ${formatDoiTraQuantity(doiTraDefectiveSetQuantity(part))} bộ lỗi`}
        </Typography>
        {(part.defects || []).length > 0 && <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.65 }}>
            {part.defects.map((defect) => <Chip key={defect.Id || `${defect.DefectId}-${defect.SoLuongLoi}`}
                size="small" variant="filled"
                label={`${defectTitleOf(defect)}: ${formatDoiTraQuantity(defect.SoLuongLoi)}`}
                sx={{ height: 'auto', bgcolor: '#fff3e0', color: '#8a4b08', '& .MuiChip-label': { py: 0.35, whiteSpace: 'normal' } }} />)}
        </Stack>}
    </Box>)}
</Stack>;

const createDraft = (phoiItems, savedItems) => {
    const byMaterial = new Map((savedItems || []).map((item) => [Number(item.SourceVatTuId), item]));
    const materialGroups = new Map();
    (phoiItems || []).forEach((phoi) => {
        const sourceVatTuId = Number(phoi.SourceVatTuId);
        const current = materialGroups.get(sourceVatTuId);
        if (current) {
            current.phoiItems.push(phoi);
            current.soLuongBoLoi = Math.max(current.soLuongBoLoi, doiTraDefectiveSetQuantity(phoi));
        } else {
            materialGroups.set(sourceVatTuId, {
                sourceVatTuId,
                maVatTu: phoi.MaVatTu,
                quyCachVatTu: phoi.QuyCachVatTu,
                currentUnit: phoi.CurrentTenDonViTinh,
                soLuongBoLoi: doiTraDefectiveSetQuantity(phoi),
                phoiItems: [phoi]
            });
        }
    });
    return Array.from(materialGroups.values()).map((material) => {
        const saved = byMaterial.get(material.sourceVatTuId) || {};
        return {
            sourceVatTuId: material.sourceVatTuId,
            soLuongDoiTra: saved.SoLuongDoiTra ?? '',
            hieuSuatSoDo: saved.HieuSuatSoDo ?? '',
            reviewDecision: saved.HieuSuatB7Decision || null,
            reviewReason: saved.HieuSuatB7Reason || '',
            ghiChu: saved.GhiChu || '',
            unit: saved.TenDonViTinh || material.currentUnit || '',
            material
        };
    });
};

export default function DoiTraDinhMucEditor({
    phieu, phoiItems = [], dinhMucItems = [], canEdit, canConfirm, canReviewLowYield, onChanged, onDirtyChange
}) {
    const [draft, setDraft] = useState(() => createDraft(phoiItems, dinhMucItems));
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [departmentDialogOpen, setDepartmentDialogOpen] = useState(false);
    const [departmentLoading, setDepartmentLoading] = useState(false);
    const [departments, setDepartments] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
    const [selectedDepartment, setSelectedDepartment] = useState(null);
    const [issueMode, setIssueMode] = useState('OTHER');
    const [productionPlans, setProductionPlans] = useState([]);
    const [selectedPlan, setSelectedPlan] = useState(null);
    const [sourcePlan, setSourcePlan] = useState(null);

    useEffect(() => {
        setDraft(createDraft(phoiItems, dinhMucItems));
        setDirty(false);
    }, [dinhMucItems, phoiItems]);
    useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
    useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

    const complete = useMemo(() => draft.length > 0 && draft.every((item) =>
        Number(item.soLuongDoiTra) > 0 && Number(item.hieuSuatSoDo) > 0
        && Number(item.hieuSuatSoDo) <= 100
        && (Number(item.hieuSuatSoDo) >= 75 || item.reviewDecision === 'APPROVED')), [draft]);
    const duplicateDepartmentIds = useMemo(() => {
        const labelCounts = new Map();
        departments.forEach((option) => {
            const label = normalizeDepartmentSearchText(departmentLabelOf(option));
            labelCounts.set(label, (labelCounts.get(label) || 0) + 1);
        });
        return new Set(departments
            .filter((option) => labelCounts.get(normalizeDepartmentSearchText(departmentLabelOf(option))) > 1)
            .map((option) => Number(option.Id)));
    }, [departments]);
    const patch = (index, values) => {
        setDraft((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...values } : item));
        setDirty(true);
    };

    const save = async () => {
        const invalid = draft.some((item) => item.soLuongDoiTra !== '' && (
            Number(item.soLuongDoiTra) <= 0
            || Math.abs(Number(item.soLuongDoiTra) * 1000 - Math.round(Number(item.soLuongDoiTra) * 1000)) > 1e-7
        ));
        if (invalid) return window.alert('Số lượng đổi trả phải lớn hơn 0 và có tối đa 3 chữ số thập phân.');
        if (draft.some((item) => item.hieuSuatSoDo !== '' && (
            !Number.isFinite(Number(item.hieuSuatSoDo)) || Number(item.hieuSuatSoDo) <= 0
            || Number(item.hieuSuatSoDo) > 100 || Math.round(Number(item.hieuSuatSoDo) * 100) !== Number(item.hieuSuatSoDo) * 100
        ))) return window.alert('Hiệu suất sơ đồ phải lớn hơn 0%, không quá 100% và có tối đa 2 chữ số thập phân.');
        try {
            setSaving(true);
            await saveDoiTraSoLuong(phieu.Id, phieu.RowVersion, draft.map((item) => ({
                sourceVatTuId: item.sourceVatTuId,
                soLuongDoiTra: item.soLuongDoiTra === '' ? null : Number(item.soLuongDoiTra),
                hieuSuatSoDo: item.hieuSuatSoDo === '' ? null : Number(item.hieuSuatSoDo),
                ghiChu: item.ghiChu
            })));
            setDirty(false);
            await onChanged?.();
        } catch (error) {
            window.alert(error.response?.data?.message || 'Không lưu được số lượng đổi trả.');
        } finally {
            setSaving(false);
        }
    };

    const review = async (item, decision) => {
        if (dirty) return window.alert('Vui lòng lưu nháp trước khi B7 xử lý hiệu suất sơ đồ.');
        const reason = decision === 'RETURNED' ? window.prompt('Nhập lý do trả lại để xưởng biết cần điều chỉnh:')?.trim() : null;
        if (decision === 'RETURNED' && !reason) return;
        try {
            setSaving(true);
            await reviewDoiTraHieuSuat(phieu.Id, item.sourceVatTuId, phieu.RowVersion, decision, reason);
            await onChanged?.();
        } catch (error) {
            window.alert(error.response?.data?.message || 'Không xử lý được hiệu suất sơ đồ.');
        } finally {
            setSaving(false);
        }
    };

    const openDepartmentDialog = async () => {
        if (dirty) return window.alert('Vui lòng lưu nháp số lượng đổi trả trước khi xác nhận.');
        if (!complete) return window.alert('Vui lòng nhập số mét và hiệu suất sơ đồ cho tất cả vật tư; hiệu suất dưới 75% cần B7 xác nhận.');
        try {
            setDepartmentLoading(true);
            const response = await getDoiTraIssueOptions(phieu.Id);
            const options = response.data?.departments || [];
            const plans = response.data?.productionPlans || [];
            const defaultId = Number(response.data?.defaultDepartmentId);
            const defaultPlanId = Number(response.data?.defaultPlanId);
            setDepartments(options);
            setWarehouses(response.data?.warehouses || []);
            setSelectedWarehouseId('');
            setSelectedDepartment(options.find((item) => Number(item.Id) === defaultId) || null);
            setProductionPlans(plans);
            setSelectedPlan(plans.find((item) => Number(item.Id) === defaultPlanId) || plans[0] || null);
            setIssueMode(plans.length ? 'SUPPLEMENT' : 'OTHER');
            setSourcePlan(response.data?.sourcePlan || null);
            setDepartmentDialogOpen(true);
        } catch (error) {
            window.alert(error.response?.data?.message || 'Không tải được danh sách bộ phận nhận lệnh cấp bù.');
        } finally {
            setDepartmentLoading(false);
        }
    };

    const confirm = async () => {
        if (!selectedDepartment) return window.alert('Vui lòng chọn bộ phận nhận lệnh cấp bù.');
        if (!selectedWarehouseId) return window.alert('Vui lòng chọn kho xuất.');
        if (issueMode === 'SUPPLEMENT' && !selectedPlan) {
            return window.alert('Vui lòng chọn kế hoạch nhận lệnh xuất bổ sung.');
        }
        try {
            setConfirming(true);
            await confirmDoiTraSoLuong(phieu.Id, phieu.RowVersion, {
                issueMode,
                issueDepartmentId: Number(selectedDepartment.Id),
                issueWarehouseId: Number(selectedWarehouseId),
                issuePlanId: issueMode === 'SUPPLEMENT' ? Number(selectedPlan.Id) : null
            });
            setDepartmentDialogOpen(false);
            await onChanged?.();
        } catch (error) {
            window.alert(error.response?.data?.message || 'Không xác nhận được số lượng đổi trả.');
        } finally {
            setConfirming(false);
        }
    };

    if (!phoiItems.length) return <Alert severity="info">Phiếu chưa có loại phôi.</Alert>;

    return (
        <Stack spacing={1.5}>
            <Alert severity="info">
                Sau khi KCS hoàn tất, người được phân quyền nhập số lượng đổi trả, xác nhận và tạo lệnh xuất bổ sung theo từng kho.
            </Alert>
            {dirty && <Alert severity="warning">Số lượng đổi trả đang có thay đổi chưa lưu.</Alert>}
            <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                    <TableHead><TableRow sx={{ bgcolor: '#f8fafc' }}>
                        <TableCell sx={{ minWidth: 460 }}>Vật tư / số lỗi từng chi tiết trong bộ</TableCell><TableCell align="right">Số bộ lỗi</TableCell>
                        <TableCell sx={{ minWidth: 170 }}>Số lượng đổi trả</TableCell><TableCell sx={{ minWidth: 155 }}>Hiệu suất sơ đồ (%)</TableCell><TableCell sx={{ minWidth: 210 }}>B7 xử lý dưới 75%</TableCell><TableCell>ĐVT</TableCell>
                        <TableCell sx={{ minWidth: 220 }}>Ghi chú</TableCell>
                    </TableRow></TableHead>
                    <TableBody>{draft.map((item, index) => <TableRow key={item.sourceVatTuId}>
                            <TableCell>
                                <Typography variant="body2" fontWeight={700}>{item.material.maVatTu || '---'}</Typography>
                                {item.material.quyCachVatTu && <Typography variant="caption" display="block">{item.material.quyCachVatTu}</Typography>}
                                <DefectivePartList items={item.material.phoiItems} />
                            </TableCell>
                            <TableCell align="right">
                                <Typography variant="body2" fontWeight={700}>{formatDoiTraQuantity(item.material.soLuongBoLoi)}</Typography>
                                <Typography variant="caption" color="text.secondary">Cao nhất sau quy đổi từ {item.material.phoiItems.length} chi tiết</Typography>
                            </TableCell>
                            <TableCell><TextField fullWidth size="small" type="number" value={item.soLuongDoiTra} disabled={!canEdit} inputProps={{ min: 0.001, step: 0.001 }} onChange={(event) => patch(index, { soLuongDoiTra: event.target.value })} /></TableCell>
                            <TableCell><TextField fullWidth size="small" type="number" value={item.hieuSuatSoDo} disabled={!canEdit} inputProps={{ min: 0.01, max: 100, step: 0.01 }} onChange={(event) => patch(index, { hieuSuatSoDo: event.target.value, reviewDecision: null, reviewReason: '' })} /></TableCell>
                            <TableCell>{Number(item.hieuSuatSoDo) > 0 && Number(item.hieuSuatSoDo) < 75 && <Stack spacing={0.5}>
                                <Chip size="small" color={item.reviewDecision === 'APPROVED' ? 'success' : item.reviewDecision === 'RETURNED' ? 'error' : 'warning'} label={item.reviewDecision === 'APPROVED' ? 'B7 đã xác nhận' : item.reviewDecision === 'RETURNED' ? 'B7 đã trả lại' : 'Chờ B7 xử lý'} />
                                {item.reviewReason && <Typography variant="caption" color="error">Lý do: {item.reviewReason}</Typography>}
                                {canReviewLowYield && <Stack direction="row" spacing={0.5}><Button size="small" disabled={dirty || saving} onClick={() => review(item, 'APPROVED')}>Xác nhận</Button><Button size="small" color="error" disabled={dirty || saving} onClick={() => review(item, 'RETURNED')}>Trả lại</Button></Stack>}
                            </Stack>}</TableCell>
                            <TableCell>{item.unit || '---'}</TableCell>
                            <TableCell><TextField fullWidth size="small" value={item.ghiChu} disabled={!canEdit} onChange={(event) => patch(index, { ghiChu: event.target.value })} /></TableCell>
                        </TableRow>)}</TableBody>
                </Table>
            </TableContainer>
            {(canEdit || canConfirm) && <Paper elevation={3} sx={{ position: 'sticky', bottom: 8, zIndex: 3, p: 1, borderRadius: 2 }}><Stack direction="row" spacing={1} justifyContent="flex-end">
                {canEdit && <Button variant="outlined" startIcon={saving ? <CircularProgress size={18} /> : <SaveOutlinedIcon />} disabled={saving || confirming} onClick={save}>Lưu nháp số lượng</Button>}
                {canConfirm && <Button variant="contained" color="success" startIcon={confirming || departmentLoading ? <CircularProgress size={18} /> : <TaskAltOutlinedIcon />} disabled={saving || confirming || departmentLoading || dirty || !complete} onClick={openDepartmentDialog}>Xác nhận &amp; tạo LXVT</Button>}
            </Stack></Paper>}
            <Dialog open={departmentDialogOpen} onClose={() => !confirming && setDepartmentDialogOpen(false)} fullWidth maxWidth="sm">
                <DialogTitle>Tạo lệnh xuất vật tư cấp bù</DialogTitle>
                <DialogContent dividers>
                    <Stack spacing={2}>
                        <TextField select required fullWidth label="Kho xuất" value={selectedWarehouseId}
                            onChange={(event) => setSelectedWarehouseId(event.target.value)}>
                            {warehouses.map((item) => <MenuItem key={item.Id} value={item.Id}>{item.Name}</MenuItem>)}
                        </TextField>
                        <TextField select fullWidth label="Hình thức xuất" value={issueMode}
                            onChange={(event) => setIssueMode(event.target.value)}>
                            <MenuItem value="SUPPLEMENT" disabled={!productionPlans.length}>Xuất sản xuất (Bổ sung) — theo kế hoạch</MenuItem>
                            <MenuItem value="OTHER">Xuất khác — không theo kế hoạch</MenuItem>
                        </TextField>
                        <Alert severity={issueMode === 'OTHER' ? 'warning' : 'info'}>
                            {issueMode === 'OTHER'
                                ? 'Lệnh không gắn kế hoạch hoặc quy trình sản xuất và không xuất hiện trong danh sách lệnh xuất sản xuất của ERP.'
                                : 'Quy trình sản xuất của lệnh được xác định theo kế hoạch bạn chọn.'}
                        </Alert>
                        <Autocomplete
                            options={departments}
                            value={selectedDepartment}
                            filterOptions={filterDepartmentOptions}
                            filterSelectedOptions
                            isOptionEqualToValue={(option, value) => Number(option.Id) === Number(value.Id)}
                            getOptionKey={(option) => option.Id}
                            getOptionLabel={(option) => departmentLabelOf(
                                option,
                                duplicateDepartmentIds.has(Number(option.Id))
                            )}
                            onChange={(_, value) => setSelectedDepartment(value)}
                            renderInput={(params) => <TextField {...params} required label="Bộ phận nhận lệnh cấp bù" />}
                        />
                        {issueMode === 'SUPPLEMENT' && <Autocomplete
                            options={productionPlans}
                            value={selectedPlan}
                            isOptionEqualToValue={(option, value) => Number(option.Id) === Number(value.Id)}
                            getOptionKey={(option) => option.Id}
                            getOptionLabel={issuePlanLabel}
                            onChange={(_, value) => setSelectedPlan(value)}
                            renderOption={(props, option) => {
                                const { key, ...optionProps } = props;
                                return <Box component="li" key={key} {...optionProps} sx={{
                                    mx: 0.5, mb: 0.5, px: 1.25, borderRadius: 1.5, border: 1,
                                    borderColor: 'transparent', alignItems: 'flex-start',
                                    '&:hover': { bgcolor: 'action.hover', borderColor: 'divider' },
                                    '&[aria-selected="true"]': { bgcolor: 'action.selected', borderColor: 'primary.light' }
                                }}><IssuePlanOption option={option} /></Box>;
                            }}
                            renderInput={(params) => <TextField {...params} required label="Kế hoạch nhận lệnh xuất bổ sung" />}
                            slotProps={{
                                paper: { sx: { mt: 1, borderRadius: 2, boxShadow: 8 } },
                                listbox: { sx: { p: 0.75, maxHeight: 420 } }
                            }}
                        />}
                        {issueMode === 'SUPPLEMENT' && selectedPlan && <Box sx={{
                            p: 1.5, borderRadius: 2, border: 1, borderColor: 'primary.light', bgcolor: '#f8faff'
                        }}>
                            <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                                <Typography variant="subtitle2" fontWeight={900}>Kế hoạch đã chọn</Typography>
                                <Chip size="small" color="primary" variant="outlined" label={`KH #${selectedPlan.Id}`} />
                            </Stack>
                            <Typography variant="body2" fontWeight={800} sx={{ mt: 1 }}>
                                {[selectedPlan.ProcessCode, selectedPlan.ProcessName].filter(Boolean).join(' - ') || 'Chưa có quy trình'}
                            </Typography>
                            <Typography variant="body2" sx={{ mt: 0.5 }}>
                                <strong>Bộ phận:</strong> {selectedPlan.DepartmentName || 'Chưa xác định'}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                <strong>Đơn vị:</strong> {selectedPlan.UnitName || 'Chưa xác định'}
                            </Typography>
                            <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.5 }}>
                                {[formatPlanDate(selectedPlan.StartDate), formatPlanDate(selectedPlan.EndDate)].filter(Boolean).join(' → ') || 'Chưa có thời gian'}
                                {selectedPlan.PlanQuantity != null ? ` · Sản lượng ${formatDoiTraQuantity(selectedPlan.PlanQuantity)}` : ''}
                            </Typography>
                        </Box>}
                        <Box sx={{ p: 1.25, borderRadius: 1.5, bgcolor: '#f8fafc', border: 1, borderColor: 'divider' }}>
                            <Typography variant="caption" color="text.secondary">Ghi chú LXVT từ kế hoạch nguồn KCS</Typography>
                            <Typography variant="body2" fontWeight={700}>{sourceNotePreview(phieu.SoPhieu, sourcePlan) || '---'}</Typography>
                        </Box>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button disabled={confirming} onClick={() => setDepartmentDialogOpen(false)}>Hủy</Button>
                    <Button variant="contained" color="success"
                        disabled={confirming || !selectedWarehouseId || !selectedDepartment || (issueMode === 'SUPPLEMENT' && !selectedPlan)} onClick={confirm}
                        startIcon={confirming ? <CircularProgress size={18} /> : <TaskAltOutlinedIcon />}>
                        Tạo lệnh xuất vật tư
                    </Button>
                </DialogActions>
            </Dialog>
        </Stack>
    );
}
