import { UserDocs } from '@/utils/interface'
import { createSlice, PayloadAction } from '@reduxjs/toolkit'


type User = Omit<UserDocs, 'isActive'> & { token?: string }

interface UserState {
  currentUser: User | null
}

const initialState: UserState = {
  currentUser: null,
}

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUser: (state, action: PayloadAction<User>) => {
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
})

export const { setUser, clearUser } = userSlice.actions

export default userSlice.reducer
