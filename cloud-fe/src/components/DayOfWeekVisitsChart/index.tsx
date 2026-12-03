'use client'

import { TransactionDoc, getSafeDate } from '@/utils/interface'
import React, { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'

interface TransactionDetail extends TransactionDoc {
  id: string
  items?: any[]
}

interface DayOfWeekVisitsChartProps {
  transactions: TransactionDetail[]
}

interface DayData {
  day: number
  dayName: string
  totalVisits: number
  averageVisits: number
  totalIncome: number
  averageIncome: number
}

const DayOfWeekVisitsChart = ({ transactions }: DayOfWeekVisitsChartProps) => {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })

  const dayNames = [
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu',
    'Minggu',
  ]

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

    // 1. Proses Data: Agregasi kunjungan dan pendapatan per hari dalam seminggu
    const visitsByDay: Record<number, number[]> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
    }
    const incomeByDay: Record<number, number[]> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
    }
    const datesByDay: Record<number, Set<string>> = {
      0: new Set(),
      1: new Set(),
      2: new Set(),
      3: new Set(),
      4: new Set(),
      5: new Set(),
      6: new Set(),
    }

    // Kelompokkan transaksi per hari dalam seminggu
    transactions.forEach((trx) => {
      const date = getTrxDate(trx.createdAt)
      const dateStr = date.toLocaleDateString('id-ID')
      const dayOfWeek = date.getDay() // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
      // Konversi ke format Indonesia (0 = Senin, ..., 6 = Minggu)
      const indonesianDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1
      visitsByDay[indonesianDay].push(1)
      incomeByDay[indonesianDay].push(trx.totalAmount || 0)
      datesByDay[indonesianDay].add(dateStr)
    })

    // Hitung total dan rata-rata kunjungan dan pendapatan per hari
    const data: DayData[] = dayNames.map((dayName, index) => {
      const visits = visitsByDay[index]
      const incomes = incomeByDay[index]
      const uniqueDates = datesByDay[index].size
      const totalIncome = incomes.reduce((sum, income) => sum + income, 0)
      return {
        day: index,
        dayName,
        totalVisits: visits.length,
        averageVisits: visits.length > 0 ? visits.length : 0,
        totalIncome,
        averageIncome: uniqueDates > 0 ? totalIncome / uniqueDates : 0,
      }
    })

    // Sort data dari hari paling ramai ke paling sepi berdasarkan rata-rata pendapatan
    data.sort((a, b) => b.averageIncome - a.averageIncome)

    // 2. Setup D3 Chart
    const svg = d3.select(svgRef.current)
    const tooltip = d3.select(tooltipRef.current)
    svg.selectAll('*').remove()

    const margin = { top: 40, right: 30, bottom: 50, left: 40 }
    const width = dimensions.width - margin.left - margin.right
    const height = 300 - margin.top - margin.bottom

    const chart = svg
      .attr('width', width + margin.left + margin.right)
      .attr('height', height + margin.top + margin.bottom)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`)

    // 3. Definisikan Skala
    const x = d3
      .scaleBand()
      .domain(data.map((d) => d.dayName))
      .range([0, width])
      .padding(0.2)

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => d.averageIncome) || 0])
      .range([height, 0])

    // 4. Gambar Sumbu
    const xAxis = d3.axisBottom(x)
    const yAxis = d3.axisLeft(y).tickFormat(d3.format('~s')).ticks(5)

    chart
      .append('g')
      .attr('transform', `translate(0,${height})`)
      .call(xAxis)
      .selectAll('text')
      .style('fill', '#9ca3af')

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
      .text('Rata-rata Pendapatan (Rp)')

    // 5. Tentukan warna berdasarkan intensitas (gradient dari biru ke merah)
    const colorScale = d3
      .scaleLinear<string>()
      .domain([0, d3.max(data, (d) => d.averageIncome) || 1])
      .range(['#2563eb', '#dc2626']) // Biru untuk sepi, Merah untuk ramai

    // 6. Gambar Batang
    chart
      .selectAll('.bar')
      .data(data)
      .enter()
      .append('rect')
      .attr('class', 'bar')
      .attr('x', (d) => x(d.dayName)!)
      .attr('width', x.bandwidth())
      .attr('fill', (d) => colorScale(d.averageVisits))
      .attr('y', height)
      .attr('height', 0)
      .on('mouseover', function (event, d) {
        d3.select(this).style('opacity', 0.7)
        tooltip
          .style('opacity', 1)
          .html(
            `<strong>${d.dayName}</strong><br/><strong>${d.totalVisits}</strong> kunjungan<br/>Pendapatan: Rp ${d.totalIncome.toLocaleString('id-ID')} <br/>Rata-rata Pendapatan: Rp ${d.averageIncome.toLocaleString('id-ID')}`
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
      .delay((d, i) => i * 50)
      .attr('y', (d) => y(d.averageIncome))
      .attr('height', (d) => height - y(d.averageIncome))
  }, [transactions, dimensions])

  return (
    <div
      ref={containerRef}
      className="card relative col-span-1 p-6 md:col-span-2"
    >
      <h2 className="text-accent-silver mb-4 text-xl font-semibold">
        Grafik Kunjungan Per Hari
      </h2>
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

export default DayOfWeekVisitsChart
