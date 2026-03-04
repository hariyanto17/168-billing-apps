// frontend/src/services/reservationService.ts
import axios from 'axios'
import { Reservation, CreateReservationDto, UpdateReservationDto, ReservationQuery } from '@shared-types/reservation';

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://192.168.1.57:1168'

const apiClient = axios.create({
    baseURL: VIP_BASE_URL,
    timeout: 10000,
})

// Add request interceptor to include JWT token
apiClient.interceptors.request.use((config) => {
    const token = localStorage.getItem('auth_token')
    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
})


class ReservationService {
    async createReservation(data: CreateReservationDto): Promise<Reservation> {
        const response = await apiClient.post<{ data: Reservation }>('/api/reservations', data)
        return response.data.data
    }

    async getAllReservations(query?: ReservationQuery): Promise<Reservation[]> {
        const response = await apiClient.get<{ data: Reservation[] }>('/api/reservations', {
            params: query,
        })
        return response.data.data
    }

    async getActiveReservations(): Promise<Reservation[]> {
        const response = await apiClient.get<{ data: Reservation[] }>('/api/reservations/active')
        return response.data.data
    }

    async getReservationById(id: string): Promise<Reservation> {
        const response = await apiClient.get<{ data: Reservation }>(`/api/reservations/${id}`)
        return response.data.data
    }

    async updateReservation(id: string, data: UpdateReservationDto): Promise<Reservation> {
        const response = await apiClient.put<{ data: Reservation }>(
            `/api/reservations/${id}`,
            data
        )
        return response.data.data
    }

    async cancelReservation(id: string): Promise<Reservation> {
        const response = await apiClient.delete<{ data: Reservation }>(`/api/reservations/${id}`)
        return response.data.data
    }

    async markReservationAsActive(id: string): Promise<Reservation> {
        const response = await apiClient.patch<{ data: Reservation }>(
            `/api/reservations/${id}/active`
        )
        return response.data.data
    }

    async markReservationAsCompleted(id: string): Promise<Reservation> {
        const response = await apiClient.patch<{ data: Reservation }>(
            `/api/reservations/${id}/completed`
        )
        return response.data.data
    }
}

export const reservationService = new ReservationService()
export default reservationService
