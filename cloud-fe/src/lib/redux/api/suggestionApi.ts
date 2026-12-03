import { ApiResponseSuccess } from '@/utils/interface'
import { createApi } from '@reduxjs/toolkit/query/react'
import { disabledRemoteBaseQuery } from './disabledRemoteBaseQuery'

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

export const suggestionApi = createApi({
    reducerPath: 'suggestionApi',
    baseQuery: disabledRemoteBaseQuery,
    tagTypes: ['Suggestion'],
    endpoints: (builder) => ({
        // Get all suggestions
        getSuggestions: builder.query<ApiResponseSuccess<Suggestion[]>, void>({
            query: () => '/api/suggestions',
            providesTags: ['Suggestion'],
        }),

        // Create suggestion
        createSuggestion: builder.mutation<Suggestion, CreateSuggestionDto>({
            query: (payload) => ({
                url: '/api/suggestions',
                method: 'POST',
                body: payload,
            }),
            invalidatesTags: ['Suggestion'],
        }),

        // Update suggestion (for admin review)
        updateSuggestion: builder.mutation<Suggestion, { id: string; data: UpdateSuggestionDto }>({
            query: ({ id, data }) => ({
                url: `/api/suggestions/${id}`,
                method: 'PATCH',
                body: data,
            }),
            invalidatesTags: (result, error, { id }) => [{ type: 'Suggestion', id }, 'Suggestion'],
        }),

        // Delete suggestion
        deleteSuggestion: builder.mutation<void, string>({
            query: (id) => ({
                url: `/api/suggestions/${id}`,
                method: 'DELETE',
            }),
            invalidatesTags: ['Suggestion'],
        }),
    })
})

export const {
    useGetSuggestionsQuery,
    useCreateSuggestionMutation,
    useUpdateSuggestionMutation,
    useDeleteSuggestionMutation,
} = suggestionApi