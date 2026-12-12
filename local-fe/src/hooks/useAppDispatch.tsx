'use client'

import { useCallback } from 'react'
import { showAlert } from '@/lib/redux/slice/alertSlice'
import { clearUser } from '@/lib/redux/slice/userSlice'
import { useDispatch as useDispatchOrig, useSelector, TypedUseSelectorHook } from 'react-redux'
import type { RootState, AppDispatch } from '@/lib/redux/store'

// Typed hooks for Redux
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector

export const useAppDispatch = () => {
  const dispatch = useDispatchOrig<AppDispatch>()

  // Return dispatch with typed actions + helper methods
  const showSuccessAlert = useCallback((title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'success' }))
  }, [dispatch])

  const showErrorAlert = useCallback((title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'error' }))
  }, [dispatch])

  const showInfoAlert = useCallback((title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'info' }))
  }, [dispatch])

  const showWarningAlert = useCallback((title: string, description?: string) => {
    dispatch(showAlert({ title, description, type: 'warning' }))
  }, [dispatch])

  const clearcurrentUserData = useCallback(() => {
    dispatch(clearUser())
  }, [dispatch])

  return {
    dispatch,
    showSuccessAlert,
    showErrorAlert,
    showInfoAlert,
    showWarningAlert,
    clearcurrentUserData,
  }
}
