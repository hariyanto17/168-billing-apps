import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

const VIP_BASE_URL =
  process.env.NEXT_PUBLIC_VIP_BACKEND_URL || 'http://192.168.1.57:1168'

export interface Table {
  id: string
  name: string
  switch: number
  type: 'ps' | 'vip1' | 'vip2'
  pricingTiers: any[]
  createdAt: string
  updatedAt: string
}

export interface Promo {
  id: string
  name: string
  totalHour: number
  price: number
  promoCode?: string
  createdAt: string
  updatedAt: string
}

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
  tableNumber: number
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
  tableNumber: number
  totalHours: number
  notes?: string
  createdAt?: Date
}

export const tablesPromoApi = createApi({
  reducerPath: 'tablesPromoApi',
  baseQuery: fetchBaseQuery({
    baseUrl: VIP_BASE_URL,
  }),
  tagTypes: ['Table', 'Promo', 'Reservation'],
  endpoints: (builder) => ({
    // Tables
    getTables: builder.query<Table[], void>({
      query: () => '/api/tables',
      providesTags: ['Table'],
    }),

    getTableById: builder.query<Table, string>({
      query: (id) => `/api/tables/${id}`,
      providesTags: (result, error, id) => [{ type: 'Table', id }],
    }),

    // Promos
    getPromos: builder.query<Promo[], void>({
      query: () => '/api/promos',
      providesTags: ['Promo'],
    }),

    getPromoById: builder.query<Promo, string>({
      query: (id) => `/api/promos/${id}`,
      providesTags: (result, error, id) => [{ type: 'Promo', id }],
    }),

    // Reservations
    getReservations: builder.query<Reservation[], void>({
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
        method: 'PATCH',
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

    // Table Mutations
    upsertTable: builder.mutation<Table, Partial<Table>>({
      query: (payload) => ({
        url: '/api/tables',
        method: 'POST',
        body: payload,
      }),
      invalidatesTags: ['Table'],
    }),

    updateTable: builder.mutation<Table, { id: string; data: Partial<Table> }>({
      query: ({ id, data }) => ({
        url: `/api/tables/${id}`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'Table', id }, 'Table'],
    }),

    deleteTable: builder.mutation<void, string>({
      query: (id) => ({
        url: `/api/tables/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Table'],
    }),

    // Promo Mutations
    upsertPromo: builder.mutation<Promo, Partial<Promo>>({
      query: (payload) => ({
        url: '/api/promos',
        method: 'POST',
        body: payload,
      }),
      invalidatesTags: ['Promo'],
    }),

    updatePromo: builder.mutation<Promo, { id: string; data: Partial<Promo> }>({
      query: ({ id, data }) => ({
        url: `/api/promos/${id}`,
        method: 'PATCH',
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'Promo', id }, 'Promo'],
    }),

    deletePromo: builder.mutation<void, string>({
      query: (id) => ({
        url: `/api/promos/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Promo'],
    }),
  }),
})

export const {
  useGetTablesQuery,
  useGetTableByIdQuery,
  useGetPromosQuery,
  useGetPromoByIdQuery,
  useGetReservationsQuery,
  useCreateReservationMutation,
  useUpdateReservationMutation,
  useDeleteReservationMutation,
  useUpsertTableMutation,
  useUpdateTableMutation,
  useDeleteTableMutation,
  useUpsertPromoMutation,
  useUpdatePromoMutation,
  useDeletePromoMutation,
} = tablesPromoApi
