import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import { User } from '@shared-types/index'
import { authApi } from '../api/auth'

interface UserState {
  currentUser: User & {
    globalUserId?: string
    organizationId?: string
    branchId?: string
    deviceId?: string
    permissions?: string[]
    branch?: {
      id: string
      code: string
      name: string
      businessTimezone: string
    }
  } | null
}

const initialState: UserState = {
  currentUser: null,
}

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUser: (state, action: PayloadAction<UserState['currentUser']>) => {
      state.currentUser = action.payload
    },
    clearUser: (state) => {
      state.currentUser = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(
        authApi.endpoints.login.matchFulfilled,
        (state, action) => {
          state.currentUser = action.payload.data.user
        }
      )
      .addMatcher(authApi.endpoints.me.matchFulfilled, (state, action) => {
        state.currentUser = action.payload.user
      })
      .addMatcher(authApi.endpoints.me.matchRejected, (state, action) => {
        const payload = action.payload
        if (
          payload &&
          typeof payload === 'object' &&
          'status' in payload &&
          payload.status === 401
        ) {
          state.currentUser = null
        }
      })
      .addMatcher(
        authApi.endpoints.login.matchRejected,
        (state) => {
          state.currentUser = null
        }
      )
  },
})

export const { setUser, clearUser } = userSlice.actions

export default userSlice.reducer
