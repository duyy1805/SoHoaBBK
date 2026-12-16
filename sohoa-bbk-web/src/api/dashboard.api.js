import axiosClient from "./axiosClient";

export const getDashboardOverview = (params = {}) => {
    return axiosClient.get("/dashboard/overview", { params });
};

export const searchDashboardProducts = (params = {}) =>
    axiosClient.get('/dashboard/products', { params });
