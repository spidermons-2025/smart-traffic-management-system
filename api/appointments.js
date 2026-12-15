import { handleAppointmentsRequest } from './_appointments.js'

export default async function handler(req, res) {
  return handleAppointmentsRequest(req, res, process.env)
}
