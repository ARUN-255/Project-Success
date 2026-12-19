import http from 'k6/http'
import { check, sleep } from 'k6'

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/+$/, '')
const ALLOW_NON_LOCAL = __ENV.I_KNOW_THIS_IS_PROD === 'true'
const ROUTE_ID = __ENV.ROUTE_ID || '1'
const STUDENT_TOKEN = __ENV.STUDENT_TOKEN || ''
const DRIVER_TOKEN = __ENV.DRIVER_TOKEN || ''
const TRIP_ID = __ENV.TRIP_ID || '1'

const isLocalTarget =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[\:\:1\])(:\d+)?(\/|$)/i.test(BASE_URL)

if (!isLocalTarget && !ALLOW_NON_LOCAL) {
  throw new Error(
    `Refusing to run load test against non-localhost target (${BASE_URL}). ` +
      'Pass --i-know-this-is-prod via run-local.sh or -e I_KNOW_THIS_IS_PROD=true only if intentional.'
  )
}

export const options = {
  scenarios: {
    students_polling: {
      executor: 'constant-vus',
      vus: Number(__ENV.STUDENT_VUS || 600),
      duration: __ENV.DURATION || '5m',
      exec: 'studentPoll',
    },
    drivers_pinging: {
      executor: 'constant-vus',
      vus: Number(__ENV.DRIVER_VUS || 40),
      duration: __ENV.DURATION || '5m',
      exec: 'driverPing',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{scenario:students_polling}': ['p(95)<300', 'p(99)<750'],
    'http_req_duration{scenario:drivers_pinging}': ['p(95)<400', 'p(99)<900'],
  },
}

export function studentPoll() {
  const headers = STUDENT_TOKEN ? { Authorization: `Bearer ${STUDENT_TOKEN}` } : {}
  const res = http.get(`${BASE_URL}/api/v1/locations/live?routeId=${ROUTE_ID}`, {
    headers,
  })
  check(res, {
    'student live status 200': (r) => r.status === 200,
  })
  sleep(2.5 + Math.random())
}

export function driverPing() {
  const headers = {
    'Content-Type': 'application/json',
    ...(DRIVER_TOKEN ? { Authorization: `Bearer ${DRIVER_TOKEN}` } : {}),
  }
  const lat = 13.08 + (Math.random() - 0.5) * 0.01
  const lon = 80.27 + (Math.random() - 0.5) * 0.01
  const res = http.post(
    `${BASE_URL}/api/v1/locations/ping`,
    JSON.stringify({
      tripId: Number(TRIP_ID),
      latitude: lat,
      longitude: lon,
      speed: 32.0,
      accuracy: 5.0,
    }),
    { headers }
  )
  check(res, {
    'driver ping accepted': (r) => r.status === 200 || r.status === 204,
  })
  sleep(3)
}
