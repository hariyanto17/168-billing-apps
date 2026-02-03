import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { persistReducer, persistStore } from 'redux-persist'
import storage from 'redux-persist/lib/storage'
import alertReducer from './slice/alertSlice'
import cartReducer from './slice/cartSlice'
import userReducer from './slice/userSlice'

import { authApi } from './api/auth'
import { transactionApi } from './api/transactionApi'
import { tablesPromoApi } from './api/tablesPromoApi'
import { usersApi } from './api/usersApi'

const rootReducer = combineReducers({
  alert: alertReducer,
  cart: cartReducer,
  user: userReducer,
  [authApi.reducerPath]: authApi.reducer,
  [transactionApi.reducerPath]: transactionApi.reducer,
  [tablesPromoApi.reducerPath]: tablesPromoApi.reducer,
  [usersApi.reducerPath]: usersApi.reducer,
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
    (
      getDefaultMiddleware({
        serializableCheck: {
          ignoredActions: ['persist/PERSIST'],
          ignoredPaths: ['_persist'],
        },
      }) as any
    )
      .concat(authApi.middleware)
      .concat(transactionApi.middleware)
      .concat(tablesPromoApi.middleware)
      .concat(usersApi.middleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

export const persistor = persistStore(store)
