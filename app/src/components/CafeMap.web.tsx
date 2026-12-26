import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { router } from 'expo-router'
import { useEffect, useRef } from 'react'
import { scoreText } from '../format'
import { color } from '../theme'
import type { Cafe, Point } from '../types'
import { isTop } from './CafeRow'

// 內政部國土測繪中心「臺灣通用電子地圖」。換圖資時，deploy/Caddyfile 的 img-src 也要一起改。
const TILES = 'https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}'
const CREDIT = '<a href="https://maps.nlsc.gov.tw/" target="_blank" rel="noopener">內政部國土測繪中心</a>'

function icon(c: Cafe): L.DivIcon {
  if (c.score === null) {
    const dot = `width:14px;height:14px;margin:9px;box-sizing:border-box;border-radius:50%;background:${color.green};border:2px solid #fff;box-shadow:0 1px 3px #0006`
    return L.divIcon({ className: '', iconSize: [32, 32], html: `<div style="${dot}"></div>` })
  }
  const pill = `box-sizing:border-box;width:40px;height:28px;border-radius:10px;border:1.5px solid ${color.ink};background:${isTop(c) ? color.yellow : '#fff'};color:${color.ink};font:700 14px/25px system-ui,sans-serif;text-align:center`
  return L.divIcon({ className: '', iconSize: [40, 28], html: `<div style="${pill}">${scoreText(c.score)}</div>` })
}

export function CafeMap({ center, radius, cafes, showUser }: { center: Point; radius: number; cafes: Cafe[]; showUser: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const pins = useRef<L.LayerGroup | null>(null)

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: false, maxZoom: 19 }).setView([center.lat, center.lng], 15)
    m.attributionControl.setPrefix(false)
    L.control.zoom({ position: 'bottomright', zoomInTitle: '放大', zoomOutTitle: '縮小' }).addTo(m)
    L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(m)
    pins.current = L.layerGroup().addTo(m)
    map.current = m
    const resize = new ResizeObserver(() => m.invalidateSize())
    resize.observe(box.current!)
    return () => { resize.disconnect(); m.remove(); map.current = null }
  }, [])

  useEffect(() => {
    const layer = pins.current!
    layer.clearLayers()
    if (showUser) {
      L.circleMarker([center.lat, center.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#1D6FE0', fillOpacity: 1, interactive: false }).addTo(layer)
    }
    for (const c of cafes) {
      const tip = document.createElement('span')
      tip.textContent = c.name // 店名來自外部資料，不可當 HTML
      const pin = L.marker([c.lat, c.lng], { icon: icon(c), zIndexOffset: c.score === null ? 0 : 1000 })
        .bindTooltip(tip, { direction: 'top', offset: [0, -12] })
        .on('click', () => router.push(`/cafe/${c.id}`))
        .addTo(layer)
      pin.getElement()?.setAttribute('aria-label', c.score === null ? c.name : `${c.name}，${scoreText(c.score)} 分`)
    }
  }, [cafes, center, showUser])

  // 找店的中心或範圍改變時才移動地圖；重新整理列表不打斷正在看的位置
  const spread = cafes.length ? Math.round(Math.min(radius, Math.max(250, ...cafes.map((c) => c.distance ?? 0)))) : radius
  useEffect(() => {
    map.current!.fitBounds(L.latLng(center.lat, center.lng).toBounds(spread * 2), { animate: false })
  }, [center.lat, center.lng, spread])

  // zIndex 0：讓 Leaflet 的高層級只在地圖內有效，不蓋住篩選視窗
  return <div ref={box} role="region" aria-label="咖啡廳地圖" style={{ flex: 1, position: 'relative', zIndex: 0, minHeight: 0 }} />
}
