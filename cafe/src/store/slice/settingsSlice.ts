import { createSlice, PayloadAction } from '@reduxjs/toolkit'

export type ColorPreference = 'light' | 'dark'
export type FontSizePreference = 'kecil' | 'sedang' | 'besar'

interface SettingsState {
  colorPreference: ColorPreference
  fontSize: FontSizePreference
}

const initialState: SettingsState = {
  colorPreference: 'light',
  fontSize: 'sedang',
}

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    setColorPreference: (state, action: PayloadAction<ColorPreference>) => {
      state.colorPreference = action.payload
    },
    setFontSize: (state, action: PayloadAction<FontSizePreference>) => {
      state.fontSize = action.payload
    },
  },
})

export const { setColorPreference, setFontSize } = settingsSlice.actions

export default settingsSlice.reducer