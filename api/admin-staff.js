import { handleAdminStaffRequest } from './_firebaseAdmin.js'

export default async function handler(req, res) {
  return handleAdminStaffRequest(req, res, process.env)
}
