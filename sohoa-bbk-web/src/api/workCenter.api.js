import axiosClient from "./axiosClient";

export const getWorkCenter = () => axiosClient.get("/work-center", { timeout: 30000 });

export const getWorkCenterDetail = (record) => {
    const recordId = record.bienBanId ?? record.BienBanId ?? record.Id;
    if (record.recordSource === "DOI_TRA_PHOI_LOI") {
        return Promise.all([
            axiosClient.get(`/doi-tra-phoi-loi/${recordId}`),
            axiosClient.get(`/doi-tra-phoi-loi/${recordId}/kph`)
        ]).then(([detailResponse, kphResponse]) => ({
            ...detailResponse,
            data: { ...(detailResponse.data || {}), kph: kphResponse.data || null }
        }));
    }
    if (record.recordSource === "KPH_STANDALONE") {
        return axiosClient.get(`/phieu-xu-ly-khong-phu-hop/${recordId}`);
    }
    if (record.recordType === "SXBT") {
        return axiosClient.get(`/bien-ban-sxbt/${recordId}`);
    }
    return axiosClient.get(`/bien-ban/${recordId}`);
};
