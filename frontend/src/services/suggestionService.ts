// frontend/src/services/suggestionService.ts

import axios from 'axios'
import { ApiResponse } from '../utils/interface'
import { store } from '../lib/redux/store'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://192.168.1.57:1168'

const apiClient = axios.create({
    baseURL: VIP_BASE_URL,
    timeout: 10000,
})

// Add request interceptor to include JWT token from Redux store
apiClient.interceptors.request.use((config) => {
    const state = store.getState()
    const token = state.user.currentUser?.token
    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
})

export interface Suggestion {
    id: string
    name: string
    suggestion: string
    rating: number | null
    createIn: string
    status: 'I' | 'G' | 'B' | 'D'
    reviewBy: string | null
    reviewAt: string | null
    createdAt: string
    updatedAt: string
}

export interface CreateSuggestionDto {
    name?: string
    suggestion: string
    rating?: number
    createIn?: string
}

export interface UpdateSuggestionDto {
    status: 'I' | 'G' | 'B' | 'D'
}

class SuggestionService {
    async createSuggestion(data: CreateSuggestionDto): Promise<Suggestion> {
        const response = await apiClient.post<ApiResponse<Suggestion, null>>('/api/suggestions', data)
        if (response.data.status === 'error') {
            throw new Error(response.data.message)
        }
        return response.data.data
    }

    async getAllSuggestions(): Promise<Suggestion[]> {
        const response = await apiClient.get<ApiResponse<Suggestion[], null>>('/api/suggestions')
        if (response.data.status === 'error') {
            throw new Error(response.data.message)
        }
        return response.data.data
    }

    async getSuggestionById(id: string): Promise<Suggestion> {
        const response = await apiClient.get<ApiResponse<Suggestion, null>>(`/api/suggestions/${id}`)
        if (response.data.status === 'error') {
            throw new Error(response.data.message)
        }
        return response.data.data
    }

    async updateSuggestion(id: string, data: UpdateSuggestionDto): Promise<Suggestion> {
        const response = await apiClient.patch<ApiResponse<Suggestion, null>>(`/api/suggestions/${id}`, data)
        if (response.data.status === 'error') {
            throw new Error(response.data.message)
        }
        return response.data.data
    }

    async deleteSuggestion(id: string): Promise<void> {
        await apiClient.delete(`/api/suggestions/${id}`)
    }
}

export const suggestionService = new SuggestionService()
export default suggestionService
