import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { persistReducer, persistStore } from 'redux-persist'
import storage from 'redux-persist/lib/storage'
import alertReducer from './slice/alertSlice'
import cartReducer from './slice/cartSlice'
import userReducer from './slice/userSlice'

import { tuyaApi } from './api/tuyaApi'
import { downloadPdf } from './api/downloadPdf'

const rootReducer = combineReducers({
  alert: alertReducer,
  cart: cartReducer,
  user: userReducer,
  [tuyaApi.reducerPath]: tuyaApi.reducer,
  [downloadPdf.reducerPath]: downloadPdf.reducer,
})

const persistConfig = {
  key: '168Billiard-root',
  storage,
  whitelist: ['user'],
}

const persistedReducer = persistReducer(persistConfig, rootReducer)

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    })
      .concat(tuyaApi.middleware as any)
      .concat(downloadPdf.middleware as any),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

export const persistor = persistStore(store)
