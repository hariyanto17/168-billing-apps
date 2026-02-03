// frontend/src/hooks/useTransactions.ts
/**
 * Hook untuk mengambil transactions
 * Untuk employee: menggunakan API Backend-VIP-1 (PostgreSQL)
 * Untuk admin: menggunakan Firestore
 */

import { useSelector } from 'react-redux'
import { RootState } from '@/lib/redux/store'
import { useState, useEffect } from 'react'
import employeeApiClient from '@/services/employeeApiClient'
import { firestoreDb } from '@/config/firebase'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { TransactionDoc } from '@/utils/interface'
import { getSafeDate } from '@/utils/getSafeDate'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'

export interface PaymentData {
  id: string
  date: string
  amount: number
  paymentType: 'tunai' | 'qris'
  timestamp: number
  slotId?: number
  transactionType: 'ps' | 'vip1' | 'vip2'
  startTime?: Date
  endTime?: Date
  relatedTransactionId?: string
}

export const useTransactions = (daysBack: number = 30) => {
  const [transactions, setTransactions] = useState<PaymentData[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { currentUser } = useSelector((state: RootState) => state.user)

  useEffect(() => {
    const fetchTransactions = async () => {
      if (!currentUser) return

      setIsLoading(true)
      setError(null)

      try {
        // Employee: use API
        if (currentUser.role === 'employee') {
          const oneMonthAgo = new Date()
          oneMonthAgo.setDate(oneMonthAgo.getDate() - daysBack)
          oneMonthAgo.setHours(0, 0, 0, 0)

          const apiTransactions = await employeeApiClient.getTransactions({
            startDate: oneMonthAgo.toISOString(),
            createBy: currentUser.name,
          })

          const mappedData: PaymentData[] = apiTransactions.map((tx: any) => {
            const transactionDate = new Date(tx.createdAt)
            // Business day adjustment
            if (transactionDate.getHours() < 4) {
              transactionDate.setDate(transactionDate.getDate() - 1)
            }

            return {
              id: tx.id,
              date: toYYYYMMDD(transactionDate),
              amount: tx.totalAmount,
              paymentType: tx.paymentType,
              timestamp: transactionDate.getTime(),
              transactionType: tx.transactionType,
              startTime: tx.startTime ? new Date(tx.startTime) : undefined,
              endTime: tx.endTime ? new Date(tx.endTime) : undefined,
              relatedTransactionId: tx.relatedTransactionId,
            }
          })

          setTransactions(mappedData.sort((a, b) => a.timestamp - b.timestamp))
        }
        // Admin: use Firestore
        else if (currentUser.role === 'admin') {
          const transactionsCollection = collection(firestoreDb, 'transactions')
          const oneMonthAgo = new Date()
          oneMonthAgo.setDate(oneMonthAgo.getDate() - daysBack)
          oneMonthAgo.setHours(0, 0, 0, 0)

          const transactionsQuery = query(
            transactionsCollection,
            where('createdAt', '>=', oneMonthAgo)
          )

          const querySnapshot = await getDocs(transactionsQuery)
          const fetchedPayments = querySnapshot.docs.map((doc) => {
            const data = doc.data() as TransactionDoc
            const transactionDate = getSafeDate(data.createdAt)

            // Business day adjustment
            if (transactionDate.getHours() < 4) {
              transactionDate.setDate(transactionDate.getDate() - 1)
            }

            return {
              id: doc.id,
              date: toYYYYMMDD(transactionDate),
              amount: data.totalAmount,
              paymentType: data.paymentType,
              timestamp: transactionDate.getTime(),
              transactionType: data.transactionType.toLowerCase() as
                | 'ps'
                | 'vip1'
                | 'vip2',
              startTime: getSafeDate(data.startTime),
              endTime: getSafeDate(data.endTime),
              relatedTransactionId: data.relatedTransactionId,
            }
          })

          setTransactions(
            fetchedPayments.sort((a, b) => a.timestamp - b.timestamp)
          )
        }
      } catch (err: any) {
        console.error('[useTransactions] Error:', err)
        setError(err.message || 'Failed to fetch transactions')
      } finally {
        setIsLoading(false)
      }
    }

    fetchTransactions()
  }, [currentUser, daysBack])

  return { transactions, isLoading, error, refetch: () => {} }
}
