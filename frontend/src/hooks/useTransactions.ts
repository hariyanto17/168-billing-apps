
import { useGetTransactionsQuery } from '@/lib/redux/api/transactionApi'
import { RootState } from '@/lib/redux/store'
import { transactionService } from '@/services/transactionService'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

export interface PaymentData {
  id: string
  date: string
  amount: number
  paymentType: 'tunai' | 'qris' | 'bb'
  timestamp: number
  slotId?: number
  transactionType: 'ps' | 'vip1' | 'vip2'
  startTime?: Date
  endTime?: Date
  relatedTransactionId?: string
}

export const useTransactions = (daysBack: number = 30) => {
  const [transactions, setTransactions] = useState<PaymentData[]>([])
  const [error, setError] = useState<string | null>(null)
  const { currentUser } = useSelector((state: RootState) => state.user)
  const { data: apiTransactions } = useGetTransactionsQuery(undefined, {
    skip: currentUser?.role !== 'employee',
  })

  useEffect(() => {
    const fetchTransactions = async () => {
      if (!currentUser) return

      setError(null)

      try {
        // Employee: use RTK Query data
        if (currentUser.role === 'employee') {
          if (
            apiTransactions &&
            typeof apiTransactions === 'object' &&
            apiTransactions.status === 'success' &&
            Array.isArray(apiTransactions.data)
          ) {
            const mappedData: PaymentData[] = apiTransactions.data.map((tx: any) => {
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
          } else {
            setTransactions([])
          }
        }
        // Admin: use VIP-1 API directly
        else if (currentUser.role === 'admin') {
          const allTransactions = await transactionService.getAllTransactions()

          // Filter transactions from last N days
          const oneMonthAgo = new Date()
          oneMonthAgo.setDate(oneMonthAgo.getDate() - daysBack)
          oneMonthAgo.setHours(0, 0, 0, 0)

          const fetchedPayments = allTransactions
            .filter((tx) => new Date(tx.createdAt) >= oneMonthAgo)
            .map((tx) => {
              const transactionDate = new Date(tx.createdAt)

              // Business day adjustment
              if (transactionDate.getHours() < 4) {
                transactionDate.setDate(transactionDate.getDate() - 1)
              }

              return {
                id: tx.id,
                date: toYYYYMMDD(transactionDate),
                amount: tx.totalAmount,
                paymentType: tx.paymentType as 'tunai' | 'qris' | 'bb',
                timestamp: transactionDate.getTime(),
                transactionType: tx.transactionType.toLowerCase() as
                  | 'ps'
                  | 'vip1'
                  | 'vip2',
                startTime: new Date(tx.startTime),
                endTime: new Date(tx.endTime),
                relatedTransactionId: tx.relatedTransactionId,
              }
            })

          setTransactions(
            fetchedPayments.sort((a, b) => a.timestamp - b.timestamp)
          )
        }
      } catch (err: any) {
        console.error('[useTransactions] Error:', err)
        setError(err.message || 'Failed to fetch transactions')
      }
    }

    fetchTransactions()
  }, [currentUser, daysBack, apiTransactions])

  return { transactions, error, refetch: () => { } }
}
