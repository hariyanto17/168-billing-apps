import axios from 'axios';

const API_URL = '/api/pricing-tiers';

export const getPricingTiers = async () => {
    const { data } = await axios.get(API_URL);
    return data;
};

export const getPricingTier = async (id: string) => {
    const { data } = await axios.get(`${API_URL}/${id}`);
    return data;
};

export const createPricingTier = async (payload: any) => {
    const { data } = await axios.post(API_URL, payload);
    return data;
};

export const updatePricingTier = async (id: string, payload: any) => {
    const { data } = await axios.put(`${API_URL}/${id}`, payload);
    return data;
};

export const deletePricingTier = async (id: string) => {
    await axios.delete(`${API_URL}/${id}`);
};
