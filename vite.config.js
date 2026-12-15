import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { handleAnprHttpRequest } from './api/_anprProxy.js'
import { handleAdminStaffRequest } from './api/_firebaseAdmin.js'
import { handleEscalationProcessRequest } from './api/escalations-process.js'
import { handleEmergencyAdminRequest } from './api/_emergencyAdmin.js'
import { handlePublicVehicleChallansRequest } from './api/_publicVehicleChallans.js'
import { handleSystemHealthRequest } from './api/_systemHealth.js'
import { handleAppointmentsRequest } from './api/_appointments.js'
import { handleGoogleServicesRequest } from './api/_googleServices.js'

function anprDevProxyPlugin() {
  return {
    name: 'stms-dev-api-proxy',
    configureServer(server) {
      server.middlewares.use('/api/anpr-scan', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        const token = env.PLATE_RECOGNIZER_API_TOKEN || process.env.PLATE_RECOGNIZER_API_TOKEN
        await handleAnprHttpRequest(req, res, token)
      })
      server.middlewares.use('/api/admin-staff', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        await handleAdminStaffRequest(req, res, { ...process.env, ...env })
      })
      server.middlewares.use('/api/escalations-process', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        await handleEscalationProcessRequest(req, res, { ...process.env, ...env })
      })
      server.middlewares.use('/api/emergency-admin', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        await handleEmergencyAdminRequest(req, res, { ...process.env, ...env })
      })
      server.middlewares.use('/api/public-vehicle-challans', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        await handlePublicVehicleChallansRequest(req, res, { ...process.env, ...env })
      })
      server.middlewares.use('/api/system-health', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        await handleSystemHealthRequest(req, res, { ...process.env, ...env })
      })
      server.middlewares.use('/api/appointments', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        await handleAppointmentsRequest(req, res, { ...process.env, ...env })
      })
      server.middlewares.use('/api/google-services', async (req, res) => {
        const env = loadEnv(server.config.mode, process.cwd(), '')
        await handleGoogleServicesRequest(req, res, { ...process.env, ...env })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), anprDevProxyPlugin()],
})
