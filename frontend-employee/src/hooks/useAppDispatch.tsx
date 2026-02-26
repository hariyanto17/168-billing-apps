'use client'

import { showAlert } from '@/lib/redux/slice/alertSlice'
import {
  addToCart,
  clearCart,
  decrementQuantity,
  incrementQuantity,
} from '@/lib/redux/slice/cartSlice'
import { clearUser } from '@/lib/redux/slice/userSlice'
import { Product } from '@/utils/interface'
import { useDispatch } from 'react-redux'

export const useAppDispatch = () => {
  const dispatch = useDispatch()

  const showSuccessAlert = (title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'success' }))
  }

  const showErrorAlert = (title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'error' }))
  }

  const showInfoAlert = (title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'info' }))
  }

  const showWarningAlert = (title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'warning' }))
  }

  const addProductToCart = (product: Product) => {
    dispatch(addToCart(product))
  }

  const incrementProductQuantity = (productId: string) => {
    dispatch(incrementQuantity(productId))
  }

  const decrementProductQuantity = (productId: string) => {
    dispatch(decrementQuantity(productId))
  }

  const clearproductCart = () => {
    dispatch(clearCart())
  }

  const clearcurrentUserData = () => {
    dispatch(clearUser())
  }

  return {
    showSuccessAlert,
    showErrorAlert,
    showInfoAlert,
    showWarningAlert,
    addProductToCart,
    incrementProductQuantity,
    decrementProductQuantity,
    clearproductCart,
    clearcurrentUserData,
  }
}
