import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import { User } from '@shared-types/index'
import { authApi } from '../api/auth'

interface UserState {
  currentUser: Omit<User, 'isActive'> & { token?: string } | null
}

const initialState: UserState = {
  currentUser: null,
}

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUser: (state, action: PayloadAction<Omit<User, 'isActive'> & { token?: string }>) => {
      state.currentUser = action.payload
    },
    setToken: (state, action: PayloadAction<string>) => {
      if (state.currentUser) {
        state.currentUser.token = action.payload
      }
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
          const { user, token } = action.payload.data
          state.currentUser = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            token,
          }
        }
      )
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
