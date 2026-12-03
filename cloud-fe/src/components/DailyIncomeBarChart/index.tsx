'use client'

import { TransactionDoc, getSafeDate } from '@/utils/interface'
import { toYYYYMMDD } from '@/utils/toYYYYMMDD'
import React, { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'

interface TransactionDetail extends TransactionDoc {
  id: string
  durationSeconds?: number
  items?: any[]
}

interface DailyIncomeBarChartProps {
  transactions: TransactionDetail[]
}

interface DailyData {
  date: string
  PS: number
  vip1: number
  vip2: number
  PSduration: number
  vip1duration: number
  vip2duration: number
}

const DailyIncomeBarChart = ({ transactions }: DailyIncomeBarChartProps) => {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })
  const [startHour, setStartHour] = useState(11)
  const [endHour, setEndHour] = useState(3) // Default: 11 AM to 3 AM (overnight)
  const [endDate, setEndDate] = useState(new Date())
  const [startDate, setStartDate] = useState(() => {
    const date = new Date()
    date.setDate(date.getDate() - 30)
    return date
  })

  useEffect(() => {
    if (!containerRef.current) return

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return
      const { width } = entries[0].contentRect
      setDimensions({ width, height: 300 }) // Tinggi tetap
    })

    resizeObserver.observe(containerRef.current)
    return () => resizeObserver.disconnect()
  }, [])

  // Helper to get Date from transaction (handles both Firebase Timestamp and regular Date)
  const getTrxDate = (trx: TransactionDoc): Date => {
    const createdAt = trx.createdAt
    if (!createdAt) return new Date()
    // If it's a Firebase Timestamp (has toDate method)
    if (typeof createdAt === 'object' && 'toDate' in createdAt) {
      return (createdAt as any).toDate()
    }
    // If it's already a Date object
    if (createdAt instanceof Date) return createdAt
    // If it's a string or number
    return new Date(createdAt)
  }

  useEffect(() => {
    if (
      !transactions ||
      !svgRef.current ||
      !tooltipRef.current ||
      dimensions.width === 0
    )
      return

    // Filter transactions based on date and time
    const filteredTransactions = transactions.filter((trx) => {
      const trxDate = getTrxDate(trx)

      // --- Date Filter ---
      // Create a date for the day after the selected end date for an exclusive comparison
      const dayAfterEndDate = new Date(endDate)
      dayAfterEndDate.setDate(dayAfterEndDate.getDate() + 1)

      const isWithinDateRange =
        trxDate >= startDate && trxDate < dayAfterEndDate
      if (!isWithinDateRange) {
        return false
      }

      // --- Hour Filter ---
      const trxHour = trxDate.getHours()
      // Overnight range (e.g., 23:00 to 03:00)
      if (startHour > endHour) {
        return trxHour >= startHour || trxHour < endHour
      }
      // Same-day range (e.g., 11:00 to 18:00)
      return trxHour >= startHour && trxHour < endHour
    })

    // 1. Proses Data: Agregasi pendapatan dan durasi per hari berdasarkan tipe transaksi
    const incomeByDateAndType: Record<string, Record<string, number>> = {}
    const durationByDateAndType: Record<string, Record<string, number>> = {}

    filteredTransactions.forEach((trx) => {
      const trxDate = getTrxDate(trx)
      const dateStr = toYYYYMMDD(trxDate)
      // Use transactionType if available, otherwise fall back to location
      const type = (trx.transactionType || trx.location) as
        | 'PS'
        | 'vip1'
        | 'vip2'

      if (!incomeByDateAndType[dateStr]) {
        incomeByDateAndType[dateStr] = { PS: 0, vip1: 0, vip2: 0 }
        durationByDateAndType[dateStr] = { PS: 0, vip1: 0, vip2: 0 }
      }
      incomeByDateAndType[dateStr][type] =
        (incomeByDateAndType[dateStr][type] || 0) + trx.totalAmount
      durationByDateAndType[dateStr][type] =
        (durationByDateAndType[dateStr][type] || 0) + (trx.durationSeconds || 0)
    })

    const data: DailyData[] = Object.entries(incomeByDateAndType)
      .map(([date, income]) => ({
        date,
        PS: income.PS || 0,
        vip1: income.vip1 || 0,
        vip2: income.vip2 || 0,
        PSduration: durationByDateAndType[date].PS || 0,
        vip1duration: durationByDateAndType[date].vip1 || 0,
        vip2duration: durationByDateAndType[date].vip2 || 0,
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

    const svg = d3.select(svgRef.current)
    const tooltip = d3.select(tooltipRef.current)
    svg.selectAll('*').remove()

    if (data.length === 0) {
      svg
        .attr('width', dimensions.width)
        .attr('height', dimensions.height)
        .append('g')
        .attr(
          'transform',
          `translate(${dimensions.width / 2}, ${dimensions.height / 2 - 50})`
        )
        .append('text')
        .attr('text-anchor', 'middle')
        .style('fill', '#9ca3af')
        .style('font-size', '14px')
        .text('Tidak ada data untuk rentang waktu yang dipilih.')
      return
    }

    // 2. Setup D3 Chart

    const margin = { top: 40, right: 30, bottom: 90, left: 70 }
    const width = dimensions.width - margin.left - margin.right
    const height = dimensions.height - margin.top - margin.bottom

    const chart = svg
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // 3. Definisikan Skala
    const x0 = d3
      .scaleBand()
      .domain(data.map((d) => d.date))
      .range([0, width])
      .padding(0.2)

    const x1 = d3
      .scaleBand()
      .domain(['PS', 'vip1', 'vip2'])
      .range([0, x0.bandwidth()])
      .padding(0.05)

    const maxIncome = d3.max(data, (d) => Math.max(d.PS, d.vip1, d.vip2)) || 0

    const y = d3.scaleLinear().domain([0, maxIncome]).range([height, 0])

    // 4. Gambar Sumbu
    const xAxis = d3.axisBottom(x0)
    chart
      .append('g')
      .attr('transform', `translate(0,${height})`)
      .call(xAxis)
      .selectAll('text')
      .attr('transform', 'rotate(-45)')
      .style('text-anchor', 'end')
      .style('fill', '#9ca3af')

    const yAxis = d3.axisLeft(y).tickFormat(d3.format('~s'))
    chart.append('g').call(yAxis).selectAll('text').style('fill', '#9ca3af')

    chart.selectAll('.domain').remove()

    // 4.5 Tambahkan Label Sumbu
    chart
      .append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', 0 - margin.left)
      .attr('x', 0 - height / 2)
      .attr('dy', '1em')
      .style('text-anchor', 'middle')
      .style('fill', '#9ca3af')
      .style('font-size', '12px')
      .text('Total Pendapatan (Rp)')

    chart
      .append('text')
      .attr('x', width / 2)
      .attr('y', height + margin.bottom - 10)
      .style('text-anchor', 'middle')
      .style('fill', '#9ca3af')
      .style('font-size', '12px')
      .text('Tanggal')

    // 5. Definisikan warna untuk setiap tipe
    const colors = {
      PS: '#a7f3d0', // accent-light (cyan)
      vip1: '#60a5fa', // blue
      vip2: '#f87171', // red
    }

    // 6. Gambar Grouped Bars
    const types: ('PS' | 'vip1' | 'vip2')[] = ['PS', 'vip1', 'vip2']

    chart
      .selectAll('g.date-group')
      .data(data)
      .enter()
      .append('g')
      .attr('class', 'date-group')
      .attr('transform', (d) => `translate(${x0(d.date)},0)`)
      .selectAll('rect')
      .data((d) =>
        types.map((type) => ({ date: d.date, type, value: d[type] }))
      )
      .enter()
      .append('rect')
      .attr('x', (d) => x1(d.type)!)
      .attr('width', x1.bandwidth())
      .attr('fill', (d) => colors[d.type as 'PS' | 'vip1' | 'vip2'])
      .attr('y', height)
      .attr('height', 0)
      .on('mouseover', function (event, d) {
        d3.select(this).style('opacity', 0.7)
        tooltip
          .style('opacity', 1)
          .html(
            `<strong>${d.date}</strong><br/><strong>${d.type}</strong><br/>Rp ${d.value.toLocaleString('id-ID')}`
          )
      })
      .on('mousemove', function (event) {
        const [xPos, yPos] = d3.pointer(event, containerRef.current)
        tooltip.style('left', `${xPos + 15}px`).style('top', `${yPos - 28}px`)
      })
      .on('mouseout', function () {
        d3.select(this).style('opacity', 1)
        tooltip.style('opacity', 0)
      })
      .transition()
      .duration(800)
      .delay((d, i) => i * 20)
      .attr('y', (d) => y(d.value))
      .attr('height', (d) => height - y(d.value))

    // 7. Hitung rata-rata pendapatan dan durasi per tipe transaksi
    const averagesByType = {
      PS: data.reduce((sum, d) => sum + d.PS, 0) / data.length || 0,
      vip1: data.reduce((sum, d) => sum + d.vip1, 0) / data.length || 0,
      vip2: data.reduce((sum, d) => sum + d.vip2, 0) / data.length || 0,
    }

    const averageDurationByType = {
      PS:
        data.reduce((sum, d) => sum + d.PSduration, 0) / data.length / 3600 ||
        0, // Konversi dari detik ke jam
      vip1:
        data.reduce((sum, d) => sum + d.vip1duration, 0) / data.length / 3600 ||
        0,
      vip2:
        data.reduce((sum, d) => sum + d.vip2duration, 0) / data.length / 3600 ||
        0,
    }

    // 8. Gambar 3 garis rata-rata berdasarkan tipe transaksi
    const averageLineStyle = [
      {
        type: 'PS',
        color: '#a7f3d0',
        average: averagesByType.PS,
        duration: averageDurationByType.PS,
      },
      {
        type: 'vip1',
        color: '#60a5fa',
        average: averagesByType.vip1,
        duration: averageDurationByType.vip1,
      },
      {
        type: 'vip2',
        color: '#f87171',
        average: averagesByType.vip2,
        duration: averageDurationByType.vip2,
      },
    ]

    averageLineStyle.forEach((line, index) => {
      if (line.average > 0) {
        // Gambar garis
        chart
          .append('line')
          .attr('x1', 0)
          .attr('x2', width)
          .attr('y1', y(line.average))
          .attr('y2', y(line.average))
          .attr('stroke', line.color)
          .attr('stroke-width', 2)
          .attr('stroke-dasharray', '5,5')
          .attr('opacity', 0.6)

        // Gambar label dengan offset agar tidak saling tindih
        const labelOffset = index * 15
        const durationHours = line.duration.toFixed(2)
        const averageIncome = Math.round(line.average)
        const labelText = `Rata-rata ${line.type}: Rp ${averageIncome.toLocaleString('id-ID')} Durasi: ${durationHours}j`

        // Gambar background rectangle untuk label
        chart
          .append('rect')
          .attr('x', width - 250) // Background dimulai lebih ke kiri untuk mengelilingi text
          .attr('y', y(line.average) - 20 - labelOffset)
          .attr('width', 250) // Lebar background yang cukup untuk mengelilingi text yang lebih panjang
          .attr('height', 18) // Tinggi background
          .attr('fill', '#121e3d')
          .attr('rx', 4) // Border radius
          .style('text-anchor', 'end')

        // Gambar text label
        chart
          .append('text')
          .attr('x', width - 5)
          .attr('y', y(line.average) - 8 - labelOffset)
          .style('text-anchor', 'end')
          .style('fill', line.color)
          .style('font-size', '11px')
          .text(labelText)
      }
    })
  }, [transactions, dimensions, startHour, endHour, startDate, endDate])

  const hourOptions = (maxHour: number) => {
    return Array.from({ length: maxHour + 1 }, (_, i) => (
      <option key={i} value={i}>
        {`${i.toString().padStart(2, '0')}:00`}
        {i === 24 ? ' (Tengah Malam)' : ''}
      </option>
    ))
  }

  return (
    <div
      ref={containerRef}
      className="card relative col-span-1 p-6 md:col-span-2"
    >
      <div className="flex flex-col justify-between md:flex-row">
        <div>
          <h2 className="text-accent-silver mb-4 text-xl font-semibold">
            Grafik Pendapatan Harian
          </h2>

          <div className="mb-4 flex gap-4">
            <div className="flex items-center gap-2">
              <div
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: '#a7f3d0' }}
              ></div>
              <span className="text-sm text-gray-300">PS</span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: '#60a5fa' }}
              ></div>
              <span className="text-sm text-gray-300">VIP 1</span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: '#f87171' }}
              ></div>
              <span className="text-sm text-gray-300">VIP 2</span>
            </div>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="startDate" className="text-sm text-gray-300">
              Dari Tgl:
            </label>
            <input
              type="date"
              id="startDate"
              value={startDate.toISOString().split('T')[0]}
              onChange={(e) =>
                setStartDate(new Date(e.target.value + 'T00:00:00'))
              }
              className="rounded border border-gray-600 bg-gray-700 p-1 text-sm text-white focus:ring-2 focus:ring-purple-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="endDate" className="text-sm text-gray-300">
              Sampai Tgl:
            </label>
            <input
              type="date"
              id="endDate"
              value={endDate.toISOString().split('T')[0]}
              onChange={(e) =>
                setEndDate(new Date(e.target.value + 'T00:00:00'))
              }
              className="rounded border border-gray-600 bg-gray-700 p-1 text-sm text-white focus:ring-2 focus:ring-purple-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="startHour" className="text-sm text-gray-300">
              Dari Jam:
            </label>
            <select
              id="startHour"
              value={startHour}
              onChange={(e) => setStartHour(Number(e.target.value))}
              className="rounded border border-gray-600 bg-gray-700 p-1 text-sm text-white focus:ring-2 focus:ring-purple-500 focus:outline-none"
            >
              {hourOptions(23)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="endHour" className="text-sm text-gray-300">
              Sampai Jam:
            </label>
            <select
              id="endHour"
              value={endHour}
              onChange={(e) => setEndHour(Number(e.target.value))}
              className="rounded border border-gray-600 bg-gray-700 p-1 text-sm text-white focus:ring-2 focus:ring-purple-500 focus:outline-none"
            >
              {hourOptions(24)}
            </select>
          </div>
        </div>
      </div>

      <div className="flex w-full justify-center">
        <svg ref={svgRef}></svg>
      </div>
      <div
        ref={tooltipRef}
        className="pointer-events-none absolute rounded-md bg-gray-800 p-2 text-sm text-white opacity-0 shadow-lg"
      ></div>
    </div>
  )
}

export default DailyIncomeBarChart
