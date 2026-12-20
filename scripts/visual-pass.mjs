#!/usr/bin/env node
/**
 * Visual consistency pass for My Bus Admin and My College Bus Web.
 * Opens each primary route at phone (390x844), tablet (768x1024), and desktop (1280x800)
 * in EN and TA locales, saving screenshots to untracked artifacts/visual-pass/.
 *
 * Usage:
 *   ADMIN_URL=http://localhost:5173 WEB_URL=http://localhost:5174 node scripts/visual-pass.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const OUT_DIR = path.resolve(process.cwd(), 'artifacts/visual-pass')
fs.mkdirSync(OUT_DIR, { recursive: true })

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
]

const LOCALES = ['en', 'ta']

const TARGETS = [
  {
    app: 'admin',
    baseUrl: process.env.ADMIN_URL || 'http://localhost:5173',
    routes: [
      '/login',
      '/dashboard',
      '/buses',
      '/drivers',
      '/students',
      '/routes',
      '/run-dates',
      '/requests',
      '/announcements',
      '/trips',
      '/activity-log',
      '/report-bug',
    ],
  },
  {
    app: 'student-web',
    baseUrl: process.env.WEB_URL || 'http://localhost:5174',
    routes: ['/login', '/privacy', '/terms', '/home'],
  },
  {
    app: 'owner',
    baseUrl: process.env.OWNER_URL || 'http://localhost:5175',
    routes: ['/'],
  },
]

const browser = await chromium.launch()
try {
  for (const target of TARGETS) {
    for (const locale of LOCALES) {
      for (const vp of VIEWPORTS) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          locale: locale === 'ta' ? 'ta-IN' : 'en-IN',
        })
        await context.addInitScript((lang) => {
          try { window.localStorage.setItem('my_college_bus_web_lang', lang) } catch {}
        }, locale)
        const page = await context.newPage()
        for (const route of target.routes) {
          const slug = route.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-') || 'root'
          const file = path.join(OUT_DIR, `${target.app}_${slug}_${locale}_${vp.name}.png`)
          try {
            await page.goto(`${target.baseUrl}${route}`, { waitUntil: 'networkidle', timeout: 15000 })
            await page.waitForTimeout(300)
            await page.screenshot({ path: file, fullPage: true })
            console.log(`saved ${file}`)
          } catch (err) {
            console.warn(`skip ${target.app} ${route} (${locale}/${vp.name}): ${err.message}`)
          }
        }
        await context.close()
      }
    }
  }
} finally {
  await browser.close()
}
