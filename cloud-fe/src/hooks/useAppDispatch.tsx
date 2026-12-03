'use client'

import { showAlert } from '@/lib/redux/slice/alertSlice'

import { clearUser } from '@/lib/redux/slice/userSlice'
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

  const clearcurrentUserData = () => {
    dispatch(clearUser())
  }

  return {
    showSuccessAlert,
    showErrorAlert,
    showInfoAlert,
    showWarningAlert,
    clearcurrentUserData,
  }
}
