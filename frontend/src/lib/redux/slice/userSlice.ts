import { createSlice, PayloadAction } from '@reduxjs/toolkit'

interface User {
  uid: string
  name: string
  email: string
  role: 'employee' | 'admin'
}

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
    clearUser: (state) => {
      state.currentUser = null
    },
  },
})

export const { setUser, clearUser } = userSlice.actions

export default userSlice.reducer
