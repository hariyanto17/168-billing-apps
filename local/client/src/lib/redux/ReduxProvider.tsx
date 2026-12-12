'use client'

import React from 'react'
import { Provider } from 'react-redux'
import { PersistGate } from 'redux-persist/integration/react'
import { useEffect } from 'react'
import { persistor, store } from './store'

interface ReduxProviderProps {
  children: React.ReactNode
}

export const ReduxProvider = ({ children }: ReduxProviderProps) => {
  useEffect(() => {
    localStorage.removeItem('persist:168Billiard-root')
  }, [])

  return (
    <Provider store={store}>
      <PersistGate persistor={persistor}>{children}</PersistGate>
    </Provider>
  )
}
