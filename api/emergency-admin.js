import { handleEmergencyAdminRequest } from './_emergencyAdmin.js'

export default async function handler(req, res) {
  return handleEmergencyAdminRequest(req, res, process.env)
}
