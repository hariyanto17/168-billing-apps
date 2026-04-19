import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import type { ProductOrder } from '../api/productOrderApi'

interface ProductOrderState {
    pendingOrders: ProductOrder[]
    isNewProduct: boolean
}

const initialState: ProductOrderState = {
    pendingOrders: [],
    isNewProduct: false,
}

const productOrderSlice = createSlice({
    name: 'productOrder',
    initialState,
    reducers: {
        setPendingOrders: (state, action: PayloadAction<ProductOrder[]>) => {
            state.pendingOrders = action.payload
        },
        addPendingOrder: (state, action: PayloadAction<ProductOrder>) => {
            state.pendingOrders = [action.payload, ...state.pendingOrders]
            state.isNewProduct = true
        },
        removePendingOrder: (state, action: PayloadAction<string>) => {
            state.pendingOrders = state.pendingOrders.filter(
                (order) => order.id !== action.payload
            )
        },
        clearNewProductFlag: (state) => {
            state.isNewProduct = false
        },
        resetProductOrders: (state) => {
            state.pendingOrders = []
            state.isNewProduct = false
        },
    },
})

export const {
    setPendingOrders,
    addPendingOrder,
    removePendingOrder,
    clearNewProductFlag,
    resetProductOrders,
} = productOrderSlice.actions

export default productOrderSlice.reducer
