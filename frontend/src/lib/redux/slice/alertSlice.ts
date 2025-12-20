import { createSlice, PayloadAction } from '@reduxjs/toolkit'

type AlertType = 'success' | 'error' | 'info' | 'warning'
type ToastDismissal = 'auto' | 'manual'
type AnimationState = 'in' | 'out' | 'hidden'

export interface ToastOptions {
  title: string
  description?: string
  type?: AlertType
  dismissal?: ToastDismissal
  duration?: number
}

interface AlertState {
  animationState: AnimationState
  title: string
  description?: string
  type: AlertType
  dismissal: ToastDismissal
}

const initialState: AlertState = {
  animationState: 'hidden',
  title: '',
  description: undefined,
  type: 'info',
  dismissal: 'auto',
}

const alertSlice = createSlice({
  name: 'alert',
  initialState,
  reducers: {
    showAlert(state, action: PayloadAction<ToastOptions>) {
      state.animationState = 'in'
      state.title = action.payload.title
      state.description = action.payload.description
      state.type = action.payload.type ?? 'info'
      state.dismissal = action.payload.dismissal ?? 'auto'
    },
    hideAlert(state) {
      state.animationState = 'out'
    },
    resetAlert(state) {
      state.animationState = 'hidden'
    },
  },
})

export const { showAlert, hideAlert, resetAlert } = alertSlice.actions

export default alertSlice.reducer
