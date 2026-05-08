import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { persistReducer, persistStore } from 'redux-persist'
import AsyncStorage from '@react-native-async-storage/async-storage';
import alertReducer from './slice/alertSlice'
import userReducer from './slice/userSlice'
import productOrderReducer from './slice/productOrderSlice'
import settingsReducer from './slice/settingsSlice'

import { authApi } from './api/auth'
import { transactionApi } from './api/transactionApi'
import { tablesApi } from './api/tablesApi'
import { usersApi } from './api/usersApi'
import { promoApi } from './api/promoApi'
import { reservationApi } from './api/reservationApi'
import { pricingTierApi } from './api/pricingTierApi'
import { tablePriceApi } from './api/tablePrice'
import { productOrderApi } from './api/productOrderApi'

const rootReducer = combineReducers({
  alert: alertReducer,
  user: userReducer,
  productOrder: productOrderReducer,
  settings: settingsReducer,
  [authApi.reducerPath]: authApi.reducer,
  [transactionApi.reducerPath]: transactionApi.reducer,
  [tablesApi.reducerPath]: tablesApi.reducer,
  [usersApi.reducerPath]: usersApi.reducer,
  [promoApi.reducerPath]: promoApi.reducer,
  [reservationApi.reducerPath]: reservationApi.reducer,
  [pricingTierApi.reducerPath]: pricingTierApi.reducer,
  [tablePriceApi.reducerPath]: tablePriceApi.reducer,
  [productOrderApi.reducerPath]: productOrderApi.reducer,
})

const persistConfig = {
  key: '168Billiard-root',
  storage : AsyncStorage,
  whitelist: ['user', 'settings'],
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
      .concat(tablesApi.middleware)
      .concat(usersApi.middleware)
      .concat(promoApi.middleware)
      .concat(reservationApi.middleware)
      .concat(pricingTierApi.middleware)
      .concat(tablePriceApi.middleware)
      .concat(productOrderApi.middleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

export const persistor = persistStore(store)
