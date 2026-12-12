'use client'

import { errorMessage } from "@/utils/errorMessage"
import { useEffect } from "react"
import { useAppDispatch } from "./useAppDispatch"


export const useErrorHandler = (isError: boolean, error: unknown) => {
    const { showErrorAlert } = useAppDispatch()
    useEffect(() => {

        if (isError && error) {
            const message = errorMessage(error)
            if (typeof message === 'string') {
                showErrorAlert('Terjadi Kesalahan', message)
            } else {
                showErrorAlert(message.title, message.message)
            }
        }
    }, [isError, error, showErrorAlert])


    return true
}