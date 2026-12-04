import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { persistReducer, persistStore } from 'redux-persist'
import storage from 'redux-persist/lib/storage'
import alertReducer from './slice/alertSlice'
import userReducer from './slice/userSlice'

import { authApi } from './api/auth'
import { configurationApi } from './api/configurationApi'
import { transactionApi } from './api/transactionApi'
import { tablesApi } from './api/tablesApi'
import { usersApi } from './api/usersApi'
import { promoApi } from './api/promoApi'
import { reservationApi } from './api/reservationApi'
import { pricingTierApi } from './api/pricingTierApi'
import { tablePriceApi } from './api/tablePrice'
import { suggestionApi } from './api/suggestionApi'
import { productApi, productCategoryApi } from './api/productApi'

const rootReducer = combineReducers({
  alert: alertReducer,
  user: userReducer,
  [authApi.reducerPath]: authApi.reducer,
  [configurationApi.reducerPath]: configurationApi.reducer,
  [transactionApi.reducerPath]: transactionApi.reducer,
  [tablesApi.reducerPath]: tablesApi.reducer,
  [usersApi.reducerPath]: usersApi.reducer,
  [promoApi.reducerPath]: promoApi.reducer,
  [reservationApi.reducerPath]: reservationApi.reducer,
  [pricingTierApi.reducerPath]: pricingTierApi.reducer,
  [tablePriceApi.reducerPath]: tablePriceApi.reducer,
  [suggestionApi.reducerPath]: suggestionApi.reducer,
  [productApi.reducerPath]: productApi.reducer,
  [productCategoryApi.reducerPath]: productCategoryApi.reducer,
})

const persistConfig = {
  key: '168Billiard-session-v2',
  storage,
  whitelist: [] as string[],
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
      .concat(configurationApi.middleware)
      .concat(transactionApi.middleware)
      .concat(tablesApi.middleware)
      .concat(usersApi.middleware)
      .concat(promoApi.middleware)
      .concat(reservationApi.middleware)
      .concat(pricingTierApi.middleware)
      .concat(tablePriceApi.middleware)
      .concat(suggestionApi.middleware)
      .concat(productApi.middleware)
      .concat(productCategoryApi.middleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

export const persistor = persistStore(store)
