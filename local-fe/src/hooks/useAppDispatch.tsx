'use client'

import { showAlert } from '@/lib/redux/slice/alertSlice'
import { clearUser } from '@/lib/redux/slice/userSlice'
import { useDispatch as useDispatchOrig, useSelector, TypedUseSelectorHook } from 'react-redux'
import type { RootState, AppDispatch } from '@/lib/redux/store'

// Typed hooks for Redux
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector

export const useAppDispatch = () => {
  const dispatch = useDispatchOrig<AppDispatch>()

  // Return dispatch with typed actions + helper methods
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

  const clearcurrentUserData = () => {
    dispatch(clearUser())
  }

  return {
    dispatch,
    showSuccessAlert,
    showErrorAlert,
    showInfoAlert,
    showWarningAlert,
    clearcurrentUserData,
  }
}
