'use client'

import React, { useEffect, useRef } from 'react'

interface WheelColumnProps {
  items: { value: number; label: string | number }[]
  value: number
  onChange: (value: number) => void
}

export const WheelColumn = ({ items, value, onChange }: WheelColumnProps) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const isFirstRender = useRef(true)
  const ITEM_HEIGHT = 36 // Sesuai dengan h-9 (36px) pada DatePicker

  useEffect(() => {
    if (containerRef.current) {
      const index = items.findIndex((item) => item.value === value)
      if (index !== -1) {
        const targetScroll = index * ITEM_HEIGHT

        if (isFirstRender.current) {
          // Scroll instan ke posisi value saat pertama kali render
          containerRef.current.scrollTop = targetScroll
          isFirstRender.current = false
        } else {
          // Scroll halus saat value berubah dari luar (misal koreksi tanggal)
          // Cek selisih agar tidak mengganggu scroll manual user
          if (Math.abs(containerRef.current.scrollTop - targetScroll) > 1) {
            containerRef.current.scrollTo({
              top: targetScroll,
              behavior: 'smooth',
            })
          }
        }
      }
    }
  }, [value, items])

  const handleScroll = () => {
    if (containerRef.current) {
      const index = Math.round(containerRef.current.scrollTop / ITEM_HEIGHT)
      const item = items[index]
      if (item && item.value !== value) {
        onChange(item.value)
      }
    }
  }

  return (
    <div
      ref={containerRef}
      className="no-scrollbar relative h-48 w-24 snap-y snap-mandatory overflow-y-auto scroll-smooth text-center"
      onScroll={handleScroll}
      style={{ scrollbarWidth: 'none' }}
    >
      <div style={{ height: `calc(50% - ${ITEM_HEIGHT / 2}px)` }} />
      {items.map((item) => (
        <div
          key={item.value}
          className={`flex h-9 snap-center items-center justify-center text-sm transition-colors duration-200 ${
            item.value === value ? 'font-bold text-cyan-100' : 'text-gray-400'
          }`}
        >
          {item.label}
        </div>
      ))}
      <div style={{ height: `calc(50% - ${ITEM_HEIGHT / 2}px)` }} />
    </div>
  )
}
