import axios from 'axios';

const API_URL = '/api/tables';

export const getTables = async () => {
    const { data } = await axios.get(API_URL);
    return data;
};
