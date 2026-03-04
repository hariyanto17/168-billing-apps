'use client'

import { TransactionDoc, getSafeDate } from '@/utils/interface'
import React, { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'

interface TransactionDetail extends TransactionDoc {
  id: string
  items?: any[]
}

interface PopularTableBarChartProps {
  transactions: TransactionDetail[]
  transactionType?: 'PS' | 'vip1' | 'vip2'
}

interface TableData {
  tableNumber: string
  displayName: string
  count: number
}

const PopularTableBarChart = ({
  transactions,
  transactionType,
}: PopularTableBarChartProps) => {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })

  // Tentukan title berdasarkan transaction type
  const getTitleAndLabel = () => {
    switch (transactionType) {
      case 'PS':
        return { title: 'PlayStation Paling Laris', label: 'PS' }
      case 'vip1':
        return { title: 'Meja Billiard VIP 1 Paling Laris', label: 'Meja' }
      case 'vip2':
        return { title: 'Meja Billiard VIP 2 Paling Laris', label: 'Meja' }
      default:
        return { title: 'Meja/Mesin Paling Laris', label: 'Meja' }
    }
  }

  const { title, label } = getTitleAndLabel()

  // Helper function untuk ekstrak nomor dari tableNumber
  const extractTableNumber = (table: any) => {
    if (typeof table === 'number') return table.toString()
    if (typeof table === 'string') {
      // Format: "vip-1-3" atau "PS 3"
      // Ambil nomor terakhir
      const match = table.match(/\d+$/)
      return match ? match[0] : table
    }
    return ''
  }

  useEffect(() => {
    if (!containerRef.current) return

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return
      const { width, height } = entries[0].contentRect
      setDimensions({ width, height })
    })

    resizeObserver.observe(containerRef.current)

    return () => resizeObserver.disconnect()
  }, [])

  // Helper to get Date from transaction (handles both Firebase Timestamp and regular Date)
  const getTrxDate = (dateValue: Date | string | undefined): Date => {
    if (!dateValue) return new Date()
    // If it's a Firebase Timestamp (has toDate method)
    if (typeof dateValue === 'object' && 'toDate' in dateValue) {
      return (dateValue as any).toDate()
    }
    // If it's already a Date object
    if (dateValue instanceof Date) return dateValue
    // If it's a string or number
    return new Date(dateValue)
  }

  useEffect(() => {
    if (
      !transactions ||
      transactions.length === 0 ||
      !svgRef.current ||
      !tooltipRef.current ||
      dimensions.width === 0
    )
      return

    // 1. Proses Data: Agregasi jumlah transaksi per meja/mesin
    let filteredTransactions = transactions

    // Filter berdasarkan transaction type jika ada
    if (transactionType) {
      filteredTransactions = transactions.filter(
        (trx) => (trx.transactionType || trx.location) === transactionType
      )
    }

    // Jika tidak ada data yang terfilter, tampilkan pesan
    if (filteredTransactions.length === 0) {
      const svg = d3.select(svgRef.current)
      svg.selectAll('*').remove()
      svg
        .append('text')
        .attr('x', 50)
        .attr('y', 50)
        .style('fill', '#9ca3af')
        .style('font-size', '14px')
        .text('Tidak ada data untuk tipe transaksi ini')
      return
    }

    const tableCounts: Record<string, number> = {}
    filteredTransactions.forEach((trx) => {
      // Use switch for PostgreSQL, fallback to tableNumber for Firebase
      const tableNum = trx.switch || trx.tableNumber
      if (tableNum) {
        const tableStr = tableNum.toString().split('-').pop()
        tableCounts[tableStr] = (tableCounts[tableStr] || 0) + 1
      }
    })

    const data: TableData[] = Object.entries(tableCounts)
      .map(([tableNumber, count]) => ({
        tableNumber,
        displayName: extractTableNumber(tableNumber),
        count,
      }))
      .sort((a, b) => b.count - a.count) // Urutkan dari yang paling laris
      .slice(0, 8)

    // 2. Setup D3 Chart
    const svg = d3.select(svgRef.current)
    const tooltip = d3.select(tooltipRef.current)
    svg.selectAll('*').remove() // Bersihkan SVG sebelum menggambar ulang

    const margin = { top: 40, right: 30, bottom: 50, left: 40 }
    const width = dimensions.width - margin.left - margin.right
    const height = 300 - margin.top - margin.bottom

    const chart = svg
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // 3. Definisikan Skala (Scales)
    const x = d3
      .scaleBand()
      .domain(data.map((d) => d.tableNumber))
      .range([0, width])
      .padding(0.2)

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => d.count) || 0])
      .range([height, 0])

    // 4. Gambar Sumbu (Axes)
    const xAxis = d3.axisBottom(x)
    const yAxis = d3.axisLeft(y).ticks(5)

    chart
      .append('g')
      .attr('transform', `translate(0,${height})`)
      .call(xAxis)
      .selectAll('text')
      .style('fill', '#9ca3af')
    chart.append('g').call(yAxis).selectAll('text').style('fill', '#9ca3af')

    // 5. Gambar Batang (Bars)
    chart
      .selectAll('.bar')
      .data(data)
      .enter()
      .append('rect')
      .attr('class', 'bar')
      .attr('x', (d) => x(d.tableNumber)!)
      .attr('width', x.bandwidth())
      .attr('fill', '#34d399')
      // Atribut awal untuk animasi
      .attr('y', height)
      .attr('height', 0)
      // Event listeners untuk tooltip
      .on('mouseover', function (event, d) {
        d3.select(this).attr('fill', '#a7f3d0') // Warna highlight
        tooltip
          .style('opacity', 1)
          .html(
            `${label} <strong>${d.displayName}</strong><br/><strong>${d.count}</strong> kunjungan`
          )
      })
      .on('mousemove', function (event) {
        const [xPos, yPos] = d3.pointer(event, containerRef.current)
        tooltip.style('left', `${xPos + 15}px`).style('top', `${yPos - 28}px`)
      })
      .on('mouseout', function () {
        d3.select(this).attr('fill', '#34d399') // Kembali ke warna asli
        tooltip.style('opacity', 0)
      })
      // Animasi "tumbuh"
      .transition()
      .duration(800)
      .delay((d, i) => i * 50) // Jeda agar bar muncul berurutan
      .attr('y', (d) => y(d.count))
      .attr('height', (d) => height - y(d.count))
  }, [transactions, dimensions, transactionType])

  return (
    <div
      ref={containerRef}
      className="card relative col-span-1 p-6 md:col-span-2"
    >
      <h2 className="text-accent-silver mb-4 text-xl font-semibold">{title}</h2>
      <div className="flex w-full justify-center">
        <svg ref={svgRef}></svg>
      </div>
      <div
        ref={tooltipRef}
        className="pointer-events-none absolute rounded-md bg-gray-800 p-2 text-sm text-white opacity-0 shadow-lg transition-opacity"
      ></div>
    </div>
  )
}

export default PopularTableBarChart
