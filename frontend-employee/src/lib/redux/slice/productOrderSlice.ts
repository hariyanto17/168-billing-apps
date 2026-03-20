import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import type { ProductOrder } from '../api/productOrderApi'

interface ProductOrderState {
    pendingOrders: ProductOrder[]
    confirmedOrders: ProductOrder[]
    isNewProduct: boolean
}

const initialState: ProductOrderState = {
    pendingOrders: [],
    confirmedOrders: [],
    isNewProduct: false,
}

const productOrderSlice = createSlice({
    name: 'productOrder',
    initialState,
    reducers: {
        setPendingOrders: (state, action: PayloadAction<ProductOrder[]>) => {
            state.pendingOrders = action.payload
        },
        setConfirmedOrders: (state, action: PayloadAction<ProductOrder[]>) => {
            state.confirmedOrders = action.payload
        },
        addPendingOrder: (state, action: PayloadAction<ProductOrder>) => {
            // Add to beginning of array
            state.pendingOrders = [action.payload, ...state.pendingOrders]
            // Set isNewProduct to true to trigger notification
            state.isNewProduct = true
        },
        addConfirmedOrder: (state, action: PayloadAction<ProductOrder>) => {
            // Add to beginning of array
            state.confirmedOrders = [action.payload, ...state.confirmedOrders]
            // Set isNewProduct to true to trigger notification
            state.isNewProduct = true
        },
        removePendingOrder: (state, action: PayloadAction<string>) => {
            state.pendingOrders = state.pendingOrders.filter(
                (order) => order.id !== action.payload
            )
        },
        moveToConfirmed: (
            state,
            action: PayloadAction<{ orderId: string; order: ProductOrder }>
        ) => {
            // Remove from pending
            state.pendingOrders = state.pendingOrders.filter(
                (order) => order.id !== action.payload.orderId
            )
            // Add to confirmed (with confirmed status)
            state.confirmedOrders = [
                { ...action.payload.order, status: 'confirmed' as const },
                ...state.confirmedOrders,
            ]
        },
        clearNewProductFlag: (state) => {
            state.isNewProduct = false
        },
        resetProductOrders: (state) => {
            state.pendingOrders = []
            state.confirmedOrders = []
            state.isNewProduct = false
        },
    },
})

export const {
    setPendingOrders,
    setConfirmedOrders,
    addPendingOrder,
    addConfirmedOrder,
    removePendingOrder,
    moveToConfirmed,
    clearNewProductFlag,
    resetProductOrders,
} = productOrderSlice.actions

export default productOrderSlice.reducer
