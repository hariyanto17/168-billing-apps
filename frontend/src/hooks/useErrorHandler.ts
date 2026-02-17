'use client'

import { errorMessage } from "@/utils/errorMessage"
import { useEffect } from "react"
import { useAppDispatch } from "./useAppDispatch"


export const useErrorHandler = (isError: boolean, error: unknown) => {
    const { showErrorAlert } = useAppDispatch()
    useEffect(() => {

        if (isError && error) {
            const message = errorMessage(error)
            showErrorAlert('Terjadi Kesalahan', message)
        }
    }, [isError, error])


    return true
}