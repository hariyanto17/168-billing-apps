import { ApiResponseSuccess } from '@/utils/interface'
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP_BASE_URL =
    process.env.NEXT_PUBLIC_VIP1_BACKEND_URL || 'http://localhost:3001'


export interface Reservation {
    id: string
    autoTurnOn: boolean
    createBy: string
    createdAt: string
    customerName: string
    location: string
    phoneNumber: string
    startTime: number
    endTime: number
    tableId: string
    table?: {
        id: string
        name: string
        switch: number
    }
    totalHours: number
    status: 'pending' | 'active' | 'completed' | 'cancelled'
    notes?: string
    updatedAt: string
}

export interface CreateReservationRequest {
    autoTurnOn?: boolean
    createBy: string
    customerName: string
    location: string
    phoneNumber: string
    startTime: number
    endTime?: number
    tableId: string
    totalHours: number
    notes?: string
    createdAt?: Date
}


export const reservationApi = createApi({
    reducerPath: 'reservationApi',
    baseQuery: fetchBaseQuery({
        baseUrl: VIP_BASE_URL,
    }),
    tagTypes: ['Reservation'],
    endpoints: (builder) => ({
        // Reservations
        getReservations: builder.query<ApiResponseSuccess<Reservation[]>, void>({
            query: () => '/api/reservations',
            providesTags: ['Reservation'],
        }),

        createReservation: builder.mutation<Reservation, CreateReservationRequest>({
            query: (payload) => ({
                url: '/api/reservations',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['Reservation'],
        }),

        updateReservation: builder.mutation<
            Reservation,
            { id: string; data: Partial<CreateReservationRequest> }
        >({
            query: ({ id, data }) => ({
                url: `/api/reservations/${id}`,
                method: 'PUT',
                body: data,
            }),
            invalidatesTags: (result, error, { id }) => [
                { type: 'Reservation', id },
                'Reservation',
            ],
        }),
        deleteReservation: builder.mutation<void, string>({
            query: (id) => ({
                url: `/api/reservations/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['Reservation'],
        }),
    }),
})

export const { useGetReservationsQuery, useCreateReservationMutation, useUpdateReservationMutation, useDeleteReservationMutation } =
    reservationApi    